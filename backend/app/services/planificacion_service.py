"""Carga de turnos desde un archivo y publicación de borradores."""

from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.tiempo import ZONA
from app.models.horario import Horario
from app.schemas.horario import Lote, Publicacion
from app.services.auditoria_service import auditar
from app.services.horario_service import registrar_horario


# La vista previa ejecuta las mismas operaciones que la importación y luego las revierte. Al
# confirmar, un error en cualquier fila invalida todo el lote.
def importar_lote(db: Session, datos: Lote, admin):
    try:
        # Procesar en un orden común reduce conflictos entre lotes. El índice original identifica la
        # fila que debe corregirse.
        ordenados = sorted(
            enumerate(datos.turnos, 1),
            key=lambda par: (par[1].id_pasante, par[1].fecha),
        )
        for indice, turno in ordenados:
            try:
                registrar_horario(
                    db, turno, admin.id_usuario, confirmar=False, origen="IMPORTADO"
                )
            except HTTPException as exc:
                raise HTTPException(
                    exc.status_code,
                    f"Fila de revisión {indice}, pasante {turno.id_pasante}, fecha {turno.fecha}: {exc.detail}",
                ) from exc
        if datos.confirmar:
            auditar(
                db, admin.id_usuario, "IMPORTAR", "Horarios", str(len(datos.turnos))
            )
            db.commit()
        else:
            db.rollback()
        return {"cantidad": len(datos.turnos), "confirmado": datos.confirmar}
    except Exception:
        db.rollback()
        raise


# Bloquea los borradores elegidos y vuelve a comprobar el período académico antes de hacerlos
# visibles.
def publicar_borradores(db: Session, datos: Publicacion, admin):
    ids = set(datos.ids)
    filas = db.scalars(
        select(Horario)
        .where(Horario.id_horario.in_(ids))
        .order_by(Horario.id_horario)
        .with_for_update()
    ).all()
    if len(filas) != len(ids) or any(
        not h.activo
        or not h.tipo_turno.activo
        or h.estado != "BORRADOR"
        or h.pasante.estado_academico != "ACTIVO"
        or not h.pasante.usuario.activo
        for h in filas
    ):
        raise HTTPException(
            409, "Hay horarios no disponibles para publicar. Actualiza el calendario."
        )
    for h in filas:
        if h.tipo_turno.hora_entrada is None or h.tipo_turno.hora_salida is None:
            raise HTTPException(422, "Configura las horas antes de publicar.")
        if (
            h.fecha_hora_inicio.astimezone(ZONA).date() < h.pasante.fecha_inicio
            or (h.fecha_hora_fin.astimezone(ZONA) - timedelta(microseconds=1)).date()
            > h.pasante.fecha_fin
        ):
            raise HTTPException(422, "Un horario está fuera del período académico.")
        auditar(db, admin.id_usuario, "PUBLICAR", "Horarios", str(h.id_horario))
        h.estado = "PUBLICADO"
    db.commit()
    return {"cantidad": len(filas)}
