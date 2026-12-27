from datetime import date, datetime
from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    model_validator
)


# Datos académicos del pasante
class PasanteBase(BaseModel):

    model_config = ConfigDict(str_strip_whitespace=True)

    universidad: str = Field(
        min_length=2,
        max_length=150
    )

    carrera: str = Field(
        min_length=2,
        max_length=100
    )

    servicio: str | None = Field(
        default=None,
        max_length=100
    )

    grupo: str | None = Field(default=None,max_length=30)

    tutor: str | None = Field(
        default=None,
        max_length=150
    )

    fecha_inicio: date

    fecha_fin: date

    estado_academico: Literal[
        "PENDIENTE",
        "ACTIVO",
        "FINALIZADO",
        "SUSPENDIDO"
    ] = "PENDIENTE"

    # Validación de las fechas
    @model_validator(mode="after")
    def validar_fechas(self):

        if self.fecha_fin < self.fecha_inicio:
            raise ValueError(
                "La fecha de finalización no puede "
                "ser anterior a la fecha de inicio"
            )

        return self


# Registrar ficha académica
class PasanteCrear(PasanteBase):

    model_config = ConfigDict(extra="forbid")

    id_usuario: int = Field(gt=0)


# Consultar ficha académica
class PasanteRespuesta(PasanteBase):

    model_config = ConfigDict(from_attributes=True)

    id_pasante: int
    id_usuario: int
    fecha_creacion: datetime


# Listado con información personal y académica
class PasanteListado(PasanteRespuesta):
    tiene_foto: bool

    cedula: str
    nombres: str
    apellidos: str
    correo: str