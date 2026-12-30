import { useState } from 'react'
import Dialogo from '../../components/Dialogo'
import { mensajeError } from '../../services/api'
import { desplazarDia, dia, fechaComun, soloHora } from '../../services/fechas'
import { publicarHorarios, registrarHorario, retirarHorario } from '../../services/horarioService'
import { legible } from '../../services/textos'
import type { Horario } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'
import { nombreDe } from './reglasTurno'
import Versiones from './Versiones'

type Props = {
  token: string
  horario: Horario
  pasante?: PasanteListado
  cerrar: () => void
  editar: () => void
  /** Cierra la ventana y actualiza el calendario. La fecha indica adónde moverse. */
  listo: (mensaje: string, fecha?: string) => void
  eliminado: () => void
}

/** Ventana de un turno: verlo, publicarlo, copiarlo, editarlo o eliminarlo. */
export default function DetalleTurno({ token, horario, pasante, cerrar, editar, listo, eliminado }: Props) {
  const [confirmando, confirmar] = useState(false)
  const [copia, copiar] = useState('')
  const [error, avisar] = useState('')
  const [guardando, guardar] = useState(false)
  const [iniciado] = useState(() => Date.parse(horario.fecha_hora_inicio) <= Date.now())
  const { tipo_turno: turno } = horario
  const inicio = dia(horario.fecha_hora_inicio)
  const fin = dia(horario.fecha_hora_fin)
  const sinEdicion = iniciado ? 'El turno ya comenzó. Solo se pueden editar turnos futuros.'
    : pasante?.estado_academico !== 'ACTIVO' ? 'La ficha del pasante no está activa.' : undefined

  /** Ejecuta un cambio. Si el servidor lo rechaza, la ventana queda abierta con el motivo. */
  async function intentar(operacion: () => Promise<unknown>, alTerminar: () => void) {
    if (guardando) return
    guardar(true)
    avisar('')
    try {
      await operacion()
      alTerminar()
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      guardar(false)
    }
  }

  function publicar() {
    if (!window.confirm(`¿Publicar solo este turno del ${fechaComun(inicio)} para ${nombreDe(pasante)}?`)) return
    void intentar(() => publicarHorarios(token, [horario.id_horario]),
      () => listo('Turno publicado. Ya está visible en el horario del pasante.'))
  }

  function guardarCopia() {
    const { id_pasante, id_tipo_turno, grupo, servicio, observaciones, inicio_alimentacion, fin_alimentacion } = horario
    void intentar(() => registrarHorario(token, {
      id_pasante, id_tipo_turno, grupo, servicio, observaciones,
      fecha: copia,
      hora_inicio_alimentacion: inicio_alimentacion && soloHora(inicio_alimentacion),
      hora_fin_alimentacion: fin_alimentacion && soloHora(fin_alimentacion),
    }), () => listo('Copia guardada como borrador para el ' + fechaComun(copia) + '.', copia))
  }

  function volver() {
    confirmar(false)
    avisar('')
  }

  const aviso = error && <p role="alert" className="horarios-error">{error}</p>
  return (
    <div className="doc">
      <Dialogo titulo="titulo-detalle-horario" className="detalle-horario" ocupado={guardando} cerrar={confirmando ? volver : cerrar}>
        <h2 id="titulo-detalle-horario">{confirmando ? '¿Eliminar este horario?' : turno.nombre}</h2>
        <div className="resumen-horario">
          <strong>{nombreDe(pasante)}</strong>
          <span>{turno.nombre} · {turno.horas_programadas} horas · {legible(horario.estado)}</span>
          <span>
            {fechaComun(inicio)}, de {soloHora(horario.fecha_hora_inicio)} a {soloHora(horario.fecha_hora_fin)}
            {fin !== inicio && ' del ' + fechaComun(fin)}
          </span>
          <span>{[horario.servicio, horario.grupo].filter(Boolean).join(' · ')}</span>
        </div>
        {confirmando ? (
          <>
            <p>
              {horario.estado === 'PUBLICADO' && iniciado && 'La jornada ya comenzó. '}
              Se quitará el turno completo del calendario y de los totales. El historial se conservará.
            </p>
            {aviso}
            <div className="acciones-retiro">
              <button type="button" disabled={guardando} onClick={volver}>Volver</button>
              <button type="button" className="eliminar-horario" disabled={guardando}
                onClick={() => void intentar(() => retirarHorario(token, horario, iniciado), eliminado)}>
                {guardando ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
            </div>
          </>
        ) : (
          <>
            {horario.observaciones && <p>{horario.observaciones}</p>}
            {horario.estado === 'BORRADOR' && (
              <div className="publicar-turno">
                <p>El pasante verá este turno cuando lo publiques.</p>
                <button type="button" disabled={guardando} onClick={publicar}>Publicar este turno</button>
              </div>
            )}
            {aviso}
            {copia && (
              <div className="copiar-turno">
                <label>
                  ¿A qué fecha lo copias?
                  <input type="date" value={copia} disabled={guardando} min={pasante?.fecha_inicio} max={pasante?.fecha_fin}
                    onChange={(e) => { if (e.target.value) copiar(e.target.value) }} />
                </label>
                <button type="button" disabled={guardando} onClick={guardarCopia}>{guardando ? 'Guardando…' : 'Guardar copia'}</button>
              </div>
            )}
            <Versiones id={horario.id_horario} token={token} />
            <div className="doc-form">
              <button type="button" disabled={guardando} onClick={cerrar}>Cerrar</button>
              {/* Se propone el mismo día de la semana siguiente. */}
              {!copia && <button type="button" disabled={guardando} onClick={() => copiar(desplazarDia(inicio, 7))}>Copiar a otra fecha</button>}
              <button type="button" disabled={guardando || !!sinEdicion} title={sinEdicion} onClick={editar}>Editar</button>
              <button type="button" className="eliminar-horario" disabled={guardando} onClick={() => confirmar(true)}>Eliminar horario</button>
            </div>
          </>
        )}
      </Dialogo>
    </div>
  )
}
