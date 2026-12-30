"""Cuentas de pasantes y guardias: alta, listado, edición y cambio de contraseña."""

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.seguridad import generar_hash
from app.models.pasante import Pasante
from app.models.rol import Rol
from app.models.usuario import Usuario
from app.schemas.usuario import CambioClave, UsuarioEdicion, UsuarioRegistro
from app.services.auditoria_service import auditar, guardar
from app.services.auth_service import autenticar_usuario
from app.services.credencial_service import revocar
from app.services.foto import foto_segura, foto_visible
from app.services.sesion_service import invalidar


# Normaliza los datos y comprueba el rol y los duplicados antes de crear la cuenta. El alta y la
# auditoría se confirman juntas.
def registrar_usuario(db: Session, datos: UsuarioRegistro, admin_id: int):

    # Buscar el rol seleccionado
    rol = db.scalar(select(Rol).where(Rol.nombre == datos.rol, Rol.activo.is_(True)))

    if rol is None:
        raise HTTPException(status_code=400, detail="El rol no existe o está inactivo")

    # Normalizar información
    nombres = datos.nombres.strip().upper()
    apellidos = datos.apellidos.strip().upper()
    correo = str(datos.correo).strip().lower()

    if len(nombres) < 2 or len(apellidos) < 2:
        raise HTTPException(status_code=422, detail="Nombres o apellidos inválidos")

    # Buscar registros duplicados
    existente = db.scalar(
        select(Usuario).where(
            or_(
                Usuario.cedula == datos.cedula,
                Usuario.usuario == datos.cedula,
                func.lower(Usuario.correo) == correo,
            )
        )
    )

    if existente:
        raise HTTPException(
            status_code=409, detail="La cédula o el correo ya están registrados"
        )

    # Proteger la contraseña
    password_protegido = generar_hash(datos.password.get_secret_value())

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
        activo=True,
    )

    # Guardar en PostgreSQL
    try:
        db.add(nuevo_usuario)
        db.flush()
        auditar(db, admin_id, "CREAR", "Usuarios", str(nuevo_usuario.id_usuario))
        db.commit()
        db.refresh(nuevo_usuario)

    except IntegrityError as exc:
        db.rollback()

        raise HTTPException(
            status_code=409, detail="Conflicto al registrar el usuario"
        ) from exc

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
            Usuario.activo,
        )
        .join(Rol, Usuario.id_rol == Rol.id_rol)
        .where(Rol.nombre.in_(["PASANTE", "GUARDIA"]))
        .order_by(Usuario.apellidos, Usuario.nombres, Usuario.id_usuario)
    )
    return [dict(fila) for fila in db.execute(consulta).mappings()]


# Edita cuentas de pasantes y guardias. Los cambios de rol, contraseña o estado obligan a volver
# a iniciar sesión.
def editar_usuario(db: Session, id: int, datos: UsuarioEdicion, admin: Usuario):
    u = db.scalar(select(Usuario).where(Usuario.id_usuario == id).with_for_update())
    if not u or u.rol.nombre == "ADMINISTRADOR" or id == admin.id_usuario:
        raise HTTPException(403, "Selecciona una cuenta de pasante o guardia.")
    antes = [u.rol.nombre, u.activo]
    if u.rol.nombre != datos.rol:
        if db.scalar(select(Pasante).where(Pasante.id_usuario == id)):
            raise HTTPException(
                409,
                "Esta cuenta tiene una ficha histórica. Conserva el rol y desactívala si corresponde.",
            )
        rol = db.scalar(
            select(Rol).where(Rol.nombre == datos.rol, Rol.activo.is_(True))
        )
        if not rol:
            raise HTTPException(422, "El rol está inactivo. Revisa el catálogo.")
        u.id_rol = rol.id_rol
    if db.scalar(
        select(Usuario).where(
            Usuario.id_usuario != id,
            func.lower(Usuario.correo) == str(datos.correo).lower(),
        )
    ):
        raise HTTPException(409, "El correo está en uso. Selecciona otro.")
    u.nombres = datos.nombres.upper()
    u.apellidos = datos.apellidos.upper()
    u.correo = str(datos.correo).lower()
    u.activo = datos.activo
    if datos.fotografia:
        u.fotografia = foto_segura(datos.fotografia)
    if datos.password:
        u.intentos_fallidos = 0
        u.bloqueado_hasta = None
        u.password_hash = generar_hash(datos.password.get_secret_value())
    # Al cambiar el acceso de la cuenta, se revocan las sesiones y la credencial asociada. Una
    # edición del correo por sí sola conserva ambas.
    if datos.password or antes != [datos.rol, datos.activo]:
        invalidar(db, id)
        ficha = db.scalar(select(Pasante.id_pasante).where(Pasante.id_usuario == id))
        if ficha:
            revocar(db, ficha)
    auditar(
        db,
        admin.id_usuario,
        "EDITAR",
        "Usuarios",
        f"Cuenta {id} {antes} a {datos.rol} activo={datos.activo} clave={bool(datos.password)} foto={bool(datos.fotografia)}",
    )
    return guardar(db)


# Valida la contraseña anterior, actualiza la cuenta y revoca todas sus sesiones, incluida la
# que inició el cambio.
def cambiar_clave(db: Session, u: Usuario, datos: CambioClave):
    if not autenticar_usuario(
        db,
        u.cedula if u.rol.nombre != "ADMINISTRADOR" else u.usuario,
        datos.actual.get_secret_value(),
    ):
        raise HTTPException(
            403, "Contraseña actual incorrecta o cuenta bloqueada. Revisa tus datos."
        )
    if datos.nueva.get_secret_value() == datos.actual.get_secret_value():
        raise HTTPException(422, "Elige una contraseña distinta de la anterior.")
    u.password_hash = generar_hash(datos.nueva.get_secret_value())
    invalidar(db, u.id_usuario)
    auditar(db, u.id_usuario, "CLAVE", "Perfil", str(u.id_usuario))
    return guardar(db)


# Entrega la foto de una persona del directorio, o nada si no tiene.
def leer_foto(db: Session, id_usuario: int):
    fila = db.execute(
        select(Usuario.fotografia)
        .join(Rol, Usuario.id_rol == Rol.id_rol)
        .where(Usuario.id_usuario == id_usuario, Rol.nombre.in_(["PASANTE", "GUARDIA"]))
    ).first()
    if fila is None:
        raise HTTPException(404, "La cuenta no está en el directorio.")
    return foto_visible(fila.fotografia)
