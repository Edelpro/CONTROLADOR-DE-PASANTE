import { useState } from 'react'
import type { FormEvent } from 'react'
import { enviar, mensajeError } from '../../services/api'
import { leerArchivo } from '../../services/archivos'
import { ACCIONES } from '../../services/asistenciaService'
import { entradaLocal } from '../../services/fechas'
import { legible } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'

/** Lee el documento de respaldo y devuelve solo el contenido codificado, sin el encabezado «data:». */
async function leerRespaldo(pdf: File) {
  if (!pdf.size) return undefined
  if (pdf.size > 1400000) throw new Error('Reduce el PDF a 1,4 MB antes de adjuntarlo.')
  return (await leerArchivo(pdf, 'No se pudo leer el documento. Elige otro PDF.')).split(',')[1]
}

/** Corrige las horas de un turno cerrado o justifica una ausencia o un atraso. El motivo es obligatorio. */
export default function AjustarJornada({ fila, token, listo }: { fila: Jornada; token: string; listo: () => void }) {
  const [tipo, elegirTipo] = useState('CORRECCION')
  const [error, avisar] = useState('')
  const [ocupado, esperar] = useState(false)

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (ocupado || !confirm('¿Guardar este ajuste? Quedará registrado con tu nombre.')) return
    const datos = new FormData(e.currentTarget)
    // Solo viajan las horas que cambiaron. Una hora borrada se envía como null para retirar la marca.
    const marcas: Record<string, string | null> = {}
    if (tipo === 'CORRECCION')
      for (const accion of ACCIONES) {
        const escrito = String(datos.get(accion) || '')
        // El navegador omite los segundos cuando son cero.
        const valor = escrito.length === 16 ? escrito + ':00' : escrito
        if (valor !== entradaLocal(fila.marcas[accion])) marcas[accion] = valor ? valor + '-05:00' : null
      }
    esperar(true)
    avisar('')
    try {
      await enviar('/asistencia/' + fila.id + '/ajustes', {
        tipo,
        marcas,
        motivo: datos.get('motivo'),
        evidencia: await leerRespaldo(datos.get('pdf') as File),
        // Si otra persona ajustó el turno mientras tanto, el servidor lo detecta con la versión.
        version: fila.version,
      }, token)
      listo()
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  return (
    <form className="doc-form" onSubmit={guardar}>
      <label>
        ¿Qué necesitas hacer?
        <select value={tipo} onChange={(e) => elegirTipo(e.target.value)}>
          <option value="CORRECCION">Corregir las horas registradas</option>
          <option value="AUSENCIA">Justificar ausencia</option>
          <option value="ATRASO">Justificar atraso</option>
        </select>
      </label>
      {tipo === 'CORRECCION' && ACCIONES.map((k) => (
        <label key={k}>
          {legible(k)}
          <input type="datetime-local" name={k} step="1" defaultValue={entradaLocal(fila.marcas[k])} />
        </label>
      ))}
      <label>
        Motivo (mínimo 5 letras)
        <input name="motivo" required minLength={5} maxLength={500} />
      </label>
      <label>
        Documento de respaldo en PDF, hasta 1,4 MB (opcional)
        <input type="file" name="pdf" accept=".pdf" />
      </label>
      <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar ajuste'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
