from datetime import datetime, timezone

from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from fastapi.security import HTTPAuthorizationCredentials

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.tokens import generar_hash_token
from app.models.sesion import Sesion
from app.models.usuario import Usuario


# Obtener el token enviado por el usuario
security = HTTPBearer(auto_error=False)


# Verifica la sesión almacenada y el estado actual de la cuenta y del rol en cada solicitud
# protegida. Así se aplican las bajas aunque el navegador siga abierto.
def obtener_usuario_actual(
    credenciales: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db)
) -> Usuario:

    # Verificar que exista un token
    if credenciales is None:
        raise HTTPException(
            status_code=401,
            detail="Debe iniciar sesión",
            headers={"WWW-Authenticate": "Bearer"}
        )

    # Obtener la huella del token
    from app.core.jwt_local import verificar
    titular=verificar(credenciales.credentials)
    token_hash = generar_hash_token(
        credenciales.credentials
    )

    # Buscar sesión activa y vigente
    consulta = select(Sesion).where(
        Sesion.token_hash == token_hash,
        Sesion.activa.is_(True),
        Sesion.fecha_cierre.is_(None),
        Sesion.fecha_expiracion > datetime.now(timezone.utc)
    )

    sesion = db.scalar(consulta)

    # Verificar existencia de la sesión
    if sesion is None or (titular is not None and sesion.id_usuario!=titular):
        raise HTTPException(
            status_code=401,
            detail="Sesión inválida o expirada",
            headers={"WWW-Authenticate": "Bearer"}
        )

    # Obtener usuario relacionado
    usuario = sesion.usuario

    # Verificar cuenta activa
    if not usuario.activo:
        raise HTTPException(
            status_code=403,
            detail="Cuenta desactivada"
        )

    # Verificar rol activo
    if not usuario.rol.activo:
        raise HTTPException(
            status_code=403,
            detail="Rol desactivado"
        )

    return usuario


# Permitir únicamente administradores
# Protege las operaciones de Docencia incluso si se llama al endpoint directamente desde fuera
# del menú.
def requerir_administrador(
    usuario: Usuario = Depends(obtener_usuario_actual)
) -> Usuario:

    if usuario.rol.nombre != "ADMINISTRADOR":
        raise HTTPException(
            status_code=403,
            detail="No tiene permisos de administrador"
        )

    return usuario