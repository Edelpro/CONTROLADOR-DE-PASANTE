
from datetime import time

from sqlalchemy import (
    BigInteger,
    String,
    Time,
    Boolean,
    Identity,
    CheckConstraint
)

from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


# Plantilla del catálogo con horas de entrada y salida. La asignación combina estas horas con la
# fecha solicitada para construir la jornada.
class TipoTurno(Base):

    __tablename__ = "tipos_turno"

    __table_args__ = (
        CheckConstraint(
            "horas_programadas >= 0 AND horas_programadas <= 24",
            name="ck_tipo_turno_horas"
        ),
    )

    id_tipo_turno: Mapped[int] = mapped_column(
        BigInteger,
        Identity(),
        primary_key=True
    )

    codigo: Mapped[str] = mapped_column(
        String(10),
        unique=True,
        nullable=False
    )

    nombre: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    hora_entrada: Mapped[time | None] = mapped_column(
        Time
    )

    hora_salida: Mapped[time | None] = mapped_column(
        Time
    )

    horas_programadas: Mapped[int] = mapped_column(
        nullable=False,
        default=0
    )

    cruza_medianoche: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )

    requiere_asistencia: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    color: Mapped[str] = mapped_column(
        String(7),
        default="#35544F",
        nullable=False
    )

    activo: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )
