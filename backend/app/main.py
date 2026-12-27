import logging

from fastapi import Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.core.validaciones import responder_validacion
from app.models.usuario import Usuario
from app.routers import (
    asistencia,
    auth,
    control_qr,
    gestion,
    horarios,
    pasantes,
    planificacion,
    usuarios,
)

app = FastAPI(
    title="Control de Pasantes HGLPS",
    description="Sistema de gestión y control de pasantes",
    version="1.0.0",
)
app.add_exception_handler(RequestValidationError, responder_validacion)


@app.get("/", tags=["Inicio"])
def inicio():

    return {"mensaje": "Bienvenido al sistema HGLPS", "estado": "Servidor funcionando"}


@app.get("/me", tags=["Mi perfil"])
def mi_perfil(usuario: Usuario = Depends(obtener_usuario_actual)):

    return {
        "id_usuario": usuario.id_usuario,
        "nombres": usuario.nombres,
        "apellidos": usuario.apellidos,
        "correo": usuario.correo,
        "usuario": usuario.usuario,
        "rol": usuario.rol.nombre,
        "activo": usuario.activo,
        "ultimo_acceso": usuario.ultimo_acceso,
    }


@app.get("/roles", tags=["Administración"])
def obtener_roles(
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(requerir_administrador),
):

    consulta = text("""
        SELECT id_rol, nombre, descripcion, activo
        FROM public.roles
        ORDER BY id_rol
    """)

    resultado = db.execute(consulta)

    return [dict(fila) for fila in resultado.mappings()]


# El orden define la prioridad de resolución de las rutas de cada módulo.
for modulo in (
    auth,
    usuarios,
    pasantes,
    horarios,
    planificacion,
    control_qr,
    gestion,
    asistencia,
):
    app.include_router(modulo.router)


# Las respuestas pueden incluir datos de la ficha y credenciales. Se evita que queden en caché.
@app.middleware("http")
async def privado(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = (
        "camera=(self), microphone=(), geolocation=()"
    )
    response.headers["X-Frame-Options"] = "DENY"
    return response


# Un fallo de persistencia deja incierto el resultado para el cliente. Se le pide revisar el
# registro antes de repetir una operación que podría duplicarse.
@app.exception_handler(SQLAlchemyError)
async def fallo_db(request, exc):
    logging.getLogger("docencia").error(
        "Error de persistencia %s en %s", type(exc).__name__, request.scope.get("route")
    )
    return JSONResponse(
        status_code=503,
        content={
            "detail": "No se pudo confirmar la operación. Consulta el registro antes de repetir."
        },
    )


@app.middleware("http")
async def errores_internos(request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        logging.getLogger("docencia").error(
            "Fallo interno %s en %s", type(exc).__name__, request.scope.get("route")
        )
        return JSONResponse(
            status_code=500,
            content={
                "detail": "Error del servidor. Actualiza antes de repetir la operación."
            },
        )
