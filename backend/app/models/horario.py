
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    String,
    DateTime,
    Boolean,
    ForeignKey,
    Identity,
    CheckConstraint,
    UniqueConstraint,
    func
)

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship
)

from app.core.database import Base
from app.models.pasante import Pasante
from app.models.tipo_turno import TipoTurno


# Asignación de un turno a un pasante en fechas concretas. Las marcas y los ajustes se vinculan
# a esta jornada por su identificador.
class Horario(Base):

    __tablename__ = "horarios"

    __table_args__ = (
        CheckConstraint(
            "fecha_hora_fin > fecha_hora_inicio",
            name="ck_horario_fechas"
        ),
        UniqueConstraint("id_pasante","fecha_hora_inicio",name="uq_pasante_inicio_horario"),
    )

    id_horario: Mapped[int] = mapped_column(
        BigInteger,
        Identity(),
        primary_key=True
    )

    id_pasante: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("pasantes.id_pasante"),
        nullable=False,
        index=True
    )

    id_tipo_turno: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("tipos_turno.id_tipo_turno"),
        nullable=False
    )

    fecha_hora_inicio: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True
    )

    fecha_hora_fin: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    inicio_alimentacion: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    fin_alimentacion: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    servicio: Mapped[str | None] = mapped_column(
        String(100)
    )

    grupo: Mapped[str | None] = mapped_column(
        String(30)
    )

    observaciones: Mapped[str | None] = mapped_column(
        String(500)
    )

    origen: Mapped[str] = mapped_column(
        String(20),
        default="MANUAL",
        nullable=False
    )

    estado: Mapped[str] = mapped_column(
        String(20),
        default="BORRADOR",
        nullable=False
    )

    activo: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    creado_por: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("usuarios.id_usuario"),
        nullable=False
    )

    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    pasante: Mapped[Pasante] = relationship(
        "Pasante"
    )

    tipo_turno: Mapped[TipoTurno] = relationship(
        "TipoTurno"
    )
