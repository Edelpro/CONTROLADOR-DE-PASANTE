"""Correcciones y justificaciones de Docencia sobre turnos cerrados, y reglas de asistencia."""

import base64
import json
from datetime import datetime, timedelta
from itertools import pairwise

from fastapi import HTTPException
from sqlalchemy import text

from app.schemas.asistencia import Ajuste, Reglas
from app.services.asistencia_service import ACCIONES, reglas
from app.services.auditoria_service import auditar


# El adjunto se recibe en Base64. El límite de 1,4 MB corresponde a los bytes del PDF después de
# decodificarlo.
def comprobar_pdf(evidencia: str):
    try:
        contenido = base64.b64decode(evidencia, validate=True)
        valido = len(contenido) <= 1400000 and contenido.startswith(b"%PDF-")
    except ValueError:
        valido = False
    if not valido:
        raise HTTPException(422, "Adjunta un PDF legible de hasta 1,4 MB.")


# Solo se corrigen jornadas publicadas una vez cerrada la ventana de salida. Cada ajuste
# conserva la versión anterior y su justificación.
def ajustar_jornada(db, id: int, datos: Ajuste, admin):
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
    if datos.evidencia:
        comprobar_pdf(datos.evidencia)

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


# Devuelve el PDF adjunto a un ajuste y deja constancia de quién lo descargó.
def leer_evidencia(db, id: int, admin) -> bytes:
    doc = db.scalar(text("SELECT evidencia FROM doc_ajustes WHERE id=:id"), dict(id=id))
    if not doc:
        raise HTTPException(404, "El ajuste carece de evidencia adjunta.")
    auditar(db, admin.id_usuario, "DESCARGAR", "Evidencia", str(id))
    db.commit()
    return base64.b64decode(doc)


# Añade una versión de las reglas para mantener el historial de parámetros de Docencia.
def configurar_reglas(db, datos: Reglas, admin):
    db.execute(
        text("""INSERT INTO doc_reglas(autor,tolerancia_retorno,limite_entrada,tolerancia,anticipacion,margen_salida,margen_comida,vigencia,salida_antes)
      VALUES(:autor,:tolerancia_retorno,:limite_entrada,:tolerancia,:anticipacion,:margen_salida,:margen_comida,:vigencia,:salida_antes)"""),
        dict(autor=admin.id_usuario, **datos.model_dump()),
    )
    auditar(db, admin.id_usuario, "CONFIGURAR", "Asistencia", datos.model_dump_json())
    db.commit()
    return {"mensaje": "Reglas guardadas."}
