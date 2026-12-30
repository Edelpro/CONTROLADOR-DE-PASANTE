import { dia, fechaEscrita, soloHora } from '../../services/fechas'
import { mayusculaInicial } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'

type Props = { turno?: Jornada; ahora: string; mostrarCredencial: () => void }

/** Responde lo primero que busca el pasante: cuándo entra, dónde y qué debe mostrar. */
export default function ProximoTurno({ turno, ahora, mostrarCredencial }: Props) {
  if (!turno) return (
    <section className="proximo-turno sin-turno">
      <strong>No tienes turnos próximos publicados.</strong>
      <p>Cuando Docencia publique tu horario, aparecerá aquí.</p>
    </section>
  )
  const fecha = dia(turno.inicio)
  const empezo = Date.parse(turno.inicio) <= Date.parse(ahora)
  return (
    <section className="proximo-turno">
      <time dateTime={turno.inicio} aria-hidden="true">
        <span>{fechaEscrita(fecha, { month: 'short' })}</span>
        <b>{Number(fecha.slice(8))}</b>
      </time>
      <div>
        <small>
          {!empezo ? 'Próximo turno'
            : turno.marcas.ENTRADA ? 'Turno en curso. Recuerda registrar tu salida.'
            : 'Tu turno ya empezó y falta registrar tu entrada.'}
        </small>
        <strong>{mayusculaInicial(fechaEscrita(fecha, { weekday: 'long', day: 'numeric', month: 'long' }))}</strong>
        <p>
          De {soloHora(turno.inicio)} a {soloHora(turno.fin)}
          {fecha !== dia(turno.fin) && ' del día siguiente'}
          {turno.servicio && ' · ' + turno.servicio}
        </p>
      </div>
      <button onClick={mostrarCredencial}>Mostrar mi credencial</button>
    </section>
  )
}
