"""Rutas de la credencial QR y del registro de marcas."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.core.errores import exigir
from app.models.usuario import Usuario
from app.schemas.credencial import AdministracionQR, Codigo, Marca
from app.services import credencial_service, marcacion_service

router = APIRouter(prefix="/control-qr", tags=["Control QR"])


# El guardia y Docencia pueden escanear. El pasante solo muestra su código.
def requerir_control(usuario: Usuario = Depends(obtener_usuario_actual)) -> Usuario:
    exigir(
        usuario.rol.nombre in ("ADMINISTRADOR", "GUARDIA"),
        "Se requiere guardia o administrador.",
        403,
    )
    return usuario


@router.get("/pasantes/{id}/qr")
def obtener_qr(
    id: int,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return credencial_service.estado_qr(db, id)


@router.post("/pasantes/{id}/qr")
def administrar_qr(
    id: int,
    datos: AdministracionQR,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return credencial_service.administrar(db, id, datos, admin)


# Las versiones antiguas permitían que el pasante creara su código. Ahora solo lo emite Docencia.
@router.post("/emitir")
def emitir(usuario: Usuario = Depends(obtener_usuario_actual)):
    exigir(
        False, "Solicita la credencial permanente al administrador de Docencia.", 403
    )


@router.post("/consultar")
def consultar(
    datos: Codigo,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_control),
):
    return marcacion_service.consultar_codigo(db, datos.codigo, usuario)


@router.post("/registrar")
def registrar(
    datos: Marca,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_control),
):
    return marcacion_service.registrar_marca(db, datos, usuario)


@router.get("/historial")
def historial(
    db: Session = Depends(get_db), usuario: Usuario = Depends(obtener_usuario_actual)
):
    return marcacion_service.listar_marcas(db, usuario)


@router.get("/credencial")
def credencial(
    db: Session = Depends(get_db), usuario: Usuario = Depends(obtener_usuario_actual)
):
    exigir(
        usuario.rol.nombre == "PASANTE",
        "Disponible únicamente para el titular de la credencial.",
        403,
    )
    return credencial_service.credencial_personal(db, usuario)
