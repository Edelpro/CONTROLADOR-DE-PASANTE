/** Comunicación con el servidor y mensajes de error que entiende cualquier persona. */

/** Error del servidor con los campos del formulario que hay que corregir. */
export class ApiError extends Error {
  campos: string[]
  status: number

  constructor(mensaje: string, status: number, campos: string[] = []) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.campos = campos
  }
}

/** Texto que se muestra cuando falla una operación. */
export const mensajeError = (
  error: unknown,
  alternativo = 'No se completó la operación. Actualiza e inténtalo de nuevo.',
) => (error instanceof Error ? error.message : alternativo)

type Problema = { campo?: string; mensaje?: string; loc?: unknown[]; msg?: string; type?: string }

/** Une los problemas de cada campo. Admite el formato propio del sistema y el general de FastAPI. */
function describir(problemas: Problema[]) {
  return problemas.slice(0, 6).map((p) => {
    if (p.mensaje) return p.mensaje
    const campo = String(p.campo || p.loc?.slice(1).join(' · ') || 'Datos').replaceAll('_', ' ')
    const ayuda = p.type === 'missing' ? 'Completa este campo.' : p.msg?.replace(/^Value error, /, '')
    return campo + ' — ' + (ayuda || 'Revisa el valor.')
  }).join('\n')
}

function explicar(status: number, detalle: string, acceso: boolean) {
  if (status >= 500)
    return 'No se pudo confirmar si el cambio se guardó. Revisa el listado antes de intentarlo de nuevo.'
  if (status === 401)
    return acceso
      ? 'El usuario o la contraseña no son correctos. Revísalos e inténtalo otra vez. Después de varios intentos fallidos, espera 15 minutos.'
      : 'Tu sesión no es válida o expiró. Vuelve a iniciar sesión.'
  if (status === 403)
    return (detalle || 'Tu cuenta no tiene permiso para realizar esta acción.').replace(/\.?\s*$/, '.')
      + ' Si necesitas ayuda, consulta a Docencia.'
  if (status === 429) return 'Demasiados intentos. Espera unos minutos antes de continuar.'
  return detalle || 'Revisa los datos ingresados. Si el problema continúa, consulta a Docencia.'
}

/** Envía la solicitud con la sesión y devuelve la respuesta, o un error listo para mostrar. */
export async function api<T>(ruta: string, opciones: RequestInit = {}, token?: string): Promise<T> {
  // Al enviar archivos, el navegador completa la cabecera con el separador de cada parte.
  const tipo = opciones.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' }
  const sesion = token ? { Authorization: 'Bearer ' + token } : undefined
  let respuesta: Response
  try {
    respuesta = await fetch('/api' + ruta, { ...opciones, cache: 'no-store', headers: { ...tipo, ...sesion } })
  } catch {
    throw new Error('No hay conexión con el sistema. Revisa tu internet o la red del hospital e inténtalo de nuevo. Si continúa, avisa a Docencia.')
  }
  const datos = await respuesta.json().catch(() => null)
  if (respuesta.ok) {
    if (datos === null)
      throw new Error('El sistema respondió algo inesperado. Actualiza la página e inténtalo de nuevo.')
    return datos as T
  }

  const propios: Problema[] = Array.isArray(datos?.errores) ? datos.errores : []
  const generales: Problema[] = Array.isArray(datos?.detail) ? datos.detail : []
  const detalle = typeof datos?.detail === 'string' && datos.detail
    ? datos.detail : describir(propios.length ? propios : generales)
  // El rechazo de un acceso inicial se muestra en Login. Solo una solicitud que ya llevaba sesión
  // puede cerrar el panel.
  if (respuesta.status === 401 && token) window.dispatchEvent(new Event('sesion-vencida'))
  throw new ApiError(
    explicar(respuesta.status, detalle, ruta === '/login'),
    respuesta.status,
    propios.flatMap((p) => (typeof p.campo === 'string' ? [p.campo] : [])),
  )
}

/** Atajo para las operaciones que envían datos. */
export const enviar = <T,>(ruta: string, datos: object, token: string, metodo = 'POST') =>
  api<T>(ruta, { method: metodo, body: JSON.stringify(datos) }, token)
