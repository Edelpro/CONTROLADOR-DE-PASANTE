from getpass import getpass
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from pydantic import ValidationError

from app.core.database import SessionLocal
from app.core.seguridad import generar_hash
from app.models import Usuario, Rol
from app.schemas.usuario import UsuarioCrear


# Prepara el primer acceso de Docencia en una instalación nueva a partir de los datos ingresados
# en la terminal.
def crear_administrador():

    db = SessionLocal()

    try:
        # Buscar el rol administrador
        rol = db.scalar(
            select(Rol).where(
                Rol.nombre == "ADMINISTRADOR",
                Rol.activo.is_(True)
            )
        )

        if not rol:
            print("No existe un rol administrador activo")
            return

        # Solicitar información
        print("CREACIÓN DEL ADMINISTRADOR")

        cedula = input("Cédula: ").strip()
        nombres = input("Nombres: ").strip()
        apellidos = input("Apellidos: ").strip()
        correo = input("Correo: ").strip().lower()
        usuario = input("Usuario: ").strip().lower()

        password = getpass("Contraseña: ")
        confirmar = getpass("Confirmar contraseña: ")

        if password != confirmar:
            print("Las contraseñas no coinciden")
            return

        # Validar los datos ingresados
        datos = UsuarioCrear(
            cedula=cedula,
            nombres=nombres,
            apellidos=apellidos,
            correo=correo,
            usuario=usuario,
            password=password,
            id_rol=rol.id_rol
        )

        # Proteger la contraseña
        clave_protegida = generar_hash(datos.password)

        # Evitar crear dos administradores iniciales
        db.execute(
            text(
                "LOCK TABLE usuarios "
                "IN SHARE ROW EXCLUSIVE MODE"
            )
        )

        existente = db.scalar(
            select(Usuario).where(
                Usuario.id_rol == rol.id_rol
            )
        )

        if existente:
            print("Ya existe un administrador")
            return

        # Crear el objeto usuario
        administrador = Usuario(
            cedula=datos.cedula,
            nombres=datos.nombres,
            apellidos=datos.apellidos,
            correo=str(datos.correo),
            usuario=datos.usuario,
            password_hash=clave_protegida,
            id_rol=rol.id_rol,
            activo=True
        )

        # Guardar en PostgreSQL
        db.add(administrador)
        db.commit()

        print("Administrador creado correctamente")

    except ValidationError as error:
        db.rollback()

        for detalle in error.errors(include_input=False):
            print(detalle["loc"], detalle["msg"])

    except IntegrityError:
        db.rollback()
        print("Cédula, usuario o correo duplicado")

    except SQLAlchemyError:
        db.rollback()
        print("Error al consultar o guardar en PostgreSQL")

    finally:
        db.close()


if __name__ == "__main__":
    crear_administrador()