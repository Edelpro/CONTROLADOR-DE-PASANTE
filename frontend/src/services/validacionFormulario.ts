/** Revisión de formularios antes de enviarlos, con mensajes por campo. */

const nombres: Record<string, string> = {
  user: 'Cédula o usuario',
  usuario: 'Cédula o usuario',
  cedula: 'Cédula',
  nombres: 'Nombres',
  apellidos: 'Apellidos',
  correo: 'Correo electrónico',
  password: 'Contraseña',
  rol: 'Rol',
  id_usuario: 'Pasante',
  universidad: 'Universidad',
  carrera: 'Carrera',
  servicio: 'Servicio hospitalario',
  tutor: 'Tutor responsable',
  fecha_inicio: 'Fecha de inicio',
  fecha_fin: 'Fecha de finalización',
  estado_academico: 'Estado académico',
}

type Campo =
  | HTMLInputElement
  | HTMLSelectElement
  | HTMLTextAreaElement

// Limpiar la marca de error cuando el usuario corrige un campo.
export function limpiarMarca(event: { target: EventTarget }) {
  if (event.target instanceof HTMLElement) {
    event.target.removeAttribute('aria-invalid')

    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      event.target.setCustomValidity('')
    }
  }
}

// Marcar un campo que contiene un error.
export function marcarCampo(
  formulario: HTMLFormElement,
  nombre: string
) {
  const campo = Array.from(formulario.elements).find(e =>
    (e instanceof HTMLInputElement ||
      e instanceof HTMLSelectElement ||
      e instanceof HTMLTextAreaElement) &&
    (e.name === nombre || e.id === nombre)
  )

  if (campo instanceof HTMLElement) {
    campo.setAttribute('aria-invalid', 'true')
  }

  return campo instanceof HTMLElement ? campo : undefined
}

/**
 * Comprueba los componentes y el dígito verificador antes del envío. La API vuelve a validar la
 * cédula al recibirla.
 */
export function validarCedulaEcuatoriana(
  cedula: string
): string {
  if (!/^[0-9]{10}$/.test(cedula)) {
    return 'Escribe exactamente 10 números, sin espacios.'
  }

  const provincia = Number(cedula.slice(0, 2))

  if ((provincia < 1 || provincia > 24) && provincia !== 30) {
    return 'El código territorial de la cédula no es válido.'
  }

  if (Number(cedula[2]) > 5) {
    return 'El tercer dígito de la cédula no es válido.'
  }

  let suma = 0

  for (let i = 0; i < 9; i++) {
    let numero = Number(cedula[i])

    if (i % 2 === 0) {
      numero *= 2

      if (numero > 9) {
        numero -= 9
      }
    }

    suma += numero
  }

  const verificador = (10 - suma % 10) % 10

  if (verificador !== Number(cedula[9])) {
    return 'El dígito verificador es incorrecto. Revisa tu cédula.'
  }

  return ''
}

/** Reúne los errores sin repetirlos y marca los campos para guiar al usuario al primero que debe corregir. */
export function validarFormulario(
  formulario: HTMLFormElement
): string {
  const problemas: string[] = []
  let primero: Campo | undefined

  const campos = Array.from(formulario.elements).filter(
    (e): e is Campo =>
      e instanceof HTMLInputElement ||
      e instanceof HTMLSelectElement ||
      e instanceof HTMLTextAreaElement
  )

  function agregar(campo: Campo, mensaje: string) {
    campo.setAttribute('aria-invalid', 'true')
    primero ??= campo

    if (!problemas.includes(mensaje)) {
      problemas.push(mensaje)
    }
  }

  // Revisar individualmente todos los campos.
  for (const campo of campos) {
    campo.removeAttribute('aria-invalid')
    campo.setCustomValidity('')

    if (
      campo.disabled ||
      ['file', 'hidden', 'button', 'submit', 'reset'].includes(campo.type)
    ) {
      continue
    }

    const clave = campo.name || campo.id
    const etiqueta = nombres[clave] || 'Campo'
    const v = campo.validity

    if (
      v.valueMissing ||
      (campo.required &&
        campo.type !== 'radio' &&
        !campo.value.trim())
    ) {
      agregar(campo, etiqueta + ': completa este campo.')

    } else if (v.patternMismatch) {
      agregar(
        campo,
        clave === 'cedula'
          ? 'Cédula: escribe exactamente 10 números, sin espacios.'
          : etiqueta + ': revisa el formato.'
      )

    } else if (v.typeMismatch) {
      agregar(
        campo,
        etiqueta + ': escribe un correo válido, por ejemplo nombre@correo.com.'
      )

    } else if (
      campo instanceof HTMLInputElement &&
      campo.minLength > 0 &&
      (clave === 'password'
        ? campo.value.length
        : campo.value.trim().length) < campo.minLength &&
      campo.value
    ) {
      agregar(
        campo,
        etiqueta + ': escribe al menos ' +
        campo.minLength + ' caracteres.'
      )

    } else if (v.tooLong) {
      agregar(campo, etiqueta + ': el texto es demasiado largo.')

    } else if (!v.valid) {
      agregar(campo, etiqueta + ': revisa el valor ingresado.')

    } else if (clave === 'cedula' && campo.value) {
      const errorCedula = validarCedulaEcuatoriana(campo.value)

      if (errorCedula) {
        agregar(campo, 'Cédula: ' + errorCedula)
      }

    } else if (
      clave === 'user' &&
      /^\d+$/.test(campo.value.trim()) &&
      campo.value.trim().length !== 10
    ) {
      agregar(campo, 'Cédula: escribe exactamente 10 números.')
    }
  }

  // Validar las fechas después de revisar todos los campos.
  const inicio = campos.find(c => c.name === 'fecha_inicio')
  const fin = campos.find(c => c.name === 'fecha_fin')

  if (inicio?.value && fin?.value && fin.value < inicio.value) {
    agregar(
      fin,
      'Fecha de finalización: debe ser igual o posterior a la fecha de inicio.'
    )
  }

  // Mostrar el primer error encontrado.
  if (primero) {
    // Se muestra el primer problema en su campo y se conserva la lista completa para el aviso del
    // formulario.
    primero.setCustomValidity(problemas[0])
    primero.focus()
    primero.reportValidity()
  }

  // Devolver todos los errores encontrados.
  return problemas.length
    ? 'Corrige lo siguiente para continuar:\n' +
      problemas.map(p => '• ' + p).join('\n')
    : ''
}
