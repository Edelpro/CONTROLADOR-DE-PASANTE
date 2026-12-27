from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario
from app.models.horario import Horario
from app.schemas.horario import HorarioCrear
from app.services.horario_service import registrar_horario, ECUADOR

router = APIRouter(prefix="/planificacion", tags=["Importación y publicación"])


class Lote(BaseModel):
    turnos: list[HorarioCrear] = Field(min_length=1, max_length=3000)
    confirmar: bool = False


class Publicacion(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=3000)


# La vista previa ejecuta las mismas operaciones que la importación y luego las revierte. Al
# confirmar, un error en cualquier fila invalida todo el lote.
@router.post("/importar")
def importar(
    datos: Lote,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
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
            from app.services.asistencia_service import auditar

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
@router.post("/publicar")
def publicar(
    datos: Publicacion,
    db: Session = Depends(get_db),
    admin: Usuario = Depends(requerir_administrador),
):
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
            h.fecha_hora_inicio.astimezone(ECUADOR).date() < h.pasante.fecha_inicio
            or (
                h.fecha_hora_fin.astimezone(ECUADOR)
                - __import__("datetime").timedelta(microseconds=1)
            ).date()
            > h.pasante.fecha_fin
        ):
            raise HTTPException(422, "Un horario está fuera del período académico.")
        from app.services.asistencia_service import auditar

        auditar(db, admin.id_usuario, "PUBLICAR", "Horarios", str(h.id_horario))
        h.estado = "PUBLICADO"
    db.commit()
    return {"cantidad": len(filas)}
