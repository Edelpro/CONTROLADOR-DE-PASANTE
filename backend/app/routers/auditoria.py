"""Ruta del registro de cambios. Solo para Docencia."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.services.auditoria_service import listar_auditoria

router = APIRouter(tags=["Auditoría"])


@router.get("/auditoria")
def auditoria(
    pagina: int = 1,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return listar_auditoria(db, pagina)
