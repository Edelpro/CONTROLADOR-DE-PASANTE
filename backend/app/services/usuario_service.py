from app.services.foto import foto_segura
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException

from app.models.usuario import Usuario
from app.models.rol import Rol
from app.schemas.usuario import UsuarioRegistro
from app.core.seguridad import generar_hash


# Normaliza los datos y comprueba el rol y los duplicados antes de crear la cuenta. El alta y la
# auditoría se confirman juntas.
def registrar_usuario(
    db: Session,
    datos: UsuarioRegistro, admin_id: int
):

    # Buscar el rol seleccionado
    rol = db.scalar(
        select(Rol).where(
            Rol.nombre == datos.rol,
            Rol.activo.is_(True)
        )
    )

    if rol is None:
        raise HTTPException(
            status_code=400,
            detail="El rol no existe o está inactivo"
        )

    # Normalizar información
    nombres = datos.nombres.strip().upper()
    apellidos = datos.apellidos.strip().upper()
    correo = str(datos.correo).strip().lower()

    if len(nombres) < 2 or len(apellidos) < 2:
        raise HTTPException(
            status_code=422,
            detail="Nombres o apellidos inválidos"
        )

    # Buscar registros duplicados
    existente = db.scalar(
        select(Usuario).where(
            or_(
                Usuario.cedula == datos.cedula,
                Usuario.usuario == datos.cedula,
                func.lower(Usuario.correo) == correo
            )
        )
    )

    if existente:
        raise HTTPException(
            status_code=409,
            detail="La cédula o el correo ya están registrados"
        )

    # Proteger la contraseña
    password_protegido = generar_hash(
        datos.password.get_secret_value()
    )

    # Crear el nuevo usuario
    nuevo_usuario = Usuario(
        cedula=datos.cedula,
        nombres=nombres,
        apellidos=apellidos,
        correo=correo,
        usuario=datos.cedula,
        password_hash=password_protegido,
        fotografia=foto_segura(datos.fotografia),
        id_rol=rol.id_rol,
        activo=True
    )

    # Guardar en PostgreSQL
    try:
        db.add(nuevo_usuario)
        db.flush()
        from app.services.asistencia_service import auditar
        auditar(db,admin_id,'CREAR','Usuarios',str(nuevo_usuario.id_usuario))
        db.commit()
        db.refresh(nuevo_usuario)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Conflicto al registrar el usuario"
        )

    return nuevo_usuario

def listar_usuarios(db: Session):
    consulta = (
        select(
            Usuario.id_usuario,
            Usuario.cedula,
            Usuario.nombres,
            Usuario.apellidos,
            Usuario.correo,
            Rol.nombre.label("rol"),
            Usuario.fotografia.is_not(None).label("tiene_foto"),
            Usuario.activo
        )
        .join(Rol, Usuario.id_rol == Rol.id_rol)
        .where(Rol.nombre.in_(["PASANTE", "GUARDIA"]))
        .order_by(Usuario.apellidos, Usuario.nombres, Usuario.id_usuario)
    )
    return [dict(fila) for fila in db.execute(consulta).mappings()]
