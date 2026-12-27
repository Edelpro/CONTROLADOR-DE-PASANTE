from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
    func
)

from sqlalchemy.dialects.postgresql import INET

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship
)

from app.core.database import Base
from app.models.usuario import Usuario


# Conserva la vigencia del acceso por dispositivo. Cerrar una sesión permite mantener las demás
# abiertas cuando corresponda.
class Sesion(Base):

    __tablename__ = "sesiones"

    id_sesion: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True
    )

    id_usuario: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id_usuario"),
        nullable=False
    )

    token_hash: Mapped[str] = mapped_column(
        Text,
        unique=True,
        nullable=False
    )

    direccion_ip = mapped_column(
        INET,
        nullable=True
    )

    dispositivo: Mapped[str | None] = mapped_column(
        Text
    )

    fecha_inicio: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    fecha_expiracion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    fecha_cierre: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    activa: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    usuario: Mapped[Usuario] = relationship(
        back_populates="sesiones"
    )