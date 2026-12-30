import { useLayoutEffect, useRef, useState } from 'react'
import Dialogo from '../../components/Dialogo'
import { desplazarDia, dia, diaSemana, fechaEscrita, soloHora } from '../../services/fechas'
import { legible, mayusculaInicial } from '../../services/textos'
import type { Horario } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'

const HORA_MS = 3600000
/** Alto en píxeles de cada hora de la cuadrícula. */
const ALTO_HORA = 35
/** Hora desde la que se muestra la cuadrícula al abrirla. */
const PRIMERA_HORA = 7

type Props = {
  fecha: string
  /** Muestra solo el día elegido en lugar de la semana. */
  diario: boolean
  jornadas: Horario[]
  lista: PasanteListado[]
  mover: (fecha: string) => void
  asignar: (fecha: string) => void
  abrir: (turno: Horario) => void
}
type Bloque = { inicio: number; fin: number; turnos: Horario[] }

const medianoche = (fecha: string) => Date.parse(fecha + 'T00:00:00-05:00')
const etiqueta = (fecha: string) => fechaEscrita(fecha, { weekday: 'short', day: 'numeric', month: 'short' })

/** Junta en un solo bloque los turnos que coinciden, para que ninguno tape a otro. */
function bloquesDelDia(turnos: Horario[], fecha: string) {
  const comienzo = medianoche(fecha)
  const bloques: Bloque[] = []
  for (const turno of [...turnos].sort((a, b) => Date.parse(a.fecha_hora_inicio) - Date.parse(b.fecha_hora_inicio))) {
    // La guardia se recorta al día visible. Lo que pasa de medianoche se dibuja en el día siguiente.
    const inicio = Math.max(comienzo, Date.parse(turno.fecha_hora_inicio))
    const fin = Math.min(comienzo + 24 * HORA_MS, Date.parse(turno.fecha_hora_fin))
    if (inicio >= fin) continue
    const ultimo = bloques.at(-1)
    if (ultimo && inicio < ultimo.fin) {
      ultimo.fin = Math.max(ultimo.fin, fin)
      ultimo.turnos.push(turno)
    } else bloques.push({ inicio, fin, turnos: [turno] })
  }
  return bloques
}

/** Calendario por horas de un día o de una semana. */
export default function VistaSemanal({ fecha, diario, jornadas, lista, mover, asignar, abrir }: Props) {
  const [coincidentes, mostrar] = useState<Horario[]>([])
  const cuadricula = useRef<HTMLDivElement>(null)
  const primero = diario ? fecha : desplazarDia(fecha, -diaSemana(fecha))
  const fechas = Array.from({ length: diario ? 1 : 7 }, (_, i) => desplazarDia(primero, i))
  const ultimo = fechas[fechas.length - 1]
  const inicio = medianoche(primero)
  const fin = medianoche(ultimo) + 24 * HORA_MS
  const personas = new Map(lista.map((p) => [p.id_pasante, p]))
  const turnos = jornadas.filter((h) =>
    personas.has(h.id_pasante) && Date.parse(h.fecha_hora_inicio) < fin && Date.parse(h.fecha_hora_fin) > inicio)
  // De una guardia que empieza o termina fuera del período solo se cuentan las horas visibles.
  const horas = turnos.reduce((n, h) =>
    n + (Math.min(Date.parse(h.fecha_hora_fin), fin) - Math.max(Date.parse(h.fecha_hora_inicio), inicio)) / HORA_MS, 0)

  // Al abrir, la vista empieza en la mañana y deja a la vista el día elegido.
  useLayoutEffect(() => {
    const contenedor = cuadricula.current
    if (!contenedor) return
    contenedor.scrollTop = PRIMERA_HORA * ALTO_HORA
    const elegido = contenedor.querySelector<HTMLElement>('[aria-current="date"]')
    if (elegido) contenedor.scrollLeft = elegido.offsetLeft + elegido.offsetWidth / 2 - contenedor.clientWidth / 2
  }, [fecha, diario])

  return (
    <section className="ux-plan">
      <div className="ux-periodo">
        <button aria-label="Período anterior" onClick={() => mover(desplazarDia(primero, -1))}>‹</button>
        <button onClick={() => mover(dia())}>Hoy</button>
        <button aria-label="Período siguiente" onClick={() => mover(desplazarDia(ultimo, 1))}>›</button>
        <b>{mayusculaInicial(etiqueta(primero))}{!diario && ' – ' + etiqueta(ultimo)}</b>
        <label>
          Ir a fecha
          <input type="date" value={fecha} min="2000-01-01" max="2100-12-31"
            onChange={(e) => { if (e.target.value) mover(e.target.value) }} />
        </label>
      </div>
      <div ref={cuadricula} className="ux-scroll" role="region" aria-label="Turnos por hora" tabIndex={0}>
        <div className="ux-semana" style={{ gridTemplateColumns: `60px repeat(${fechas.length}, minmax(118px,1fr))` }}>
          <b>Hora</b>
          {fechas.map((f) => (
            <button key={f} aria-current={f === fecha ? 'date' : undefined} title="Asignar horario" onClick={() => asignar(f)}>
              {mayusculaInicial(etiqueta(f))} ＋
            </button>
          ))}
          <aside>{Array.from({ length: 24 }, (_, h) => <span key={h}>{String(h).padStart(2, '0')}:00</span>)}</aside>
          {fechas.map((f) => (
            <div className="ux-dia" key={f}>
              {bloquesDelDia(turnos, f).map((b) => (
                <Tarjeta key={b.turnos[0].id_horario} bloque={b} fecha={f} persona={personas.get(b.turnos[0].id_pasante)!}
                  abrir={() => (b.turnos.length > 1 ? mostrar(b.turnos) : abrir(b.turnos[0]))} />
              ))}
            </div>
          ))}
        </div>
      </div>
      {coincidentes.length > 0 && (
        <Dialogo titulo="titulo-coincidentes" className="ux-coincidentes" cerrar={() => mostrar([])}>
          <header>
            <h2 id="titulo-coincidentes">Turnos a la misma hora ({coincidentes.length})</h2>
            <button aria-label="Cerrar lista" onClick={() => mostrar([])}>×</button>
          </header>
          {coincidentes.map((h) => {
            const p = personas.get(h.id_pasante)
            return p && (
              <button key={h.id_horario} onClick={() => { mostrar([]); abrir(h) }}>
                <strong>{p.apellidos} {p.nombres}</strong>
                <span>{h.tipo_turno.nombre} · {legible(h.estado)}</span>
                <small>
                  {etiqueta(dia(h.fecha_hora_inicio))} · {soloHora(h.fecha_hora_inicio)} – {soloHora(h.fecha_hora_fin)}
                  {h.tipo_turno.cruza_medianoche && ' +1'}
                </small>
              </button>
            )
          })}
        </Dialogo>
      )}
      <footer>
        {turnos.length} turnos visibles · {horas.toLocaleString('es-EC', { maximumFractionDigits: 2 })} horas del período
      </footer>
    </section>
  )
}

/** Rectángulo de un turno, o de varios a la vez, dentro de la columna de su día. */
function Tarjeta({ bloque, fecha, persona, abrir }: { bloque: Bloque; fecha: string; persona: PasanteListado; abrir: () => void }) {
  const { inicio, fin, turnos } = bloque
  const [h] = turnos
  const varios = turnos.length > 1
  const mismoTipo = turnos.every((t) => t.tipo_turno.codigo === h.tipo_turno.codigo)
  const color = mismoTipo ? h.tipo_turno.color : '#b1cfc4'
  const desde = Math.min(...turnos.map((t) => Date.parse(t.fecha_hora_inicio)))
  const hasta = Math.max(...turnos.map((t) => Date.parse(t.fecha_hora_fin)))
  const otroDia = dia(desde) !== dia(hasta)
  const rango = soloHora(desde) + ' – ' + soloHora(hasta)
  const descripcion = (varios ? turnos.length + ' turnos · ' + etiqueta(fecha)
    : [persona.nombres + ' ' + persona.apellidos, h.tipo_turno.nombre, legible(h.estado)].join(' · '))
    + ' · ' + rango + (otroDia ? ' (+1 día)' : '')
  // La tarjeta marca dónde empieza el turno. Se limita su alto para que una guardia larga no llene el día.
  const alto = Math.min(100, Math.max(33, ((fin - inicio) / HORA_MS) * ALTO_HORA))
  const posicion = Math.min(((inicio - medianoche(fecha)) / HORA_MS) * ALTO_HORA, 24 * ALTO_HORA - alto)
  return (
    <button type="button" className="ux-jornada" onClick={abrir} title={descripcion} aria-label={descripcion}
      style={{
        top: posicion,
        height: alto,
        background: `color-mix(in srgb, ${color} 46%, white)`,
        borderLeftColor: `color-mix(in srgb, ${color} 60%, #294c40)`,
      }}>
      <strong>{mismoTipo ? h.tipo_turno.nombre : 'Varios turnos'}</strong>
      <span>{varios ? turnos.length + ' turnos' : persona.apellidos + ' ' + persona.nombres}</span>
      <small>{rango}{otroDia && ' +1'}</small>
      <small>{varios ? 'Ver lista ›' : legible(h.estado)}</small>
    </button>
  )
}
