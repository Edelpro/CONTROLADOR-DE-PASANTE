"""Firma local de tokens sin datos de identificación personal."""

from datetime import datetime
from pathlib import Path
import secrets
import jwt
from fastapi import HTTPException

RUTA = Path(__file__).resolve().parents[2] / ".firma.local"
EMISOR = "docencia-interna"


# Los procesos de la misma instalación reutilizan la clave local para que reiniciar el servidor
# conserve las sesiones vigentes.
def clave():
    try:
        import os

        with os.fdopen(
            os.open(
                RUTA,
                os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0),
                0o600,
            ),
            "wb",
        ) as f:
            f.write(secrets.token_bytes(48))
    except FileExistsError:
        pass
    valor = RUTA.read_bytes()
    if len(valor) != 48:
        raise RuntimeError("Revisa el almacén de firma local.")
    return valor


def firmar(id_usuario: int, expiracion: datetime):
    return jwt.encode(
        dict(
            sub=str(id_usuario),
            iss=EMISOR,
            aud="docencia-api",
            jti=secrets.token_urlsafe(32),
            iat=int(datetime.now().timestamp()),
            exp=expiracion,
        ),
        clave(),
        algorithm="HS256",
    )


def verificar(token: str):
    # Las sesiones opacas existentes se contrastan con su huella hasta su caducidad.
    if "." not in token:
        return None
    try:
        datos = jwt.decode(
            token,
            clave(),
            algorithms=["HS256"],
            audience="docencia-api",
            issuer=EMISOR,
            options={"require": ["sub", "iss", "aud", "jti", "exp", "iat"]},
        )
        return int(datos["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise HTTPException(401, "Sesión inválida o vencida. Inicia sesión otra vez.")
