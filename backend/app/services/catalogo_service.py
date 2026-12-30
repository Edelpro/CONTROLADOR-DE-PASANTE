"""Catálogo de tipos de turno: código, horas y color."""

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.horario import Horario
from app.models.tipo_turno import TipoTurno
from app.schemas.horario import TipoTurnoEdicion
from app.services.auditoria_service import auditar, guardar


# Tipos que se pueden asignar.
def listar_tipos_turno(db: Session):

    consulta = (
        select(TipoTurno)
        .where(TipoTurno.activo.is_(True))
        .order_by(TipoTurno.id_tipo_turno)
    )

    return db.scalars(consulta).all()


# Incluye los inactivos, para que Docencia pueda volver a activarlos.
def listar_catalogo(db: Session):
    return db.scalars(select(TipoTurno).order_by(TipoTurno.codigo)).all()


# Crea el tipo de turno o actualiza el que tiene el mismo código.
def guardar_tipo_turno(db: Session, datos: TipoTurnoEdicion, admin):
    anterior = db.scalar(
        select(TipoTurno).where(TipoTurno.codigo == datos.codigo).with_for_update()
    )
    turno = anterior or TipoTurno()

    def minutos(t):
        return t.hour * 60 + t.minute

    duracion = (minutos(datos.hora_salida) - minutos(datos.hora_entrada)) % 1440 or 1440
    if (
        datos.hora_entrada.tzinfo
        or datos.hora_salida.tzinfo
        or duracion % 60
        or datos.hora_entrada.second
        or datos.hora_salida.second
    ):
        raise HTTPException(
            422, "Usa horas y minutos con una duración de horas enteras."
        )
    # Solo los cambios que alteran jornadas históricas necesitan consultar horarios.
    campos_historicos = ("hora_entrada", "hora_salida", "requiere_asistencia", "nombre")
    if anterior and any(
        getattr(turno, k) != getattr(datos, k) for k in campos_historicos
    ):
        usado = db.scalar(
            select(Horario.id_horario)
            .where(Horario.id_tipo_turno == turno.id_tipo_turno)
            .limit(1)
        )
        if usado is not None:
            raise HTTPException(
                409,
                "Este código tiene historial. Usa un código nuevo para cambiar la jornada.",
            )
    for k, v in datos.model_dump().items():
        setattr(turno, k, v)
    turno.horas_programadas = duracion // 60
    turno.cruza_medianoche = datos.hora_salida <= datos.hora_entrada
    db.add(turno)
    auditar(db, admin.id_usuario, "CATALOGO", "Horarios", datos.codigo)
    return guardar(db)
