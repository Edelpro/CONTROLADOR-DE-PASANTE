from fastapi.security import HTTPAuthorizationCredentials
from app.core.dependencies import security
from app.services.sesion_service import cerrar_sesion
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response
)

from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.usuario import UsuarioLogin
from app.services.auth_service import autenticar_usuario
from app.services.sesion_service import crear_sesion


router = APIRouter(
    tags=["Autenticación"]
)


# Primero verifica las credenciales y el estado de la cuenta. Solo al superar esos controles se
# crea la sesión que usará la interfaz.
@router.post("/login")
def login(
    datos: UsuarioLogin,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):

    # Verificar usuario y contraseña
    usuario = autenticar_usuario(
        db,
        datos.usuario,
        datos.password
    )

    # Rechazar acceso incorrecto
    if usuario is None:
        raise HTTPException(
            status_code=401,
            detail="Usuario o contraseña incorrectos"
        )

    # Obtener dirección IP
    direccion_ip = (
        request.client.host
        if request.client and request.client.host not in ("testclient","testserver")
        else None
    )

    # Obtener información del cliente
    dispositivo = request.headers.get(
        "user-agent",
        "Desconocido"
    )[:250]

    # Crear sesión
    sesion = crear_sesion(
        db=db,
        id_usuario=usuario.id_usuario,
        direccion_ip=direccion_ip,
        dispositivo=dispositivo
    )

    # Evitar almacenamiento en caché
    response.headers["Cache-Control"] = "no-store"

    # Respuesta de autenticación
    return {
        "mensaje": "Inicio de sesión exitoso",
        "id_usuario": usuario.id_usuario,
        "nombres": usuario.nombres,
        "apellidos": usuario.apellidos,
        "usuario": usuario.usuario,
        "rol": usuario.rol.nombre,
        "access_token": sesion["access_token"],
        "token_type": sesion["token_type"],
        "fecha_expiracion": sesion["fecha_expiracion"]
    }


# Cerrar únicamente la sesión del token recibido
@router.post("/logout")
def logout(
    credenciales: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db)
):
    if not credenciales or not cerrar_sesion(db, credenciales.credentials):
        raise HTTPException(
            status_code=401,
            detail="Sesión inválida o cerrada",
            headers={"WWW-Authenticate": "Bearer"}
        )

    return {"mensaje": "Sesión cerrada correctamente"}
