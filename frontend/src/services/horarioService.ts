
import { api } from './api'

import type {
  TipoTurno,
  Horario,
  HorarioCrear
} from '../types/horario'


// Consultar catálogo de turnos
export function listarTiposTurno(token: string) {
  return api<TipoTurno[]>(
    '/horarios/tipos',
    {},
    token
  )
}


// Consultar horarios del mes
export function listarHorarios(
  token: string,
  anio: number,
  mes: number
) {
  return api<Horario[]>(
    `/horarios?anio=${anio}&mes=${mes}`,
    {},
    token
  )
}


// Registrar un horario
export function registrarHorario(
  token: string,
  datos: HorarioCrear
) {
  return api<Horario>(
    '/horarios',
    {
      method: 'POST',
      body: JSON.stringify(datos)
    },
    token
  )
}
