from app.services.asistencia_service import reglas
from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import text
from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.services.asistencia_service import auditar

router = APIRouter(prefix="/control-qr", tags=["Asistencia QR"])
DDL = [
    """CREATE TABLE IF NOT EXISTS doc_qr (
 id_pasante bigint PRIMARY KEY REFERENCES pasantes(id_pasante),
 huella char(64) UNIQUE NOT NULL, vence timestamptz NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS doc_marcas (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_horario bigint NOT NULL REFERENCES horarios(id_horario),
 responsable bigint NOT NULL REFERENCES usuarios(id_usuario),
 accion varchar(16) NOT NULL CHECK(accion IN ('ENTRADA','SALIDA','COMIDA','RETORNO')),
 instante timestamptz NOT NULL, novedad text NOT NULL,
 UNIQUE(id_horario,accion))""",
]


def migrar(engine):
    with engine.begin() as c:
        for sql in DDL:
            c.execute(text(sql))
        c.execute(text("SELECT id_pasante,huella,vence FROM doc_qr LIMIT 0"))
        c.execute(
            text(
                "SELECT id,id_horario,responsable,accion,instante,novedad FROM doc_marcas LIMIT 0"
            )
        )


def exigir(ok, mensaje, status=409):
    if not ok:
        raise HTTPException(status, mensaje)


def huella(codigo):
    return sha256(codigo.encode()).hexdigest()


def personal(u):
    exigir(
        u.rol.nombre in ("ADMINISTRADOR", "GUARDIA"),
        "Se requiere guardia o administrador.",
        403,
    )


class AdministracionQR(BaseModel):
    operacion: Literal["EMITIR", "REEMPLAZAR", "DESACTIVAR"]
    version: int = Field(ge=0)


def cifrador():
    from cryptography.fernet import Fernet
    from app.core import jwt_local
    import os

    ruta = jwt_local.RUTA.with_name(".qr.local")
    try:
        with os.fdopen(
            os.open(
                ruta,
                os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0),
                0o600,
            ),
            "wb",
        ) as f:
            f.write(Fernet.generate_key())
    except FileExistsError:
        pass
    return Fernet(ruta.read_bytes())


def leer_credencial(q):
    from cryptography.fernet import InvalidToken

    if not q or q.cifrado is None or not q.vigente:
        return None
    try:
        return cifrador().decrypt(bytes(q.cifrado)).decode("ascii")
    except InvalidToken:
        raise HTTPException(
            503, "No se puede abrir la credencial. Consulta a Docencia."
        )


def buscar_qr(db, pasante, bloquear=False):
    sql = """SELECT cifrado,version_qr,vence>clock_timestamp() vigente
        FROM doc_qr WHERE id_pasante=:id"""
    if bloquear:
        sql += " FOR UPDATE"
    return db.execute(text(sql), dict(id=pasante)).first()


def perfil_qr(db, pasante, bloquear=False):
    sql = """SELECT p.id_pasante,p.fecha_fin,
        u.activo AND r.activo AND r.nombre='PASANTE' AND p.estado_academico='ACTIVO'
        AND (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date<=p.fecha_fin habilitado
        FROM pasantes p JOIN usuarios u USING(id_usuario) JOIN roles r USING(id_rol)
        WHERE p.id_pasante=:id"""
    if bloquear:
        sql += " FOR UPDATE OF p FOR SHARE OF u,r"
    ficha = db.execute(text(sql), dict(id=pasante)).first()
    exigir(ficha, "La ficha no existe. Actualiza el directorio.", 404)
    return ficha


@router.get("/pasantes/{id}/qr")
def obtener_qr(id: int, db=Depends(get_db), admin=Depends(requerir_administrador)):
    p = perfil_qr(db, id)
    q = buscar_qr(db, id)
    return dict(
        version=q.version_qr if q else 0,
        habilitado=p.habilitado,
        codigo=leer_credencial(q) if p.habilitado else None,
    )


# Compara la versión que abrió Docencia con la guardada para impedir que una ficha antigua
# reemplace un QR recién emitido.
@router.post("/pasantes/{id}/qr")
def administrar_qr(
    id: int,
    datos: AdministracionQR,
    db=Depends(get_db),
    admin=Depends(requerir_administrador),
):
    # Serializar publicación y sustitución incluso cuando todavía no hay un QR.
    db.execute(text("SELECT pg_advisory_xact_lock(653213,:id)"), dict(id=id))
    q = buscar_qr(db, id, True)
    p = perfil_qr(db, id, True)
    version = q.version_qr if q else 0
    exigir(
        version == datos.version,
        "Otra persona cambió esta credencial. Vuelve a abrir la ficha.",
    )
    vigente = bool(q and q.cifrado is not None and q.vigente)
    codigo = None
    if datos.operacion == "DESACTIVAR":
        exigir(vigente, "La credencial ya está desactivada.")
        db.execute(
            text("""UPDATE doc_qr SET cifrado=NULL,vence=clock_timestamp(),
                       version_qr=version_qr+1 WHERE id_pasante=:id"""),
            dict(id=id),
        )
    else:
        exigir(
            p.habilitado, "Revisa el estado del pasante, su cuenta y la fecha de fin."
        )
        exigir(
            vigente == (datos.operacion == "REEMPLAZAR"),
            "Actualiza la ficha y revisa el estado de la credencial.",
        )
        # El margen hasta las 06:00 del día siguiente permite cerrar el último turno del período.
        codigo = token_urlsafe(32)
        db.execute(
            text("""INSERT INTO doc_qr(id_pasante,huella,vence,cifrado,version_qr)
            VALUES (:id,:huella,((CAST(:fin AS date)+1)::timestamp AT TIME ZONE 'America/Guayaquil')
                  +interval '6 hours',:cifrado,:version)
            ON CONFLICT (id_pasante) DO UPDATE SET huella=excluded.huella, vence=excluded.vence,
              cifrado=excluded.cifrado, version_qr=excluded.version_qr"""),
            dict(
                id=id,
                huella=huella(codigo),
                fin=p.fecha_fin,
                cifrado=cifrador().encrypt(codigo.encode()),
                version=version + 1,
            ),
        )
    auditar(
        db,
        admin.id_usuario,
        datos.operacion,
        "Credenciales",
        f"Pasante {id} · versión {version + 1}",
    )
    db.commit()
    return dict(version=version + 1, habilitado=p.habilitado, codigo=codigo)


@router.post("/emitir")
def emitir(u=Depends(obtener_usuario_actual)):
    raise HTTPException(
        403, "Solicita la credencial permanente al administrador de Docencia."
    )


class Codigo(BaseModel):
    codigo: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


class Marca(Codigo):
    accion: Literal["ENTRADA", "SALIDA", "COMIDA", "RETORNO"]
    horario: int = Field(gt=0)
    identidad_confirmada: bool = Field(default=False, strict=True)


# Decide qué movimientos admite el turno en este instante. Después de salir a comer se exige el
# retorno antes de cerrar la jornada.
def opciones(h, hechas, ahora, reglas):
    if "SALIDA" in hechas:
        return []
    if "ENTRADA" not in hechas:
        return (
            ["ENTRADA"]
            if h.inicio - timedelta(minutes=reglas["anticipacion"])
            <= ahora
            < min(h.fin, h.inicio + timedelta(minutes=reglas["limite_entrada"]))
            else []
        )
    # Si el pasante salió a comer a las 12:15, el siguiente escaneo solo permite RETORNO,
    # incluso cuando ya se abrió la ventana de salida.
    if "COMIDA" in hechas and "RETORNO" not in hechas:
        return ["RETORNO"]
    posibles = (
        ["SALIDA"] if ahora >= h.fin - timedelta(minutes=reglas["salida_antes"]) else []
    )
    if (
        h.comida
        and h.retorno
        and ahora < h.fin
        and h.comida - timedelta(minutes=reglas["margen_comida"])
        <= ahora
        < min(h.fin, h.retorno)
        and "COMIDA" not in hechas
    ):
        posibles.append("COMIDA")
    return posibles


# Ante un rechazo, revierte la consulta y registra el intento en una transacción independiente.
def revisar(db, codigo, responsable):
    try:
        return validar_codigo(db, codigo)
    except HTTPException as exc:
        db.rollback()
        db.execute(
            text("INSERT INTO doc_rechazos(responsable,estado) VALUES(:u,:e)"),
            dict(u=responsable, e=exc.status_code),
        )
        db.commit()
        raise


# El horario se decide al consultar el código y se vuelve a resolver al marcar. Una ventana de
# entrada puede coincidir con el cierre del turno anterior.
def validar_codigo(db, codigo):
    """Bloquea la credencial y el turno hasta que termine la operación actual."""
    p = db.execute(
        text("""SELECT p.id_pasante,u.nombres,u.apellidos,u.fotografia,q.vence FROM doc_qr q
        JOIN pasantes p USING(id_pasante) JOIN usuarios u USING(id_usuario) JOIN roles r USING(id_rol)
        WHERE q.huella=:h AND u.activo AND r.activo AND r.nombre='PASANTE'
        AND p.estado_academico='ACTIVO' FOR UPDATE OF q FOR SHARE OF u,r"""),
        dict(h=huella(codigo)),
    ).first()
    exigir(p, "QR inválido, desactivado o reemplazado. Consulta la ficha en Docencia.")
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(p.vence > ahora, "QR sin vigencia. Revisa la credencial con Docencia.")
    r = reglas(db)
    turnos = db.execute(
        text("""SELECT h.id_horario AS id,h.fecha_hora_inicio AS inicio,h.fecha_hora_fin AS fin,
        h.inicio_alimentacion AS comida,h.fin_alimentacion AS retorno,t.nombre,h.servicio
        FROM horarios h JOIN tipos_turno t USING(id_tipo_turno) JOIN pasantes p USING(id_pasante)
        WHERE h.id_pasante=:p AND h.activo AND h.estado='PUBLICADO' AND t.requiere_asistencia
        AND p.estado_academico='ACTIVO' AND (h.fecha_hora_inicio AT TIME ZONE 'America/Guayaquil')::date>=p.fecha_inicio
        AND ((h.fecha_hora_fin-interval '1 microsecond') AT TIME ZONE 'America/Guayaquil')::date<=p.fecha_fin
        AND NOT EXISTS (SELECT 1 FROM doc_ajustes a WHERE a.id_horario=h.id_horario)
        AND h.fecha_hora_inicio<=:maximo AND h.fecha_hora_fin>=:limite
        ORDER BY h.fecha_hora_inicio FOR UPDATE OF h FOR SHARE OF p,t"""),
        dict(
            p=p.id_pasante,
            maximo=ahora + timedelta(minutes=r["anticipacion"]),
            limite=ahora - timedelta(minutes=r["margen_salida"]),
        ),
    ).all()
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(
        p.vence > ahora, "Código vencido durante la consulta. Renueva la credencial."
    )
    candidato = None
    for h in turnos:
        if ahora > h.fin + timedelta(minutes=r["margen_salida"]):
            continue
        hechas = set(
            db.scalars(
                text("SELECT accion FROM doc_marcas WHERE id_horario=:id"),
                dict(id=h.id),
            )
        )
        acciones = opciones(h, hechas, ahora, r)
        if acciones:
            # Si coinciden dos ventanas de marcación, se atiende primero la jornada ya abierta.
            if "ENTRADA" not in acciones:
                return p, h, acciones, r
            candidato = (p, h, acciones, r)
    if candidato:
        return candidato
    raise HTTPException(
        409,
        "Sin movimiento disponible. Revisa la publicación del turno, su horario y las marcas previas.",
    )


# Muestra al guardia los datos para cotejar la identidad. La lectura por sí sola no registra una
# asistencia.
@router.post("/consultar")
def consultar(
    datos: Codigo,
    response: Response,
    db=Depends(get_db),
    u=Depends(obtener_usuario_actual),
):
    personal(u)
    p, h, acciones, _ = revisar(db, datos.codigo, u.id_usuario)
    response.headers["Cache-Control"] = "no-store"
    foto = p.fotografia or ""
    entrada = db.scalar(
        text(
            "SELECT instante FROM doc_marcas WHERE id_horario=:id AND accion='ENTRADA'"
        ),
        dict(id=h.id),
    )
    return dict(
        entrada=entrada,
        comida=h.comida,
        retorno=h.retorno,
        servicio=h.servicio,
        nombre=p.nombres + " " + p.apellidos,
        horario=h.id,
        turno=h.nombre,
        inicio=h.inicio,
        fin=h.fin,
        acciones=acciones,
        foto=foto
        if foto.startswith(("data:image/png;base64,", "data:image/jpeg;base64,"))
        else None,
    )


# Exige la confirmación de identidad y vuelve a validar credencial, horario y acción. La jornada
# puede haber cambiado desde que se mostró la ficha.
@router.post("/registrar")
def registrar(datos: Marca, db=Depends(get_db), u=Depends(obtener_usuario_actual)):
    personal(u)
    exigir(
        datos.identidad_confirmada,
        "Verifica la identidad del pasante antes de registrar la marca.",
        422,
    )
    p, h, acciones, politica = revisar(db, datos.codigo, u.id_usuario)
    exigir(
        datos.horario == h.id and datos.accion in acciones,
        "La jornada cambió. Vuelve a escanear.",
    )
    # Relee el reloj tras los bloqueos y aplica la misma política a toda la marca.
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(ahora < p.vence, "Credencial vencida. Consulta a Docencia.")
    exigir(
        ahora <= h.fin + timedelta(minutes=politica["margen_salida"]),
        "Terminó la ventana de salida. Solicita revisión.",
    )
    # Un segundo lector pudo registrar la misma acción mientras el guardia confirmaba la identidad.
    hechas = set(
        db.scalars(
            text("SELECT accion FROM doc_marcas WHERE id_horario=:id"), dict(id=h.id)
        )
    )
    exigir(
        datos.accion in opciones(h, hechas, ahora, politica),
        "La ventana de registro terminó. Vuelve a consultar.",
    )
    if datos.accion == "ENTRADA":
        exigir(ahora < h.fin, "El turno ya finalizó.")
    if datos.accion == "COMIDA":
        exigir(ahora < h.retorno, "Terminó el período de alimentación.")
    novedad = ""
    if datos.accion == "ENTRADA" and ahora > h.inicio + timedelta(
        minutes=politica["tolerancia"]
    ):
        novedad = "Entrada posterior al inicio"
    # La hora real se conserva incluso si la salida se anticipó. La novedad permite distinguirla del
    # fin programado en el informe.
    if datos.accion == "SALIDA" and ahora < h.fin:
        novedad = "Salida anticipada"
    if (
        datos.accion == "RETORNO"
        and h.retorno
        and ahora > h.retorno + timedelta(minutes=politica["tolerancia_retorno"])
    ):
        novedad = "Retorno posterior al horario"
    db.execute(
        text("""INSERT INTO doc_marcas(id_horario,responsable,accion,instante,novedad)
        VALUES (:id,:u,:a,:t,:n)"""),
        dict(id=h.id, u=u.id_usuario, a=datos.accion, t=ahora, n=novedad),
    )
    db.execute(
        text("UPDATE doc_qr SET vence=:ahora WHERE id_pasante=:p AND cifrado IS NULL"),
        dict(ahora=ahora, p=p.id_pasante),
    )
    db.commit()
    return dict(instante=ahora, novedad=novedad)


# Docencia ve todas las marcas, el pasante ve las propias y el guardia las que registró. Cada
# fila vincula la entrada y la salida reales mediante el identificador del horario.
@router.get("/historial")
def historial(db=Depends(get_db), u=Depends(obtener_usuario_actual)):
    rol = u.rol.nombre
    exigir(rol in ("GUARDIA", "PASANTE", "ADMINISTRADOR"), "Sin permiso.", 403)
    # Los LEFT JOIN conservan turnos abiertos. Una salida nula indica que falta la marca, aunque ya
    # exista una hora prevista.
    return (
        db.execute(
            text("""SELECT m.id,m.id_horario,m.instante,m.accion,m.novedad,
        u.nombres||' '||u.apellidos AS nombre, g.nombres||' '||g.apellidos AS responsable,
        h.servicio, h.fecha_hora_fin AS fin_previsto,
        entrada.instante AS entrada_real, salida.instante AS salida_real
        FROM doc_marcas m JOIN horarios h ON h.id_horario=m.id_horario
        JOIN pasantes p ON p.id_pasante=h.id_pasante JOIN usuarios u ON u.id_usuario=p.id_usuario
        JOIN usuarios g ON g.id_usuario=m.responsable
        LEFT JOIN doc_marcas entrada ON entrada.id_horario=m.id_horario AND entrada.accion='ENTRADA'
        LEFT JOIN doc_marcas salida ON salida.id_horario=m.id_horario AND salida.accion='SALIDA'
        WHERE :rol='ADMINISTRADOR' OR (:rol='PASANTE' AND p.id_usuario=:id)
        OR (:rol='GUARDIA' AND m.responsable=:id) ORDER BY m.id DESC LIMIT 100"""),
            dict(rol=rol, id=u.id_usuario),
        )
        .mappings()
        .all()
    )


# Recupera el QR del titular habilitado y busca el primer turno publicado que siga en curso o
# comience en las próximas 24 horas.
@router.get("/credencial")
def credencial(db=Depends(get_db), u=Depends(obtener_usuario_actual)):
    exigir(
        u.rol.nombre == "PASANTE",
        "Disponible únicamente para el titular de la credencial.",
        403,
    )
    h = (
        db.execute(
            text("""SELECT t.nombre turno,h.servicio,h.fecha_hora_inicio AS inicio,h.fecha_hora_fin fin
        FROM pasantes p JOIN horarios h USING(id_pasante) JOIN tipos_turno t USING(id_tipo_turno)
        WHERE p.id_usuario=:id AND p.estado_academico='ACTIVO' AND h.estado='PUBLICADO' AND h.activo
        AND h.fecha_hora_fin>clock_timestamp() AND h.fecha_hora_inicio<clock_timestamp()+interval '24 hours'
        ORDER BY h.fecha_hora_inicio LIMIT 1"""),
            dict(id=u.id_usuario),
        )
        .mappings()
        .first()
    )
    titular = db.scalar(
        text("SELECT id_pasante FROM pasantes WHERE id_usuario=:id"),
        dict(id=u.id_usuario),
    )
    codigo = None
    if titular and perfil_qr(db, titular).habilitado:
        codigo = leer_credencial(buscar_qr(db, titular))
    foto = u.fotografia or ""
    return dict(
        codigo=codigo,
        nombre=u.nombres + " " + u.apellidos,
        foto=foto
        if foto.startswith(("data:image/jpeg;base64,", "data:image/png;base64,"))
        else None,
        **(dict(h) if h else {}),
    )
