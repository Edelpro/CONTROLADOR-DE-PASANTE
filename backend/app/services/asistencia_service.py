from collections import Counter
from datetime import date, datetime, timedelta
from itertools import pairwise
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import text

ZONA = ZoneInfo("America/Guayaquil")
ACCIONES = ("ENTRADA", "COMIDA", "RETORNO", "SALIDA")


# Escribe en la transacción de la operación. Quien confirma el cambio también confirma su
# registro de auditoría.
def auditar(db, persona, accion, modulo, descripcion):
    db.execute(
        text("""INSERT INTO auditoria(id_usuario,accion,modulo,descripcion)
                       VALUES(:u,:a,:m,:d)"""),
        dict(u=persona, a=accion, m=modulo, d=descripcion),
    )


def reglas(db):
    return (
        db.execute(
            text("""SELECT limite_entrada,tolerancia_retorno,tolerancia,anticipacion,margen_salida,margen_comida,vigencia,salida_antes
        FROM doc_reglas ORDER BY id DESC LIMIT 1""")
        )
        .mappings()
        .one()
    )


def minutos(delta):
    return round(delta.total_seconds() / 60, 2)


def calcular(fila, marcas, ahora, tolerancia):
    """Calcula una jornada. Solo un cierre válido genera minutos efectivos y saldo."""
    inicio, fin = fila["inicio"], fila["fin"]
    entrada, comida, retorno, salida = (marcas.get(k) for k in ACCIONES)
    secuencia = [t for t in (entrada, comida, retorno, salida) if t]
    # Una pausa abierta es válida mientras se come. Para finalizar se necesita el retorno y las
    # marcas deben avanzar en el tiempo.
    inconsistente = (
        bool(secuencia and not entrada)
        or bool(retorno and not comida)
        or bool(comida and salida and not retorno)
        or any(primera >= siguiente for primera, siguiente in pairwise(secuencia))
    )
    if inconsistente:
        estado = "Incompleta"
    elif salida:
        estado = "Finalizada"
    elif ahora >= fin:
        estado = "Incompleta" if entrada else "Ausente"
    elif comida and not retorno:
        estado = "En alimentación"
    elif entrada:
        estado = "Presente"
    else:
        estado = "Programada" if ahora < inicio else "Sin entrada"

    atraso = max(0, minutos(entrada - inicio)) if entrada else None
    puntualidad = (
        ("Atrasado" if entrada > inicio + timedelta(minutes=tolerancia) else "Puntual")
        if entrada
        else ""
    )
    pausa = (
        minutos(retorno - comida) if comida and retorno and not inconsistente else None
    )
    efectivas = None
    # Por ejemplo, de 08:00 a 17:00 con 45 minutos de pausa se computan 495 minutos efectivos.
    if estado == "Finalizada":
        efectivas = minutos(salida - entrada) - (pausa or 0)
    previstas = minutos(fin - inicio)
    # El horario aporta la pausa prevista. Las marcas del lector determinan la pausa real.
    if fila.get("comida") and fila.get("retorno"):
        previstas -= minutos(fila["retorno"] - fila["comida"])
    return dict(
        estado=estado,
        puntualidad=puntualidad,
        atraso=atraso,
        anticipada=max(0, minutos(fin - salida)) if salida else None,
        alimentacion=pausa,
        programadas=previstas,
        efectivas=efectivas,
        diferencia=round(efectivas - previstas, 2) if efectivas is not None else None,
    )


def resumir(filas):
    """Cuenta cada jornada una sola vez y convierte los minutos al finalizar el período."""
    conteo = Counter()
    programadas = registradas = balance = 0
    for fila in filas:
        conteo[fila["estado"]] += 1
        conteo[fila["puntualidad"]] += 1
        conteo["Justificadas"] += bool(fila["justificada"])
        conteo["Con entrada"] += "ENTRADA" in fila["marcas"]
        conteo["Salidas anticipadas"] += bool(fila["anticipada"])
        programadas += fila["programadas"]
        registradas += fila["efectivas"] or 0
        balance += fila["diferencia"] or 0

    # El panel necesita conservar también los indicadores que valen cero.
    return {
        "Programadas": len(filas),
        "Justificadas": conteo["Justificadas"],
        "Con entrada": conteo["Con entrada"],
        "Por iniciar": conteo["Programada"],
        **{
            k: conteo[k]
            for k in (
                "Presente",
                "En alimentación",
                "Finalizada",
                "Incompleta",
                "Ausente",
                "Puntual",
                "Atrasado",
                "Sin entrada",
                "Salidas anticipadas",
                "Salida pendiente",
            )
        },
        "Horas programadas": round(programadas / 60, 2),
        "Horas registradas": round(registradas / 60, 2),
        "Balance cerrado (h)": round(balance / 60, 2),
    }


# Selecciona jornadas publicadas por fecha de inicio en Ecuador. El pasante solo recibe las
# suyas. Los indicadores se calculan sobre las filas que pasan los filtros.
def consultar(
    db,
    usuario,
    desde: date,
    hasta: date,
    servicio="",
    universidad="",
    carrera="",
    pasante=0,
    estado="",
    calendario=False,
    grupo="",
):
    rol = usuario.rol.nombre
    if rol not in ("ADMINISTRADOR", "PASANTE"):
        raise HTTPException(
            403, "Solo Docencia y el titular pueden consultar jornadas."
        )
    if desde.year < 1900 or hasta.year > 2200 or not 0 <= (hasta - desde).days <= 365:
        raise HTTPException(422, "Revisa las fechas. El período máximo es de 366 días.")
    # Todos los turnos del informe se evalúan contra el mismo instante de PostgreSQL.
    ahora = db.scalar(text("SELECT clock_timestamp()")).astimezone(ZONA)
    politica = reglas(db)
    datos = db.execute(
        text("""
        SELECT h.id_horario AS id,p.id_pasante,u.nombres||' '||u.apellidos AS nombre,
          p.universidad,p.carrera,coalesce(h.servicio,p.servicio,'Sin servicio') AS servicio,
          h.grupo,t.codigo,h.fecha_hora_inicio AS inicio,h.fecha_hora_fin AS fin,
          h.inicio_alimentacion AS comida,h.fin_alimentacion AS retorno,
          t.requiere_asistencia,coalesce(m.marcas,'{}') AS originales,coalesce(a.historia,'[]') AS historial,
          coalesce(m.movimientos,'[]') AS movimientos
        FROM horarios h JOIN tipos_turno t USING(id_tipo_turno)
        JOIN pasantes p USING(id_pasante) JOIN usuarios u USING(id_usuario)
        LEFT JOIN LATERAL (
          SELECT jsonb_object_agg(accion,instante) marcas,
            jsonb_agg(jsonb_build_object('accion',accion,'instante',instante,'novedad',novedad,
             'responsable',g.nombres||' '||g.apellidos) ORDER BY instante) movimientos
          FROM doc_marcas d JOIN usuarios g ON g.id_usuario=d.responsable WHERE d.id_horario=h.id_horario
        ) m ON true
        LEFT JOIN LATERAL (
          SELECT jsonb_agg(jsonb_build_object('id',a.id,'tipo',a.tipo,'motivo',motivo,'autor',g.nombres||' '||g.apellidos,
            'fecha',a.fecha,'original',original,'corregido',corregido,'evidencia',evidencia IS NOT NULL) ORDER BY a.id) historia
          FROM doc_ajustes a JOIN usuarios g ON g.id_usuario=a.autor WHERE a.id_horario=h.id_horario
        ) a ON true
        WHERE h.activo AND h.estado='PUBLICADO' AND (:todos OR t.requiere_asistencia)
          AND (:admin OR p.id_usuario=:usuario)
          AND h.fecha_hora_inicio>=:desde AND h.fecha_hora_inicio<:fin
          AND (:pasante=0 OR h.id_pasante=:pasante)
          AND (:servicio='' OR coalesce(h.servicio,p.servicio,'Sin servicio')=:servicio)
          AND (:universidad='' OR p.universidad=:universidad) AND (:grupo='' OR h.grupo=:grupo) AND (:carrera='' OR p.carrera=:carrera)
        ORDER BY h.fecha_hora_inicio,u.apellidos,h.id_horario
    """),
        dict(
            admin=rol == "ADMINISTRADOR",
            usuario=usuario.id_usuario,
            todos=calendario,
            desde=datetime.combine(desde, datetime.min.time(), ZONA),
            fin=datetime.combine(hasta + timedelta(days=1), datetime.min.time(), ZONA),
            servicio=servicio,
            universidad=universidad,
            carrera=carrera,
            pasante=pasante,
            grupo=grupo,
        ),
    ).mappings()
    filas = []
    for registro in datos:
        f = dict(registro)
        # Los ajustes se aplican en orden sobre una copia para conservar las marcas del lector.
        marcas = f["originales"].copy()
        f["version"] = 0
        for ajuste in f["historial"]:
            if ajuste["tipo"] == "CORRECCION":
                marcas = ajuste["corregido"].copy()
            f["version"] = ajuste["id"]
            if rol == "PASANTE":
                ajuste.pop("motivo", None)
                ajuste.pop("autor", None)
        f["marcas"] = {
            k: datetime.fromisoformat(v).astimezone(ZONA) for k, v in marcas.items()
        }
        f.update(calcular(f, f["marcas"], ahora, politica["tolerancia"]))
        f["cierre"] = f["fin"] + timedelta(minutes=politica["margen_salida"])
        # El calendario también muestra días sin control. Se distinguen de las ausencias.
        if not f["requiere_asistencia"]:
            f.update(estado="Sin control", puntualidad="")
        # Durante el margen posterior al turno todavía se admite registrar la salida.
        if (
            f["estado"] == "Incompleta"
            and ahora < f["cierre"]
            and "ENTRADA" in f["marcas"]
            and "SALIDA" not in f["marcas"]
        ):
            f["estado"] = "Salida pendiente"
        f["justificada"] = any(
            (a["tipo"] == "AUSENCIA" and f["estado"] == "Ausente")
            or (a["tipo"] == "ATRASO" and f["puntualidad"] == "Atrasado")
            for a in f["historial"]
        )
        if (
            not estado
            or estado in (f["estado"], f["puntualidad"])
            or (estado == "Salida anticipada" and f["anticipada"])
            or (estado == "Justificada" and f["justificada"])
        ):
            filas.append(f)
    return dict(
        filas=filas,
        resumen=resumir(filas),
        reglas=politica,
        generado=ahora,
        responsable=usuario.nombres + " " + usuario.apellidos,
        desde=desde,
        hasta=hasta,
    )
