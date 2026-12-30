/** Turnos: catálogo, datos que se envían y turno guardado. */

export interface TipoTurno {
  id_tipo_turno: number
  codigo: string
  nombre: string
  hora_entrada: string | null
  hora_salida: string | null
  horas_programadas: number
  cruza_medianoche: boolean
  requiere_asistencia: boolean
  color: string
  activo: boolean
}

export interface HorarioCrear {
  id_pasante: number
  id_tipo_turno: number
  fecha: string
  servicio?: string | null
  grupo?: string | null
  hora_inicio_alimentacion?: string | null
  hora_fin_alimentacion?: string | null
  observaciones?: string | null
}

export interface Horario {
  id_horario: number
  id_pasante: number
  id_tipo_turno: number

  fecha_hora_inicio: string
  fecha_hora_fin: string

  inicio_alimentacion: string | null
  fin_alimentacion: string | null

  servicio: string | null
  grupo: string | null
  observaciones: string | null

  origen: string
  estado: string
  activo: boolean

  creado_por: number
  fecha_creacion: string

  tipo_turno: TipoTurno
}
