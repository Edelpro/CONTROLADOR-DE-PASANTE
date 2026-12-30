"""Datos que reciben y devuelven los horarios y los tipos de turno."""

from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


# Información del catálogo de turnos
class TipoTurnoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_tipo_turno: int
    codigo: str
    nombre: str
    hora_entrada: time | None
    hora_salida: time | None
    horas_programadas: int
    cruza_medianoche: bool
    requiere_asistencia: bool
    color: str
    activo: bool


# Datos para asignar un horario
class HorarioCrear(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id_pasante: int = Field(gt=0)
    id_tipo_turno: int = Field(gt=0)

    fecha: date

    servicio: str | None = Field(default=None, max_length=100)

    grupo: str | None = Field(default=None, max_length=30)

    hora_inicio_alimentacion: time | None = None
    hora_fin_alimentacion: time | None = None

    observaciones: str | None = Field(default=None, max_length=500)

    # Una pausa requiere inicio y fin distintos. El servicio determina a qué día pertenecen
    # cuando el turno cruza medianoche.
    @model_validator(mode="after")
    def validar_alimentacion(self):

        inicio = self.hora_inicio_alimentacion
        fin = self.hora_fin_alimentacion

        if (inicio is None) != (fin is None):
            raise ValueError("Completa las dos horas de alimentación.")

        if inicio is not None and inicio == fin:
            raise ValueError("Las horas de alimentación deben ser diferentes.")

        return self


# Información que devuelve el servidor
class HorarioRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_horario: int
    id_pasante: int
    id_tipo_turno: int

    fecha_hora_inicio: datetime
    fecha_hora_fin: datetime

    inicio_alimentacion: datetime | None
    fin_alimentacion: datetime | None

    servicio: str | None
    grupo: str | None
    observaciones: str | None

    origen: str
    estado: str
    activo: bool

    creado_por: int
    fecha_creacion: datetime

    tipo_turno: TipoTurnoRespuesta


# Alta o edición de un tipo de turno del catálogo.
class TipoTurnoEdicion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    codigo: str = Field(pattern="^[A-Z0-9]{1,10}$")
    nombre: str = Field(min_length=3, max_length=80)
    hora_entrada: time
    hora_salida: time
    color: str = Field(pattern="^#[a-fA-F0-9]{6}$")
    requiere_asistencia: bool
    activo: bool = True


# Datos del turno que se veía al pedir su eliminación, para detectar si cambió mientras tanto.
class RetiroHorario(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    inicio: datetime
    estado: Literal["BORRADOR", "PUBLICADO"]
    id_tipo_turno: int
    confirmar_en_curso: bool = False


# Turnos leídos de un archivo. Sin confirmar solo se validan.
class Lote(BaseModel):
    turnos: list[HorarioCrear] = Field(min_length=1, max_length=3000)
    confirmar: bool = False


# Borradores que se harán visibles para los pasantes.
class Publicacion(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=3000)
