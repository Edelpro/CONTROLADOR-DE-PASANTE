"""Mensajes claros para los datos mal escritos y comprobación de la cédula ecuatoriana."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

CAMPOS = {
    "usuario": "Usuario",
    "cedula": "Cédula",
    "nombres": "Nombres",
    "apellidos": "Apellidos",
    "correo": "Correo electrónico",
    "password": "Contraseña",
    "rol": "Rol",
    "id_usuario": "Pasante",
    "universidad": "Universidad",
    "carrera": "Carrera",
    "servicio": "Servicio hospitalario",
    "tutor": "Tutor responsable",
    "fecha_inicio": "Fecha de inicio",
    "fecha_fin": "Fecha de finalización",
    "estado_academico": "Estado académico",
    "body": "Formulario",
    "id_pasante": "Pasante",
    "id_tipo_turno": "Tipo de turno",
    "fecha": "Fecha del turno",
    "hora_inicio_alimentacion": "Inicio de alimentación",
    "hora_fin_alimentacion": "Fin de alimentación",
    "grupo": "Grupo",
    "observaciones": "Observaciones",
    "anio": "Año",
    "mes": "Mes",
}


# Traduce los errores de los esquemas a mensajes por campo para que el formulario pueda señalar
# el dato que debe corregirse.
async def responder_validacion(request: Request, exc: RequestValidationError):
    errores = []
    # La ruta declarada no cambia al montar la API en /api ni al editar un registro por su número.
    ruta = getattr(request.scope.get("route"), "path", request.url.path)
    for error in exc.errors():
        tipo = error.get("type", "")
        ubicacion = error.get("loc", ())
        campo = str(ubicacion[-1]) if ubicacion else "body"
        contexto = error.get("ctx") or {}
        if tipo == "value_error" and campo == "body" and ruta.startswith("/pasantes"):
            campo = "fecha_fin"
            mensaje = "Debe ser igual o posterior a la fecha de inicio."
        elif tipo == "value_error" and campo == "body" and ruta.startswith("/horarios"):
            campo = "hora_fin_alimentacion"
            mensaje = (
                "Completa ambas horas de alimentación y verifica que sean diferentes."
            )
        elif campo in ("id_pasante", "id_tipo_turno") and tipo != "missing":
            mensaje = "Selecciona una opción disponible."
        elif campo == "fecha" and tipo != "missing":
            mensaje = "Introduce una fecha válida."
        elif (
            campo in ("hora_inicio_alimentacion", "hora_fin_alimentacion")
            and tipo != "missing"
        ):
            mensaje = "Introduce una hora válida."
        elif tipo == "missing":
            mensaje = "Este campo es obligatorio."

        elif campo == "cedula" and tipo == "string_pattern_mismatch":
            mensaje = "Escribe exactamente 10 números, sin espacios."

        elif campo == "cedula" and tipo == "value_error":
            mensaje = str(contexto.get("error", "Revisa el número de cédula."))
        elif tipo in ("string_too_short", "too_short"):
            minimo = contexto.get("min_length", 2)
            mensaje = f"Escribe al menos {minimo} caracteres."
        elif tipo in ("string_too_long", "too_long"):
            maximo = contexto.get("max_length", "")
            mensaje = f"No debe superar {maximo} caracteres."
        elif campo == "correo":
            mensaje = "Escribe un correo electrónico válido."
        elif campo in ("fecha_inicio", "fecha_fin"):
            mensaje = "Selecciona una fecha válida en el calendario."
        elif campo == "id_usuario":
            mensaje = "Selecciona un usuario pasante disponible."
        elif tipo == "literal_error":
            mensaje = "Selecciona una de las opciones permitidas."
        elif tipo == "extra_forbidden":
            mensaje = "El formulario contiene un campo no permitido."
            campo = "body"
        elif tipo == "json_invalid":
            mensaje = "No se pudieron leer los datos. Actualiza la página y repite."
            campo = "body"
        else:
            mensaje = "Revisa el valor ingresado."
        campo = campo if campo in CAMPOS else "body"
        errores.append({"campo": campo, "mensaje": f"{CAMPOS[campo]}: {mensaje}"})
    detalle = "Corrige lo siguiente para continuar:\n" + "\n".join(
        "• " + e["mensaje"] for e in errores
    )
    return JSONResponse(
        status_code=422, content={"detail": detalle, "errores": errores}
    )


# Comprueba provincia, tipo de identificación y dígito verificador. La cédula se trata como
# texto para conservar los ceros iniciales.
def validar_cedula_ecuatoriana(cedula: str) -> str:
    # Comprobar longitud y caracteres.
    if len(cedula) != 10 or not cedula.isascii() or not cedula.isdigit():
        raise ValueError("Escribe exactamente 10 números, sin espacios.")

    # Comprobar código territorial.
    provincia = int(cedula[:2])

    if provincia not in range(1, 25) and provincia != 30:
        raise ValueError("El código territorial de la cédula no es válido.")

    # Comprobar tercer dígito.
    if int(cedula[2]) > 5:
        raise ValueError("El tercer dígito de la cédula no es válido.")

    # Calcular el dígito verificador.
    suma = 0

    for indice in range(9):
        numero = int(cedula[indice])

        if indice % 2 == 0:
            numero *= 2

            if numero > 9:
                numero -= 9

        suma += numero

    digito_verificador = (10 - suma % 10) % 10

    if digito_verificador != int(cedula[9]):
        raise ValueError(
            "El dígito verificador es incorrecto. Revisa el número de cédula ingresado."
        )

    return cedula
