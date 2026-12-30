import { dia, DIAS_SEMANA, diasDelMes, diaSemana, fechaComun, fechaDelMes, fechaEscrita } from '../../services/fechas'
import { legible } from '../../services/textos'
import type { Horario } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'
import { fueraDeInternado } from './reglasTurno'

type Props = {
  /** Mes con la forma AAAA-MM. */
  mes: string
  /** Turnos que empiezan en ese mes. */
  horarios: Horario[]
  abrir: (horario: Horario) => void
  asignar: (fecha: string, pasante: PasanteListado) => void
}

const fechasDe = (mes: string) => Array.from({ length: diasDelMes(mes) }, (_, i) => fechaDelMes(mes, i + 1))
const turnoDe = (horarios: Horario[], p: PasanteListado, fecha: string) =>
  horarios.find((h) => h.id_pasante === p.id_pasante && dia(h.fecha_hora_inicio) === fecha)
const FUERA = 'Fuera del período de internado'

/** Calendario mensual de una persona. */
export function MesPasante({ mes, horarios, pasante, abrir, asignar }: Props & { pasante: PasanteListado }) {
  const fechas = fechasDe(mes)
  const huecos = diaSemana(fechas[0])
  const finales = 6 - diaSemana(fechas[fechas.length - 1])
  return (
    <section className="mesCompleto" aria-label={'Turnos de ' + pasante.nombres + ' ' + pasante.apellidos}>
      {DIAS_SEMANA.map((d) => <strong key={d}>{d}</strong>)}
      {Array.from({ length: huecos }, (_, i) => <span key={'antes' + i} aria-hidden="true" />)}
      {fechas.map((fecha) => {
        const h = turnoDe(horarios, pasante, fecha)
        const t = h?.tipo_turno
        const fuera = !h && fueraDeInternado(pasante, fecha)
        const horas = t && [t.hora_entrada, t.hora_salida].map((v) => v?.slice(0, 5)).join(' – ') + (t.cruza_medianoche ? ' +1' : '')
        const accion = t?.nombre ?? (fuera ? FUERA : 'Asignar turno')
        return (
          <button type="button" key={fecha} aria-current={fecha === dia() ? 'date' : undefined}
            className={h ? 'conTurno' : fuera ? 'noDisponible' : ''} title={accion} disabled={fuera}
            aria-label={[fechaEscrita(fecha, { dateStyle: 'long' }), accion, horas, legible(h?.estado)].filter(Boolean).join(', ')}
            onClick={() => (h ? abrir(h) : asignar(fecha, pasante))}>
            <b>{Number(fecha.slice(8))}</b>
            {t ? <><strong>{t.codigo}</strong><span>{horas}</span><small>{legible(h.estado)}</small></>
              : <em>{fuera ? '—' : '+'}</em>}
          </button>
        )
      })}
      {Array.from({ length: finales }, (_, i) => <span key={'fin' + i} aria-hidden="true" />)}
    </section>
  )
}

/** Tabla mensual con una fila por pasante y una columna por día. */
export function MesGeneral({ mes, horarios, pasantes, abrir, asignar }: Props & { pasantes: PasanteListado[] }) {
  const fechas = fechasDe(mes)
  return (
    <div className="horarios-tabla-scroll">
      <table className="horarios-tabla">
        <thead>
          <tr>
            <th className="horarios-columna-fija">Pasante</th>
            {fechas.map((f) => <th key={f}><small>{DIAS_SEMANA[diaSemana(f)]}</small>{Number(f.slice(8))}</th>)}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {pasantes.map((p) => {
            const suyos = horarios.filter((h) => h.id_pasante === p.id_pasante)
            return (
              <tr key={p.id_pasante}>
                <td className="horarios-columna-fija">
                  <strong>{p.apellidos} {p.nombres}</strong>
                  <small>{p.universidad}</small>
                  <small>Del {fechaComun(p.fecha_inicio)} al {fechaComun(p.fecha_fin)}</small>
                  <small>{p.servicio || p.carrera}</small>
                </td>
                {fechas.map((fecha) => {
                  const h = turnoDe(suyos, p, fecha)
                  const fuera = !h && fueraDeInternado(p, fecha)
                  const accion = h?.tipo_turno.nombre ?? (fuera ? FUERA : 'Asignar turno')
                  return (
                    <td key={fecha}>
                      <button type="button" className="horarios-celda" data-bloqueada={fuera} disabled={fuera} title={accion}
                        style={{ background: h?.tipo_turno.color }}
                        aria-label={`${p.nombres} ${p.apellidos}, día ${Number(fecha.slice(8))}: ${accion}`}
                        onClick={() => (h ? abrir(h) : asignar(fecha, p))}>
                        {h?.tipo_turno.codigo ?? (fuera ? '—' : '+')}
                      </button>
                    </td>
                  )
                })}
                <td className="horarios-total">{suyos.reduce((n, h) => n + h.tipo_turno.horas_programadas, 0)} h</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
