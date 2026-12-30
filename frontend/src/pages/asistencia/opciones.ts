/** Listas y reglas que comparten las pantallas de asistencia, sin nada visual. */
import type { Dimension, Filtros, Jornada } from '../../types/asistencia'

/** Estados y novedades por los que se puede filtrar, tal como los nombra el servidor. */
export const ESTADOS = [
  'Programada', 'Sin entrada', 'Salida pendiente', 'Presente', 'En alimentación', 'Finalizada',
  'Incompleta', 'Ausente', 'Puntual', 'Atrasado', 'Salida anticipada', 'Justificada',
]
/** Los que más se consultan tienen su propio botón. */
export const ESTADOS_RAPIDOS = ['Presente', 'En alimentación', 'Salida pendiente', 'Finalizada', 'Ausente', 'Incompleta']

export const VISTA_GENERAL = 'Asistencia'
/** Tipos de reporte y, si corresponde, el estado que filtra cada uno. */
export const VISTAS: Record<string, string> = {
  [VISTA_GENERAL]: '',
  'Horas programadas y cumplidas': '',
  Atrasos: 'Atrasado',
  Ausencias: 'Ausente',
  'Salidas anticipadas': 'Salida anticipada',
  Justificaciones: 'Justificada',
  'Historial de movimientos': '',
  'Cumplimiento académico': '',
}

export const DIMENSIONES: Record<Dimension, string> = {
  universidad: 'Universidad', carrera: 'Carrera', servicio: 'Servicio', nombre: 'Pasante',
}

/** Indicadores que se ven sin desplegar la lista completa. */
export const INDICADORES_DIA = ['Programadas', 'Presente', 'Salida pendiente', 'Finalizada']
export const INDICADORES_PASANTE = ['Programadas', 'Finalizada', 'Horas registradas', 'Ausente']
export const INDICADORES_REPORTE = ['Programadas', 'Con entrada', 'Horas registradas', 'Ausente']

export const SIN_FILTROS = { servicio: '', grupo: '', universidad: '', carrera: '', pasante: '', estado: '' }

export const contarFiltros = (f: Filtros) =>
  (Object.keys(SIN_FILTROS) as (keyof typeof SIN_FILTROS)[]).filter((k) => f[k]).length

/** Escribe los filtros en la forma que recibe el servidor. El pasante 0 significa «todos». */
export const parametros = (f: Filtros, calendario = false) =>
  new URLSearchParams({ ...f, pasante: f.pasante || '0', calendario: String(calendario) }).toString()

/** Turno que ya empezó y sigue sin salida se considera vigente hasta su hora de fin. */
export const pendientes = (filas: Jornada[], ahora: string) =>
  filas.filter((f) => !f.marcas.SALIDA && Date.parse(f.fin) > Date.parse(ahora))
