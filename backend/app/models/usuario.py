from datetime import datetime

from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    Integer,
    ForeignKey,
    Text,
    func
)

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship
)

from app.core.database import Base
from app.models.rol import Rol
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models.sesion import Sesion


# Cada cuenta tiene un rol. Solo las cuentas de pasante se vinculan a una ficha académica.
class Usuario(Base):

    __tablename__ = "usuarios"

    # Identificador único del usuario
    id_usuario: Mapped[int] = mapped_column(
        primary_key=True
    )

    # Relación con la tabla roles
    id_rol: Mapped[int] = mapped_column(
        ForeignKey("roles.id_rol"),
        nullable=False
    )

    # Información personal
    cedula: Mapped[str] = mapped_column(
        String(10),
        unique=True,
        nullable=False
    )

    nombres: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    apellidos: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    correo: Mapped[str] = mapped_column(
        String(150),
        unique=True,
        nullable=False
    )

    fotografia: Mapped[str | None] = mapped_column(
        Text
    )

    # Credenciales de acceso
    usuario: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    # Estado de la cuenta
    activo: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    intentos_fallidos: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    bloqueado_hasta: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    ultimo_acceso: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    # Fechas de control
    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    fecha_actualizacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

    # Relación entre objetos de Python
    rol: Mapped[Rol] = relationship(
        back_populates="usuarios"
    )

        # Relación con las sesiones del usuario
    sesiones: Mapped[list["Sesion"]] = relationship(
        "Sesion",
        back_populates="usuario"
    )