import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { api } from '../../services/api'
import { consultar } from '../../services/asistenciaService'
import { CADA_MINUTO, desplazarDia, dia, fechaComun, hora } from '../../services/fechas'
import type { Dimension, Jornada, Panel } from '../../types/asistencia'
import Actividad from './Actividad'
import Cabecera, { FechasConsulta } from './Cabecera'
import HistorialJornada from './HistorialJornada'
import Indicadores from './Indicadores'
import { AgruparPor, Distribucion } from './ResumenReporte'
import TablaJornadas from './TablaJornadas'

const conNovedad = (f: Jornada) => !!f.anticipada || !!f.atraso || ['Incompleta', 'Ausente'].includes(f.estado)

/** Inicio de Docencia: lo que pasa hoy, la semana en un gráfico y los períodos que terminan pronto. */
export default function InicioDocencia({ token, navegar }: { token: string; navegar: (seccion: string) => void }) {
  const hoy = dia()
  const [grupo, agrupar] = useState<Dimension>('universidad')
  const [mensaje, informar] = useState('')
  const panel = useDatos('panel', () => api<Panel>('/panel', {}, token), CADA_MINUTO)
  const jornadas = useDatos('hoy ' + hoy, () => consultar(token, `desde=${hoy}&hasta=${hoy}`), CADA_MINUTO)
  const semana = useDatos('semana ' + hoy, () => consultar(token, `desde=${desplazarDia(hoy, -6)}&hasta=${hoy}`), CADA_MINUTO)
  const consulta = jornadas.datos
  const novedades = consulta?.filas.filter(conNovedad) ?? []
  const vencimientos = panel.datos?.proximos ?? []
  const error = jornadas.error || panel.error || semana.error

  function actualizar() {
    panel.actualizar()
    jornadas.actualizar()
    semana.actualizar()
  }

  return (
    <div className="doc ux-consulta ux-inicio">
      <Cabecera titulo="Resumen de hoy" ocupado={jornadas.actualizando} actualizar={actualizar}>
        <button onClick={() => navegar('Asistencia')}>Revisar asistencia</button>
      </Cabecera>
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {jornadas.cargando && <p role="status">Cargando los turnos…</p>}
      {panel.datos && <Indicadores valores={panel.datos.indicadores} />}
      {vencimientos.length > 0 && (
        <details className="ux-vencimientos">
          <summary>Períodos que terminan en los próximos 30 días <strong>{vencimientos.length}</strong></summary>
          <ul>
            {vencimientos.map((p, i) => (
              <li key={i}><span>{p.nombre}</span><time dateTime={p.fecha_fin}>{fechaComun(p.fecha_fin)}</time></li>
            ))}
          </ul>
        </details>
      )}
      {consulta && (
        <>
          <FechasConsulta consulta={consulta} />
          <div className="ux-hoy">
            <Actividad filas={semana.datos?.filas ?? []} hoy={hoy} />
            <section className="ux-novedades">
              <h3>Novedades de hoy</h3>
              {novedades.slice(0, 4).map((f) => (
                <article key={f.id}>
                  <strong>{f.nombre}</strong>
                  <small>{[hora(f.inicio), f.estado, f.puntualidad, f.anticipada && 'Salida anticipada'].filter(Boolean).join(' · ')}</small>
                </article>
              ))}
              {!novedades.length && <p>Sin novedades de asistencia hoy.</p>}
              <button onClick={() => navegar('Reportes')}>Consultar reportes ›</button>
            </section>
          </div>
          <div className="doc-form ux-exportar"><AgruparPor valor={grupo} cambiar={agrupar} /></div>
          <Distribucion campo={grupo} filas={consulta.filas} activos={panel.datos?.activos} />
          <details className="ux-mas">
            <summary>Indicadores de asistencia del día</summary>
            <Indicadores valores={consulta.resumen} />
          </details>
          <TablaJornadas filas={consulta.filas} resumen="Ver los turnos de hoy" detalle={(f) => (
            <HistorialJornada admin fila={f} token={token} generado={consulta.generado} alAjustar={() => {
              informar('Ajuste registrado con historial.')
              actualizar()
            }} />
          )} />
        </>
      )}
    </div>
  )
}
