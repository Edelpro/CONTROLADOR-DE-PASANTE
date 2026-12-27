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
  } catch { throw new Error('No se pudo conectar con el servidor. Verifica que FastAPI esté ejecutándose e inténtalo de nuevo.') }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const fallos = Array.isArray(data?.errores) ? data.errores : Array.isArray(data?.detail) ? data.detail : []
    const detalle = typeof data?.detail === "string" && data.detail ? data.detail : fallos.slice(0,6).map((e: {campo?:string;loc?:unknown[];mensaje?:string;msg?:string;type?:string})=>{
      const campo = String(e?.campo || e?.loc?.slice(1).join(' · ') || 'Datos').replaceAll('_',' ')
      const ayuda = e?.type==='missing'?'Completa este campo.':e?.mensaje||e?.msg?.replace(/^Value error, /,'')||'Revisa el valor.'
      return e?.mensaje || campo + ' — ' + ayuda
    }).join('\n') || (typeof data?.detail === 'string' ? data.detail : '')
    const campos: string[] = Array.isArray(data?.errores) ? data.errores.map((e: {campo?: unknown}) => e.campo).filter((c: unknown): c is string => typeof c === 'string') : []
    const mensaje = response.status >= 500 ? 'El servidor no pudo confirmar la operación. Revisa el listado antes de intentar nuevamente.'
      : response.status === 401 ? (path === '/login' ? 'Usuario o contraseña incorrectos, o cuenta temporalmente bloqueada. Revisa tus credenciales.' : 'Tu sesión no es válida o expiró. Vuelve a iniciar sesión.')
      : response.status === 403 ? (detalle || 'Tu cuenta no tiene permiso para realizar esta acción.') + '. Consulta al administrador.'
      : response.status === 429 ? 'Demasiados intentos. Espera unos minutos antes de continuar.'
      : detalle || 'Revisa los datos ingresados. Si el problema continúa, consulta al administrador.'
    // El rechazo de un acceso inicial se muestra en Login. Solo una solicitud que ya llevaba sesión
    // puede cerrar el panel.
    if(response.status===401 && token) window.dispatchEvent(new Event("sesion-vencida"))
    throw new ApiError(mensaje, response.status, campos)
  }
  if (data === null) throw new Error('El servidor devolvió una respuesta inesperada.')
  return data as T
}