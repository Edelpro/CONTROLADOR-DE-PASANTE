import { useState } from 'react'
import type { ReactNode } from 'react'
import { enviar, mensajeError } from '../services/api'
import Dialogo from './Dialogo'

type Props = {
  token: string
  /** Texto del botón que abre la ventana. */
  boton: string
  titulo: string
  /** Dirección y método de la API que reciben los datos. */
  ruta: string
  metodo: 'POST' | 'PUT'
  /** Convierte los campos del formulario en los datos que espera el servidor. */
  preparar: (campos: FormData) => object
  alAbrir?: () => void
  alGuardar: () => void
  /** Impide guardar mientras se lee un archivo. */
  leyendo?: boolean
  /** Contenido que va antes del formulario. */
  previo?: ReactNode
  /** Problema detectado fuera del envío, por ejemplo al leer una foto. */
  aviso?: string
  children: ReactNode
}

/** Botón que abre una ventana con un formulario. Lo usan cuentas, fichas y tipos de turno. */
export default function FormularioEdicion({
  token, boton, titulo, ruta, metodo, preparar, alAbrir, alGuardar, leyendo, previo, aviso, children,
}: Props) {
  const [abierto, abrir] = useState(false)
  const [guardando, guardar] = useState(false)
  const [error, avisar] = useState('')
  const bloqueado = guardando || !!leyendo

  async function enviarDatos(formulario: HTMLFormElement) {
    if (bloqueado || !confirm('¿Guardar estos cambios?')) return
    guardar(true)
    avisar('')
    try {
      await enviar(ruta, preparar(new FormData(formulario)), token, metodo)
      abrir(false)
      alGuardar()
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      guardar(false)
    }
  }

  return (
    <div className="doc administracion-ficha">
      <button type="button" onClick={() => {
        avisar('')
        alAbrir?.()
        abrir(true)
      }}>{boton}</button>
      {abierto && (
        <Dialogo titulo="titulo-edicion" ocupado={bloqueado} cerrar={() => abrir(false)}>
          <h2 id="titulo-edicion">{titulo}</h2>
          {previo}
          <form className="doc-form" onSubmit={(e) => {
            e.preventDefault()
            void enviarDatos(e.currentTarget)
          }}>
            {children}
            {(aviso || error) && <p role="alert">{aviso || error}</p>}
            <button type="button" disabled={bloqueado} onClick={() => abrir(false)}>Cancelar</button>
            <button disabled={bloqueado}>
              {leyendo ? 'Leyendo foto…' : guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </form>
        </Dialogo>
      )}
    </div>
  )
}
