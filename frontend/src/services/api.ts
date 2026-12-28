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

/**
 * Centraliza las solicitudes JSON y los formularios con archivos. Convierte la respuesta de
 * validación en un mensaje y una lista de campos para la pantalla.
 */
export async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  let response: Response
  try {
    // Al enviar archivos el navegador completa la cabecera con el separador de las partes del
    // formulario.
    response = await fetch('/api' + path, { ...options, cache: 'no-store', headers: {...(options.body instanceof FormData ? {} : {'Content-Type': 'application/json'}), ...(token ? {Authorization: 'Bearer ' + token} : {})} })
  } catch { throw new Error('No hay conexión con el sistema. Revisa tu internet o la red del hospital e inténtalo de nuevo. Si continúa, avisa a Docencia.') }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const fallos = Array.isArray(data?.errores) ? data.errores : Array.isArray(data?.detail) ? data.detail : []
    const detalle = typeof data?.detail === "string" && data.detail ? data.detail : fallos.slice(0,6).map((e: {campo?:string;loc?:unknown[];mensaje?:string;msg?:string;type?:string})=>{
      const campo = String(e?.campo || e?.loc?.slice(1).join(' · ') || 'Datos').replaceAll('_',' ')
      const ayuda = e?.type==='missing'?'Completa este campo.':e?.mensaje||e?.msg?.replace(/^Value error, /,'')||'Revisa el valor.'
      return e?.mensaje || campo + ' — ' + ayuda
    }).join('\n') || (typeof data?.detail === 'string' ? data.detail : '')
    const campos: string[] = Array.isArray(data?.errores) ? data.errores.map((e: {campo?: unknown}) => e.campo).filter((c: unknown): c is string => typeof c === 'string') : []
    const mensaje = response.status >= 500 ? 'No se pudo confirmar si el cambio se guardó. Revisa el listado antes de intentarlo de nuevo.'
      : response.status === 401 ? (path === '/login' ? 'El usuario o la contraseña no son correctos. Revísalos e inténtalo otra vez. Después de varios intentos fallidos, espera 15 minutos.' : 'Tu sesión no es válida o expiró. Vuelve a iniciar sesión.')
      : response.status === 403 ? (detalle || 'Tu cuenta no tiene permiso para realizar esta acción.').replace(/\.?\s*$/, '.') + ' Si necesitas ayuda, consulta a Docencia.'
      : response.status === 429 ? 'Demasiados intentos. Espera unos minutos antes de continuar.'
      : detalle || 'Revisa los datos ingresados. Si el problema continúa, consulta a Docencia.'
    // El rechazo de un acceso inicial se muestra en Login. Solo una solicitud que ya llevaba sesión
    // puede cerrar el panel.
    if(response.status===401 && token) window.dispatchEvent(new Event("sesion-vencida"))
    throw new ApiError(mensaje, response.status, campos)
  }
  if (data === null) throw new Error('El sistema respondió algo inesperado. Actualiza la página e inténtalo de nuevo.')
  return data as T
}