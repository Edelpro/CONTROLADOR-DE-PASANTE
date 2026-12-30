import { desplazarDia, dia, diaMes, fechaComun } from '../../services/fechas'
import type { Jornada } from '../../types/asistencia'

/** Barras de los últimos siete días: turnos programados y turnos con entrada, con la misma escala. */
export default function Actividad({ filas, hoy }: { filas: Jornada[]; hoy: string }) {
  const datos = Array.from({ length: 7 }, (_, i) => {
    const fecha = desplazarDia(hoy, i - 6)
    const jornadas = filas.filter((f) => dia(f.inicio) === fecha)
    return { fecha, total: jornadas.length, entradas: jornadas.filter((f) => f.marcas.ENTRADA).length }
  })
  const max = Math.max(1, ...datos.map((d) => d.total))
  const alto = (cantidad: number) => ({ height: (100 * cantidad) / max + '%' })
  return (
    <section className="ux-grafico">
      <h3>Asistencia de los últimos 7 días</h3>
      <p><i /> Programadas <i /> Con entrada</p>
      <div>
        {datos.map((d) => (
          <article key={d.fecha} title={fechaComun(d.fecha) + ' · ' + d.entradas + ' con entrada de ' + d.total}>
            <span>{d.entradas} / {d.total}</span>
            <div><b style={alto(d.total)} /><b style={alto(d.entradas)} /></div>
            <small>{diaMes(d.fecha)}</small>
          </article>
        ))}
      </div>
    </section>
  )
}
