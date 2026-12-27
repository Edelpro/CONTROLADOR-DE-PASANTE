from sqlalchemy.orm import Session

from app.models.sesion import Sesion

from app.core.tokens import (

    generar_hash_token,
    calcular_expiracion
)
from datetime import datetime, timezone
from sqlalchemy import select



# Entrega el token al cliente y guarda su huella y vencimiento para poder revocar la sesión
# desde PostgreSQL.
def crear_sesion(
    db: Session,
    id_usuario: int,
    direccion_ip: str | None = None,
    dispositivo: str | None = None
):

    # Generar token de acceso
    from app.core.jwt_local import firmar
    expiracion=calcular_expiracion()
    token = firmar(id_usuario,expiracion)

    # Generar la huella del token
    token_hash = generar_hash_token(token)



    # Crear la sesión
    nueva_sesion = Sesion(
        id_usuario=id_usuario,
        token_hash=token_hash,
        direccion_ip=direccion_ip,
        dispositivo=dispositivo,
        fecha_expiracion=expiracion,
        activa=True
    )

    # Guardar en PostgreSQL
    db.add(nueva_sesion)
    db.commit()

    # Devolver el token al usuario
    return {
        "access_token": token,
        "token_type": "bearer",
        "fecha_expiracion": expiracion
    }

# Cerrar la sesión actual
# Desactiva la sesión del token recibido y devuelve si se encontró una sesión que cerrar.
def cerrar_sesion(db: Session, token: str):

    token_hash = generar_hash_token(token)

    consulta = select(Sesion).where(
        Sesion.token_hash == token_hash,
        Sesion.activa.is_(True)
    )

    sesion = db.scalar(consulta)

    if sesion is None:
        return False

    # Desactivar la sesión
    sesion.activa = False

    # Registrar la fecha de cierre
    sesion.fecha_cierre = datetime.now(timezone.utc)

    db.commit()

    return True
