"""Datos que recibe la asistencia: ajustes de un turno y reglas generales."""

from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


# La versión representa el último ajuste que vio Docencia. El servidor la compara antes de
# aceptar una corrección posterior.
class Ajuste(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    tipo: Literal["AUSENCIA", "ATRASO", "CORRECCION"]
    motivo: str = Field(min_length=5, max_length=500)
    evidencia: str | None = Field(None, max_length=2000000)
    version: int = Field(ge=0)
    marcas: dict[
        Literal["ENTRADA", "COMIDA", "RETORNO", "SALIDA"], AwareDatetime | None
    ] = {}


class Reglas(BaseModel):
    tolerancia_retorno: int = Field(0, ge=0, le=120)
    limite_entrada: int = Field(1440, ge=1, le=1440)
    model_config = ConfigDict(extra="forbid")
    tolerancia: int = Field(ge=0, le=120)
    anticipacion: int = Field(ge=0, le=180)
    margen_salida: int = Field(ge=0, le=360)
    margen_comida: int = Field(ge=0, le=120)
    vigencia: int = Field(ge=15, le=180)
    salida_antes: int = Field(ge=0, le=1440)
