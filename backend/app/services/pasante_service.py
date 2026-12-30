"""Fichas académicas de los pasantes."""

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.pasante import Pasante
from app.models.rol import Rol
from app.models.usuario import Usuario
from app.schemas.pasante import PasanteBase, PasanteCrear, PasanteRespuesta
from app.services.auditoria_service import auditar, guardar
from app.services.credencial_service import revocar


# Registrar ficha académica
# Vincula una única ficha académica a una cuenta activa con rol PASANTE. El bloqueo evita altas
# simultáneas para la misma cuenta.
def registrar_pasante(db: Session, datos: PasanteCrear, admin_id: int):

    usuario = db.get(Usuario, datos.id_usuario, with_for_update=True)

    # Verificar que el usuario exista
    if usuario is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    # Verificar que tenga el rol PASANTE
    if usuario.rol.nombre != "PASANTE":
        raise HTTPException(
            status_code=400, detail="El usuario no tiene el rol PASANTE"
        )

    # Verificar que la cuenta esté activa
    if not usuario.activo:
        raise HTTPException(status_code=400, detail="El usuario está inactivo")

    # Evitar registros duplicados
    existente = db.scalar(select(Pasante).where(Pasante.id_usuario == datos.id_usuario))

    if existente is not None:
        raise HTTPException(
            status_code=409, detail="El pasante ya tiene una ficha académica"
        )

    nuevo_pasante = Pasante(**datos.model_dump())

    try:
        db.add(nuevo_pasante)
        db.flush()
        auditar(db, admin_id, "CREAR", "Pasantes", str(nuevo_pasante.id_pasante))
        db.commit()

    except IntegrityError as exc:
        db.rollback()

        raise HTTPException(
            status_code=409, detail="No se pudo registrar la ficha académica"
        ) from exc

    db.refresh(nuevo_pasante)

    return nuevo_pasante


# Consultar pasantes registrados
def listar_pasantes(db: Session):

    consulta = (
        select(Pasante, Usuario)
        .join(Usuario, Pasante.id_usuario == Usuario.id_usuario)
        .join(Rol, Usuario.id_rol == Rol.id_rol)
        .where(Rol.nombre == "PASANTE")
        .order_by(Usuario.apellidos, Usuario.nombres)
    )

    resultado = db.execute(consulta).all()

    pasantes = []

    for ficha, usuario in resultado:
        datos = PasanteRespuesta.model_validate(ficha).model_dump()

        datos.update(
            {
                "cedula": usuario.cedula,
                "nombres": usuario.nombres,
                "apellidos": usuario.apellidos,
                "tiene_foto": bool(usuario.fotografia),
                "correo": usuario.correo,
            }
        )

        pasantes.append(datos)

    return pasantes


# Comprueba que las fechas sigan cubriendo los turnos activos antes de cambiar el período
# académico.
def editar_pasante(db: Session, id: int, datos: PasanteBase, admin: Usuario):
    db.execute(
        text("SELECT id_pasante FROM doc_qr WHERE id_pasante=:id FOR UPDATE"),
        dict(id=id),
    )
    p = db.scalar(select(Pasante).where(Pasante.id_pasante == id).with_for_update())
    if not p:
        raise HTTPException(404, "Actualiza el directorio de pasantes.")
    if datos.estado_academico == "ACTIVO" and not p.usuario.activo:
        raise HTTPException(409, "Activa la cuenta antes de habilitar la ficha.")
    if db.scalar(
        text("""SELECT 1 FROM horarios WHERE id_pasante=:id AND activo AND (
         (fecha_hora_inicio AT TIME ZONE 'America/Guayaquil')::date<:inicio OR
         ((fecha_hora_fin-interval '1 microsecond') AT TIME ZONE 'America/Guayaquil')::date>:fin)"""),
        dict(id=id, inicio=datos.fecha_inicio, fin=datos.fecha_fin),
    ):
        raise HTTPException(
            409, "El período excluye turnos existentes. Revisa el calendario."
        )
    # Cambiar de estado invalida el QR. Ampliar solo la fecha final conserva la credencial que
    # todavía esté vigente.
    if p.estado_academico != datos.estado_academico:
        revocar(db, id)
    elif p.fecha_fin != datos.fecha_fin:
        db.execute(
            text("""UPDATE doc_qr SET vence=((CAST(:fin AS date)+1)::timestamp
          AT TIME ZONE 'America/Guayaquil')+interval '6 hours'
          WHERE id_pasante=:id AND cifrado IS NOT NULL AND vence>clock_timestamp()"""),
            dict(id=id, fin=datos.fecha_fin),
        )
    for campo, v in datos.model_dump().items():
        setattr(p, campo, v)
    auditar(
        db,
        admin.id_usuario,
        "EDITAR",
        "Pasantes",
        f"Ficha {id} · {datos.estado_academico}",
    )
    return guardar(db)
