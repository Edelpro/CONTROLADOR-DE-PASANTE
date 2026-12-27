import { api } from './api'
import type { Consulta } from '../types/asistencia'

const zona = 'America/Guayaquil'
export const dia = (s: Date | string = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: zona }).format(new Date(s))
export const hora = (s?: string | null) =>
  s ? new Date(s).toLocaleString('es-EC', { timeZone: zona, dateStyle: 'short', timeStyle: 'short' }) : '—'
export const entradaLocal = (s?: string) =>
  s ? dia(s) + 'T' + new Date(s).toLocaleTimeString('en-GB', { timeZone: zona }) : ''
export function consultar(token: string, filtros: string) {
  return api<Consulta>('/asistencia?' + filtros, {}, token)
}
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

export type RegistroQR = {
  id_horario: number
  entrada_real: string | null
  salida_real: string | null
  fin_previsto: string
  servicio: string
  instante: string
  novedad: string
  accion: string
  nombre: string
  responsable: string
  id: number
}

// La API envía las marcas más recientes primero. Se conserva ese orden dentro de cada turno.
export function porHorario(marcas: RegistroQR[]) {
  const grupos = new Map<number, RegistroQR[]>()
  for (const marca of marcas) {
    const turno = grupos.get(marca.id_horario)
    if (turno) turno.push(marca)
    else grupos.set(marca.id_horario, [marca])
  }
  return Array.from(grupos.values())
}

export const horas = (minutos: number | null) =>
  minutos == null ? '—' : (minutos / 60).toFixed(2) + ' h'

// El mediodía de Ecuador permite operar con fechas UTC sin cambiar de día por la zona del navegador.
export const fechaEcuador = (fecha: string) => new Date(fecha + 'T12:00:00-05:00')

export function desplazarDia(fecha: string, dias: number) {
  const d = fechaEcuador(fecha)
  d.setUTCDate(d.getUTCDate() + dias)
  return dia(d)
}

export function periodo(fecha: string, intervalo: 'Día' | 'Semana' | 'Mes') {
  const d = fechaEcuador(fecha)
  if (intervalo === 'Semana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  if (intervalo === 'Mes') d.setUTCDate(1)
  const desde = dia(d)
  if (intervalo === 'Semana') d.setUTCDate(d.getUTCDate() + 6)
  if (intervalo === 'Mes') d.setUTCMonth(d.getUTCMonth() + 1, 0)
  return { desde, hasta: dia(d) }
}

export function periodoValido(desde: string, hasta: string) {
  const dias = (Date.parse(hasta) - Date.parse(desde)) / 86400000
  return desde >= '1900-01-01' && hasta <= '2200-12-31' && dias >= 0 && dias <= 365
}

export const vistas = [
  'Asistencia',
  'Horas programadas y cumplidas',
  'Atrasos',
  'Ausencias',
  'Salidas anticipadas',
  'Justificaciones',
  'Historial de movimientos',
  'Cumplimiento académico',
]
export const incidencias: Record<string, string> = {
  Atrasos: 'Atrasado',
  Ausencias: 'Ausente',
  'Salidas anticipadas': 'Salida anticipada',
  Justificaciones: 'Justificada',
}

export function agruparPor<T>(filas: T[], campo: (f: T) => string) {
  const grupos: Record<string, T[]> = Object.create(null)
  for (const fila of filas) (grupos[campo(fila)] ??= []).push(fila)
  return grupos
}
