import { lazy, Suspense, useRef, useState } from 'react'
import type { Session } from '../types/usuario'
import { api, mensajeError } from '../services/api'
import { fechaEscrita, dia } from '../services/fechas'
import { inicioPorRol, modulos } from '../services/modulos'
import { roles } from '../services/roles'
import { mayusculaInicial, primerNombre } from '../services/textos'
import Accesos from '../components/Accesos'
import Ayuda from '../components/Ayuda'
import Brand from '../components/Brand'
import Icono from '../components/Icono'
import Perfil from './Perfil'

// Cada sección se descarga la primera vez que se abre, para que la entrada sea rápida.
const Usuarios = lazy(() => import('./usuarios/Usuarios'))
const Pasantes = lazy(() => import('./pasantes/Pasantes'))
const Horarios = lazy(() => import('./horarios/Horarios'))
const InicioDocencia = lazy(() => import('./asistencia/InicioDocencia'))
const InicioGuardia = lazy(() => import('./asistencia/InicioGuardia'))
const InicioPasante = lazy(() => import('./asistencia/InicioPasante'))
const ControlDiario = lazy(() => import('./asistencia/ControlDiario'))
const MiHorario = lazy(() => import('./asistencia/MiHorario'))
const Reportes = lazy(() => import('./asistencia/Reportes'))
const Escaner = lazy(() => import('./escaner/Escaner'))
const RegistroMovimientos = lazy(() => import('./escaner/RegistroMovimientos'))
const CredencialPersonal = lazy(() => import('./escaner/CredencialPersonal'))
const Auditoria = lazy(() => import('./Auditoria'))

// Secciones que ya están en el menú y no necesitan un acceso grande en el Inicio.
const soloMenu = ['Usuarios', 'Pasantes', 'Auditoría']

/**
 * Página después de entrar: menú, encabezado y la sección elegida. Las secciones que se ofrecen
 * dependen del rol. El servidor vuelve a comprobar los permisos en cada operación.
 */
export default function Dashboard({ session, onExit }: { session: Session; onExit: () => void }) {
  const { profile, token } = session
  const role = roles[profile.rol]
  const nav = ['Inicio', ...role.modules, 'Mi perfil']

  const [section, setSection] = useState('Inicio')
  const [error, setError] = useState('')
  const [saliendo, salir] = useState(false)
  const [menuAbierto, verMenu] = useState(false)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const inicio = section === 'Inicio'

  async function logout() {
    salir(true)
    try {
      await api('/logout', { method: 'POST' }, token)
      onExit()
    } catch (e) {
      setError(mensajeError(e))
      salir(false)
    }
  }

  /** Abre una sección y lleva el foco al título para anunciar la nueva pantalla. */
  function abrirSeccion(nombre: string) {
    setError('')
    verMenu(false)
    setSection(nombre)
    requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }))
    window.scrollTo(0, 0)
  }

  function contenido() {
    switch (section) {
      case 'Inicio':
        if (profile.rol === 'ADMINISTRADOR') return <InicioDocencia token={token} navegar={abrirSeccion} />
        return profile.rol === 'GUARDIA' ? <InicioGuardia token={token} /> : <InicioPasante token={token} navegar={abrirSeccion} />
      case 'Usuarios': return <Usuarios token={token} />
      case 'Pasantes': return <Pasantes token={token} />
      case 'Horarios': return <Horarios token={token} />
      case 'Asistencia':
      case 'Mi asistencia': return (
        <ControlDiario token={token} admin={profile.rol === 'ADMINISTRADOR'}
          mostrarCredencial={() => abrirSeccion('Credencial QR personal')} />
      )
      case 'Reportes': return <Reportes token={token} />
      case 'Auditoría': return <Auditoria token={token} />
      case 'Control QR':
      case 'Escáner de códigos QR': return <Escaner token={token} />
      case 'Registro de entradas y salidas': return <RegistroMovimientos token={token} />
      case 'Mi horario y alimentación': return <MiHorario token={token} />
      case 'Credencial QR personal': return <CredencialPersonal token={token} />
      case 'Mi perfil': return <Perfil profile={profile} token={token} salir={onExit} />
    }
  }

  return (
    <div className="dashboard" data-modo={section} onClick={(e) => {
      if (menuAbierto && !(e.target as HTMLElement).closest('.sidebar')) verMenu(false)
    }}>
      <aside className="sidebar" data-visible={menuAbierto} onKeyDown={(e) => {
        if (menuAbierto && e.key === 'Escape') {
          verMenu(false)
          botonMenu.current?.focus()
        }
      }}>
        <Brand />
        <button className="nav-movil" ref={botonMenu} aria-controls="menu-docencia"
          aria-expanded={menuAbierto} onClick={() => verMenu(!menuAbierto)}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d={menuAbierto ? 'M6 6l12 12M6 18L18 6' : 'M3 6h18M3 12h18M3 18h18'} />
          </svg>
          {menuAbierto ? 'Cerrar' : 'Menú'}
        </button>
        <div className="sidebar-user">
          <div className="avatar">{(profile.nombres[0] + profile.apellidos[0]).toUpperCase()}</div>
          <strong>{profile.nombres} {profile.apellidos}</strong>
          <span>{role.title}</span>
        </div>
        <nav id="menu-docencia" aria-label="Menú principal">
          {nav.map((item) => (
            <button key={item} className={section === item ? 'nav-item current' : 'nav-item'}
              aria-current={section === item ? 'page' : undefined} onClick={() => abrirSeccion(item)}>
              <span aria-hidden="true"><Icono nombre={modulos[item]?.icono ?? 'inicio'} tamano={21} /></span>
              {item}
            </button>
          ))}
        </nav>
        <button className="logout" onClick={logout} disabled={saliendo}>
          <span aria-hidden="true">↪</span>
          {saliendo ? 'Cerrando...' : 'Cerrar sesión'}
        </button>
      </aside>

      <main className="dash-main">
        <header className="dash-heading">
          <div>
            <p className="role-name">{inicio ? 'Departamento de Docencia' : 'Inicio  ›  ' + section}</p>
            <h1 tabIndex={-1} ref={titulo}>{inicio ? 'Hola, ' + primerNombre(profile.nombres) : section}</h1>
            <p className="muted">
              {!inicio ? modulos[section].descripcion
                : profile.rol === 'ADMINISTRADOR' ? mayusculaInicial(fechaEscrita(dia(), { dateStyle: 'full' }))
                : inicioPorRol[profile.rol].descripcion}
            </p>
          </div>
          <Ayuda key={section} seccion={section} rol={profile.rol} />
        </header>

        {error && <p role="alert" className="error">{error}</p>}
        {inicio && <Accesos secciones={role.modules.filter((m) => !soloMenu.includes(m))} ir={abrirSeccion} />}
        <Suspense fallback={<p role="status">Cargando módulo…</p>}>{contenido()}</Suspense>
        <footer className="dash-footer">Departamento de Docencia</footer>
      </main>
    </div>
  )
}
