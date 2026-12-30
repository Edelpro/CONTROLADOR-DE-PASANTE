import { agruparPor, horas } from '../../services/asistenciaService'
import { hora } from '../../services/fechas'
import { legible } from '../../services/textos'
import type { Dimension, Jornada, Panel } from '../../types/asistencia'
import { DIMENSIONES } from './opciones'

/** Selector que decide cómo se juntan los datos del resumen. */
export function AgruparPor({ valor, cambiar }: { valor: Dimension; cambiar: (campo: Dimension) => void }) {
  return (
    <label>
      Agrupar por
      <select value={valor} onChange={(e) => cambiar(e.target.value as Dimension)}>
        {Object.entries(DIMENSIONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </label>
  )
}

/** Cuántas personas activas hay en cada grupo. Por pasante se cuentan sus turnos de hoy. */
export function Distribucion({ campo, filas, activos }: { campo: Dimension; filas: Jornada[]; activos?: Panel['activos'] }) {
  const datos: Pick<Jornada, Dimension>[] = campo === 'nombre' || !activos ? filas : activos
  return (
    <details className="ux-distribucion" open>
      <summary>Distribución por {DIMENSIONES[campo].toLowerCase()}</summary>
      <div className="doc-grupos">
        {Object.entries(agruparPor(datos, (d) => d[campo] || 'Sin asignar')).map(([nombre, lista]) => (
          <div key={nombre}>{nombre} · {lista.length}<meter max={datos.length} value={lista.length} /></div>
        ))}
      </div>
    </details>
  )
}

const sumar = (turnos: Jornada[], campo: 'programadas' | 'efectivas') => turnos.reduce((n, f) => n + (f[campo] ?? 0), 0)

/** Turnos y horas de cada pasante, universidad, carrera o servicio. */
export function BalancePeriodo({ filas, campo, titulo }: { filas: Jornada[]; campo: Dimension; titulo: string }) {
  // Dos pasantes pueden llamarse igual, por eso sus horas se separan por identificador.
  const grupos = agruparPor(filas, (f) => (campo === 'nombre' ? String(f.id_pasante) : f[campo] || 'Sin asignar'))
  const datos = Object.entries(grupos).map(([id, turnos]) => {
    // Solo un turno con entrada y salida tiene horas cumplidas, aunque sean cero.
    const cerrados = turnos.filter((f) => f.efectivas != null)
    return {
      id,
      nombre: campo === 'nombre' ? turnos[0].nombre : id,
      total: turnos.length,
      conEntrada: turnos.filter((f) => f.marcas.ENTRADA).length,
      cerrados: cerrados.length,
      ausentes: turnos.filter((f) => f.estado === 'Ausente').length,
      previstas: horas(sumar(turnos, 'programadas')),
      registradas: cerrados.length ? horas(sumar(cerrados, 'efectivas')) : '—',
    }
  }).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
  return (
    <section className="balance-periodo">
      <h3>Resumen por {titulo.toLowerCase()}</h3>
      <p>Las horas cumplidas cuentan solo los turnos que ya tienen entrada y salida. La barra muestra cuántos turnos programados tuvieron entrada.</p>
      <div className="doc-tabla fichas-personal fichas-resumen">
        <table>
          <thead>
            <tr>
              <th>{titulo}</th><th>Con entrada</th><th>Cerradas</th><th>Ausencias</th>
              <th>Horas programadas</th><th>Horas cumplidas</th>
            </tr>
          </thead>
          <tbody>
            {datos.map((d) => (
              <tr key={d.id}>
                <th scope="row">{d.nombre}</th>
                <td data-titulo="Con entrada">
                  {d.conEntrada} de {d.total}
                  <progress aria-label={'Jornadas con entrada de ' + d.nombre} max={d.total} value={d.conEntrada} />
                </td>
                <td data-titulo="Cerradas">{d.cerrados}</td>
                <td data-titulo="Ausencias">{d.ausentes}</td>
                <td data-titulo="Horas programadas">{d.previstas}</td>
                <td data-titulo="Horas cumplidas">{d.registradas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Contenido propio de dos reportes: la lista de marcas y el porcentaje de horas cumplidas. */
export function DetalleReporte({ vista, filas }: { vista: string; filas: Jornada[] }) {
  if (vista === 'Historial de movimientos') return (
    <section>
      <h3>Movimientos del período</h3>
      {filas.flatMap((f) => f.movimientos.map((m) => (
        <p key={f.id + ':' + m.accion}>
          {[hora(m.instante), f.nombre, legible(m.accion), m.responsable, m.novedad].filter(Boolean).join(' · ')}
        </p>
      )))}
    </section>
  )
  if (vista !== 'Cumplimiento académico') return null
  return (
    <div className="doc-grupos">
      {Object.entries(agruparPor(filas, (f) => String(f.id_pasante))).map(([id, turnos]) => {
        const previstas = sumar(turnos, 'programadas')
        const cumplidas = sumar(turnos, 'efectivas')
        return (
          <article key={id}>
            {turnos[0].nombre} · {horas(cumplidas)} de {horas(previstas)} ·{' '}
            {previstas ? ((100 * cumplidas) / previstas).toFixed(1) + '%' : 'Sin horas programadas'}
          </article>
        )
      })}
    </div>
  )
}
