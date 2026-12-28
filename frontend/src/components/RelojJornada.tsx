import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Jornada } from '../types/asistencia'
import { dia, marcaCorta } from '../services/asistenciaService'
import './RelojJornada.css'

const dos = (n: number) => String(n).padStart(2, '0')
const corta = (v?: string) => v
  ? new Date(v).toLocaleTimeString('es-EC', { timeZone: 'America/Guayaquil', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  : '—'
const fecha = (v: string) => dia(v).slice(5).split('-').reverse().join('/')
const minutos = (ms: number) => Math.max(0, ms) / 60000
const nombres: Record<string, string> = {
  ENTRADA: 'Entrada', COMIDA: 'Alimentación', RETORNO: 'Retorno', SALIDA: 'Salida',
}
const formato = (cantidad: number) => {
  const valor = Math.floor(cantidad)
  return dos(Math.floor(valor / 60)) + 'h ' + dos(valor % 60) + 'm'
}

/**
 * Usa los minutos definitivos cuando existen. En un turno abierto estima el tiempo hasta la hora de
 * consulta y descuenta la comida, incluso si aún no hubo retorno.
 */
function tiempo(f: Jornada, ahora: number) {
  if (f.efectivas != null) return f.efectivas
  const { ENTRADA, SALIDA, COMIDA, RETORNO } = f.marcas
  if (!ENTRADA || SALIDA || !['Presente', 'En alimentación', 'Salida pendiente'].includes(f.estado)) return null
  if (ahora >= Date.parse(f.cierre)) return null
  const pausa = COMIDA ? minutos((RETORNO ? Date.parse(RETORNO) : ahora) - Date.parse(COMIDA)) : 0
  return Math.max(0, minutos(ahora - Date.parse(ENTRADA)) - pausa)
}

/** Suma los minutos de todos los turnos de la persona y señala si quedó una jornada sin cerrar. */
function resumenDe(turnos: Jornada[], ahora: number) {
  let previsto = 0
  let trabajado = 0
  let sinCierre = false
  for (const turno of turnos) {
    previsto += turno.programadas
    trabajado += tiempo(turno, ahora) ?? 0
    if (turno.estado === 'Incompleta') sinCierre = true
  }
  return { previsto, trabajado, sinCierre }
}

type Grupo = { id: number; nombre: string; turnos: Jornada[] }
/**
 * Reúne los turnos por identificador de pasante y muestra primero a quienes tienen una jornada en
 * curso o una salida pendiente.
 */
function agrupar(filas: Jornada[]) {
  const mapa = new Map<number, Grupo>()
  for (const f of filas) {
    const grupo = mapa.get(f.id_pasante)
    if (grupo) grupo.turnos.push(f)
    else mapa.set(f.id_pasante, { id: f.id_pasante, nombre: f.nombre, turnos: [f] })
  }
  const prioridad: Record<string, number> = { Presente: 0, 'En alimentación': 1, 'Salida pendiente': 2 }
  const orden = (g: Grupo) => g.turnos.reduce((min, f) => Math.min(min, prioridad[f.estado] ?? 3),3)
  return Array.from(mapa.values()).sort((a,b) => orden(a) - orden(b))
}

/**
 * El reloj prioriza una entrada sin salida dentro del margen, después el turno actual, el próximo y
 * finalmente el último disponible.
 */
function destacado(turnos: Jornada[], ahora: number) {
  const abiertos = turnos.find(f => f.marcas.ENTRADA && !f.marcas.SALIDA && ahora < Date.parse(f.cierre))
  if (abiertos) return abiertos
  return turnos.find(f => Date.parse(f.inicio) <= ahora && ahora < Date.parse(f.fin))
    ?? turnos.find(f => Date.parse(f.inicio) > ahora)
    ?? turnos[turnos.length - 1]
}

function Iniciales({ nombre, id }: {nombre:string; id:number}) {
  return (
    <span aria-hidden="true" className="reloj-avatar" data-tono={id % 5}>
      {nombre.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('')}
    </span>
  )
}

function Reloj({ turno, servidor, abrir, credencial }: {
  turno?: Jornada; servidor: string; abrir: () => void; credencial?: () => void
}) {
  const [segundos, avanzar] = useState(0)
  const vigente = !!turno?.marcas.ENTRADA && !turno.marcas.SALIDA && (!turno.marcas.COMIDA || !!turno.marcas.RETORNO)
  useEffect(() => {
    if (!vigente) return
    const inicio = performance.now()
    const timer = window.setInterval(() => avanzar(Math.floor((performance.now() - inicio) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [vigente])
  const ahora = Date.parse(servidor) + segundos * 1000
  const neto = turno && tiempo(turno, ahora)
  const reloj = Math.floor((neto ?? 0) * 60)
  const registros = Object.entries(turno?.marcas || {}).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
  return (
    <aside className="reloj-lateral">
      <section className="reloj-tarjeta">
        <header>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" />
          </svg>
          <h3>Reloj de jornada</h3>
        </header>
        {turno ? (
          <>
            <div className="reloj-titular">
              <Iniciales nombre={turno.nombre} id={turno.id_pasante} />
              <strong>{turno.nombre}</strong>
            </div>
            <div className="reloj-tiempo">
              <strong>{neto == null && (turno.estado === 'Incompleta' || !!turno.marcas.ENTRADA) ? 'Sin cierre' : dos(Math.floor(reloj / 3600)) + 'h ' + dos(Math.floor(reloj / 60) % 60) + 'm'}</strong>
              {neto != null && <span>{dos(reloj % 60)}s</span>}
            </div>
            <small>Programado · {formato(turno.programadas)}</small>
            <p className="reloj-estado">{turno.estado}</p>
            <h4>Horario · {fecha(turno.inicio)}</h4>
            <p>{corta(turno.inicio)} – {corta(turno.fin)} {dia(turno.inicio) !== dia(turno.fin) && ' (+1 día)'}</p>
            <p>{turno.servicio} · {turno.codigo}</p>
            <h4>Marcas recientes</h4>
            {registros.length ? registros.map(([k,v]) => (
              <div className="reloj-marca" key={k}><span>{nombres[k] || k}</span><b>{corta(v)}</b></div>
            )) : <p>Sin marcas en este turno.</p>}
            <button type="button" className="reloj-historial" onClick={abrir}>Historial de marcas</button>
          </>
        ) : <p>Sin jornadas en el período.</p>}
        {credencial && <button type="button" className="reloj-personal" onClick={credencial}>Mostrar mi QR</button>}
      </section>
    </aside>
  )
}

type Props = {
  filas: Jornada[]
  generado: string
  detalle: (fila:Jornada) => ReactNode
  credencial?: () => void
}
export default function RelojJornada({filas, generado, detalle, credencial}:Props) {
  const grupos = useMemo(() => agrupar(filas), [filas])
  const [elegido, elegir] = useState<number>()
  const [abierto, desplegar] = useState<number>()
  const [pagina, paginar] = useState(0)
  const [busqueda, buscar] = useState('')
  const normalizar = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const termino = normalizar(busqueda.trim())
  const lista = termino ? grupos.filter(g => normalizar(g.nombre).includes(termino)) : grupos
  // La hora de referencia procede del servidor, de modo que los relojes de cada fila parten del
  // mismo instante.
  const ahora = Date.parse(generado)
  const limite = 10
  const posicion = Math.min(pagina, Math.max(0, Math.ceil(lista.length / limite) - 1))
  const visibles = lista.slice(posicion * limite, (posicion + 1) * limite)
  const activo = visibles.find(g => g.id === elegido) ?? visibles.find(g => g.turnos.some(f => f.estado === 'Presente')) ?? visibles[0]
  const turno = activo && destacado(activo.turnos, ahora)
  function alternar(id: number) {
    elegir(id)
    desplegar(abierto === id ? undefined : id)
  }
  return (
    <div className="panel-reloj">
      <Reloj key={String(turno?.id) + generado} turno={turno} servidor={generado} credencial={credencial}
        abrir={() => {
          if (!activo) return
          elegir(activo.id)
          desplegar(activo.id)
          requestAnimationFrame(() => document.getElementById('jornadas-' + activo.id)?.scrollIntoView({block:'nearest'}))
        }}
      />
      <section className="reloj-lista">
        <div className="reloj-buscador">
          <h3>{credencial ? 'Mis jornadas' : 'Pasantes'} <span>{lista.length}</span></h3>
          {!credencial && <input type="search" aria-label="Buscar por nombre en las jornadas" placeholder="Buscar por nombre…" value={busqueda}
            onChange={e => {buscar(e.target.value);paginar(0);desplegar(undefined)}} />}
        </div>
        <table aria-label="Asistencia por pasante">
          <thead><tr><th>{credencial ? 'Titular' : 'Pasante'}</th><th>Programado</th><th>Trabajado</th><th>Marcaciones</th></tr></thead>
          <tbody>
            {visibles.map(g => {
              const {previsto, trabajado, sinCierre} = resumenDe(g.turnos, ahora)
              const f = destacado(g.turnos, ahora)
              const expandido = abierto === g.id
              const estado = f.marcas.ENTRADA && !f.marcas.SALIDA && f.estado === 'Presente' ? 'En curso' : f.estado
              return (
                <GrupoJornada key={g.id} grupo={g} actual={f} estado={estado}
                  previsto={previsto} trabajado={trabajado} sinCierre={sinCierre}
                  expandido={expandido} alternar={() => alternar(g.id)} detalle={detalle} />
              )
            })}
          </tbody>
        </table>
        {!lista.length && <p role="status">{filas.length ? 'No hay coincidencias. Revisa el nombre.' : 'Sin jornadas publicadas. Revisa las fechas o los filtros.'}</p>}
        {lista.length > limite && (
          <footer>
            <button disabled={!posicion} onClick={() => paginar(posicion-1)}>Anterior</button>
            {posicion + 1} de {Math.ceil(lista.length/limite)}
            <button disabled={(posicion+1)*limite >= lista.length} onClick={() => paginar(posicion+1)}>Siguiente</button>
          </footer>
        )}
      </section>
    </div>
  )
}

function GrupoJornada({grupo, actual, previsto, trabajado, estado, sinCierre, expandido, alternar, detalle}: {
  grupo: Grupo; actual: Jornada; previsto: number; trabajado: number; estado:string; sinCierre:boolean
  expandido:boolean; alternar:()=>void; detalle:Props['detalle']
}) {
  const f = actual
  // Mientras siga abierta la ventana de salida, la marca está pendiente. Tras el cierre, su ausencia
  // requiere revisión.
  const sinSalida = f.estado === 'Incompleta' ? 'Sin registrar' : 'Pendiente'
  return (
    <>
      <tr className="reloj-fila" data-abierto={expandido}>
        <th scope="row">
          <button type="button" onClick={alternar} aria-expanded={expandido} aria-controls={'jornadas-'+grupo.id}>
            <svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
            <Iniciales nombre={grupo.nombre} id={grupo.id} />
            <span>{grupo.nombre}<small>{grupo.turnos.length > 1 ? grupo.turnos.length + ' jornadas' : f.servicio + ' · ' + f.codigo}</small></span>
          </button>
        </th>
        <td data-campo="Programado">{formato(previsto)}</td>
        <td data-campo="Trabajado">
          <div className="reloj-progreso">
            <progress aria-label={'Progreso de ' + grupo.nombre} max={previsto || 1} value={Math.min(trabajado,previsto)} />
            <span>{sinCierre && !trabajado ? 'Incompleta' : formato(trabajado)}</span>
          </div>
          {sinCierre && trabajado > 0 && <small>Hay jornadas sin cerrar</small>}
        </td>
        <td data-campo="Marcaciones">
          <span className="reloj-par">
            <span>Entrada <b>{corta(f.marcas.ENTRADA)}</b></span>
            <span>Salida <b>{f.marcas.SALIDA ? corta(f.marcas.SALIDA) : f.marcas.ENTRADA ? sinSalida : '—'}</b></span>
          </span>
          <small data-estado={f.estado}>{estado}{grupo.turnos.length > 1 && ' · ' + fecha(f.inicio)}</small>
        </td>
      </tr>
      <tr className="reloj-detalle" hidden={!expandido} id={'jornadas-'+grupo.id}>
        <td colSpan={4}>
          {expandido && grupo.turnos.map(j => (
            <article key={j.id}>
              <h4>{marcaCorta(j.inicio)} → {marcaCorta(j.fin)} · {j.servicio} · {j.codigo}</h4>
              <p>{j.estado} · {j.puntualidad} {j.atraso ? ' · ' + j.atraso + ' min de atraso' : ''}
                {!!j.anticipada && ' · Salida anticipada de ' + j.anticipada + ' min'}
                {j.version > 0 && (j.justificada ? ' · Justificada' : ' · Con ajustes')}
              </p>
              <div className="reloj-pasos">
                {Object.entries(nombres).map(([k,v]) => <div key={k}><small>{v}</small><b>{marcaCorta(j.marcas[k])}</b></div>)}
              </div>
              {(j.comida || j.alimentacion != null) && (
                <p>Alimentación prevista · {marcaCorta(j.comida)} → {marcaCorta(j.retorno)} · Pausa real: {j.alimentacion == null ? '—' : j.alimentacion + ' min'}</p>
              )}
              <p>Programado: {formato(j.programadas)} · Neto: {j.efectivas == null ? '—' : formato(j.efectivas)} · Saldo: {j.diferencia == null ? '—' : (j.diferencia < 0 ? '−' : '+') + formato(Math.abs(j.diferencia))}</p>
              {detalle(j)}
            </article>
          ))}
        </td>
      </tr>
    </>
  )
}
