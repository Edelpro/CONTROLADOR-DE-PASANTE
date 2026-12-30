"""Duración de la sesión y huella con la que se reconoce su token."""

import hashlib
from datetime import UTC, datetime, timedelta

# Duración de la sesión en minutos
TIEMPO_EXPIRACION = 60


# Generar la huella del token
def generar_hash_token(token: str) -> str:

    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# Calcular la fecha de expiración
# Calcula el vencimiento que comparten la credencial de acceso y su sesión registrada en la
# base.
def calcular_expiracion() -> datetime:

    return datetime.now(UTC) + timedelta(minutes=TIEMPO_EXPIRACION)
