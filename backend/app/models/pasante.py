from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    String,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    func
)

from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.usuario import Usuario


# Ficha académica de la cuenta. Su vigencia limita los días que pueden ocupar los horarios,
# incluidas las guardias nocturnas.
class Pasante(Base):

    __tablename__ = "pasantes"

    id_pasante: Mapped[int] = mapped_column(
        BigInteger,
        Identity(),
        primary_key=True
    )

    id_usuario: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("usuarios.id_usuario"),
        unique=True,
        nullable=False
    )

    universidad: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    carrera: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    servicio: Mapped[str | None] = mapped_column(
        String(100)
    )

    grupo: Mapped[str | None] = mapped_column(String(30))

    tutor: Mapped[str | None] = mapped_column(
        String(150)
    )

    fecha_inicio: Mapped[date] = mapped_column(
        Date,
        nullable=False
    )

    fecha_fin: Mapped[date] = mapped_column(
        Date,
        nullable=False
    )

    estado_academico: Mapped[str] = mapped_column(
        String(20),
        server_default="PENDIENTE",
        nullable=False
    )

    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    usuario: Mapped[Usuario] = relationship(
        "Usuario"
    )