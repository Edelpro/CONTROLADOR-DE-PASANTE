/** Consultas y cambios del calendario de turnos. */
import { api, enviar } from './api'
import type { Horario, HorarioCrear, TipoTurno } from '../types/horario'

/** Tipos de turno que se pueden asignar. */
export const listarTiposTurno = (token: string) => api<TipoTurno[]>('/horarios/tipos', {}, token)

/** Turnos que tocan el mes AAAA-MM. */
export const listarHorarios = (token: string, mes: string) =>
  api<Horario[]>(`/horarios?anio=${Number(mes.slice(0, 4))}&mes=${Number(mes.slice(5, 7))}`, {}, token)

export const registrarHorario = (token: string, datos: HorarioCrear) =>
  enviar<Horario>('/horarios', datos, token)

/** Reemplaza un turno futuro. Vuelve a quedar como borrador. */
export const editarHorario = (token: string, id: number, datos: HorarioCrear) =>
  enviar<Horario>('/horarios/' + id, datos, token, 'PUT')

/** Con `confirmar` guarda el lote; sin él solo comprueba que todos los turnos se puedan asignar. */
export const enviarLote = (token: string, turnos: HorarioCrear[], confirmar: boolean) =>
  enviar('/planificacion/importar', { confirmar, turnos }, token)

export const publicarHorarios = (token: string, ids: number[]) =>
  enviar('/planificacion/publicar', { ids }, token)

/** Retira el turno. Los datos que vio Docencia permiten detectar si otra persona lo cambió. */
export const retirarHorario = (token: string, horario: Horario, enCurso: boolean) =>
  enviar('/horarios/' + horario.id_horario + '/cancelar', {
    inicio: horario.fecha_hora_inicio,
    estado: horario.estado,
    id_tipo_turno: horario.id_tipo_turno,
    confirmar_en_curso: enCurso,
  }, token)
