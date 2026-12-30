import { useState } from 'react'
import FotoUsuario from '../../components/FotoUsuario'
import Icono from '../../components/Icono'
import Paginador from '../../components/Paginador'
import { coincide, legible } from '../../services/textos'
import type { UsuarioListado } from '../../types/usuario'
import EditarCuenta from './EditarCuenta'

const POR_PAGINA = 12
const filtros = { TODOS: 'Todos', PASANTE: 'Pasantes', GUARDIA: 'Guardias' }
type Props = {
  token: string
  /** Sin valor mientras se consulta por primera vez. */
  usuarios?: UsuarioListado[]
  error: string
  ocupado: boolean
  actualizar: () => void
}

/** Directorio de cuentas con búsqueda y filtro por rol. */
export default function TablaUsuarios({ token, usuarios, error, ocupado, actualizar }: Props) {
  const [rol, elegirRol] = useState('TODOS')
  const [texto, buscar] = useState('')
  const [pagina, paginar] = useState(0)
  const visibles = (usuarios ?? []).filter((u) =>
    (rol === 'TODOS' || u.rol === rol) && coincide(texto, u.nombres, u.apellidos, u.cedula, u.correo))
  const contar = (r: UsuarioListado['rol']) => usuarios?.filter((u) => u.rol === r).length ?? '—'

  return (
    <section className="tabla-usuarios" aria-labelledby="tabla-usuarios-titulo">
      <header className="tabla-usuarios-header">
        <div>
          <h2 id="tabla-usuarios-titulo">Usuarios registrados</h2>
          <p>Busca a la persona y pulsa Editar para cambiar sus datos.</p>
        </div>
        <button className="tabla-refrescar" type="button" disabled={ocupado} aria-label="Actualizar usuarios"
          title="Actualizar usuarios" onClick={actualizar}>
          <Icono nombre="actualizar" />
        </button>
      </header>

      <div className="tabla-resumen">
        <div><span>Pasantes</span><strong>{contar('PASANTE')}</strong></div>
        <div><span>Guardias</span><strong>{contar('GUARDIA')}</strong></div>
      </div>

      <label className="tabla-buscar">
        Buscar usuario
        <input type="search" placeholder="Nombre, cédula o correo" value={texto}
          onChange={(e) => { paginar(0); buscar(e.target.value) }} />
      </label>
      <div className="tabla-filtros" role="group" aria-label="Filtrar por rol">
        {Object.entries(filtros).map(([valor, nombre]) => (
          <button key={valor} type="button" aria-pressed={rol === valor}
            onClick={() => { paginar(0); elegirRol(valor) }}>{nombre}</button>
        ))}
      </div>

      {error ? <p className="error" role="alert">{error}</p>
        : !usuarios ? <p className="tabla-mensaje" role="status">Consultando usuarios…</p>
        : (
          <>
            <div className="tabla-scroll fichas-personal">
              <table>
                <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Cuenta</th></tr></thead>
                <tbody>
                  {visibles.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((u) => (
                    <tr key={u.id_usuario}>
                      <td data-titulo="Usuario">
                        <div className="tabla-persona">
                          <FotoUsuario persona={u} token={token} className="tabla-iniciales" />
                          <div>
                            <strong>{u.nombres} {u.apellidos}</strong>
                            <small>{u.cedula}</small>
                            <small>{u.correo}</small>
                          </div>
                        </div>
                      </td>
                      <td data-titulo="Rol">
                        <span className={'tabla-rol ' + u.rol.toLowerCase()}>{legible(u.rol)}</span>
                      </td>
                      <td data-titulo="Estado">
                        <span className={'tabla-estado ' + (u.activo ? 'activo' : '')}>{u.activo ? 'Activo' : 'Inactivo'}</span>
                      </td>
                      <td data-titulo="Cuenta"><EditarCuenta token={token} cuenta={u} actualizar={actualizar} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!visibles.length && (
              <p className="tabla-mensaje" role="status">
                {usuarios.length ? 'No hay usuarios que coincidan con la búsqueda.' : 'Todavía no hay usuarios registrados.'}
              </p>
            )}
            <Paginador pagina={pagina} paginas={Math.ceil(visibles.length / POR_PAGINA)} cambiar={paginar} />
            <p className="tabla-total" aria-live="polite">{visibles.length} de {usuarios.length} cuentas</p>
          </>
        )}
    </section>
  )
}
