import { useState } from 'react'
import FotoUsuario from '../../components/FotoUsuario'
import Paginador from '../../components/Paginador'
import { coincide, legible } from '../../services/textos'
import type { PasanteListado } from '../../types/pasante'
import CredencialQR from './CredencialQR'
import EditarFicha from './EditarFicha'

const POR_PAGINA = 12
type Props = { token: string; pasantes: PasanteListado[]; actualizar: () => void }

/** Directorio de fichas: búsqueda, filtro por estado, edición y credencial. */
export default function TablaPasantes({ token, pasantes, actualizar }: Props) {
  const [texto, buscar] = useState('')
  const [estado, filtrar] = useState('')
  const [pagina, paginar] = useState(0)
  const visibles = pasantes.filter((p) =>
    (!estado || p.estado_academico === estado)
    && coincide(texto, p.nombres, p.apellidos, p.cedula, p.universidad, p.carrera, p.servicio))

  return (
    <>
      <div className="pasante-filtros">
        <input type="search" placeholder="Buscar pasante..." aria-label="Buscar pasante" value={texto}
          onChange={(e) => { paginar(0); buscar(e.target.value) }} />
        <select aria-label="Filtrar por estado" value={estado}
          onChange={(e) => { paginar(0); filtrar(e.target.value) }}>
          <option value="">Todos los estados</option>
          <option value="ACTIVO">Activos</option>
          <option value="PENDIENTE">Pendientes</option>
          <option value="FINALIZADO">Finalizados</option>
          <option value="SUSPENDIDO">Suspendidos</option>
        </select>
      </div>
      <div className="pasante-tabla fichas-personal">
        <table>
          <thead>
            <tr><th>Pasante</th><th>Carrera</th><th>Servicio</th><th>Estado</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {visibles.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((p) => (
              <tr key={p.id_pasante}>
                <td data-titulo="Pasante">
                  <div className="persona-ficha">
                    <FotoUsuario persona={p} token={token} className="foto-ficha" />
                    <div>
                      <strong>{p.nombres} {p.apellidos}</strong>
                      <small>{p.cedula}</small>
                      <small>{p.universidad}</small>
                    </div>
                  </div>
                </td>
                <td data-titulo="Carrera">{p.carrera}</td>
                <td data-titulo="Servicio">{[p.grupo, p.servicio || 'Sin asignar'].filter(Boolean).join(' · ')}</td>
                <td data-titulo="Estado">
                  <span className={'pasante-estado ' + p.estado_academico.toLowerCase()}>{legible(p.estado_academico)}</span>
                </td>
                <td data-titulo="Acciones">
                  <div className="acciones-directorio">
                    <EditarFicha ficha={p} token={token} actualizar={actualizar} />
                    <CredencialQR ficha={p} token={token} />
                  </div>
                </td>
              </tr>
            ))}
            {!visibles.length && (
              <tr>
                <td colSpan={5}>
                  {pasantes.length ? 'No hay pasantes que coincidan. Cambia la búsqueda o el estado.' : 'Todavía no hay fichas registradas.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Paginador pagina={pagina} paginas={Math.ceil(visibles.length / POR_PAGINA)} cambiar={paginar} />
      </div>
    </>
  )
}
