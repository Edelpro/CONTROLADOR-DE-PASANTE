/** Jornadas de asistencia tal como las calcula el servidor. */

export type Jornada = {
  grupo: string|null
  cierre: string
  justificada: boolean
  id: number
  id_pasante: number
  nombre: string
  servicio: string
  universidad: string
  carrera: string
  inicio: string
  fin: string
  comida: string | null
  retorno: string | null
  codigo: string
  estado: string
  puntualidad: string
  atraso: number | null
  anticipada: number | null
  alimentacion: number | null
  programadas: number
  efectivas: number | null
  diferencia: number | null
  version: number
  marcas: Record<string, string>
  originales: Record<string, string>
  movimientos: { accion: string; instante: string; responsable: string; novedad: string }[]
  historial: {
    id: number
    autor: string
    tipo: string
    fecha: string
    motivo?: string
    evidencia: boolean
    original: Record<string, string>
    corregido: Record<string, string>
  }[]
}
export type Consulta = {
  filas: Jornada[]
  resumen: Record<string, number>
  reglas: Record<string, number>
  generado: string
  responsable: string
  desde: string
  hasta: string
}
type Ficha = { nombre: string; universidad: string; carrera: string; servicio: string; fecha_fin: string }
export type Panel = { indicadores: Record<string, number>; activos?: Ficha[]; proximos?: Ficha[] }

/** Una marca del lector junto con la entrada y la salida reales de su turno. */
export type RegistroQR = {
  id: number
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
}

/** Campos por los que se pueden agrupar las jornadas en el Inicio y en los reportes. */
export type Dimension = 'universidad' | 'carrera' | 'servicio' | 'nombre'

/** Lo que se elige en la barra de filtros. Un texto vacío significa «todos». */
export type Filtros = {
  desde: string
  hasta: string
  servicio: string
  grupo: string
  universidad: string
  carrera: string
  pasante: string
  estado: string
}
