"""Acceso inicial y recuperación desde la consola del servidor de Docencia."""

import argparse
import os
import sys
from getpass import getpass
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import func, or_, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.core.database import SessionLocal
from app.core.seguridad import generar_hash
from app.models import Rol, Usuario
from app.services.sesion_service import invalidar
from app.services.auth_service import autenticar_usuario
from app.schemas.usuario import UsuarioCrear
from app.services.asistencia_service import auditar

ROLES_SQL = Path(__file__).resolve().parents[1] / "database" / "roles.sql"


def estado(db):
    """Consulta el directorio sin mostrar cédulas, correos ni contraseñas."""
    filas = db.execute(
        select(Rol.nombre, Rol.activo, func.count(Usuario.id_usuario))
        .outerjoin(Usuario, Usuario.id_rol == Rol.id_rol)
        .group_by(Rol.id_rol)
        .order_by(Rol.nombre)
    )
    if not filas:
        print("El catálogo está vacío. Completa primero los roles.")
    for nombre, activo, total in filas:
        print(f"{nombre}: {total} cuenta(s) · rol {'activo' if activo else 'inactivo'}")
    cuentas = db.scalars(
        select(Usuario).join(Rol).where(Rol.nombre == "ADMINISTRADOR")
    ).all()
    if not cuentas:
        print("Puedes crear el primer administrador cuando el rol esté activo.")
    for cuenta in cuentas:
        alias = cuenta.usuario if not cuenta.usuario.isdigit() else "usa tu cédula"
        print(
            f"Administrador: {alias} · cuenta {'activa' if cuenta.activo else 'inactiva'}"
        )


def nueva_clave():
    clave = getpass("Nueva contraseña (8 a 128 caracteres): ")
    if not 8 <= len(clave) <= 128 or not clave.strip():
        raise ValueError("Usa entre 8 y 128 caracteres y evita una clave en blanco.")
    if clave != getpass("Confirma la contraseña: "):
        raise ValueError("Las contraseñas no coinciden.")
    return clave


def rol_admin(db):
    rol = db.scalar(select(Rol).where(Rol.nombre == "ADMINISTRADOR"))
    if not rol:
        raise ValueError(
            "Falta el rol ADMINISTRADOR. Ejecuta la opción de completar roles."
        )
    if not rol.activo:
        raise ValueError(
            "El rol ADMINISTRADOR está inactivo. Consulta al responsable de PostgreSQL."
        )
    return rol


def leer_alias(mensaje, anterior=None):
    alias = input(mensaje).strip().lower()
    if not alias and anterior:
        return anterior
    # El acceso web reserva los identificadores numéricos para las cédulas.
    if not 4 <= len(alias) <= 50 or alias.isdigit() or any(c.isspace() for c in alias):
        raise ValueError(
            "Elige un usuario de 4 a 50 caracteres, sin espacios y no solo números."
        )
    return alias


def autorizar_alta():
    # Reutiliza el acceso habitual, incluidos los límites de intentos y el bloqueo temporal.
    usuario = input("Tu usuario de administrador actual: ").strip()
    with SessionLocal() as db:
        titular = autenticar_usuario(db, usuario, getpass("Tu contraseña actual: "))
        if titular is None or titular.rol.nombre != "ADMINISTRADOR":
            raise ValueError(
                "Se necesita una cuenta de administrador activa con su clave actual."
            )
        return titular.id_usuario, titular.password_hash


def crear_administrador(db, autorizacion=None):
    rol = rol_admin(db)
    consulta = select(Usuario.id_usuario).where(Usuario.id_rol == rol.id_rol)
    if autorizacion is None and db.scalar(consulta) is not None:
        raise ValueError(
            "Ya existe un administrador. Usa la opción de recuperar acceso."
        )

    alias = leer_alias("Usuario nuevo (4 a 50 caracteres): ")
    datos = UsuarioCrear(
        usuario=alias,
        cedula=input("Cédula: ").strip(),
        nombres=input("Nombres: ").strip(),
        apellidos=input("Apellidos: ").strip(),
        correo=input("Correo: ").strip().lower(),
        id_rol=rol.id_rol,
        password=nueva_clave(),
    )
    protegida = generar_hash(datos.password)

    if autorizacion is None:
        # El bloqueo impide dos altas iniciales simultáneas.
        db.execute(text("LOCK TABLE usuarios IN SHARE ROW EXCLUSIVE MODE"))
        if db.scalar(consulta) is not None:
            raise ValueError("Otro operador ya creó el administrador.")
    else:
        if (
            input(
                "Para otorgar permisos de administrador a "
                + alias
                + " escribe AUTORIZAR: "
            ).strip()
            != "AUTORIZAR"
        ):
            raise ValueError("Operación cancelada.")
        # Verificamos de nuevo los permisos y la vigencia de la clave al confirmar el alta.
        responsable, firma = autorizacion
        autor = db.scalar(
            consulta.where(
                Usuario.id_usuario == responsable,
                Usuario.activo.is_(True),
                Usuario.password_hash == firma,
            ).with_for_update()
        )
        if autor is None:
            raise ValueError(
                "La cuenta que autorizó el alta cambió. Vuelve a iniciar sesión."
            )

    cuenta = Usuario(
        **datos.model_dump(exclude={"password"}),
        password_hash=protegida,
        activo=True,
    )
    db.add(cuenta)
    db.flush()
    auditar(
        db,
        autorizacion[0] if autorizacion else cuenta.id_usuario,
        "CREAR",
        "Usuarios",
        f"Administrador adicional {cuenta.id_usuario} desde consola"
        if autorizacion
        else "Alta inicial desde la consola local",
    )
    return f"Administrador creado. Inicia sesión con {alias} o con tu cédula."


def recuperar(db):
    """Solo para el operador con acceso al servidor y a su configuración de PostgreSQL."""
    rol = rol_admin(db)
    usuario = input("Alias o cédula del administrador: ").strip().lower()
    correo = input("Correo registrado del administrador: ").strip().lower()
    consulta = select(Usuario).where(
        Usuario.id_rol == rol.id_rol,
        Usuario.activo.is_(True),
        or_(Usuario.usuario == usuario, Usuario.cedula == usuario),
        func.lower(Usuario.correo) == correo,
    )
    cuenta = db.execute(consulta).scalar_one_or_none()
    if cuenta is None:
        raise ValueError(
            "Revisa la cuenta y el correo. Deben coincidir con un administrador activo."
        )
    if (
        input(
            "Para cambiar la clave y cerrar sus sesiones escribe RESTABLECER: "
        ).strip()
        != "RESTABLECER"
    ):
        raise ValueError("Operación cancelada.")

    id_cuenta = cuenta.id_usuario
    alias_previo = cuenta.usuario
    alias = leer_alias("Nuevo usuario (Enter para conservar el actual): ", alias_previo)
    clave_previa = cuenta.password_hash
    nueva = generar_hash(nueva_clave())
    # No se mantiene un bloqueo mientras el operador escribe. Al guardar se vuelve a
    # comprobar la identidad para no pisar una contraseña modificada desde otro equipo.
    actual = db.scalar(
        consulta.where(Usuario.id_usuario == id_cuenta)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if (
        actual is None
        or actual.password_hash != clave_previa
        or actual.usuario != alias_previo
    ):
        raise ValueError("La cuenta cambió. Vuelve a consultar el estado.")
    actual.usuario = alias
    actual.password_hash = nueva
    actual.intentos_fallidos = 0
    actual.bloqueado_hasta = None
    invalidar(db, actual.id_usuario)
    auditar(
        db,
        actual.id_usuario,
        "RESTABLECER",
        "Usuarios",
        "Recuperación desde consola local"
        + (" con cambio de usuario" if alias != alias_previo else ""),
    )
    return f"Acceso actualizado. Sesiones anteriores cerradas. Inicia sesión con {alias} y tu nueva clave."


def es_operador_local():
    """El correo y la cédula identifican al titular. El permiso de recuperación lo otorga el servidor."""
    if os.name == "nt":
        from ctypes import windll

        return bool(windll.shell32.IsUserAnAdmin())
    return os.geteuid() == 0


def ejecutar(opcion):
    if opcion != "--estado" and not sys.stdin.isatty():
        raise ValueError("Abre la herramienta en una terminal local interactiva.")
    if opcion != "--estado" and not es_operador_local():
        raise ValueError(
            "Abre Administrar-Docencia.cmd con clic derecho y Ejecutar como administrador en la PC del servidor."
        )
    autorizacion = autorizar_alta() if opcion == "--adicional" else None
    with SessionLocal.begin() as db:
        db.execute(text("SET LOCAL lock_timeout = '5s'"))
        print("Base de datos:", db.scalar(text("SELECT current_database()")))
        if opcion == "--estado":
            estado(db)
            return
        if opcion == "--roles":
            # PostgreSQL omite los nombres existentes, incluso si están deshabilitados.
            db.execute(text(ROLES_SQL.read_text(encoding="utf-8-sig")))
            estado(db)
            mensaje = "Roles comprobados. Se conservaron las cuentas y los estados existentes."
        elif opcion == "--recuperar":
            mensaje = recuperar(db)
        elif opcion in ("--crear", "--adicional"):
            mensaje = crear_administrador(db, autorizacion)
        else:
            raise ValueError("Opción desconocida.")
    print(mensaje)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    grupo = parser.add_mutually_exclusive_group()
    for flag, ayuda in [
        ("--adicional", "Crear otro administrador previa autenticación"),
        ("--menu", "Mostrar el menú local de administración"),
        ("--estado", "Consultar roles y alias de administración"),
        ("--roles", "Agregar únicamente los roles que falten"),
        ("--crear", "Crear el primer administrador"),
        ("--recuperar", "Restablecer el acceso del administrador existente"),
    ]:
        grupo.add_argument(
            flag, dest="opcion", action="store_const", const=flag, help=ayuda
        )
    args = parser.parse_args()
    try:
        opcion = args.opcion
        if opcion == "--menu":
            ejecutar("--estado")
            print("\n1. Cambiar usuario y contraseña del administrador actual")
            print("2. Crear primer administrador en una instalación nueva")
            print("3. Completar roles faltantes en PostgreSQL")
            print("4. Crear otro administrador con autorización")
            print("0. Salir")
            seleccion = input("Elige una opción: ").strip()
            if seleccion == "0":
                return 0
            opcion = {
                "1": "--recuperar",
                "2": "--crear",
                "3": "--roles",
                "4": "--adicional",
            }.get(seleccion)
            if not opcion:
                raise ValueError("Opción inválida.")
        ejecutar(opcion or "--crear")
    except ValidationError as error:
        for detalle in error.errors(include_input=False):
            print(detalle["loc"][0], detalle["msg"])
        return 1
    except (ValueError, EOFError, KeyboardInterrupt) as exc:
        print(str(exc) or "Operación cancelada.")
        return 1
    except IntegrityError:
        print("Ya existe la cédula, el usuario o el correo. Revisa la cuenta.")
        return 1
    except SQLAlchemyError:
        print(
            "Revisa la conexión y los permisos en PostgreSQL. Verifica el esquema y las migraciones."
        )
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
