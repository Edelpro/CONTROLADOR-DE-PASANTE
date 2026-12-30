"""Comprobación de la contraseña y bloqueo temporal después de varios intentos fallidos."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.seguridad import verificar_password
from app.core.validaciones import validar_cedula_ecuatoriana
from app.models.rol import Rol
from app.models.usuario import Usuario

# Configuración de seguridad
MAX_INTENTOS = 5
MINUTOS_BLOQUEO = 15


# Identifica la cuenta por cédula o por alias administrativo. El bloqueo de la fila evita perder
# intentos fallidos si llegan dos solicitudes simultáneas.
def autenticar_usuario(db: Session, usuario: str, password: str) -> Usuario | None:

    identificador = usuario.strip().lower()

    es_cedula = (
        identificador.isascii() and identificador.isdigit() and len(identificador) == 10
    )

    if es_cedula:
        try:
            validar_cedula_ecuatoriana(identificador)
        except ValueError:
            # Las cuentas institucionales antiguas solo se admiten con rol de administración.
            consulta = (
                select(Usuario)
                .join(Rol)
                .where(Usuario.cedula == identificador, Rol.nombre == "ADMINISTRADOR")
            )
        else:
            consulta = select(Usuario).where(Usuario.cedula == identificador)
    else:
        consulta = select(Usuario).where(Usuario.usuario == identificador)

    # Evitar conflictos entre intentos simultáneos
    usuario_db = db.scalar(consulta.with_for_update())

    if usuario_db is None or not usuario_db.activo or not usuario_db.rol.activo:
        return None
    if not es_cedula and usuario_db.rol.nombre != "ADMINISTRADOR":
        return None

    ahora = datetime.now(UTC)

    if usuario_db.bloqueado_hasta:
        if usuario_db.bloqueado_hasta > ahora:
            return None

        # Al vencer el bloqueo, el siguiente intento inicia un nuevo conteo.
        usuario_db.intentos_fallidos = 0
        usuario_db.bloqueado_hasta = None

    if not verificar_password(password, usuario_db.password_hash):
        usuario_db.intentos_fallidos += 1

        if usuario_db.intentos_fallidos >= MAX_INTENTOS:
            usuario_db.bloqueado_hasta = ahora + timedelta(minutes=MINUTOS_BLOQUEO)

        db.commit()
        return None

    usuario_db.intentos_fallidos = 0
    usuario_db.bloqueado_hasta = None
    usuario_db.ultimo_acceso = ahora

    db.commit()
    db.refresh(usuario_db)

    return usuario_db
