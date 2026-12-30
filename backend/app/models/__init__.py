"""Tablas de la base de datos representadas como clases."""

from app.models.horario import Horario
from app.models.pasante import Pasante
from app.models.rol import Rol
from app.models.sesion import Sesion
from app.models.tipo_turno import TipoTurno
from app.models.usuario import Usuario

__all__ = ["Rol", "Usuario", "Sesion", "Pasante", "TipoTurno", "Horario"]
