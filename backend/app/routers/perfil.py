"""Rutas de la cuenta propia, para cualquier rol."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual
from app.models.usuario import Usuario
from app.schemas.usuario import CambioClave
from app.services.usuario_service import cambiar_clave

router = APIRouter(prefix="/me", tags=["Mi perfil"])


@router.get("")
def mi_perfil(usuario: Usuario = Depends(obtener_usuario_actual)):
    return {
        "id_usuario": usuario.id_usuario,
        "nombres": usuario.nombres,
        "apellidos": usuario.apellidos,
        "correo": usuario.correo,
        "usuario": usuario.usuario,
        "rol": usuario.rol.nombre,
        "activo": usuario.activo,
        "ultimo_acceso": usuario.ultimo_acceso,
    }


@router.put("/password")
def clave(
    datos: CambioClave,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    return cambiar_clave(db, usuario, datos)
