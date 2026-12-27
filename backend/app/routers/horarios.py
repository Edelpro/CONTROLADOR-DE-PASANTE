
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario

from app.schemas.horario import (
    TipoTurnoRespuesta,
    HorarioCrear,
    HorarioRespuesta
)

from app.services.horario_service import (
    listar_tipos_turno,
    registrar_horario,
    listar_horarios
)


router = APIRouter(
    prefix="/horarios",
    tags=["Gestión de horarios"]
)


# Consultar catálogo de turnos
@router.get(
    "/tipos",
    response_model=list[TipoTurnoRespuesta]
)
def consultar_tipos(
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return listar_tipos_turno(db)


# Asignar un horario
@router.post(
    "",
    response_model=HorarioRespuesta,
    status_code=201
)
def crear_horario(
    datos: HorarioCrear,
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return registrar_horario(
        db,
        datos,
        administrador.id_usuario
    )


# Consultar planificación mensual
# La agenda administrativa recibe un año y un mes. El calendario del pasante se obtiene por la
# consulta de asistencia, que restringe los datos al titular.
@router.get(
    "",
    response_model=list[HorarioRespuesta]
)
def consultar_horarios(
    anio: int = Query(ge=2000, le=2100),
    mes: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return listar_horarios(
        db,
        anio,
        mes
    )
