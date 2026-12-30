import { useEffect, useRef, useState } from 'react'
import { mensajeError } from '../services/api'

type Lectura<T> = { clave: string; revision: number; datos?: T; error?: string }

/**
 * Lee datos del servidor y los mantiene al día.
 *
 * `clave` identifica lo que se pide: al cambiar, se olvidan los datos anteriores y se consulta de
 * nuevo, así nunca se mezclan dos respuestas. Con null no se consulta nada.
 * `refresco`, en milisegundos, repite la lectura cada cierto tiempo y al volver a la pestaña. Mientras
 * tanto se siguen viendo los datos que ya había.
 */
export function useDatos<T>(clave: string | null, leer: () => Promise<T>, refresco?: number) {
  const [lectura, guardar] = useState<Lectura<T>>()
  const [revision, revisar] = useState(0)
  // La función más reciente se guarda aparte para que solo la clave provoque otra consulta.
  const lector = useRef(leer)
  useEffect(() => { lector.current = leer })

  useEffect(() => {
    if (clave === null) return
    let vigente = true
    lector.current()
      .then((datos) => { if (vigente) guardar({ clave, revision, datos }) })
      .catch((e) => {
        if (vigente) guardar((previa) => ({
          clave, revision, error: mensajeError(e), datos: previa?.clave === clave ? previa.datos : undefined,
        }))
      })
    return () => { vigente = false }
  }, [clave, revision])

  useEffect(() => {
    if (!refresco) return
    const actualizar = () => { if (!document.hidden) revisar((n) => n + 1) }
    const id = window.setInterval(actualizar, refresco)
    document.addEventListener('visibilitychange', actualizar)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', actualizar)
    }
  }, [refresco])

  const actual = clave !== null && lectura?.clave === clave ? lectura : undefined
  return {
    datos: actual?.datos,
    error: actual?.error ?? '',
    /** Todavía no hay respuesta para lo que se pidió. */
    cargando: clave !== null && !actual,
    /** Hay una consulta en curso, aunque se vean los datos anteriores. */
    actualizando: clave !== null && actual?.revision !== revision,
    actualizar: () => revisar((n) => n + 1),
    /** Modifica los datos en pantalla sin esperar otra consulta. */
    cambiar: (modificar: (datos: T) => T) =>
      guardar((previa) => (previa?.datos === undefined ? previa : { ...previa, datos: modificar(previa.datos) })),
  }
}
