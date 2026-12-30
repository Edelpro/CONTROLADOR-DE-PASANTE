"""Turnos de los pasantes: asignar, editar, eliminar y consultar."""

from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.tiempo import ZONA
from app.models.horario import Horario
from app.models.pasante import Pasante
from app.models.tipo_turno import TipoTurno
from app.schemas.horario import HorarioCrear, RetiroHorario
from app.services.auditoria_service import auditar, guardar


# Guarda la versión anterior de la jornada para reconstruir lo que cambió y quién lo hizo.
def versionar(db, horario, autor, accion):
    db.execute(
        text("""INSERT INTO doc_versiones(id_horario,responsable,accion,anterior)
        SELECT :id,:autor,:accion,to_jsonb(h) FROM horarios h WHERE h.id_horario=:id"""),
        dict(id=horario.id_horario, autor=autor, accion=accion),
    )


# Una asignación manual, una edición y una fila importada comparten las mismas validaciones. Con
# confirmar=False se delega el cierre de la transacción al proceso que valida el lote.
def registrar_horario(
    db: Session,
    datos: HorarioCrear,
    id_administrador: int,
    confirmar: bool = True,
    origen: str = "MANUAL",
    edicion: Horario | None = None,
):

    # Bloquear la ficha durante la asignación
    # para evitar registros simultáneos superpuestos.
    pasante = db.scalar(
        select(Pasante).where(Pasante.id_pasante == datos.id_pasante).with_for_update()
    )

    if pasante is None:
        raise HTTPException(
            status_code=404, detail="El pasante seleccionado no existe."
        )

    if pasante.estado_academico != "ACTIVO" or not pasante.usuario.activo:
        raise HTTPException(
            status_code=422, detail="El pasante debe estar académicamente activo."
        )

    turno = db.scalar(
        select(TipoTurno)
        .where(TipoTurno.id_tipo_turno == datos.id_tipo_turno)
        .with_for_update(read=True)
    )

    if turno is None or not turno.activo:
        raise HTTPException(
            status_code=404, detail="El tipo de turno no está disponible."
        )

    if turno.hora_entrada is None or turno.hora_salida is None:
        raise HTTPException(
            status_code=422, detail="El turno no tiene horas configuradas."
        )

    inicio = datetime.combine(datos.fecha, turno.hora_entrada, tzinfo=ZONA)

    fin = datetime.combine(datos.fecha, turno.hora_salida, tzinfo=ZONA)

    # La fecha elegida corresponde a la entrada. Una guardia de 20:00 a 08:00 termina al día
    # siguiente.
    if turno.cruza_medianoche:
        fin += timedelta(days=1)

    if fin <= inicio or fin - inicio > timedelta(days=1):
        raise HTTPException(
            status_code=422, detail="La duración del turno no es válida."
        )

    if origen == "IMPORTADO" and db.scalar(
        select(Horario.id_horario).where(
            Horario.id_pasante == datos.id_pasante,
            Horario.activo.is_(True),
            Horario.fecha_hora_inicio
            >= datetime.combine(datos.fecha, datetime.min.time(), ZONA),
            Horario.fecha_hora_inicio
            < datetime.combine(
                datos.fecha + timedelta(days=1), datetime.min.time(), ZONA
            ),
        )
    ):
        raise HTTPException(
            409, "Ya existe una asignación para ese día. Revisa el calendario."
        )
    # El fin es exclusivo. Una guardia que termina a las 00:00 no ocupa el día siguiente.
    ultimo_dia = (fin - timedelta(microseconds=1)).date()

    if inicio.date() < pasante.fecha_inicio or ultimo_dia > pasante.fecha_fin:
        raise HTTPException(
            status_code=422,
            detail=f"El turno debe estar dentro del período académico ({pasante.fecha_inicio} a {pasante.fecha_fin}). Selecciona otra fecha o un turno más corto.",
        )

    # Dos turnos pueden tocarse en un extremo. Al editar se excluye el turno que se sustituye.
    conflicto = db.scalar(
        select(Horario).where(
            Horario.id_pasante == datos.id_pasante,
            Horario.activo.is_(True),
            Horario.id_horario != (edicion.id_horario if edicion else 0),
            Horario.fecha_hora_inicio < fin,
            Horario.fecha_hora_fin > inicio,
        )
    )

    if conflicto:
        raise HTTPException(
            status_code=409,
            detail="El pasante ya tiene un turno superpuesto. Selecciona una jornada compatible o consulta el calendario actualizado.",
        )

    inicio_comida = None
    fin_comida = None

    # Calcular período de alimentación
    if datos.hora_inicio_alimentacion is not None:
        inicio_comida = datetime.combine(
            datos.fecha, datos.hora_inicio_alimentacion, tzinfo=ZONA
        )

        if inicio_comida < inicio:
            inicio_comida += timedelta(days=1)

        fin_comida = datetime.combine(
            inicio_comida.date(), datos.hora_fin_alimentacion, tzinfo=ZONA
        )

        if fin_comida <= inicio_comida:
            fin_comida += timedelta(days=1)

        if not (inicio <= inicio_comida < fin_comida <= fin):
            raise HTTPException(
                status_code=422, detail="La alimentación debe estar dentro del turno."
            )

    # Se conserva la restricción de unicidad y el registro original antes de modificarlo.
    existente = db.scalar(
        select(Horario)
        .where(
            Horario.id_pasante == datos.id_pasante, Horario.fecha_hora_inicio == inicio
        )
        .with_for_update()
    )
    if existente and existente != edicion:
        # Solo se puede reasignar un inicio cancelado sin marcas. El historial sigue vinculado al
        # mismo identificador.
        reutilizable = db.scalar(
            text("""SELECT EXISTS(SELECT 1 FROM doc_versiones
             WHERE id_horario=:id AND accion='CANCELAR') AND NOT EXISTS (
             SELECT 1 FROM doc_marcas WHERE id_horario=:id)"""),
            dict(id=existente.id_horario),
        )
        if (
            edicion
            or existente.activo
            or not reutilizable
            or inicio <= datetime.now(ZONA)
        ):
            raise HTTPException(
                409,
                "Otro registro conserva este inicio. Selecciona otro horario o revisa el historial.",
            )
        edicion = existente

    valores = dict(
        id_pasante=datos.id_pasante,
        id_tipo_turno=datos.id_tipo_turno,
        fecha_hora_inicio=inicio,
        fecha_hora_fin=fin,
        inicio_alimentacion=inicio_comida,
        fin_alimentacion=fin_comida,
        servicio=datos.servicio or pasante.servicio,
        grupo=datos.grupo,
        observaciones=datos.observaciones,
        origen=origen,
        estado="BORRADOR",
        activo=True,
        creado_por=id_administrador,
    )

    if edicion:
        versionar(
            db, edicion, id_administrador, "EDITAR" if edicion.activo else "REASIGNAR"
        )
        valores.pop("creado_por")
        for campo, valor in valores.items():
            setattr(edicion, campo, valor)
        horario = edicion
    else:
        horario = Horario(**valores)
    try:
        db.add(horario)
        # El lote necesita detectar conflictos entre sus propias filas antes de confirmar el
        # conjunto.
        db.flush()
        if confirmar:
            auditar(db, id_administrador, "CREAR", "Horarios", str(horario.id_horario))
            db.commit()
        db.refresh(horario)

    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="No se pudo guardar por una restricción de datos. Actualiza el calendario y verifica si el turno ya existe.",
        ) from exc
    except Exception:
        db.rollback()
        raise

    return horario


# Incluye toda jornada que toque el mes, incluso una guardia iniciada la noche del mes anterior.
def listar_horarios(db: Session, anio: int, mes: int):

    inicio = datetime(anio, mes, 1, tzinfo=ZONA)

    if mes == 12:
        fin = datetime(anio + 1, 1, 1, tzinfo=ZONA)
    else:
        fin = datetime(anio, mes + 1, 1, tzinfo=ZONA)

    consulta = (
        select(Horario)
        .options(joinedload(Horario.tipo_turno))
        .where(
            Horario.activo.is_(True),
            Horario.fecha_hora_inicio < fin,
            Horario.fecha_hora_fin > inicio,
        )
        .order_by(Horario.fecha_hora_inicio, Horario.id_pasante)
    )

    return db.scalars(consulta).all()


# Comprueba que un turno todavía se pueda editar o eliminar.
def modificable(db, id: int, *, retiro: RetiroHorario | None = None):
    # El lector QR y los ajustes toman el mismo bloqueo de PostgreSQL. Primero se
    # obtiene el turno y luego se comprueban las marcas que pudieron llegar en la espera.
    h = db.scalar(select(Horario).where(Horario.id_horario == id).with_for_update())
    if not h or not h.activo:
        raise HTTPException(
            409, "El horario ya no está disponible. Actualiza el calendario."
        )
    if retiro and (
        retiro.inicio != h.fecha_hora_inicio
        or retiro.estado != h.estado
        or retiro.id_tipo_turno != h.id_tipo_turno
    ):
        raise HTTPException(
            409, "El horario cambió. Actualiza el calendario antes de eliminarlo."
        )
    if db.scalar(
        text("""SELECT EXISTS(SELECT 1 FROM doc_marcas WHERE id_horario=:id)
                    OR EXISTS(SELECT 1 FROM doc_ajustes WHERE id_horario=:id)"""),
        dict(id=id),
    ):
        raise HTTPException(
            409,
            "Esta jornada tiene marcas o ajustes. Revisa el registro en Asistencia.",
        )
    ahora = datetime.now(ZONA)
    if h.fecha_hora_inicio <= ahora:
        if retiro is None:
            raise HTTPException(
                409, "Solo se permite editar turnos futuros sin marcas."
            )
        if h.estado == "PUBLICADO":
            if h.fecha_hora_fin <= ahora:
                raise HTTPException(
                    409,
                    "La jornada publicada ya terminó. Revisa las novedades en Asistencia.",
                )
            if not retiro.confirmar_en_curso:
                raise HTTPException(
                    409,
                    "El turno ya empezó. Vuelve a abrirlo y confirma su eliminación.",
                )
    return h


# La baja quita el turno de todos los calendarios y conserva su versión en Auditoría.
# Las llamadas antiguas sin confirmación siguen limitadas a jornadas futuras.
def cancelar_horario(db: Session, id: int, retiro: RetiroHorario | None, admin):
    h = modificable(db, id, retiro=retiro)
    versionar(db, h, admin.id_usuario, "CANCELAR")
    h.activo = False
    descripcion = f"Horario {id} · {h.estado} · inicio {h.fecha_hora_inicio.astimezone(ZONA):%d/%m/%Y %H:%M}"
    auditar(db, admin.id_usuario, "CANCELAR", "Horarios", descripcion)
    return guardar(db)


# Mantiene al titular y vuelve a validar el horario con las mismas reglas que se usan al crear
# un turno.
def editar_horario(db: Session, id: int, datos: HorarioCrear, admin):
    db.scalar(
        select(Pasante).where(Pasante.id_pasante == datos.id_pasante).with_for_update()
    )
    h = modificable(db, id)
    if datos.id_pasante != h.id_pasante:
        raise HTTPException(422, "El turno debe conservar al titular.")
    turno = db.get(TipoTurno, datos.id_tipo_turno)
    if not turno or not turno.hora_entrada:
        raise HTTPException(422, "Selecciona un turno con entrada configurada.")
    if datetime.combine(datos.fecha, turno.hora_entrada, ZONA) <= datetime.now(ZONA):
        raise HTTPException(422, "La nueva jornada debe ser futura.")
    nuevo = registrar_horario(db, datos, admin.id_usuario, confirmar=False, edicion=h)
    auditar(db, admin.id_usuario, "SUSTITUIR", "Horarios", f"{id} a {nuevo.id_horario}")
    db.commit()
    return nuevo


# Versiones anteriores de un turno, de la más reciente a la más antigua.
def listar_versiones(db: Session, id: int):
    return (
        db.execute(
            text("""SELECT v.id,v.fecha,v.accion,u.nombres||' '||u.apellidos AS autor,
            anterior->>'estado' AS estado,anterior->>'fecha_hora_inicio' AS inicio,
            anterior->>'fecha_hora_fin' AS fin,t.codigo,anterior->>'grupo' AS grupo,
            anterior->>'servicio' AS servicio FROM doc_versiones v JOIN usuarios u ON v.responsable=u.id_usuario
            JOIN tipos_turno t ON (anterior->>'id_tipo_turno')::bigint=t.id_tipo_turno
            WHERE id_horario=:id ORDER BY v.id DESC"""),
            dict(id=id),
        )
        .mappings()
        .all()
    )
