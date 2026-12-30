import { useState } from 'react'
import { mensajeError } from '../../services/api'
import { ACCIONES, descargar } from '../../services/asistenciaService'
import { hora } from '../../services/fechas'
import { legible } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'
import AjustarJornada from './AjustarJornada'

type Props = {
  fila: Jornada
  /** Hora del servidor al consultar. Decide si el turno ya cerró. */
  generado: string
  token: string
  /** Solo Docencia puede ajustar y descargar respaldos. */
  admin: boolean
  alAjustar: () => void
}

/** Marcas y ajustes de un turno. Docencia puede corregirlo cuando ya venció el margen de salida. */
export default function HistorialJornada({ fila, generado, token, admin, alAjustar }: Props) {
  const [error, avisar] = useState('')

  async function abrirRespaldo(id: number) {
    avisar('')
    try {
      await descargar(token, '/asistencia/evidencia/' + id, 'Evidencia-' + id + '.pdf')
    } catch (e) {
      avisar(mensajeError(e))
    }
  }

  return (
    <>
      {fila.movimientos.map((m) => (
        <p key={m.accion}>{[legible(m.accion), hora(m.instante), m.responsable, m.novedad].filter(Boolean).join(' · ')}</p>
      ))}
      {fila.historial.map((a) => (
        <div key={a.id}>
          <b>{legible(a.tipo)}</b> · {a.autor} · {hora(a.fecha)}
          <p>{a.motivo}</p>
          {a.tipo === 'CORRECCION' && ACCIONES.map((k) => (
            <p key={k}>{legible(k)}: antes {hora(a.original[k])}, ahora {hora(a.corregido[k])}</p>
          ))}
          {admin && a.evidencia && <button onClick={() => void abrirRespaldo(a.id)}>Descargar evidencia</button>}
        </div>
      ))}
      {!fila.movimientos.length && !fila.historial.length && <p>Sin movimientos registrados.</p>}
      {error && <p role="alert">{error}</p>}
      {admin && Date.parse(fila.cierre) <= Date.parse(generado) && (
        <AjustarJornada key={fila.version} fila={fila} token={token} listo={alAjustar} />
      )}
    </>
  )
}
