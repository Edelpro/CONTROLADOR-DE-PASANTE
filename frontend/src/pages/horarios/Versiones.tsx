import { useDatos } from '../../hooks/useDatos'
import { api } from '../../services/api'
import { hora } from '../../services/fechas'
import { legible } from '../../services/textos'

type Version = {
  id: number
  fecha: string
  accion: string
  autor: string
  inicio: string
  fin: string
  estado: string
  codigo: string
  grupo: string
  servicio: string
}

/** Cómo estaba un turno antes de cada cambio, con la fecha y el responsable. */
export default function Versiones({ id, token }: { id: number; token: string }) {
  const ruta = '/horarios/' + id + '/versiones'
  const { datos, error } = useDatos(ruta, () => api<Version[]>(ruta, {}, token))
  if (error) return <p role="alert">{error}</p>
  if (!datos) return <p>Consultando historial…</p>
  if (!datos.length) return <p>Sin versiones anteriores.</p>
  return (
    <details>
      <summary>Versiones anteriores · {datos.length}</summary>
      {datos.map((v) => (
        <p key={v.id}>
          {[hora(v.fecha), v.autor, legible(v.accion), legible(v.estado), v.codigo,
            hora(v.inicio) + ' – ' + hora(v.fin), v.servicio, v.grupo].filter(Boolean).join(' · ')}
        </p>
      ))}
    </details>
  )
}
