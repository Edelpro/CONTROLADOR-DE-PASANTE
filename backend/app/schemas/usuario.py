"""Datos que reciben y devuelven las cuentas."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator

from app.core.validaciones import validar_cedula_ecuatoriana


# Datos generales del usuario
class UsuarioBase(BaseModel):
    cedula: str = Field(pattern=r"^[0-9]{10}$")

    nombres: str = Field(min_length=2, max_length=100)

    apellidos: str = Field(min_length=2, max_length=100)

    correo: EmailStr = Field(max_length=150)

    usuario: str = Field(min_length=4, max_length=50)

    id_rol: int = Field(gt=0)


# Datos necesarios para crear un usuario
class UsuarioCrear(UsuarioBase):
    password: str = Field(min_length=8, max_length=128)

    @field_validator("cedula")
    @classmethod
    def comprobar_cedula(cls, valor: str) -> str:
        return validar_cedula_ecuatoriana(valor)


# Datos que podemos devolver al consultar
class UsuarioRespuesta(UsuarioBase):
    id_usuario: int
    activo: bool

    model_config = ConfigDict(from_attributes=True)


# Datos para iniciar sesión
class UsuarioLogin(BaseModel):
    usuario: str = Field(min_length=1, max_length=50)

    password: str = Field(min_length=1, max_length=128)


# Registro de pasantes y guardias
class UsuarioRegistro(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cedula: str = Field(pattern=r"^[0-9]{10}$")

    nombres: str = Field(min_length=2, max_length=100)

    apellidos: str = Field(min_length=2, max_length=100)

    correo: EmailStr = Field(max_length=150)

    password: SecretStr = Field(min_length=8, max_length=128)

    fotografia: str | None = Field(None, max_length=2800000)
    rol: Literal["PASANTE", "GUARDIA"]

    # Validar la cédula antes de registrar al usuario
    @field_validator("cedula")
    @classmethod
    def comprobar_cedula(cls, valor: str) -> str:
        return validar_cedula_ecuatoriana(valor)


# Listado administrativo sin credenciales
class UsuarioListado(BaseModel):
    id_usuario: int
    cedula: str
    nombres: str
    apellidos: str
    correo: EmailStr
    rol: Literal["PASANTE", "GUARDIA"]
    tiene_foto: bool
    activo: bool


# Los formularios de edición rechazan campos desconocidos y quitan los espacios sobrantes.
class UsuarioEdicion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    nombres: str = Field(min_length=2, max_length=100)
    apellidos: str = Field(min_length=2, max_length=100)
    correo: EmailStr = Field(max_length=150)
    activo: bool
    rol: Literal["GUARDIA", "PASANTE"]
    fotografia: str | None = Field(None, max_length=2800000)
    password: SecretStr | None = Field(None, min_length=8, max_length=128)


class CambioClave(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    actual: SecretStr
    nueva: SecretStr = Field(min_length=8, max_length=128)
