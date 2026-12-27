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
# Las rutas de la API se montan antes de la raíz para que el servidor de archivos no intercepte las
# consultas de React.
local.mount("/api", app)
local.mount("/", StaticFiles(directory=dist, html=True))
