/** Consultas de asistencia, descargas y formas de agrupar jornadas y marcas. */
import { api } from './api'
import type { Consulta, RegistroQR } from '../types/asistencia'

/** Orden de los movimientos dentro de un turno. */
export const ACCIONES = ['ENTRADA', 'COMIDA', 'RETORNO', 'SALIDA']

/**
 * La consulta recibe los filtros ya codificados. El servidor limita las jornadas al perfil
 * autenticado.
 */
export function consultar(token: string, filtros: string) {
  return api<Consulta>('/asistencia?' + filtros, {}, token)
}

/** Últimas marcas del lector, de la más reciente a la más antigua. */
export function listarMarcas(token: string, opciones: RequestInit = {}) {
  return api<RegistroQR[]>('/control-qr/historial', opciones, token)
}

/**
 * Descarga el archivo con la sesión de la aplicación y libera la dirección temporal cuando el
 * navegador ha iniciado la descarga.
 */
export async function descargar(token: string, ruta: string, nombre: string) {
  const r = await fetch('/api' + ruta, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
  if (!r.ok || r.headers.get('Content-Type')?.includes('text/html'))
    throw new Error('No se pudo descargar. Actualiza la consulta y verifica tu sesión.')
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

/** Crea una lista por cada valor del campo. */
export function agruparPor<T>(filas: T[], campo: (f: T) => string) {
  // Sin prototipo, un nombre que llegue del directorio nunca choca con una propiedad del lenguaje.
  const grupos: Record<string, T[]> = Object.create(null)
  for (const fila of filas) (grupos[campo(fila)] ??= []).push(fila)
  return grupos
}

/** Reúne las marcas de cada turno y conserva el orden en que las envía el servidor. */
export function porHorario(marcas: RegistroQR[]) {
  const grupos = new Map<number, RegistroQR[]>()
  for (const marca of marcas) {
    const turno = grupos.get(marca.id_horario)
    if (turno) turno.push(marca)
    else grupos.set(marca.id_horario, [marca])
  }
  return [...grupos.values()]
}

/** Minutos escritos en horas, con coma decimal: 495 se lee «8,25 h». */
export const horas = (minutos: number | null) =>
  minutos == null ? '—' : (minutos / 60).toLocaleString('es-EC', { maximumFractionDigits: 2 }) + ' h'
