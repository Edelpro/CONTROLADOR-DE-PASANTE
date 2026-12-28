import { useLayoutEffect, useRef, useState } from 'react'
import type { Horario } from '../types/horario'
import type { PasanteListado } from '../types/pasante'
import { legible, mayusculaInicial } from '../services/textos'

const formato = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })
const hora = (fecha: string) =>
  new Date(fecha).toLocaleTimeString('es-EC', {
    timeZone: 'America/Guayaquil',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
const HORA = 3600000

type Props = {
  fecha: string
  diario: boolean
  jornadas: Horario[]
  lista: PasanteListado[]
  mover: (fecha: string) => void
  asignar: (fecha: string) => void
  abrir: (turno: Horario) => void
}

// En la vista general, varias guardias pueden compartir la misma franja.
function bloquesDeDia(turnos: Horario[], medianoche: number) {
  const bloques: { inicio: number; fin: number; turnos: Horario[] }[] = []
  const ordenados = [...turnos].sort((a, b) => Date.parse(a.fecha_hora_inicio) - Date.parse(b.fecha_hora_inicio))
  for (const turno of ordenados) {
    // Recorta la guardia al día visible. La parte que cruza medianoche se dibuja en la columna
    // siguiente.
    const inicio = Math.max(medianoche, Date.parse(turno.fecha_hora_inicio))
    const fin = Math.min(medianoche + 24 * HORA, Date.parse(turno.fecha_hora_fin))
    if (inicio >= fin) continue
    const ultimo = bloques.at(-1)
    // Los horarios coincidentes comparten bloque para que se pueda abrir la lista completa sin
    // ocultar turnos.
    if (ultimo && inicio < ultimo.fin) {
      ultimo.fin = Math.max(ultimo.fin, fin)
      ultimo.turnos.push(turno)
    } else {
      bloques.push({ inicio, fin, turnos: [turno] })
    }
  }
  return bloques
}

export default function VistaSemanal({ fecha, diario, jornadas, lista, mover, asignar, abrir }: Props) {
  const base = new Date(fecha + 'T00:00:00-05:00')
  const inicio = base.getTime() - (diario ? 0 : (base.getUTCDay() + 6) % 7) * 24 * HORA
  const dias = Array.from({ length: diario ? 1 : 7 }, (_, i) => inicio + i * 24 * HORA)
  const fin = inicio + dias.length * 24 * HORA
  const personas = new Map(lista.map((p) => [p.id_pasante, p]))
  const turnos = jornadas.filter(
    (h) =>
      personas.has(h.id_pasante) &&
      Date.parse(h.fecha_hora_inicio) < fin &&
      Date.parse(h.fecha_hora_fin) > inicio,
  )
  const total = turnos.reduce(
    (ac, h) =>
      ac +
      (Math.min(Date.parse(h.fecha_hora_fin), fin) - Math.max(Date.parse(h.fecha_hora_inicio), inicio)) /
        HORA,
    0,
  )
  const [seleccion, seleccionar] = useState<Horario[]>([])
  const dialogo = useRef<HTMLDialogElement>(null)
  const grilla = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const contenedor = grilla.current
    if (!contenedor) return
    contenedor.scrollTop = 7 * 35
    const activo = contenedor.querySelector<HTMLButtonElement>('[aria-current="date"]')
    if (activo) {
      const centro = activo.offsetLeft + activo.offsetWidth / 2
      contenedor.scrollLeft = centro - contenedor.clientWidth / 2
    }
  }, [inicio, diario, fecha])
  const marcas = Array.from({ length: 24 }, (_, i) => i)
  const etiqueta = (t: number) =>
    new Date(t).toLocaleDateString('es-EC', {
      timeZone: 'America/Guayaquil',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  return (
    <section className="ux-plan">
      <div className="ux-periodo">
        <button aria-label="Período anterior" onClick={() => mover(formato.format(inicio - 24 * HORA))}>
          ‹
        </button>
        <button onClick={() => mover(formato.format(new Date()))}>Hoy</button>
        <button aria-label="Período siguiente" onClick={() => mover(formato.format(fin))}>
          ›
        </button>
        <b>
          {mayusculaInicial(etiqueta(inicio))}
          {!diario && ' – ' + etiqueta(fin - 1)}
        </b>
        <label>
          Ir a fecha
          <input
            type="date"
            value={fecha}
            min="2000-01-01"
            max="2100-12-31"
            onChange={(e) => {
              if (e.target.value) mover(e.target.value)
            }}
          />
        </label>
      </div>
      <div ref={grilla} className="ux-scroll" role="region" aria-label="Turnos por hora" tabIndex={0}>
        <div
          className="ux-semana"
          style={{ gridTemplateColumns: '60px repeat(' + dias.length + ', minmax(118px,1fr))' }}
        >
          <b>Hora</b>
          {dias.map((t) => (
            <button key={t} aria-current={formato.format(t) === fecha ? 'date' : undefined} title="Asignar horario"  onClick={() => asignar(formato.format(t))}>
              {mayusculaInicial(etiqueta(t))} ＋
            </button>
          ))}
          <aside>
            {marcas.map((j) => (
              <span key={j}>{String(j).padStart(2, '0')}:00</span>
            ))}
          </aside>
          {dias.map((t) => {
            const bloques = bloquesDeDia(turnos, t)
            return (
              <div className="ux-dia" key={t}>
                {bloques.map(({ inicio: a, fin: b, turnos: coincidentes }) => {
                  const h = coincidentes[0]
                  const f = personas.get(h.id_pasante)!
                  const varios = coincidentes.length > 1
                  const mismoTipo = coincidentes.every((otro) => otro.tipo_turno.codigo === h.tipo_turno.codigo)
                  const titulo = varios
                    ? coincidentes.length + ' turnos · ' + etiqueta(t)
                    : f.nombres + ' ' + f.apellidos + ' · ' + h.tipo_turno.nombre + ' · ' + legible(h.estado)
                  const desde = Math.min(...coincidentes.map((j) => Date.parse(j.fecha_hora_inicio)))
                  const hasta = Math.max(...coincidentes.map((j) => Date.parse(j.fecha_hora_fin)))
                  const color = mismoTipo ? h.tipo_turno.color : '#b1cfc4'
                  // La tarjeta señala el inicio de cada tramo. El cómputo de horas usa el período completo.
                  const alto = Math.min(100, Math.max(33, ((b - a) / HORA) * 35))
                  const posicion = Math.min(((a - t) / HORA) * 35, 24 * 35 - alto)
                  const rango = hora(new Date(desde).toISOString()) + ' – ' + hora(new Date(hasta).toISOString())
                  const descripcion = titulo + ' · ' + rango + (formato.format(desde) !== formato.format(hasta) ? ' (+1 día)' : '')
                  return (
                    <button
                      type="button"
                      className="ux-jornada"
                      key={h.id_horario}
                      onClick={() => {
                        if (!varios) return abrir(h)
                        seleccionar(coincidentes)
                        dialogo.current?.showModal()
                      }}
                      style={{
                        top: posicion,
                        height: alto,
                        maxWidth: 220,
                        left: '3%',
                        width: '94%',
                        background: 'color-mix(in srgb, ' + color + ' 46%, white)',
                        borderLeftColor: 'color-mix(in srgb, ' + color + ' 60%, #294c40)',
                      }}
                      title={descripcion}
                      aria-label={descripcion}
                    >
                      <strong>{mismoTipo ? h.tipo_turno.nombre : 'Varios turnos'}</strong>
                      {varios ? (
                        <>
                          <span>{coincidentes.length} turnos</span>
                          <small>{hora(new Date(desde).toISOString())} – {hora(new Date(hasta).toISOString())}
                            {formato.format(desde) !== formato.format(hasta) ? ' +1' : ''}</small>
                          <small>Ver lista ›</small>
                        </>
                      ) : (
                        <>
                          <span>{f.apellidos} {f.nombres}</span>
                          <small>
                            {rango}
                            {h.tipo_turno.cruza_medianoche ? ' +1' : ''}
                          </small>
                          <small>{legible(h.estado)}</small>
                        </>
                      )}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <dialog ref={dialogo} className="ux-coincidentes" aria-labelledby="titulo-coincidentes">
        <header>
          <h2 id="titulo-coincidentes">Turnos a la misma hora ({seleccion.length})</h2>
          <button aria-label="Cerrar lista" onClick={() => dialogo.current?.close()}>×</button>
        </header>
        {seleccion.map((h) => {
          const f = personas.get(h.id_pasante)
          if (!f) return null
          return (
            <button key={h.id_horario} onClick={() => {
              dialogo.current?.close()
              abrir(h)
            }}>
              <strong>{f.apellidos} {f.nombres}</strong>
              <span>{h.tipo_turno.nombre} · {legible(h.estado)}</span>
              <small>{etiqueta(Date.parse(h.fecha_hora_inicio))} · {hora(h.fecha_hora_inicio)} – {hora(h.fecha_hora_fin)}
                {h.tipo_turno.cruza_medianoche ? ' +1' : ''}
              </small>
            </button>
          )
        })}
      </dialog>
      <footer>
        {turnos.length} turnos visibles · {total.toLocaleString('es-EC', { maximumFractionDigits: 2 })}{' '}
        horas del período
      </footer>
    </section>
  )
}
