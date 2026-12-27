from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario

from app.schemas.usuario import (
    UsuarioRegistro,
    UsuarioRespuesta, UsuarioListado
)

from app.services.usuario_service import registrar_usuario, listar_usuarios


router = APIRouter(
    prefix="/usuarios",
    tags=["Gestión de usuarios"]
)


# Registrar usuarios
# La sesión determina quién realiza el alta. El identificador del administrador se envía al
# servicio para registrar la autoría.
@router.post(
    "",
    response_model=UsuarioRespuesta,
    status_code=201
)
def crear_usuario(
    datos: UsuarioRegistro,
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return registrar_usuario(db, datos, administrador.id_usuario)

# Solo el administrador puede consultar el directorio de personal.
@router.get("", response_model=list[UsuarioListado])
def consultar_usuarios(
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(requerir_administrador)
):
    return listar_usuarios(db)
