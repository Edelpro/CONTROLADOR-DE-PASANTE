import { agruparPor } from '../../services/asistenciaService'
import { desplazarDia, dia, DIAS_SEMANA, diaSemana, fechaEscrita, soloHora } from '../../services/fechas'
import type { Jornada } from '../../types/asistencia'

// Si el turno termina otro día se avisa, para que nadie confunda la fecha de salida.
const intervalo = (inicio: string, fin: string) =>
  soloHora(inicio) + ' – ' + soloHora(fin) + (dia(inicio) !== dia(fin) ? ' (+1 día)' : '')

/** Mes en columnas de lunes a domingo. Cada turno aparece en el día en que empieza. */
export default function CalendarioPersonal({ filas, desde, hasta }: { filas: Jornada[]; desde: string; hasta: string }) {
  const porDia = agruparPor(filas, (f) => dia(f.inicio))
  // Los huecos alinean la primera y la última semana.
  const inicio = desplazarDia(desde, -diaSemana(desde))
  const fin = desplazarDia(hasta, 6 - diaSemana(hasta))
  const fechas: string[] = []
  for (let fecha = inicio; fecha <= fin; fecha = desplazarDia(fecha, 1)) fechas.push(fecha)
  return (
    <div className="personal-periodo">
      <section aria-label="Calendario de turnos" className="personal-calendario">
        {DIAS_SEMANA.map((v) => <b key={v}>{v}</b>)}
        {fechas.map((fecha) => {
          if (fecha < desde || fecha > hasta) return <span aria-hidden="true" key={fecha} />
          const turnos = porDia[fecha] ?? []
          return (
            <article key={fecha} data-turnos={turnos.length} aria-label={fecha} aria-current={fecha === dia() ? 'date' : undefined}>
              <time dateTime={fecha}>{fechaEscrita(fecha, { weekday: 'long', day: 'numeric', month: 'short' })}</time>
              <strong>{Number(fecha.slice(8))}</strong>
              {turnos.map((f) => (
                <div key={f.id}>
                  <b>{f.codigo}</b> · {f.servicio}
                  <small>{intervalo(f.inicio, f.fin)}</small>
                  {f.comida && f.retorno && <small>Alimentación {intervalo(f.comida, f.retorno)}</small>}
                </div>
              ))}
            </article>
          )
        })}
      </section>
    </div>
  )
}
