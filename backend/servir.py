"""Servidor local de la compilación del frontend y la API institucional."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.main import app

dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if not (dist / "index.html").is_file():
    raise RuntimeError(
        "Compila el frontend con npm run build antes de iniciar la aplicación."
    )

local = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


# La API ya protege sus respuestas; aquí se protegen también las páginas. index.html se revalida
# siempre para que un equipo no conserve una versión anterior después de actualizar el sistema.
@local.middleware("http")
async def proteger_paginas(request, call_next):
    respuesta = await call_next(request)
    respuesta.headers.setdefault("X-Content-Type-Options", "nosniff")
    respuesta.headers.setdefault("X-Frame-Options", "DENY")
    respuesta.headers.setdefault("Referrer-Policy", "no-referrer")
    respuesta.headers.setdefault(
        "Permissions-Policy", "camera=(self), microphone=(), geolocation=()"
    )
    if respuesta.headers.get("content-type", "").startswith("text/html"):
        respuesta.headers["Cache-Control"] = "no-cache"
    return respuesta


# Las rutas de la API se montan antes de la raíz para que el servidor de archivos no intercepte las
# consultas de React.
local.mount("/api", app)
local.mount("/", StaticFiles(directory=dist, html=True))
