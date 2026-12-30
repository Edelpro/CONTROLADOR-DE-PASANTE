"""Credencial QR permanente de cada pasante.

En la base se guardan la huella del código, para reconocerlo al escanear, y el código cifrado, para
poder mostrarlo otra vez. El código nunca se guarda legible.
"""

from hashlib import sha256
from secrets import token_urlsafe

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from sqlalchemy import text

from app.core import jwt_local
from app.core.claves import leer_o_crear
from app.core.errores import exigir
from app.schemas.credencial import AdministracionQR
from app.services.auditoria_service import auditar
from app.services.foto import foto_visible


def huella(codigo):
    return sha256(codigo.encode()).hexdigest()


# La clave se guarda junto a la firma de sesiones. Sin ella no se pueden mostrar los códigos emitidos.
def cifrador():
    return Fernet(
        leer_o_crear(jwt_local.RUTA.with_name(".qr.local"), Fernet.generate_key)
    )


def leer_credencial(q):
    if not q or q.cifrado is None or not q.vigente:
        return None
    try:
        return cifrador().decrypt(bytes(q.cifrado)).decode("ascii")
    except InvalidToken as exc:
        raise HTTPException(
            503, "No se puede abrir la credencial. Consulta a Docencia."
        ) from exc


def buscar_qr(db, pasante, bloquear=False):
    sql = """SELECT cifrado,version_qr,vence>clock_timestamp() vigente
        FROM doc_qr WHERE id_pasante=:id"""
    if bloquear:
        sql += " FOR UPDATE"
    return db.execute(text(sql), dict(id=pasante)).first()


# Indica si la persona puede tener credencial: cuenta, rol y ficha activos, con el internado vigente.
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


# Deja sin efecto el código actual. Subir la versión avisa a quien tenga la ficha abierta.
def revocar(db, pasante):
    db.execute(
        text("""UPDATE doc_qr SET cifrado=NULL,vence=clock_timestamp(),
                       version_qr=version_qr+1 WHERE id_pasante=:id"""),
        dict(id=pasante),
    )


def estado_qr(db, id):
    p = perfil_qr(db, id)
    q = buscar_qr(db, id)
    return dict(
        version=q.version_qr if q else 0,
        habilitado=p.habilitado,
        codigo=leer_credencial(q) if p.habilitado else None,
    )


# Compara la versión que abrió Docencia con la guardada para impedir que una ficha antigua
# reemplace un QR recién emitido.
def administrar(db, id: int, datos: AdministracionQR, admin):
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
        revocar(db, id)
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


# Recupera el QR del titular habilitado y busca el primer turno publicado que siga en curso o
# comience en las próximas 24 horas.
def credencial_personal(db, u):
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
    return dict(
        codigo=codigo,
        nombre=u.nombres + " " + u.apellidos,
        foto=foto_visible(u.fotografia),
        **(dict(h) if h else {}),
    )
