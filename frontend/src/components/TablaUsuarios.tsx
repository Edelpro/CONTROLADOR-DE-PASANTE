import Administrar from './Administrar'
import FotoUsuario from './FotoUsuario'
import { useEffect, useMemo, useState } from 'react'
import { listarUsuarios } from '../services/usuarioService'
import type { UsuarioListado } from '../services/usuarioService'
import './TablaUsuarios.css'

type Filtro = 'TODOS' | 'PASANTE' | 'GUARDIA'
type Resultado = { token: string; revision: number; intento: number; usuarios: UsuarioListado[]; error: string }

export default function TablaUsuarios({ token, revision }: { token: string; revision: number }) {
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('TODOS')
  const [pagina,setPagina]=useState(0)
  const [buscar, setBuscar] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    listarUsuarios(token)
      .then(usuarios => {
        if (vigente) setResultado({ token, revision, intento, usuarios, error: '' })
      })
      .catch(e => {
        if (vigente) setResultado({
          token, revision, intento, usuarios: [],
          error: e instanceof Error ? e.message : 'No se pudieron consultar los usuarios.'
        })
      })
    return () => { vigente = false }
  }, [token, revision, intento])

  // La revisión cambia después de editar una cuenta. Hasta que termine esa consulta se evita mostrar
  // una lista anterior.
  const actualizado = resultado?.token === token && resultado.revision === revision && resultado.intento === intento
  const usuarios = useMemo(() => actualizado ? resultado.usuarios : [], [actualizado, resultado])
  const disponibles = actualizado && !resultado.error
  const visibles = useMemo(() => {
    const normalizar = (texto: string) => texto.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const consulta = normalizar(buscar.trim())
    return usuarios.filter(u =>
      (filtro === 'TODOS' || u.rol === filtro) &&
      normalizar(u.nombres + ' ' + u.apellidos + ' ' + u.cedula + ' ' + u.correo).includes(consulta)
    )
  }, [usuarios, filtro, buscar])

  return (
    <section className="tabla-usuarios" aria-labelledby="tabla-usuarios-titulo">
      <header className="tabla-usuarios-header">
        <div>
          <h2 id="tabla-usuarios-titulo">Usuarios registrados</h2>
          <p>Busca a la persona y pulsa Editar para cambiar sus datos.</p>
        </div>
        <button className="tabla-refrescar" type="button" disabled={!actualizado}
          aria-label="Actualizar usuarios" onClick={() => setIntento(i => i + 1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5M5 10a7.5 7.5 0 0 1 13-4l2 6M19 14a7.5 7.5 0 0 1-13 4l-2-6"/>
          </svg>
        </button>
      </header>

      <div className="tabla-resumen">
        <div><span>Pasantes</span><strong>{disponibles ? usuarios.filter(u => u.rol === 'PASANTE').length : '—'}</strong></div>
        <div><span>Guardias</span><strong>{disponibles ? usuarios.filter(u => u.rol === 'GUARDIA').length : '—'}</strong></div>
      </div>

      <label className="tabla-buscar">
        Buscar usuario
        <input value={buscar} onChange={e => {setPagina(0);setBuscar(e.target.value)}} placeholder="Nombre, cédula o correo" type="search" />
      </label>

      <div className="tabla-filtros" aria-label="Filtrar por rol">
        {([['TODOS', 'Todos'], ['PASANTE', 'Pasantes'], ['GUARDIA', 'Guardias']] as const).map(([valor, texto]) =>
          <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => {setPagina(0);setFiltro(valor)}}>{texto}</button>
        )}
      </div>

      {!actualizado ? <p className="tabla-mensaje" role="status">Consultando usuarios…</p>
        : resultado.error ? <p className="error" role="alert">{resultado.error}</p>
        : <>
          <div className="tabla-scroll fichas-personal">
            <table>
              <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Cuenta</th></tr></thead>
              <tbody>
                {visibles.slice(pagina*12,pagina*12+12).map(u => <tr key={u.id_usuario}>
                  <td data-titulo="Usuario">
                    <div className="tabla-persona">
                      <FotoUsuario persona={u} token={token} className="tabla-iniciales" />
                      <div><strong>{u.nombres} {u.apellidos}</strong><small>{u.cedula}</small><small>{u.correo}</small></div>
                    </div>
                  </td>
                  <td data-titulo="Rol"><span className={'tabla-rol ' + (u.rol === 'GUARDIA' ? 'guardia' : '')}>{u.rol === 'GUARDIA' ? 'Guardia' : 'Pasante'}</span></td>
                  <td data-titulo="Estado"><span className={'tabla-estado ' + (u.activo ? 'activo' : '')}>{u.activo ? 'Activo' : 'Inactivo'}</span></td><td data-titulo="Cuenta"><Administrar token={token} cuenta={u} actualizar={()=>setIntento(i=>i+1)}/></td>
                </tr>)}
              </tbody>
            </table>
          </div>
          {visibles.length === 0 && <p className="tabla-mensaje" role="status">{usuarios.length ? 'No hay usuarios que coincidan con la búsqueda.' : 'Todavía no hay usuarios registrados.'}</p>}
          <div className="doc-form paginador-lista"><button className="doc-btn" disabled={!pagina} onClick={()=>setPagina(pagina-1)}>Anterior</button> Página {pagina+1} de {Math.max(1,Math.ceil(visibles.length/12))} <button className="doc-btn" disabled={visibles.length<=(pagina+1)*12} onClick={()=>setPagina(pagina+1)}>Siguiente</button></div>
          <p className="tabla-total" aria-live="polite">{visibles.length} de {usuarios.length} cuentas</p>
        </>}
    </section>
  )
}
