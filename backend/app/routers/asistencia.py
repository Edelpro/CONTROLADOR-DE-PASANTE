"""Rutas de la asistencia, los reportes y las cifras del Inicio."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.models.usuario import Usuario
from app.schemas.asistencia import Ajuste, Reglas
from app.services import ajuste_service, panel_service
from app.services.asistencia_service import consultar
from app.services.auditoria_service import auditar
from app.services.reportes import exportar

router = APIRouter(tags=["Asistencia y reportes"])


# La vista y las descargas usan esta misma consulta para que cada filtro tenga el mismo
# significado en pantalla y en los archivos.
def reporte(
    desde: date,
    hasta: date,
    servicio: str = "",
    universidad: str = "",
    carrera: str = "",
    pasante: int = 0,
    estado: str = "",
    calendario: bool = False,
    grupo: str = "",
    db=Depends(get_db),
    u=Depends(obtener_usuario_actual),
):
    return consultar(
        db,
        u,
        desde,
        hasta,
        servicio,
        universidad,
        carrera,
        pasante,
        estado,
        calendario,
        grupo,
    )


@router.get("/asistencia")
def asistencia(datos=Depends(reporte)):
    return datos


# Genera el documento con los registros autorizados y deja constancia del formato, el rango y el
# número de jornadas.
@router.get("/reportes/{formato}")
def descargar(
    formato: Literal["xlsx", "csv", "pdf"],
    titulo: str = "Asistencia",
    datos=Depends(reporte),
    admin=Depends(requerir_administrador),
    db=Depends(get_db),
):
    archivo = exportar(formato, titulo, datos)
    auditar(
        db,
        admin.id_usuario,
        "EXPORTAR",
        "Reportes",
        f"{formato} · {datos['desde']} a {datos['hasta']} · {len(datos['filas'])} jornadas",
    )
    db.commit()
    return archivo


@router.get("/panel")
def panel(
    db: Session = Depends(get_db), usuario: Usuario = Depends(obtener_usuario_actual)
):
    return panel_service.resumen_inicio(db, usuario)


@router.put("/asistencia/reglas")
def configurar(
    datos: Reglas,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return ajuste_service.configurar_reglas(db, datos, admin)


@router.get("/asistencia/evidencia/{id}")
def descargar_evidencia(
    id: int,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return Response(
        ajuste_service.leer_evidencia(db, id, admin),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=evidencia-{id}.pdf",
            "Cache-Control": "no-store",
        },
    )


@router.post("/asistencia/{id}/ajustes")
def ajustar(
    id: int,
    datos: Ajuste,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
    return ajuste_service.ajustar_jornada(db, id, datos, admin)
