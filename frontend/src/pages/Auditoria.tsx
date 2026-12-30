import { useState } from 'react'
import Paginador from '../components/Paginador'
import { useDatos } from '../hooks/useDatos'
import { api } from '../services/api'
import { hora } from '../services/fechas'
import { detalleAuditoria, legible } from '../services/textos'

type Evento = {
  id_auditoria: number
  modulo: string
  accion: string
  descripcion: string
  fecha_registro: string
  autor: string
}
// El servidor envía una fila más de las que se muestran para avisar que hay otra página.
const POR_PAGINA = 25

/** Sección Auditoría: quién cambió algo, cuándo y qué. Solo permite consultar. */
export default function Auditoria({ token }: { token: string }) {
  const [pagina, cambiar] = useState(0)
  const ruta = '/auditoria?pagina=' + (pagina + 1)
  const { datos, error } = useDatos(ruta, () => api<Evento[]>(ruta, {}, token))
  return (
    <section className="doc">
      <h2>Historial de cambios</h2>
      {error ? <p role="alert">{error}</p>
        : !datos ? <p role="status">Consultando los cambios…</p>
        : !datos.length ? <p>Sin cambios registrados en esta página.</p>
        : (
          <div className="doc-tabla fichas-personal fichas-auditoria">
            <table>
              <thead>
                <tr><th>Fecha y hora</th><th>Quién lo hizo</th><th>Sección</th><th>Qué hizo</th><th>Detalle</th></tr>
              </thead>
              <tbody>
                {datos.slice(0, POR_PAGINA).map((v) => (
                  <tr key={v.id_auditoria}>
                    <td data-titulo="Fecha y hora">{hora(v.fecha_registro)}</td>
                    <td data-titulo="Quién lo hizo">{v.autor}</td>
                    <td data-titulo="Sección">{v.modulo}</td>
                    <td data-titulo="Qué hizo">{legible(v.accion)}</td>
                    <td data-titulo="Detalle">{detalleAuditoria(v.accion, v.modulo, v.descripcion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <Paginador pagina={pagina} cambiar={cambiar} haySiguiente={(datos?.length ?? 0) > POR_PAGINA} />
    </section>
  )
}
