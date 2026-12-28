import type { Jornada } from '../types/asistencia'
import { agruparPor, hora, horas } from '../services/asistenciaService'
import { legible } from '../services/textos'

export function Agrupar({
  datos,
  campo,
}: {
  datos: Jornada[]
  campo: Dimension
}) {
  const grupos = agruparPor(datos, (f) => f[campo] || 'Sin asignar')
  return (
    <div className="doc-grupos">
      {Object.entries(grupos).map(([k, list]) => (
        <div key={k}>
          {k} · {list.length}
          <meter min={0} max={datos.length || 1} value={list.length} />
        </div>
      ))}
    </div>
  )
}

export type Dimension = 'universidad' | 'carrera' | 'servicio' | 'nombre'

/**
 * Resume turnos y horas por pasante, universidad, carrera o servicio. Para las horas netas cuenta
 * únicamente jornadas con duración efectiva conocida.
 */
export function BalancePeriodo({ filas, campo, titulo }: {
  filas: Jornada[]
  campo: Dimension
  titulo: string
}) {
  // Dos pasantes pueden compartir nombre. El identificador mantiene sus horas separadas.
  const grupos = agruparPor(filas, f => campo === 'nombre' ? String(f.id_pasante) : f[campo] || 'Sin asignar')
  const datos = Object.entries(grupos).map(([id, lista]) => {
    const turnos = lista || []
    const conEntrada = turnos.filter(f => f.marcas.ENTRADA).length
    // Un turno abierto suma tiempo previsto. Un turno cerrado con cero minutos sigue contando como
    // cerrado.
    const cerrados = turnos.filter(f => f.efectivas != null)
    return {
      id,
      nombre: campo === 'nombre' ? turnos[0]?.nombre : id,
      total: turnos.length,
      conEntrada,
      cerrados: cerrados.length,
      ausentes: turnos.filter(f => f.estado === 'Ausente').length,
      previstas: turnos.reduce((n, f) => n + f.programadas, 0),
      registradas: cerrados.reduce((n, f) => n + (f.efectivas ?? 0), 0),
    }
  }).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
  return (
    <section className="balance-periodo">
      <h3>Resumen por {titulo.toLowerCase()}</h3>
      <p>Las horas cumplidas cuentan solo los turnos que ya tienen entrada y salida. La barra muestra cuántos turnos programados tuvieron entrada.</p>
      <div className="doc-tabla fichas-personal fichas-resumen">
        <table>
          <thead><tr>
            <th>{titulo}</th><th>Con entrada</th><th>Cerradas</th><th>Ausencias</th>
            <th>Horas programadas</th><th>Horas cumplidas</th>
          </tr></thead>
          <tbody>
            {datos.map(d => (
              <tr key={d.id}>
                <th scope="row">{d.nombre}</th>
                <td data-titulo="Con entrada">
                  {d.conEntrada} de {d.total}
                  <progress aria-label={'Jornadas con entrada de ' + d.nombre} max={d.total} value={d.conEntrada} />
                </td>
                <td data-titulo="Cerradas">{d.cerrados}</td><td data-titulo="Ausencias">{d.ausentes}</td>
                <td data-titulo="Horas programadas">{horas(d.previstas)}</td><td data-titulo="Horas cumplidas">{d.cerrados ? horas(d.registradas) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/**
 * El historial desglosa las marcas. El cumplimiento académico compara los minutos registrados y
 * programados de cada pasante antes de redondear.
 */
export function DetalleReporte({ vista, filas }: { vista: string; filas: Jornada[] }) {
  return (
    <>
      {vista === 'Historial de movimientos' && (
        <section>
          <h3>Movimientos del período</h3>
          {filas.flatMap((f) =>
            f.movimientos.map((m) => (
              <p key={f.id + ':' + m.accion}>
                {[hora(m.instante), f.nombre, legible(m.accion), m.responsable, m.novedad].filter(Boolean).join(' · ')}
              </p>
            )),
          )}
        </section>
      )}
      {vista === 'Cumplimiento académico' && (
        <div className="doc-grupos">
          {Object.entries(agruparPor(filas, (f) => String(f.id_pasante))).map(([k, v]) => {
            const jornadas = v || []
            const previstas = jornadas.reduce((a, f) => a + f.programadas, 0)
            const realizadas = jornadas.reduce((a, f) => a + (f.efectivas || 0), 0)
            return (
              <article key={k}>
                {jornadas[0]?.nombre} · {horas(realizadas)} de {horas(previstas)} ·{' '}
                {previstas
                  ? ((100 * realizadas) / previstas).toFixed(1) + '%'
                  : 'Sin horas programadas'}
              </article>
            )
          })}
        </div>
      )}
    </>
  )
}
