"""Apertura, cierre e invalidación de sesiones."""

from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import jwt_local
from app.core.tokens import calcular_expiracion, generar_hash_token
from app.models.sesion import Sesion


# Entrega el token al cliente y guarda su huella y vencimiento para poder revocar la sesión
# desde PostgreSQL.
def crear_sesion(
    db: Session,
    id_usuario: int,
    direccion_ip: str | None = None,
    dispositivo: str | None = None,
):

    # Generar token de acceso
    expiracion = calcular_expiracion()
    token = jwt_local.firmar(id_usuario, expiracion)

    # Generar la huella del token
    token_hash = generar_hash_token(token)

    # Crear la sesión
    nueva_sesion = Sesion(
        id_usuario=id_usuario,
        token_hash=token_hash,
        direccion_ip=direccion_ip,
        dispositivo=dispositivo,
        fecha_expiracion=expiracion,
        activa=True,
    )

    # Guardar en PostgreSQL
    db.add(nueva_sesion)
    db.commit()

    # Devolver el token al usuario
    return {
        "access_token": token,
        "token_type": "bearer",
        "fecha_expiracion": expiracion,
    }


# Cerrar la sesión actual
# Desactiva la sesión del token recibido y devuelve si se encontró una sesión que cerrar.
def cerrar_sesion(db: Session, token: str):

    token_hash = generar_hash_token(token)

    consulta = select(Sesion).where(
        Sesion.token_hash == token_hash, Sesion.activa.is_(True)
    )

    sesion = db.scalar(consulta)

    if sesion is None:
        return False

    # Desactivar la sesión
    sesion.activa = False

    # Registrar la fecha de cierre
    sesion.fecha_cierre = datetime.now(UTC)

    db.commit()

    return True


# Revoca las sesiones de la cuenta para que el siguiente acceso utilice sus permisos actuales.
def invalidar(db: Session, id_usuario: int):
    db.execute(
        update(Sesion)
        .where(Sesion.id_usuario == id_usuario, Sesion.activa.is_(True))
        .values(activa=False, fecha_cierre=datetime.now(UTC))
    )
