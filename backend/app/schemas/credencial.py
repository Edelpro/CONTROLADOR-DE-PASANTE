"""Datos que recibe el control por código QR."""

from typing import Literal

from pydantic import BaseModel, Field


# La versión es la que se veía al abrir la ficha. Evita reemplazar un código recién emitido.
class AdministracionQR(BaseModel):
    operacion: Literal["EMITIR", "REEMPLAZAR", "DESACTIVAR"]
    version: int = Field(ge=0)


class Codigo(BaseModel):
    codigo: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


class Marca(Codigo):
    accion: Literal["ENTRADA", "SALIDA", "COMIDA", "RETORNO"]
    horario: int = Field(gt=0)
    identidad_confirmada: bool = Field(default=False, strict=True)
