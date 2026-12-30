import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type Props = {
  /** Identificador del título, para que el lector de pantalla anuncie la ventana. */
  titulo: string
  /** Se llama al pulsar Escape. */
  cerrar: () => void
  /** Evita cerrar la ventana mientras se guarda. */
  ocupado?: boolean
  className?: string
  children: ReactNode
}

/** Ventana sobre la página. Está abierta mientras el componente exista. */
export default function Dialogo({ titulo, cerrar, ocupado, className, children }: Props) {
  const ventana = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialogo = ventana.current!
    dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog ref={ventana} className={className} aria-labelledby={titulo}
      onCancel={(e) => {
        // Elegir un archivo también emite «cancel»; solo interesa el de la propia ventana.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (!ocupado) cerrar()
      }}>
      {children}
    </dialog>
  )
}
