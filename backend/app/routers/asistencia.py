import base64
import json
from datetime import date, datetime, timedelta
from itertools import pairwise
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text

from app.core.database import get_db
from app.core.dependencies import obtener_usuario_actual, requerir_administrador
from app.schemas.asistencia import Ajuste, Reglas
from app.services.asistencia_service import ACCIONES, ZONA, auditar, consultar, reglas
from app.services.documentos import extraer
from app.services.reportes import exportar

router = APIRouter(tags=["Docencia"])
router.post("/planificacion/extraer")(extraer)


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


# El guardia recibe los totales de sus propias verificaciones desde la medianoche de Ecuador.
# Docencia recibe el resumen institucional de pasantes y turnos.
@router.get("/panel")
def panel(db=Depends(get_db), u=Depends(obtener_usuario_actual)):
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


# Añade una versión de las reglas para mantener el historial de parámetros de Docencia.
@router.put("/asistencia/reglas")
def configurar(
    datos: Reglas, db=Depends(get_db), admin=Depends(requerir_administrador)
):
    db.execute(
        text("""INSERT INTO doc_reglas(autor,tolerancia_retorno,limite_entrada,tolerancia,anticipacion,margen_salida,margen_comida,vigencia,salida_antes)
      VALUES(:autor,:tolerancia_retorno,:limite_entrada,:tolerancia,:anticipacion,:margen_salida,:margen_comida,:vigencia,:salida_antes)"""),
        dict(autor=admin.id_usuario, **datos.model_dump()),
    )
    auditar(db, admin.id_usuario, "CONFIGURAR", "Asistencia", datos.model_dump_json())
    db.commit()
    return {"mensaje": "Reglas guardadas."}


@router.get("/asistencia/evidencia/{id}")
def descargar_evidencia(
    id: int, db=Depends(get_db), admin=Depends(requerir_administrador)
):
    doc = db.scalar(text("SELECT evidencia FROM doc_ajustes WHERE id=:id"), dict(id=id))
    if not doc:
        raise HTTPException(404, "El ajuste carece de evidencia adjunta.")
    auditar(db, admin.id_usuario, "DESCARGAR", "Evidencia", str(id))
    db.commit()
    auditar(db, admin.id_usuario, "LEER", "Evidencias", str(id))
    db.commit()
    return Response(
        base64.b64decode(doc),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=evidencia-{id}.pdf",
            "Cache-Control": "no-store",
        },
    )


# Solo se corrigen jornadas publicadas una vez cerrada la ventana de salida. Cada ajuste
# conserva la versión anterior y su justificación.
@router.post("/asistencia/{id}/ajustes")
def ajustar(
    id: int, datos: Ajuste, db=Depends(get_db), admin=Depends(requerir_administrador)
):
    h = db.execute(
        text("""SELECT fecha_hora_inicio inicio,fecha_hora_fin fin,clock_timestamp() ahora FROM horarios
      WHERE id_horario=:id AND activo AND estado='PUBLICADO' FOR UPDATE"""),
        dict(id=id),
    ).first()
    if not h or h.ahora <= h.fin + timedelta(minutes=reglas(db)["margen_salida"]):
        raise HTTPException(
            409,
            "Elige un turno publicado con la ventana de salida cerrada para realizar ajustes.",
        )
    if not db.scalar(
        text(
            "SELECT requiere_asistencia FROM tipos_turno JOIN horarios USING(id_tipo_turno) WHERE id_horario=:id"
        ),
        dict(id=id),
    ):
        raise HTTPException(409, "El turno no requiere control de asistencia.")
    ultimo = db.execute(
        text("""SELECT id,corregido FROM doc_ajustes WHERE id_horario=:id
            ORDER BY id DESC LIMIT 1"""),
        dict(id=id),
    ).first()
    # Si otro administrador ya corrigió la jornada, se exige actualizar antes de editar de nuevo.
    if datos.version != (ultimo.id if ultimo else 0):
        raise HTTPException(409, "La jornada cambió. Actualiza antes de corregir.")
    original = (
        ultimo.corregido
        if ultimo
        else dict(
            db.execute(
                text("SELECT accion,instante FROM doc_marcas WHERE id_horario=:id"),
                dict(id=id),
            ).all()
        )
    )
    anterior = {
        k: datetime.fromisoformat(v) if isinstance(v, str) else v
        for k, v in original.items()
    }
    # Se modifica una copia para poder comparar y guardar ambos estados sin sobrescribir las marcas
    # del lector.
    nuevo = anterior.copy()
    if datos.tipo == "CORRECCION":
        for accion, instante in datos.marcas.items():
            if instante:
                nuevo[accion] = instante
            else:
                nuevo.pop(accion, None)

        tiempos = [nuevo[k] for k in ACCIONES if k in nuevo]
        if (
            nuevo == anterior
            or ("COMIDA" in nuevo) != ("RETORNO" in nuevo)
            or (tiempos and "ENTRADA" not in nuevo)
            or any(a >= b for a, b in pairwise(tiempos))
            or any(
                t < h.inicio - timedelta(hours=3)
                or t > min(h.ahora, h.fin + timedelta(hours=6))
                for t in tiempos
            )
        ):
            raise HTTPException(
                422,
                "Revisa el orden y los límites de las marcas. Completa ambos extremos de la comida y cambia al menos una hora.",
            )
    elif (
        datos.marcas
        or (datos.tipo == "AUSENCIA" and anterior)
        or (
            datos.tipo == "ATRASO"
            and (
                "ENTRADA" not in anterior
                or anterior["ENTRADA"]
                <= h.inicio + timedelta(minutes=reglas(db)["tolerancia"])
            )
        )
    ):
        raise HTTPException(
            422,
            "El motivo seleccionado no corresponde al registro actual. Revisa la jornada.",
        )
    # El adjunto se recibe en Base64. El límite de 1,4 MB corresponde a los bytes del PDF después de
    # decodificarlo.
    if datos.evidencia:
        try:
            contenido = base64.b64decode(datos.evidencia, validate=True)
            if len(contenido) > 1400000:
                raise ValueError()
            if not contenido.startswith(b"%PDF-"):
                raise ValueError()
        except ValueError:
            raise HTTPException(422, "Adjunta un PDF legible de hasta 1,4 MB.")

    def serializar(m):
        return json.dumps({k: v.isoformat() for k, v in m.items()})

    db.execute(
        text("""INSERT INTO doc_ajustes(id_horario,autor,tipo,motivo,evidencia,original,corregido)
        VALUES(:id,:u,:tipo,:motivo,:evidencia,CAST(:a AS jsonb),CAST(:b AS jsonb))"""),
        dict(
            id=id,
            u=admin.id_usuario,
            tipo=datos.tipo,
            motivo=datos.motivo,
            evidencia=datos.evidencia,
            a=serializar(anterior),
            b=serializar(nuevo),
        ),
    )
    auditar(db, admin.id_usuario, datos.tipo, "Asistencia", f"Horario {id}")
    db.commit()
    return {"mensaje": "Ajuste registrado. Se conservaron las marcas originales."}
