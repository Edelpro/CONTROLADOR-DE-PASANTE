from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.models.rol import Rol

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


# El directorio solo anuncia la disponibilidad. La imagen se consulta al mostrar
# la ficha o una fila visible, con los mismos permisos que la lista de usuarios.
@router.get("/{id_usuario}/foto")
def consultar_foto(
    id_usuario: int,
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(requerir_administrador),
):
    fila = db.execute(
        select(Usuario.fotografia)
        .join(Rol, Usuario.id_rol == Rol.id_rol)
        .where(Usuario.id_usuario == id_usuario, Rol.nombre.in_(["PASANTE", "GUARDIA"]))
    ).first()
    if fila is None:
        raise HTTPException(404, "La cuenta no está en el directorio.")
    foto = fila.fotografia or ""
    return {"fotografia": foto if foto.startswith(("data:image/jpeg;base64,", "data:image/png;base64,")) else None}
