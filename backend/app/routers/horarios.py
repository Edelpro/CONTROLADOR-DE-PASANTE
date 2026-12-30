"""Rutas del calendario y del catálogo de tipos de turno. Solo para Docencia."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.schemas.horario import (
    HorarioCrear,
    HorarioRespuesta,
    RetiroHorario,
    TipoTurnoEdicion,
    TipoTurnoRespuesta,
)
from app.services import catalogo_service, horario_service

router = APIRouter(tags=["Horarios"])


@router.get("/horarios/tipos", response_model=list[TipoTurnoRespuesta])
def consultar_tipos(
    db: Session = Depends(get_db), admin: Usuario = Depends(requerir_administrador)
):
    return catalogo_service.listar_tipos_turno(db)


@router.get("/catalogo", response_model=list[TipoTurnoRespuesta])
def consultar_catalogo(
    db: Session = Depends(get_db), admin: Usuario = Depends(requerir_administrador)
):
    return catalogo_service.listar_catalogo(db)


@router.post("/catalogo")
def guardar_tipo(
    datos: TipoTurnoEdicion,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return catalogo_service.guardar_tipo_turno(db, datos, admin)


# La agenda administrativa se pide por mes. El pasante consulta su calendario en /asistencia, que
# solo devuelve sus propios turnos.
@router.get("/horarios", response_model=list[HorarioRespuesta])
def consultar_horarios(
    anio: int = Query(ge=2000, le=2100),
    mes: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return horario_service.listar_horarios(db, anio, mes)


@router.post("/horarios", response_model=HorarioRespuesta, status_code=201)
def crear_horario(
    datos: HorarioCrear,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return horario_service.registrar_horario(db, datos, admin.id_usuario)


@router.put("/horarios/{id}", response_model=HorarioRespuesta)
def editar_horario(
    id: int,
    datos: HorarioCrear,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return horario_service.editar_horario(db, id, datos, admin)


@router.post("/horarios/{id}/cancelar")
def cancelar_horario(
    id: int,
    retiro: RetiroHorario | None = None,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return horario_service.cancelar_horario(db, id, retiro, admin)


@router.get("/horarios/{id}/versiones")
def consultar_versiones(
    id: int,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return horario_service.listar_versiones(db, id)
