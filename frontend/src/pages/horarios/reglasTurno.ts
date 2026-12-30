/**
 * Comprobaciones que se hacen antes de enviar un turno, para avisar sin esperar al servidor. El
 * servidor las repite al guardar, porque otra persona pudo cambiar el calendario mientras tanto.
 */
import { DIA_MS, dia, fechaComun } from '../../services/fechas'
import type { Horario, TipoTurno } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'

export const nombreDe = (p?: PasanteListado) => (p ? p.nombres + ' ' + p.apellidos : 'el pasante asignado')

export const fueraDeInternado = (p: PasanteListado, fecha: string) => fecha < p.fecha_inicio || fecha > p.fecha_fin

/** Explica por qué no se puede asignar el turno en esa fecha. Un texto vacío significa que sí se puede. */
export function motivoBloqueo(p: PasanteListado, fecha: string, turno: TipoTurno, horarios: Horario[], editado?: Horario) {
  if (fueraDeInternado(p, fecha))
    return `El internado de este pasante va del ${fechaComun(p.fecha_inicio)} al ${fechaComun(p.fecha_fin)}. Elige una fecha dentro de esos días.`
  if (!turno.hora_entrada || !turno.hora_salida) return 'El turno no tiene horas configuradas.'
  if (fecha === p.fecha_fin && turno.cruza_medianoche && !turno.hora_salida.startsWith('00:00'))
    return 'La guardia termina después del último día académico. Elige un día anterior o un turno más corto.'
  // Las horas son siempre las de Ecuador, aunque el equipo esté configurado en otra zona.
  const inicio = Date.parse(fecha + 'T' + turno.hora_entrada + '-05:00')
  const fin = Date.parse(fecha + 'T' + turno.hora_salida + '-05:00') + (turno.cruza_medianoche ? DIA_MS : 0)
  if (!(fin > inicio)) return 'Revisa la hora de entrada y salida del turno.'
  const otros = horarios.filter((h) => h.id_pasante === p.id_pasante && h.id_horario !== editado?.id_horario)
  if (otros.some((h) => dia(h.fecha_hora_inicio) === fecha))
    return 'Este día ya tiene un turno. Ábrelo desde el calendario para editarlo.'
  if (otros.some((h) => Date.parse(h.fecha_hora_inicio) < fin && Date.parse(h.fecha_hora_fin) > inicio))
    return 'El pasante ya tiene otro turno a esa hora. Elige otra fecha u otro tipo de turno.'
  return ''
}

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))
const DIA = 1440

/** Comprueba que la comida tenga las dos horas y quede dentro del turno, aunque cruce la medianoche. */
export function motivoComida(turno: TipoTurno, sale: string, regresa: string) {
  if (!sale && !regresa) return ''
  if (!sale || !regresa || sale === regresa)
    return 'Alimentación: completa las dos horas y verifica que sean diferentes.'
  if (!turno.hora_entrada || !turno.hora_salida) return ''
  const inicio = minutos(turno.hora_entrada)
  const duracion = (minutos(turno.hora_salida) - inicio + DIA) % DIA || DIA
  const hastaComida = (minutos(sale) - inicio + DIA) % DIA
  const pausa = (minutos(regresa) - minutos(sale) + DIA) % DIA
  return hastaComida + pausa > duracion
    ? 'El período de alimentación queda fuera del turno. Ajusta las dos horas dentro de la jornada.' : ''
}
