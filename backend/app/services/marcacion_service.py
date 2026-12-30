"""Registro de entrada, comida, retorno y salida al escanear una credencial.

Primero se consulta el código y se muestra la persona. La marca se guarda solo cuando el guardia
confirma la identidad, y entonces todo se vuelve a comprobar.
"""

from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import text

from app.core.errores import exigir
from app.schemas.credencial import Marca
from app.services.asistencia_service import reglas
from app.services.credencial_service import huella
from app.services.foto import foto_visible


# Decide qué movimientos admite el turno en este instante. Después de salir a comer se exige el
# retorno antes de cerrar la jornada.
def opciones(h, hechas, ahora, reglas):
    if "SALIDA" in hechas:
        return []
    if "ENTRADA" not in hechas:
        return (
            ["ENTRADA"]
            if h.inicio - timedelta(minutes=reglas["anticipacion"])
            <= ahora
            < min(h.fin, h.inicio + timedelta(minutes=reglas["limite_entrada"]))
            else []
        )
    # Si el pasante salió a comer a las 12:15, el siguiente escaneo solo permite RETORNO,
    # incluso cuando ya se abrió la ventana de salida.
    if "COMIDA" in hechas and "RETORNO" not in hechas:
        return ["RETORNO"]
    posibles = (
        ["SALIDA"] if ahora >= h.fin - timedelta(minutes=reglas["salida_antes"]) else []
    )
    if (
        h.comida
        and h.retorno
        and ahora < h.fin
        and h.comida - timedelta(minutes=reglas["margen_comida"])
        <= ahora
        < min(h.fin, h.retorno)
        and "COMIDA" not in hechas
    ):
        posibles.append("COMIDA")
    return posibles


# El horario se decide al consultar el código y se vuelve a resolver al marcar. Una ventana de
# entrada puede coincidir con el cierre del turno anterior.
def validar_codigo(db, codigo):
    """Bloquea la credencial y el turno hasta que termine la operación actual."""
    p = db.execute(
        text("""SELECT p.id_pasante,u.nombres,u.apellidos,u.fotografia,q.vence FROM doc_qr q
        JOIN pasantes p USING(id_pasante) JOIN usuarios u USING(id_usuario) JOIN roles r USING(id_rol)
        WHERE q.huella=:h AND u.activo AND r.activo AND r.nombre='PASANTE'
        AND p.estado_academico='ACTIVO' FOR UPDATE OF q FOR SHARE OF u,r"""),
        dict(h=huella(codigo)),
    ).first()
    exigir(p, "QR inválido, desactivado o reemplazado. Consulta la ficha en Docencia.")
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(p.vence > ahora, "QR sin vigencia. Revisa la credencial con Docencia.")
    r = reglas(db)
    turnos = db.execute(
        text("""SELECT h.id_horario AS id,h.fecha_hora_inicio AS inicio,h.fecha_hora_fin AS fin,
        h.inicio_alimentacion AS comida,h.fin_alimentacion AS retorno,t.nombre,h.servicio
        FROM horarios h JOIN tipos_turno t USING(id_tipo_turno) JOIN pasantes p USING(id_pasante)
        WHERE h.id_pasante=:p AND h.activo AND h.estado='PUBLICADO' AND t.requiere_asistencia
        AND p.estado_academico='ACTIVO' AND (h.fecha_hora_inicio AT TIME ZONE 'America/Guayaquil')::date>=p.fecha_inicio
        AND ((h.fecha_hora_fin-interval '1 microsecond') AT TIME ZONE 'America/Guayaquil')::date<=p.fecha_fin
        AND NOT EXISTS (SELECT 1 FROM doc_ajustes a WHERE a.id_horario=h.id_horario)
        AND h.fecha_hora_inicio<=:maximo AND h.fecha_hora_fin>=:limite
        ORDER BY h.fecha_hora_inicio FOR UPDATE OF h FOR SHARE OF p,t"""),
        dict(
            p=p.id_pasante,
            maximo=ahora + timedelta(minutes=r["anticipacion"]),
            limite=ahora - timedelta(minutes=r["margen_salida"]),
        ),
    ).all()
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(
        p.vence > ahora, "Código vencido durante la consulta. Renueva la credencial."
    )
    candidato = None
    for h in turnos:
        if ahora > h.fin + timedelta(minutes=r["margen_salida"]):
            continue
        hechas = set(
            db.scalars(
                text("SELECT accion FROM doc_marcas WHERE id_horario=:id"),
                dict(id=h.id),
            )
        )
        acciones = opciones(h, hechas, ahora, r)
        if acciones:
            # Si coinciden dos ventanas de marcación, se atiende primero la jornada ya abierta.
            if "ENTRADA" not in acciones:
                return p, h, acciones, r
            candidato = (p, h, acciones, r)
    if candidato:
        return candidato
    raise HTTPException(
        409,
        "Sin movimiento disponible. Revisa la publicación del turno, su horario y las marcas previas.",
    )


# Ante un rechazo, revierte la consulta y registra el intento en una transacción independiente.
def revisar(db, codigo, responsable):
    try:
        return validar_codigo(db, codigo)
    except HTTPException as exc:
        db.rollback()
        db.execute(
            text("INSERT INTO doc_rechazos(responsable,estado) VALUES(:u,:e)"),
            dict(u=responsable, e=exc.status_code),
        )
        db.commit()
        raise


# Muestra al guardia los datos para cotejar la identidad. La lectura por sí sola no registra una
# asistencia.
def consultar_codigo(db, codigo: str, u):
    p, h, acciones, _ = revisar(db, codigo, u.id_usuario)
    entrada = db.scalar(
        text(
            "SELECT instante FROM doc_marcas WHERE id_horario=:id AND accion='ENTRADA'"
        ),
        dict(id=h.id),
    )
    return dict(
        entrada=entrada,
        comida=h.comida,
        retorno=h.retorno,
        servicio=h.servicio,
        nombre=p.nombres + " " + p.apellidos,
        horario=h.id,
        turno=h.nombre,
        inicio=h.inicio,
        fin=h.fin,
        acciones=acciones,
        foto=foto_visible(p.fotografia),
    )


# Exige la confirmación de identidad y vuelve a validar credencial, horario y acción. La jornada
# puede haber cambiado desde que se mostró la ficha.
def registrar_marca(db, datos: Marca, u):
    exigir(
        datos.identidad_confirmada,
        "Verifica la identidad del pasante antes de registrar la marca.",
        422,
    )
    p, h, acciones, politica = revisar(db, datos.codigo, u.id_usuario)
    exigir(
        datos.horario == h.id and datos.accion in acciones,
        "La jornada cambió. Vuelve a escanear.",
    )
    # Relee el reloj tras los bloqueos y aplica la misma política a toda la marca.
    ahora = db.scalar(text("SELECT clock_timestamp()"))
    exigir(ahora < p.vence, "Credencial vencida. Consulta a Docencia.")
    exigir(
        ahora <= h.fin + timedelta(minutes=politica["margen_salida"]),
        "Terminó la ventana de salida. Solicita revisión.",
    )
    # Un segundo lector pudo registrar la misma acción mientras el guardia confirmaba la identidad.
    hechas = set(
        db.scalars(
            text("SELECT accion FROM doc_marcas WHERE id_horario=:id"), dict(id=h.id)
        )
    )
    exigir(
        datos.accion in opciones(h, hechas, ahora, politica),
        "La ventana de registro terminó. Vuelve a consultar.",
    )
    if datos.accion == "ENTRADA":
        exigir(ahora < h.fin, "El turno ya finalizó.")
    if datos.accion == "COMIDA":
        exigir(ahora < h.retorno, "Terminó el período de alimentación.")
    novedad = ""
    if datos.accion == "ENTRADA" and ahora > h.inicio + timedelta(
        minutes=politica["tolerancia"]
    ):
        novedad = "Entrada posterior al inicio"
    # La hora real se conserva incluso si la salida se anticipó. La novedad permite distinguirla del
    # fin programado en el informe.
    if datos.accion == "SALIDA" and ahora < h.fin:
        novedad = "Salida anticipada"
    if (
        datos.accion == "RETORNO"
        and h.retorno
        and ahora > h.retorno + timedelta(minutes=politica["tolerancia_retorno"])
    ):
        novedad = "Retorno posterior al horario"
    db.execute(
        text("""INSERT INTO doc_marcas(id_horario,responsable,accion,instante,novedad)
        VALUES (:id,:u,:a,:t,:n)"""),
        dict(id=h.id, u=u.id_usuario, a=datos.accion, t=ahora, n=novedad),
    )
    db.execute(
        text("UPDATE doc_qr SET vence=:ahora WHERE id_pasante=:p AND cifrado IS NULL"),
        dict(ahora=ahora, p=p.id_pasante),
    )
    db.commit()
    return dict(instante=ahora, novedad=novedad)


# Docencia ve todas las marcas, el pasante ve las propias y el guardia las que registró. Cada
# fila vincula la entrada y la salida reales mediante el identificador del horario.
def listar_marcas(db, u):
    # Los LEFT JOIN conservan turnos abiertos. Una salida nula indica que falta la marca, aunque ya
    # exista una hora prevista.
    return (
        db.execute(
            text("""SELECT m.id,m.id_horario,m.instante,m.accion,m.novedad,
        u.nombres||' '||u.apellidos AS nombre, g.nombres||' '||g.apellidos AS responsable,
        h.servicio, h.fecha_hora_fin AS fin_previsto,
        entrada.instante AS entrada_real, salida.instante AS salida_real
        FROM doc_marcas m JOIN horarios h ON h.id_horario=m.id_horario
        JOIN pasantes p ON p.id_pasante=h.id_pasante JOIN usuarios u ON u.id_usuario=p.id_usuario
        JOIN usuarios g ON g.id_usuario=m.responsable
        LEFT JOIN doc_marcas entrada ON entrada.id_horario=m.id_horario AND entrada.accion='ENTRADA'
        LEFT JOIN doc_marcas salida ON salida.id_horario=m.id_horario AND salida.accion='SALIDA'
        WHERE :rol='ADMINISTRADOR' OR (:rol='PASANTE' AND p.id_usuario=:id)
        OR (:rol='GUARDIA' AND m.responsable=:id) ORDER BY m.id DESC LIMIT 100"""),
            dict(rol=u.rol.nombre, id=u.id_usuario),
        )
        .mappings()
        .all()
    )
