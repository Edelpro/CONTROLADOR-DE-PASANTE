import hashlib

from datetime import datetime, timedelta, timezone


# Duración de la sesión en minutos
TIEMPO_EXPIRACION = 60





# Generar la huella del token
def generar_hash_token(token: str) -> str:

    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


# Calcular la fecha de expiración
# Calcula el vencimiento que comparten la credencial de acceso y su sesión registrada en la
# base.
def calcular_expiracion() -> datetime:

    return datetime.now(timezone.utc) + timedelta(
        minutes=TIEMPO_EXPIRACION
    )