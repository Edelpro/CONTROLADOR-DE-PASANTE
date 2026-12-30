"""Protección de las contraseñas. Solo se guarda su huella, nunca el texto."""

from pwdlib import PasswordHash

# Configuración del algoritmo de seguridad
password_hash = PasswordHash.recommended()


# Generar una contraseña protegida
def generar_hash(password: str) -> str:

    return password_hash.hash(password)


# Verificar la contraseña al iniciar sesión
# El verificador compara la clave recibida con el valor protegido que pertenece a la cuenta
# seleccionada.
def verificar_password(password: str, hash_guardado: str) -> bool:

    return password_hash.verify(password, hash_guardado)
