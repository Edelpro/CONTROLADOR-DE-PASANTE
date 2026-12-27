from getpass import getpass

from app.core.database import SessionLocal
from app.services.auth_service import autenticar_usuario


db = SessionLocal()

try:
    print("CONTROL DE PASANTES HGLPS")
    print("INICIO DE SESIÓN")

    usuario = input("Usuario: ")
    password = getpass("Contraseña: ")

    resultado = autenticar_usuario(
        db,
        usuario,
        password
    )

    if resultado:
        print("ACCESO CORRECTO")
        print("Nombres:", resultado.nombres)
        print("Apellidos:", resultado.apellidos)
        print("Rol:", resultado.rol.nombre)

    else:
        print("ACCESO DENEGADO")

finally:
    db.close()