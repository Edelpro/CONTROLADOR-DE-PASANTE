import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import Paginador from '../../components/Paginador'
import { ACCIONES } from '../../services/asistenciaService'
import { diaMes, dia, marcaCorta, soloHora } from '../../services/fechas'
import { coincide, legible } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'
import Reloj, { Avatar } from './Reloj'
import { agrupar, destacado, duracion, totales, type Grupo } from './tiempos'

const POR_PAGINA = 10
type Props = {
  filas: Jornada[]
  /** Hora del servidor. Todos los relojes parten del mismo instante. */
  generado: string
  detalle: (fila: Jornada) => ReactNode
  /** Solo la recibe el pasante, para abrir su código. */
  credencial?: () => void
}

/** Lista diaria de pasantes con sus horas y, al lado, el reloj de la persona elegida. */
export default function RelojJornada({ filas, generado, detalle, credencial }: Props) {
  const grupos = useMemo(() => agrupar(filas), [filas])
  const [elegido, elegir] = useState<number>()
  const [abierto, desplegar] = useState<number>()
  const [pagina, paginar] = useState(0)
  const [busqueda, buscar] = useState('')
  const ahora = Date.parse(generado)
  const lista = grupos.filter((g) => coincide(busqueda, g.nombre))
  const paginas = Math.ceil(lista.length / POR_PAGINA)
  // Si al actualizar hay menos personas, no se queda en una página vacía.
  const actual = Math.min(pagina, Math.max(0, paginas - 1))
  const visibles = lista.slice(actual * POR_PAGINA, (actual + 1) * POR_PAGINA)
  const activo = visibles.find((g) => g.id === elegido)
    ?? visibles.find((g) => g.turnos.some((f) => f.estado === 'Presente')) ?? visibles[0]
  const turno = activo && destacado(activo.turnos, ahora)

  function abrirHistorial() {
    if (!activo) return
    elegir(activo.id)
    desplegar(activo.id)
    requestAnimationFrame(() => document.getElementById('jornadas-' + activo.id)?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <div className="panel-reloj">
      <Reloj key={turno?.id + generado} turno={turno} servidor={generado} credencial={credencial} abrir={abrirHistorial} />
      <section className="reloj-lista">
        <div className="reloj-buscador">
          <h3>{credencial ? 'Mis jornadas' : 'Pasantes'} <span>{lista.length}</span></h3>
          {!credencial && (
            <input type="search" aria-label="Buscar por nombre en las jornadas" placeholder="Buscar por nombre…"
              value={busqueda} onChange={(e) => { buscar(e.target.value); paginar(0); desplegar(undefined) }} />
          )}
        </div>
        <table aria-label="Asistencia por pasante">
          <thead>
            <tr><th>{credencial ? 'Titular' : 'Pasante'}</th><th>Programado</th><th>Trabajado</th><th>Marcaciones</th></tr>
          </thead>
          <tbody>
            {visibles.map((g) => (
              <FilaPasante key={g.id} grupo={g} ahora={ahora} abierta={abierto === g.id} detalle={detalle} alternar={() => {
                elegir(g.id)
                desplegar(abierto === g.id ? undefined : g.id)
              }} />
            ))}
          </tbody>
        </table>
        {!lista.length && (
          <p role="status">
            {filas.length ? 'No hay coincidencias. Revisa el nombre.' : 'Sin jornadas publicadas. Revisa las fechas o los filtros.'}
          </p>
        )}
        <Paginador pagina={actual} paginas={paginas} cambiar={paginar} />
      </section>
    </div>
  )
}

function FilaPasante({ grupo, ahora, abierta, alternar, detalle }: {
  grupo: Grupo; ahora: number; abierta: boolean; alternar: () => void; detalle: Props['detalle']
}) {
  const f = destacado(grupo.turnos, ahora)
  const varios = grupo.turnos.length > 1
  const { previsto, trabajado, sinCierre } = totales(grupo.turnos, ahora)
  // Mientras siga abierto el margen de salida, la marca está pendiente. Después hay que revisarla.
  const salida = f.marcas.SALIDA ? soloHora(f.marcas.SALIDA)
    : !f.marcas.ENTRADA ? '—' : f.estado === 'Incompleta' ? 'Sin registrar' : 'Pendiente'
  return (
    <>
      <tr className="reloj-fila" data-abierto={abierta}>
        <th scope="row">
          <button type="button" onClick={alternar} aria-expanded={abierta} aria-controls={'jornadas-' + grupo.id}>
            <svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M3 6l5 5 5-5" /></svg>
            <Avatar nombre={grupo.nombre} id={grupo.id} />
            <span>{grupo.nombre}<small>{varios ? grupo.turnos.length + ' jornadas' : [f.servicio, f.codigo].filter(Boolean).join(' · ')}</small></span>
          </button>
        </th>
        <td data-campo="Programado">{duracion(previsto)}</td>
        <td data-campo="Trabajado">
          <div className="reloj-progreso">
            <progress aria-label={'Progreso de ' + grupo.nombre} max={previsto || 1} value={Math.min(trabajado, previsto)} />
            <span>{sinCierre && !trabajado ? 'Incompleta' : duracion(trabajado)}</span>
          </div>
          {sinCierre && trabajado > 0 && <small>Hay jornadas sin cerrar</small>}
        </td>
        <td data-campo="Marcaciones">
          <span className="reloj-par">
            <span>Entrada <b>{soloHora(f.marcas.ENTRADA)}</b></span>
            <span>Salida <b>{salida}</b></span>
          </span>
          <small data-estado={f.estado}>{f.estado === 'Presente' ? 'En curso' : f.estado}{varios && ' · ' + diaMes(dia(f.inicio))}</small>
        </td>
      </tr>
      <tr className="reloj-detalle" hidden={!abierta} id={'jornadas-' + grupo.id}>
        <td colSpan={4}>{abierta && grupo.turnos.map((j) => <DetalleTurno key={j.id} turno={j}>{detalle(j)}</DetalleTurno>)}</td>
      </tr>
    </>
  )
}

function DetalleTurno({ turno: j, children }: { turno: Jornada; children: ReactNode }) {
  return (
    <article>
      <h4>{[marcaCorta(j.inicio) + ' → ' + marcaCorta(j.fin), j.servicio, j.codigo].filter(Boolean).join(' · ')}</h4>
      <p>
        {[
          j.estado,
          j.puntualidad,
          j.atraso && j.atraso + ' min de atraso',
          j.anticipada && 'Salida anticipada de ' + j.anticipada + ' min',
          j.version > 0 && (j.justificada ? 'Justificada' : 'Con ajustes'),
        ].filter(Boolean).join(' · ')}
      </p>
      <div className="reloj-pasos">
        {ACCIONES.map((k) => <div key={k}><small>{legible(k)}</small><b>{marcaCorta(j.marcas[k])}</b></div>)}
      </div>
      {(j.comida || j.alimentacion != null) && (
        <p>Alimentación prevista · {marcaCorta(j.comida)} → {marcaCorta(j.retorno)} · Pausa real: {j.alimentacion == null ? '—' : j.alimentacion + ' min'}</p>
      )}
      <p>
        Programado: {duracion(j.programadas)} · Cumplido: {j.efectivas == null ? '—' : duracion(j.efectivas)} · Diferencia:{' '}
        {j.diferencia == null ? '—' : (j.diferencia < 0 ? '−' : '+') + duracion(Math.abs(j.diferencia))}
      </p>
      {children}
    </article>
  )
}
