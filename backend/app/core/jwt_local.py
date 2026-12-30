"""Firma local de tokens sin datos de identificación personal."""

import secrets
from datetime import datetime
from pathlib import Path

import jwt
from fastapi import HTTPException

from app.core.claves import leer_o_crear

RUTA = Path(__file__).resolve().parents[2] / ".firma.local"
EMISOR = "docencia-interna"


# Los procesos de la misma instalación reutilizan la clave local para que reiniciar el servidor
# conserve las sesiones vigentes.
def clave():
    valor = leer_o_crear(RUTA, lambda: secrets.token_bytes(48))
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
    except (jwt.InvalidTokenError, ValueError, TypeError) as exc:
        raise HTTPException(
            401, "Sesión inválida o vencida. Inicia sesión otra vez."
        ) from exc
