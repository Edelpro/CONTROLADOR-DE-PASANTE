import { useState } from 'react'
import type { FormEvent } from 'react'
import { enviar, mensajeError } from '../../services/api'

// Los límites coinciden con los que acepta el servidor.
const reglas = [
  { clave: 'anticipacion', texto: 'Llegar antes', ayuda: 'Minutos antes del inicio en que ya se puede registrar la entrada. Con 0, solo desde la hora exacta.', min: 0, max: 180 },
  { clave: 'tolerancia', texto: 'Gracia para la entrada', ayuda: 'Minutos después del inicio que todavía cuentan como puntual.', min: 0, max: 120 },
  { clave: 'limite_entrada', texto: 'Límite para entrar', ayuda: 'Minutos después del inicio en que aún se acepta la entrada.', min: 1, max: 1440 },
  { clave: 'salida_antes', texto: 'Salir antes', ayuda: 'Minutos antes del final en que ya se puede registrar la salida.', min: 0, max: 1440 },
  { clave: 'margen_salida', texto: 'Límite para salir', ayuda: 'Minutos después del final en que aún se acepta la salida.', min: 0, max: 360 },
  { clave: 'margen_comida', texto: 'Comer antes', ayuda: 'Minutos antes de la hora de alimentación en que ya se puede salir a comer.', min: 0, max: 120 },
  { clave: 'tolerancia_retorno', texto: 'Gracia al volver de comer', ayuda: 'Minutos de más permitidos al regresar.', min: 0, max: 120 },
]

type Props = { token: string; valores: Record<string, number>; listo: () => void }

/** Minutos que decide Docencia para aceptar entradas y salidas. Se aplican a todos los turnos. */
export default function ReglasAsistencia({ token, valores, listo }: Props) {
  const [error, avisar] = useState('')
  const [ocupado, esperar] = useState(false)

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!confirm('¿Guardar estas reglas? Se aplicarán a todos los turnos.')) return
    const datos = Object.fromEntries(new FormData(e.currentTarget))
    esperar(true)
    avisar('')
    try {
      await enviar('/asistencia/reglas', datos, token, 'PUT')
      listo()
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  return (
    <details>
      <summary>Reglas de asistencia</summary>
      <p>Todos los valores están en minutos y se aplican a todos los turnos. Cámbialos solo con la aprobación de Docencia.</p>
      {/* La clave vuelve a llenar los campos cuando otra persona cambia las reglas. */}
      <form key={valores.vigencia} className="doc-form reglas-asistencia" onSubmit={guardar}>
        <input type="hidden" name="vigencia" value={valores.vigencia} />
        {reglas.map((regla) => (
          <label key={regla.clave}>
            {regla.texto}
            <input name={regla.clave} type="number" min={regla.min} max={regla.max} required
              defaultValue={valores[regla.clave]} aria-describedby={'ayuda-' + regla.clave} />
            <small id={'ayuda-' + regla.clave}>{regla.ayuda}</small>
          </label>
        ))}
        <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar reglas'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
