import { useState } from 'react'
import type { FormEvent } from 'react'
import Dialogo from '../../components/Dialogo'
import { mensajeError } from '../../services/api'
import { dia, diasDelMes, fechaComun, fechaDelMes, MESES, soloHora } from '../../services/fechas'
import { editarHorario, enviarLote, registrarHorario } from '../../services/horarioService'
import type { Horario, HorarioCrear, TipoTurno } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'
import { fueraDeInternado, motivoBloqueo, motivoComida, nombreDe } from './reglasTurno'

type Props = {
  token: string
  pasantes: PasanteListado[]
  turnos: TipoTurno[]
  horarios: Horario[]
  /** Datos con los que se abre el formulario. */
  fecha: string
  pasante?: PasanteListado
  tipo: number
  /** Turno que se corrige. Sin él se crea uno nuevo. */
  edicion?: Horario
  cerrar: () => void
  guardado: (fecha: string, tipo: number, mensaje: string) => void
}

/** Formulario para crear uno o varios turnos, o para corregir uno. Siempre se guardan como borrador. */
export default function AsignarTurno(props: Props) {
  const { token, pasantes, turnos, horarios, edicion, cerrar, guardado } = props
  const [idPasante, elegirPasante] = useState(props.pasante?.id_pasante ?? 0)
  const [fecha, elegirFecha] = useState(props.fecha)
  const [idTipo, elegirTipo] = useState(edicion?.id_tipo_turno ?? props.tipo)
  const [repetidos, repetir] = useState<number[]>([])
  const [error, avisar] = useState('')
  const [guardando, guardar] = useState(false)
  const pasante = pasantes.find((p) => p.id_pasante === idPasante)
  const turno = turnos.find((t) => t.id_tipo_turno === idTipo)
  const comida = (hora?: string | null) => (hora ? soloHora(hora) : '')
  const aviso = pasante && turno && fecha ? motivoBloqueo(pasante, fecha, turno, horarios, edicion) : ''

  function cambiarFecha(nueva: string) {
    // Los días marcados pertenecen al mes elegido. Al cambiar de mes dejan de tener sentido.
    repetir(nueva.slice(0, 7) === fecha.slice(0, 7) ? repetidos.filter((n) => n !== Number(nueva.slice(8))) : [])
    elegirFecha(nueva)
  }

  /** Devuelve el primer problema que impide guardar. */
  function revisar(datos: FormData, fechas: string[]) {
    if (!pasante) return 'Selecciona un pasante activo para esta jornada.'
    if (!fecha || fecha < '2000-01-01' || fecha > '2100-12-31') return 'Elige una fecha entre 2000 y 2100.'
    if (!turno) return 'Selecciona un tipo de turno.'
    for (const f of fechas) {
      const motivo = motivoBloqueo(pasante, f, turno, horarios, edicion)
      if (motivo) return fechas.length > 1 ? fechaComun(f) + ': ' + motivo : motivo
    }
    return motivoComida(turno, String(datos.get('sale')), String(datos.get('regresa')))
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    const fechas = [fecha, ...repetidos.map((n) => fechaDelMes(fecha, n))]
    const problema = revisar(datos, fechas)
    avisar(problema)
    if (problema || !pasante || !turno || guardando) return
    if (edicion && !confirm('¿Guardar el cambio? Quedará como borrador y tendrás que publicarlo de nuevo.')) return
    if (fechas.length > 1 && !confirm(
      `¿Guardar ${fechas.length} turnos en ${MESES[Number(fecha.slice(5, 7)) - 1].toLowerCase()}? Si uno no se puede asignar, no se guardará ninguno.`,
    )) return
    const texto = (campo: string) => String(datos.get(campo) ?? '').trim() || null
    const cuerpo: HorarioCrear = {
      id_pasante: pasante.id_pasante,
      id_tipo_turno: turno.id_tipo_turno,
      fecha,
      servicio: pasante.servicio,
      grupo: texto('grupo'),
      observaciones: texto('observaciones'),
      hora_inicio_alimentacion: texto('sale'),
      hora_fin_alimentacion: texto('regresa'),
    }
    guardar(true)
    try {
      if (edicion) await editarHorario(token, edicion.id_horario, cuerpo)
      else if (fechas.length > 1) await enviarLote(token, fechas.map((f) => ({ ...cuerpo, fecha: f })), true)
      else await registrarHorario(token, cuerpo)
      guardado(fecha, turno.id_tipo_turno, fechas.length > 1
        ? fechas.length + ' turnos guardados como borrador. Publícalos para que el pasante los vea.'
        : `Turno ${turno.codigo} guardado como borrador para ${nombreDe(pasante)}. Abre el turno y pulsa «Publicar este turno» para que lo vea el pasante.`)
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      guardar(false)
    }
  }

  return (
    <Dialogo titulo="titulo-asignar" className="ux-modal" ocupado={guardando} cerrar={cerrar}>
      <form noValidate onChange={() => avisar('')} onSubmit={enviar}>
        <div className="ux-cabecera">
          <h2 id="titulo-asignar">{edicion ? 'Editar horario' : 'Asignar horario'}</h2>
          <button type="button" aria-label="Cerrar asignación" disabled={guardando} onClick={cerrar}>×</button>
        </div>
        <label>
          Pasante
          <select required disabled={!!edicion || guardando} value={idPasante || ''} onChange={(e) => elegirPasante(Number(e.target.value))}>
            <option value="">Selecciona un pasante</option>
            {pasantes.map((p) => (
              <option key={p.id_pasante} value={p.id_pasante}>{p.apellidos} {p.nombres} · {p.cedula} · {p.universidad}</option>
            ))}
          </select>
        </label>
        {pasante && (
          <p>{pasante.servicio && pasante.servicio + ' · '}Internado del {fechaComun(pasante.fecha_inicio)} al {fechaComun(pasante.fecha_fin)}</p>
        )}
        <div className="ux-par">
          <label>
            Fecha
            <input type="date" required disabled={guardando} value={fecha} min={pasante?.fecha_inicio || '2000-01-01'}
              max={pasante?.fecha_fin || '2100-12-31'} onChange={(e) => cambiarFecha(e.target.value)} />
          </label>
          <label>
            Tipo de turno
            <select required disabled={guardando} value={idTipo || ''} onChange={(e) => elegirTipo(Number(e.target.value))}>
              <option value="">Selecciona un turno</option>
              {turnos.map((t) => <option key={t.codigo} value={t.id_tipo_turno}>{t.codigo} · {t.nombre}</option>)}
            </select>
          </label>
        </div>
        {!edicion && (
          <DiasRepetidos fecha={fecha} pasante={pasante} marcados={repetidos} bloqueado={guardando}
            cambiar={(dias) => { avisar(''); repetir(dias) }} />
        )}
        {turno && (
          <p>
            {turno.nombre} · {turno.hora_entrada?.slice(0, 5)} a {turno.hora_salida?.slice(0, 5)}
            {turno.cruza_medianoche && ' del día siguiente'} · {turno.horas_programadas} horas
          </p>
        )}
        <div className="horarios-filtros">
          <label>
            Sale a comer (opcional)
            <input type="time" name="sale" disabled={guardando} defaultValue={comida(edicion?.inicio_alimentacion)} />
          </label>
          <label>
            Regresa de comer (opcional)
            <input type="time" name="regresa" disabled={guardando} defaultValue={comida(edicion?.fin_alimentacion)} />
          </label>
          <label>
            Grupo (opcional)
            <input name="grupo" maxLength={30} disabled={guardando} key={idPasante}
              defaultValue={(edicion ? edicion.grupo : pasante?.grupo) ?? ''} />
          </label>
          <label>
            Observaciones (opcional)
            <input name="observaciones" maxLength={500} disabled={guardando} defaultValue={edicion?.observaciones ?? ''} />
          </label>
        </div>
        {error ? <div role="alert" className="horarios-error">{error}</div>
          : aviso && <p className="ux-aviso" role="status">{aviso}</p>}
        <div className="ux-pie">
          <button type="button" disabled={guardando} onClick={cerrar}>{edicion ? 'Descartar cambios' : 'Cancelar'}</button>
          <button type="submit" className="ux-principal" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar borrador'}</button>
        </div>
      </form>
    </Dialogo>
  )
}

/** Botones con los días del mes para repetir el mismo turno sin volver a llenar el formulario. */
function DiasRepetidos({ fecha, pasante, marcados, bloqueado, cambiar }: {
  fecha: string; pasante?: PasanteListado; marcados: number[]; bloqueado: boolean; cambiar: (dias: number[]) => void
}) {
  return (
    <details className="dias-extra">
      <summary>Repetir en otros días del mes{marcados.length > 0 && ' · ' + marcados.length + ' marcados'}</summary>
      <div role="group" aria-label="Días del mes para repetir el turno">
        {Array.from({ length: fecha ? diasDelMes(fecha) : 0 }, (_, i) => {
          const numero = i + 1
          const otra = fechaDelMes(fecha, numero)
          const marcado = marcados.includes(numero)
          return (
            <button type="button" key={numero} aria-pressed={otra === fecha || marcado}
              aria-current={otra === dia() ? 'date' : undefined}
              disabled={bloqueado || otra === fecha || (!!pasante && fueraDeInternado(pasante, otra))}
              onClick={() => cambiar(marcado ? marcados.filter((n) => n !== numero) : [...marcados, numero].sort((a, b) => a - b))}>
              {numero}
            </button>
          )
        })}
      </div>
    </details>
  )
}
