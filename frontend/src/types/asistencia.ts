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
