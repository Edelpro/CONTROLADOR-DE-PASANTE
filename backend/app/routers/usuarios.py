"""Rutas de las cuentas. Solo para Docencia."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.schemas.usuario import (
    UsuarioEdicion,
    UsuarioListado,
    UsuarioRegistro,
    UsuarioRespuesta,
)
from app.services import usuario_service

router = APIRouter(prefix="/usuarios", tags=["Usuarios"])


@router.post("", response_model=UsuarioRespuesta, status_code=201)
def crear_usuario(
    datos: UsuarioRegistro,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return usuario_service.registrar_usuario(db, datos, admin.id_usuario)


@router.get("", response_model=list[UsuarioListado])
def consultar_usuarios(
    db: Session = Depends(get_db), admin: Usuario = Depends(requerir_administrador)
):
    return usuario_service.listar_usuarios(db)


# El listado solo indica si hay foto. La imagen se pide al mostrar la fila o la ficha.
@router.get("/{id_usuario}/foto")
def consultar_foto(
    id_usuario: int,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return {"fotografia": usuario_service.leer_foto(db, id_usuario)}


@router.put("/{id}")
def editar_usuario(
    id: int,
    datos: UsuarioEdicion,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return usuario_service.editar_usuario(db, id, datos, admin)
