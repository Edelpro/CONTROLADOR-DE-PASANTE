"""Rutas de las fichas académicas. Solo para Docencia."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.schemas.pasante import (
    PasanteBase,
    PasanteCrear,
    PasanteListado,
    PasanteRespuesta,
)
from app.services import pasante_service

router = APIRouter(prefix="/pasantes", tags=["Pasantes"])


@router.post("", response_model=PasanteRespuesta, status_code=201)
def crear_pasante(
    datos: PasanteCrear,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return pasante_service.registrar_pasante(db, datos, admin.id_usuario)


@router.get("", response_model=list[PasanteListado])
def consultar_pasantes(
    db: Session = Depends(get_db), admin: Usuario = Depends(requerir_administrador)
):
    return pasante_service.listar_pasantes(db)


@router.put("/{id}")
def editar_pasante(
    id: int,
    datos: PasanteBase,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return pasante_service.editar_pasante(db, id, datos, admin)
