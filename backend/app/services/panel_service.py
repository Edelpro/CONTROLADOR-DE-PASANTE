"""Cifras de la pantalla de Inicio."""

from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import text

from app.core.tiempo import ZONA


# El guardia recibe los totales de sus propias verificaciones desde la medianoche de Ecuador.
# Docencia recibe el resumen institucional de pasantes y turnos.
def resumen_inicio(db, u):
    hoy = db.scalar(
        text("SELECT (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date")
    )
    if u.rol.nombre == "GUARDIA":
        return dict(
            indicadores=db.execute(
                text("""SELECT count(*) FILTER(WHERE accion='ENTRADA') AS "Entradas",
            count(*) FILTER(WHERE accion='SALIDA') AS "Salidas",count(*) AS "Movimientos",
            (SELECT count(*) FROM doc_rechazos WHERE responsable=:id AND fecha>=:inicio) AS "Rechazados"
            FROM doc_marcas WHERE responsable=:id AND instante>=:inicio"""),
                dict(
                    id=u.id_usuario,
                    inicio=datetime.combine(hoy, datetime.min.time(), ZONA),
                ),
            )
            .mappings()
            .one()
        )
    if u.rol.nombre != "ADMINISTRADOR":
        raise HTTPException(403, "Consulta tu calendario personal.")
    activos = (
        db.execute(
            text("""SELECT id_pasante,universidad,carrera,servicio,fecha_fin,nombres||' '||apellidos AS nombre
        FROM pasantes JOIN usuarios USING(id_usuario) WHERE estado_academico='ACTIVO' AND activo
        AND :hoy BETWEEN fecha_inicio AND fecha_fin ORDER BY fecha_fin"""),
            dict(hoy=hoy),
        )
        .mappings()
        .all()
    )
    return dict(
        indicadores={
            "Usuarios": db.scalar(text("SELECT count(*) FROM usuarios")),
            "Pasantes activos": len(activos),
            "Publicados hoy": db.scalar(
                text("""SELECT count(*) FROM horarios WHERE activo AND estado='PUBLICADO'
                 AND (fecha_hora_inicio AT TIME ZONE 'America/Guayaquil')::date=:hoy"""),
                dict(hoy=hoy),
            ),
        },
        activos=activos,
        proximos=[p for p in activos if p.fecha_fin <= hoy + timedelta(days=30)],
    )
