/** Cálculos del reloj de jornada, sin nada visual. Las duraciones se expresan en minutos. */
import type { Jornada } from '../../types/asistencia'

export type Grupo = { id: number; nombre: string; turnos: Jornada[] }

const minutos = (ms: number) => Math.max(0, ms) / 60000
export const dos = (n: number) => String(n).padStart(2, '0')
export const duracion = (cantidad: number) => dos(Math.floor(cantidad / 60)) + 'h ' + dos(Math.floor(cantidad) % 60) + 'm'

/**
 * Usa los minutos definitivos cuando existen. En un turno abierto estima el tiempo hasta la hora de
 * consulta y descuenta la comida, aunque todavía no haya vuelto.
 */
export function trabajado(f: Jornada, ahora: number) {
  if (f.efectivas != null) return f.efectivas
  const { ENTRADA, SALIDA, COMIDA, RETORNO } = f.marcas
  if (!ENTRADA || SALIDA || !['Presente', 'En alimentación', 'Salida pendiente'].includes(f.estado)) return null
  if (ahora >= Date.parse(f.cierre)) return null
  const pausa = COMIDA ? minutos((RETORNO ? Date.parse(RETORNO) : ahora) - Date.parse(COMIDA)) : 0
  return Math.max(0, minutos(ahora - Date.parse(ENTRADA)) - pausa)
}

/** Total de una persona. Avisa si algún turno quedó sin cerrar. */
export const totales = (turnos: Jornada[], ahora: number) => ({
  previsto: turnos.reduce((n, t) => n + t.programadas, 0),
  trabajado: turnos.reduce((n, t) => n + (trabajado(t, ahora) ?? 0), 0),
  sinCierre: turnos.some((t) => t.estado === 'Incompleta'),
})

/** Junta los turnos de cada pasante y pone primero a quienes están dentro o deben registrar su salida. */
export function agrupar(filas: Jornada[]) {
  const mapa = new Map<number, Grupo>()
  for (const f of filas) {
    const grupo = mapa.get(f.id_pasante)
    if (grupo) grupo.turnos.push(f)
    else mapa.set(f.id_pasante, { id: f.id_pasante, nombre: f.nombre, turnos: [f] })
  }
  const prioridad = ['Presente', 'En alimentación', 'Salida pendiente']
  const orden = (g: Grupo) => Math.min(...g.turnos.map((f) => {
    const i = prioridad.indexOf(f.estado)
    return i < 0 ? prioridad.length : i
  }))
  return [...mapa.values()].sort((a, b) => orden(a) - orden(b))
}

/** Turno que muestra el reloj: el abierto, el de esta hora, el próximo o el último, en ese orden. */
export const destacado = (turnos: Jornada[], ahora: number) =>
  turnos.find((f) => f.marcas.ENTRADA && !f.marcas.SALIDA && ahora < Date.parse(f.cierre))
  ?? turnos.find((f) => Date.parse(f.inicio) <= ahora && ahora < Date.parse(f.fin))
  ?? turnos.find((f) => Date.parse(f.inicio) > ahora)
  ?? turnos[turnos.length - 1]
