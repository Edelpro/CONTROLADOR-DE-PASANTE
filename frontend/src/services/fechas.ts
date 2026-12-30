/**
 * Fechas y horas. Todo se muestra y se calcula en la hora de Ecuador, aunque el equipo esté
 * configurado en otra zona. Una fecha suelta se escribe como texto AAAA-MM-DD.
 */
const zona = 'America/Guayaquil'
export const DIA_MS = 86400000

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const formatoDia = new Intl.DateTimeFormat('sv-SE', { timeZone: zona })
const formatoHora = new Intl.DateTimeFormat('es-EC', {
  timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** Fecha AAAA-MM-DD de un instante. Sin argumento devuelve el día de hoy. */
export const dia = (instante: Date | string | number = new Date()) => formatoDia.format(new Date(instante))

/** Hora en formato de 24 horas, por ejemplo 08:00. */
export const soloHora = (instante?: Date | string | number | null) =>
  instante ? formatoHora.format(new Date(instante)) : '—'

/** Fecha y hora completas para historiales. */
export const hora = (instante?: string | null) =>
  instante
    ? new Date(instante).toLocaleString('es-EC', { timeZone: zona, dateStyle: 'short', timeStyle: 'short' })
    : '—'

/** Día, mes y hora. La fecha distingue los turnos que cruzan la medianoche. */
export const marcaCorta = (instante?: string | null) =>
  instante ? diaMes(dia(instante)) + ' · ' + soloHora(instante) : '—'

/** Convierte AAAA-MM-DD en día/mes/año, el orden que se usa en Ecuador. */
export const fechaComun = (fecha?: string | null) => (fecha || '').slice(0, 10).split('-').reverse().join('/')

/** Convierte AAAA-MM-DD en día/mes. */
export const diaMes = (fecha: string) => fechaComun(fecha).slice(0, 5)

/** Valor que espera un campo de fecha y hora del formulario. */
export const entradaLocal = (instante?: string) =>
  instante ? dia(instante) + 'T' + new Date(instante).toLocaleTimeString('en-GB', { timeZone: zona }) : ''

// El mediodía de Ecuador permite sumar días sin cambiar de fecha por la zona del navegador.
export const fechaEcuador = (fecha: string) => new Date(fecha + 'T12:00:00-05:00')

/** Escribe la fecha con palabras. Las opciones eligen qué partes se muestran. */
export const fechaEscrita = (fecha: string, partes: Intl.DateTimeFormatOptions) =>
  fechaEcuador(fecha).toLocaleDateString('es-EC', { timeZone: zona, ...partes })

export function desplazarDia(fecha: string, dias: number) {
  const d = fechaEcuador(fecha)
  d.setUTCDate(d.getUTCDate() + dias)
  return dia(d)
}

/** Posición dentro de la semana. El lunes vale 0 y el domingo 6. */
export const diaSemana = (fecha: string) => (fechaEcuador(fecha).getUTCDay() + 6) % 7

/** Une un mes AAAA-MM con un número de día. */
export const fechaDelMes = (mes: string, numero: number) => mes.slice(0, 7) + '-' + String(numero).padStart(2, '0')

export const diasDelMes = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()

/** Calcula ambos extremos incluidos. La semana empieza el lunes y puede cruzar de mes o de año. */
export function periodo(fecha: string, intervalo: 'Día' | 'Semana' | 'Mes') {
  if (intervalo === 'Mes') return { desde: fechaDelMes(fecha, 1), hasta: fechaDelMes(fecha, diasDelMes(fecha)) }
  if (intervalo === 'Día') return { desde: fecha, hasta: fecha }
  const desde = desplazarDia(fecha, -diaSemana(fecha))
  return { desde, hasta: desplazarDia(desde, 6) }
}

/** El servidor admite hasta 366 días contando inicio y fin, es decir, una resta máxima de 365. */
export function periodoValido(desde: string, hasta: string) {
  const dias = (Date.parse(hasta) - Date.parse(desde)) / DIA_MS
  return desde >= '1900-01-01' && hasta <= '2200-12-31' && dias >= 0 && dias <= 365
}

/** Cada cuánto se repiten las consultas que muestran lo que ocurre en este momento. */
export const CADA_MINUTO = 60000
