import { useState } from 'react'
import type { ReactNode } from 'react'
import Paginador from '../../components/Paginador'
import { horas } from '../../services/asistenciaService'
import { hora, marcaCorta } from '../../services/fechas'
import { iniciales } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'

const POR_PAGINA = 15
type Props = {
  filas: Jornada[]
  /** Texto del bloque que se despliega. */
  resumen: string
  detalle: (fila: Jornada) => ReactNode
}

/** Un turno por fila, con sus horas previstas y reales. Permanece plegada para no llenar la pantalla. */
export default function TablaJornadas({ filas, resumen, detalle }: Props) {
  const [pagina, paginar] = useState(0)
  return (
    <details className={'detalle-periodo' + (filas.length ? ' plegable' : '')} open={!filas.length}>
      <summary>{resumen} ({filas.length})</summary>
      {!filas.length ? <p>No hay turnos publicados con estos datos. Cambia las fechas o quita los filtros.</p> : (
        <>
          <div className="doc-tabla ux-registros fichas-personal">
            <table>
              <thead>
                <tr>
                  <th>Pasante y turno</th><th>Estado</th><th>Entrada real</th><th>Salida real</th>
                  <th>Alimentación</th><th>Horas programadas / cumplidas</th><th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {/* Las otras páginas quedan ocultas, no ausentes, para que la impresión salga completa. */}
                {filas.map((f, i) => (
                  <Fila key={f.id} jornada={f} oculta={Math.floor(i / POR_PAGINA) !== pagina} detalle={detalle} />
                ))}
              </tbody>
            </table>
          </div>
          <Paginador pagina={pagina} paginas={Math.ceil(filas.length / POR_PAGINA)} cambiar={paginar} />
        </>
      )}
    </details>
  )
}

function Fila({ jornada: f, oculta, detalle }: { jornada: Jornada; oculta: boolean; detalle: Props['detalle'] }) {
  const sinSalida = f.marcas.ENTRADA ? 'Sin registrar' : '—'
  return (
    <tr hidden={oculta}>
      <td data-titulo="Pasante y turno">
        <div className="ux-identidad"><span aria-hidden="true">{iniciales(f.nombre)}</span><strong>{f.nombre}</strong></div>
        <small>{[f.servicio, f.grupo, f.codigo].filter(Boolean).join(' · ')}</small>
        {hora(f.inicio)} → {hora(f.fin)}
        <small className="marcas-movil">
          Entrada · {hora(f.marcas.ENTRADA)}<br />
          Salida · {f.marcas.SALIDA ? hora(f.marcas.SALIDA) : sinSalida}
        </small>
      </td>
      <td data-titulo="Estado">
        <b className="ux-etiqueta" data-estado={f.estado}>{f.estado}</b>
        <small>{f.puntualidad}{f.atraso ? ' · ' + f.atraso + ' min' : ''}</small>
        {!!f.anticipada && <small>Salida anticipada · {f.anticipada} min</small>}
        {!!f.version && <small>{f.justificada ? 'Justificada' : 'Con ajustes'}</small>}
      </td>
      <td data-titulo="Entrada real">{hora(f.marcas.ENTRADA)}</td>
      <td data-titulo="Salida real">
        {f.marcas.SALIDA ? <strong>{hora(f.marcas.SALIDA)}</strong>
          : <span className={f.marcas.ENTRADA && 'sin-marca'}>{sinSalida}</span>}
        <small>Prevista · {hora(f.fin)}</small>
      </td>
      <td data-titulo="Alimentación">
        {f.alimentacion == null ? '—' : f.alimentacion + ' min'}
        {f.comida && f.retorno && <small>Prevista {marcaCorta(f.comida)} a {marcaCorta(f.retorno)}</small>}
      </td>
      <td data-titulo="Horas programadas / cumplidas">
        <strong>{horas(f.programadas)}</strong> / {horas(f.efectivas)}
        {f.efectivas != null && f.programadas > 0 && (
          <progress aria-label="Horas registradas frente a las previstas" max={f.programadas}
            value={Math.min(f.efectivas, f.programadas)} />
        )}
        {f.diferencia != null && <small>Diferencia {horas(f.diferencia)}</small>}
      </td>
      <td data-titulo="Detalle">
        <details>
          <summary>Historial<span className="solo-lector"> de {f.nombre}, {hora(f.inicio)}</span></summary>
          {detalle(f)}
        </details>
      </td>
    </tr>
  )
}
