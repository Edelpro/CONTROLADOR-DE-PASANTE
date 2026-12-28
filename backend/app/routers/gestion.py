from datetime import datetime, time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.core.seguridad import generar_hash
from app.models.horario import Horario
from app.models.pasante import Pasante
from app.models.rol import Rol
from app.models.tipo_turno import TipoTurno
from app.models.usuario import Usuario
from app.schemas.horario import HorarioCrear, HorarioRespuesta, TipoTurnoRespuesta
from app.schemas.pasante import PasanteBase
from app.services.asistencia_service import auditar
from app.services.foto import foto_segura
from app.services.horario_service import ECUADOR, registrar_horario, versionar
from app.services.sesion_service import invalidar

router = APIRouter(tags=["Administración"])


class Datos(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Edicion(Datos):
    nombres: str = Field(min_length=2, max_length=100)
    apellidos: str = Field(min_length=2, max_length=100)
    correo: EmailStr = Field(max_length=150)
    activo: bool
    rol: Literal["GUARDIA", "PASANTE"]
    fotografia: str | None = Field(None, max_length=2800000)
    password: SecretStr | None = Field(None, min_length=8, max_length=128)


class Cambio(Datos):
    actual: SecretStr
    nueva: SecretStr = Field(min_length=8, max_length=128)


def guardar(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Conflicto al guardar. Revisa duplicados y actualiza el listado."
        )
    return {"mensaje": "Cambios guardados."}


# Valida la contraseña anterior, actualiza la cuenta y revoca todas sus sesiones, incluida la
# que inició el cambio.
@router.put("/me/password")
def clave(datos: Cambio, db=Depends(get_db), u=Depends(obtener_usuario_actual)):
    from app.services.auth_service import autenticar_usuario

    if not autenticar_usuario(
        db,
        u.cedula if u.rol.nombre != "ADMINISTRADOR" else u.usuario,
        datos.actual.get_secret_value(),
    ):
        raise HTTPException(
            403, "Contraseña actual incorrecta o cuenta bloqueada. Revisa tus datos."
        )
    if datos.nueva.get_secret_value() == datos.actual.get_secret_value():
        raise HTTPException(422, "Elige una contraseña distinta de la anterior.")
    u.password_hash = generar_hash(datos.nueva.get_secret_value())
    invalidar(db, u.id_usuario)
    auditar(db, u.id_usuario, "CLAVE", "Perfil", str(u.id_usuario))
    return guardar(db)


# Edita cuentas de pasantes y guardias. Los cambios de rol, contraseña o estado obligan a volver
# a iniciar sesión.
@router.put("/usuarios/{id}")
def modificar(
    id: int, datos: Edicion, db=Depends(get_db), admin=Depends(requerir_administrador)
):
    u = db.scalar(select(Usuario).where(Usuario.id_usuario == id).with_for_update())
    if not u or u.rol.nombre == "ADMINISTRADOR" or id == admin.id_usuario:
        raise HTTPException(403, "Selecciona una cuenta de pasante o guardia.")
    antes = [u.rol.nombre, u.activo]
    if u.rol.nombre != datos.rol:
        if db.scalar(select(Pasante).where(Pasante.id_usuario == id)):
            raise HTTPException(
                409,
                "Esta cuenta tiene una ficha histórica. Conserva el rol y desactívala si corresponde.",
            )
        rol = db.scalar(
            select(Rol).where(Rol.nombre == datos.rol, Rol.activo.is_(True))
        )
        if not rol:
            raise HTTPException(422, "El rol está inactivo. Revisa el catálogo.")
        u.id_rol = rol.id_rol
    from sqlalchemy import func

    if db.scalar(
        select(Usuario).where(
            Usuario.id_usuario != id,
            func.lower(Usuario.correo) == str(datos.correo).lower(),
        )
    ):
        raise HTTPException(409, "El correo está en uso. Selecciona otro.")
    u.nombres = datos.nombres.upper()
    u.apellidos = datos.apellidos.upper()
    u.correo = str(datos.correo).lower()
    u.activo = datos.activo
    if datos.fotografia:
        u.fotografia = foto_segura(datos.fotografia)
    if datos.password:
        u.intentos_fallidos = 0
        u.bloqueado_hasta = None
        u.password_hash = generar_hash(datos.password.get_secret_value())
    # Al cambiar el acceso de la cuenta, se revocan las sesiones y la credencial asociada. Una
    # edición del correo por sí sola conserva ambas.
    if datos.password or antes != [datos.rol, datos.activo]:
        invalidar(db, id)
        db.execute(
            text("""UPDATE doc_qr SET vence=clock_timestamp(), cifrado=NULL, version_qr=version_qr+1 WHERE id_pasante IN
            (SELECT id_pasante FROM pasantes WHERE id_usuario=:id)"""),
            dict(id=id),
        )
    auditar(
        db,
        admin.id_usuario,
        "EDITAR",
        "Usuarios",
        f"Cuenta {id} {antes} a {datos.rol} activo={datos.activo} clave={bool(datos.password)} foto={bool(datos.fotografia)}",
    )
    return guardar(db)


# Comprueba que las fechas sigan cubriendo los turnos activos antes de cambiar el período
# académico.
@router.put("/pasantes/{id}")
def ficha(
    id: int,
    datos: PasanteBase,
    db=Depends(get_db),
    admin=Depends(requerir_administrador),
):
    # Tomar el mismo orden de bloqueos que Control QR: credencial, ficha, horario.
    db.execute(
        text("SELECT id_pasante FROM doc_qr WHERE id_pasante=:id FOR UPDATE"),
        dict(id=id),
    )
    p = db.scalar(select(Pasante).where(Pasante.id_pasante == id).with_for_update())
    if not p:
        raise HTTPException(404, "Actualiza el directorio de pasantes.")
    if datos.estado_academico == "ACTIVO" and not p.usuario.activo:
        raise HTTPException(409, "Activa la cuenta antes de habilitar la ficha.")
    if db.scalar(
        text("""SELECT 1 FROM horarios WHERE id_pasante=:id AND activo AND (
         (fecha_hora_inicio AT TIME ZONE 'America/Guayaquil')::date<:inicio OR
         ((fecha_hora_fin-interval '1 microsecond') AT TIME ZONE 'America/Guayaquil')::date>:fin)"""),
        dict(id=id, inicio=datos.fecha_inicio, fin=datos.fecha_fin),
    ):
        raise HTTPException(
            409, "El período excluye turnos existentes. Revisa el calendario."
        )
    # Cambiar de estado invalida el QR. Ampliar solo la fecha final conserva la credencial que
    # todavía esté vigente.
    if p.estado_academico != datos.estado_academico:
        db.execute(
            text(
                "UPDATE doc_qr SET vence=clock_timestamp(), cifrado=NULL, version_qr=version_qr+1 WHERE id_pasante=:id"
            ),
            dict(id=id),
        )
    elif p.fecha_fin != datos.fecha_fin:
        db.execute(
            text("""UPDATE doc_qr SET vence=((CAST(:fin AS date)+1)::timestamp
          AT TIME ZONE 'America/Guayaquil')+interval '6 hours'
          WHERE id_pasante=:id AND cifrado IS NOT NULL AND vence>clock_timestamp()"""),
            dict(id=id, fin=datos.fecha_fin),
        )
    for campo, v in datos.model_dump().items():
        setattr(p, campo, v)
    auditar(
        db,
        admin.id_usuario,
        "EDITAR",
        "Pasantes",
        f"Ficha {id} · {datos.estado_academico}",
    )
    return guardar(db)


class Tipo(Datos):
    codigo: str = Field(pattern="^[A-Z0-9]{1,10}$")
    nombre: str = Field(min_length=3, max_length=80)
    hora_entrada: time
    hora_salida: time
    color: str = Field(pattern="^#[a-fA-F0-9]{6}$")
    requiere_asistencia: bool
    activo: bool = True


@router.get("/catalogo", response_model=list[TipoTurnoRespuesta])
def catalogo(db=Depends(get_db), admin=Depends(requerir_administrador)):
    return db.scalars(select(TipoTurno).order_by(TipoTurno.codigo)).all()


@router.post("/catalogo")
def catalogar(datos: Tipo, db=Depends(get_db), admin=Depends(requerir_administrador)):
    anterior = db.scalar(
        select(TipoTurno).where(TipoTurno.codigo == datos.codigo).with_for_update()
    )
    turno = anterior or TipoTurno()

    def minutos(t):
        return t.hour * 60 + t.minute

    duracion = (minutos(datos.hora_salida) - minutos(datos.hora_entrada)) % 1440 or 1440
    if (
        datos.hora_entrada.tzinfo
        or datos.hora_salida.tzinfo
        or duracion % 60
        or datos.hora_entrada.second
        or datos.hora_salida.second
    ):
        raise HTTPException(
            422, "Usa horas y minutos con una duración de horas enteras."
        )
    # Solo los cambios que alteran jornadas históricas necesitan consultar horarios.
    campos_historicos = ("hora_entrada", "hora_salida", "requiere_asistencia", "nombre")
    if anterior and any(
        getattr(turno, k) != getattr(datos, k) for k in campos_historicos
    ):
        usado = db.scalar(
            select(Horario.id_horario)
            .where(Horario.id_tipo_turno == turno.id_tipo_turno)
            .limit(1)
        )
        if usado is not None:
            raise HTTPException(
                409,
                "Este código tiene historial. Usa un código nuevo para cambiar la jornada.",
            )
    for k, v in datos.model_dump().items():
        setattr(turno, k, v)
    turno.horas_programadas = duracion // 60
    turno.cruza_medianoche = datos.hora_salida <= datos.hora_entrada
    db.add(turno)
    auditar(db, admin.id_usuario, "CATALOGO", "Horarios", datos.codigo)
    return guardar(db)


class RetiroHorario(Datos):
    inicio: datetime
    estado: Literal["BORRADOR", "PUBLICADO"]
    id_tipo_turno: int
    confirmar_en_curso: bool = False


def modificable(db, id, *, retiro: RetiroHorario | None = None):
    # El lector QR y los ajustes toman el mismo bloqueo de PostgreSQL. Primero se
    # obtiene el turno y luego se comprueban las marcas que pudieron llegar en la espera.
    h = db.scalar(select(Horario).where(Horario.id_horario == id).with_for_update())
    if not h or not h.activo:
        raise HTTPException(
            409, "El horario ya no está disponible. Actualiza el calendario."
        )
    if retiro and (
        retiro.inicio != h.fecha_hora_inicio
        or retiro.estado != h.estado
        or retiro.id_tipo_turno != h.id_tipo_turno
    ):
        raise HTTPException(
            409, "El horario cambió. Actualiza el calendario antes de eliminarlo."
        )
    if db.scalar(
        text("""SELECT EXISTS(SELECT 1 FROM doc_marcas WHERE id_horario=:id)
                    OR EXISTS(SELECT 1 FROM doc_ajustes WHERE id_horario=:id)"""),
        dict(id=id),
    ):
        raise HTTPException(
            409,
            "Esta jornada tiene marcas o ajustes. Revisa el registro en Asistencia.",
        )
    ahora = datetime.now(ECUADOR)
    if h.fecha_hora_inicio <= ahora:
        if retiro is None:
            raise HTTPException(
                409, "Solo se permite editar turnos futuros sin marcas."
            )
        if h.estado == "PUBLICADO":
            if h.fecha_hora_fin <= ahora:
                raise HTTPException(
                    409,
                    "La jornada publicada ya terminó. Revisa las novedades en Asistencia.",
                )
            if not retiro.confirmar_en_curso:
                raise HTTPException(
                    409,
                    "El turno ya empezó. Vuelve a abrirlo y confirma su eliminación.",
                )
    return h


# La baja quita el turno de todos los calendarios y conserva su versión en Auditoría.
# Las llamadas antiguas sin confirmación siguen limitadas a jornadas futuras.
@router.post("/horarios/{id}/cancelar")
def cancelar(
    id: int,
    retiro: RetiroHorario | None = None,
    db=Depends(get_db),
    admin=Depends(requerir_administrador),
):
    h = modificable(db, id, retiro=retiro)
    versionar(db, h, admin.id_usuario, "CANCELAR")
    h.activo = False
    descripcion = f"Horario {id} · {h.estado} · inicio {h.fecha_hora_inicio.astimezone(ECUADOR):%d/%m/%Y %H:%M}"
    auditar(db, admin.id_usuario, "CANCELAR", "Horarios", descripcion)
    return guardar(db)


# Mantiene al titular y vuelve a validar el horario con las mismas reglas que se usan al crear
# un turno.
@router.put("/horarios/{id}", response_model=HorarioRespuesta)
def editar(
    id: int,
    datos: HorarioCrear,
    db=Depends(get_db),
    admin=Depends(requerir_administrador),
):
    db.scalar(
        select(Pasante).where(Pasante.id_pasante == datos.id_pasante).with_for_update()
    )
    h = modificable(db, id)
    if datos.id_pasante != h.id_pasante:
        raise HTTPException(422, "El turno debe conservar al titular.")
    turno = db.get(TipoTurno, datos.id_tipo_turno)
    if not turno or not turno.hora_entrada:
        raise HTTPException(422, "Selecciona un turno con entrada configurada.")
    if datetime.combine(datos.fecha, turno.hora_entrada, ECUADOR) <= datetime.now(
        ECUADOR
    ):
        raise HTTPException(422, "La nueva jornada debe ser futura.")
    nuevo = registrar_horario(db, datos, admin.id_usuario, confirmar=False, edicion=h)
    auditar(db, admin.id_usuario, "SUSTITUIR", "Horarios", f"{id} a {nuevo.id_horario}")
    db.commit()
    return nuevo


@router.get("/horarios/{id}/versiones")
def versiones(id: int, db=Depends(get_db), admin=Depends(requerir_administrador)):
    return (
        db.execute(
            text("""SELECT v.id,v.fecha,v.accion,u.nombres||' '||u.apellidos AS autor,
            anterior->>'estado' AS estado,anterior->>'fecha_hora_inicio' AS inicio,
            anterior->>'fecha_hora_fin' AS fin,t.codigo,anterior->>'grupo' AS grupo,
            anterior->>'servicio' AS servicio FROM doc_versiones v JOIN usuarios u ON v.responsable=u.id_usuario
            JOIN tipos_turno t ON (anterior->>'id_tipo_turno')::bigint=t.id_tipo_turno
            WHERE id_horario=:id ORDER BY v.id DESC"""),
            dict(id=id),
        )
        .mappings()
        .all()
    )


@router.get("/auditoria")
def auditoria(
    pagina: int = 1, db=Depends(get_db), admin=Depends(requerir_administrador)
):
    if not 1 <= pagina <= 100000:
        raise HTTPException(422, "Número de página no válido. Vuelve al inicio.")
    return (
        db.execute(
            text("""SELECT a.id_auditoria,a.fecha_registro,a.accion,a.modulo,a.descripcion,
        u.nombres||' '||u.apellidos AS autor FROM auditoria a LEFT JOIN usuarios u USING(id_usuario)
        ORDER BY id_auditoria DESC OFFSET :n LIMIT 26"""),
            dict(n=(pagina - 1) * 25),
        )
        .mappings()
        .all()
    )
