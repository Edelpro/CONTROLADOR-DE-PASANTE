"""Rutas para cargar turnos desde un archivo y publicarlos. Solo para Docencia."""

from fastapi import APIRouter, Depends, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.schemas.horario import Lote, Publicacion
from app.services import documentos, planificacion_service

router = APIRouter(prefix="/planificacion", tags=["Importación y publicación"])


@router.post("/extraer")
def extraer(archivo: UploadFile, admin: Usuario = Depends(requerir_administrador)):
    return documentos.extraer(archivo)


@router.post("/importar")
def importar(
    datos: Lote,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return planificacion_service.importar_lote(db, datos, admin)


@router.post("/publicar")
def publicar(
    datos: Publicacion,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return planificacion_service.publicar_borradores(db, datos, admin)
