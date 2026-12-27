from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.pasante import Pasante
from app.models.usuario import Usuario
from app.models.rol import Rol

from app.schemas.pasante import (
    PasanteCrear,
    PasanteRespuesta
)


# Registrar ficha académica
# Vincula una única ficha académica a una cuenta activa con rol PASANTE. El bloqueo evita altas
# simultáneas para la misma cuenta.
def registrar_pasante(
    db: Session,
    datos: PasanteCrear, admin_id: int
):

    usuario = db.get(
        Usuario,
        datos.id_usuario,with_for_update=True
    )

    # Verificar que el usuario exista
    if usuario is None:
        raise HTTPException(
            status_code=404,
            detail="Usuario no encontrado"
        )

    # Verificar que tenga el rol PASANTE
    if usuario.rol.nombre != "PASANTE":
        raise HTTPException(
            status_code=400,
            detail="El usuario no tiene el rol PASANTE"
        )

    # Verificar que la cuenta esté activa
    if not usuario.activo:
        raise HTTPException(
            status_code=400,
            detail="El usuario está inactivo"
        )

    # Evitar registros duplicados
    existente = db.scalar(
        select(Pasante).where(
            Pasante.id_usuario == datos.id_usuario
        )
    )

    if existente is not None:
        raise HTTPException(
            status_code=409,
            detail="El pasante ya tiene una ficha académica"
        )

    nuevo_pasante = Pasante(
        **datos.model_dump()
    )

    try:
        db.add(nuevo_pasante)
        db.flush()
        from app.services.asistencia_service import auditar
        auditar(db,admin_id,'CREAR','Pasantes',str(nuevo_pasante.id_pasante))
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="No se pudo registrar la ficha académica"
        )

    db.refresh(nuevo_pasante)

    return nuevo_pasante


# Consultar pasantes registrados
def listar_pasantes(db: Session):

    consulta = (
        select(Pasante, Usuario)
        .join(
            Usuario,
            Pasante.id_usuario == Usuario.id_usuario
        )
        .join(
            Rol,
            Usuario.id_rol == Rol.id_rol
        )
        .where(
            Rol.nombre == "PASANTE"
        )
        .order_by(
            Usuario.apellidos,
            Usuario.nombres
        )
    )

    resultado = db.execute(consulta).all()

    pasantes = []

    for ficha, usuario in resultado:

        datos = PasanteRespuesta.model_validate(
            ficha
        ).model_dump()

        datos.update({
            "cedula": usuario.cedula,
            "nombres": usuario.nombres,
            "apellidos": usuario.apellidos,
            "tiene_foto": bool(usuario.fotografia),
            "correo": usuario.correo
        })

        pasantes.append(datos)

    return pasantes