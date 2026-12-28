import { Accesos, IconoModulo } from '../components/InicioDoc'
import './DocenciaUX.css'
import './Modulos.css'
const Auditoria = lazy(() => import('./Auditoria'))
const Asistencia = lazy(() => import('./Asistencia'))
import { lazy, Suspense, useRef, useState } from 'react'
import type { Session } from '../types/usuario'

import './Asistencia.css'
import { api } from '../services/api'
import { roles } from '../services/roles'
import { primerNombre, mayusculaInicial } from '../services/textos'

import Brand from '../components/Brand'
const Usuario = lazy(() => import('./Usuario'))
const Pasante = lazy(() => import('./pasante'))
import Perfil from './Perfil'
const ControlQR = lazy(() => import('./ControlQR'))
const Horarios = lazy(() => import('./Horarios'))
import './Dashboard.css'
import './Adaptable.css'
import './Claridad.css'

/**
 * El panel monta el módulo seleccionado y le pasa la sesión del usuario. La API comprueba los
 * permisos al recibir cada operación.
 */
export default function Dashboard({ session, onExit }: { session: Session; onExit: () => void }) {
  const { profile, token } = session
  const role = roles[profile.rol]

  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [menuAbierto, verMenu] = useState(false)
  const disparador = useRef<HTMLButtonElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const [section, setSection] = useState('Inicio')

  const mostrarQR = [
    'Control QR',
    'Escáner de códigos QR',
    'Registro de entradas y salidas',
    'Credencial QR personal',
  ].includes(section)
  const isAdmin = profile.rol === 'ADMINISTRADOR'

  const nav = ['Inicio', ...role.modules, 'Mi perfil']

  async function logout() {
    setBusy(true)

    try {
      await api('/logout', { method: 'POST' }, token)
      onExit()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cerrar la sesión')
      setBusy(false)
    }
  }

  /**
   * El menú y los accesos de Inicio comparten este control. Tras elegir una sección, el foco pasa al
   * título para anunciar la nueva pantalla.
   */
  function abrirModulo(item: string) {
    if (!nav.includes(item)) {
      setError('Tu rol no tiene acceso a esta sección. Elige una opción del menú.')
      return
    }
    setError('')
    verMenu(false)
    setSection(item)
    requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }))
    window.scrollTo(0, 0)
  }
  return (
    <div className="dashboard" data-modo={section} onClick={(e) => {
      if (menuAbierto && !(e.target as HTMLElement).closest('.sidebar')) verMenu(false)
    }}>


      <aside className="sidebar" data-visible={menuAbierto} onKeyDown={(e) => {
        if (menuAbierto && e.key === 'Escape') {
          verMenu(false)
          disparador.current?.focus()
        }
      }}>
        <Brand />
        <button className="nav-movil" ref={disparador} aria-controls="menu-docencia"
          aria-expanded={menuAbierto} onClick={() => verMenu(!menuAbierto)}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d={menuAbierto ? 'M6 6l12 12M6 18L18 6' : 'M3 6h18M3 12h18M3 18h18'} />
          </svg>
          {menuAbierto ? 'Cerrar' : 'Menú'}
        </button>

        <div className="sidebar-user">
          <div className="avatar">
            {profile.nombres.slice(0, 1).toUpperCase()}
            {profile.apellidos.slice(0, 1).toUpperCase()}
          </div>

          <strong>
            {profile.nombres} {profile.apellidos}
          </strong>

          <span>{role.title}</span>
        </div>

        <nav id="menu-docencia" aria-label="Menú principal">
          {nav.map((item) => (
            <button
              key={item}
              className={section === item ? 'nav-item current' : 'nav-item'}
              aria-current={section === item ? 'page' : undefined}
              onClick={() => abrirModulo(item)}
            >
              <span aria-hidden="true"><IconoModulo modulo={item} /></span>

              {item}
            </button>
          ))}
        </nav>

        <button className="logout" onClick={logout} disabled={busy}>
          <span aria-hidden="true">↪</span>
          {busy ? 'Cerrando...' : 'Cerrar sesión'}
        </button>
      </aside>


      <main className="dash-main">
        <header className="dash-heading">
          <div>
            <p className="role-name">
              {section === 'Inicio' ? 'Departamento de Docencia' : 'Inicio  ›  ' + section}
            </p>

            <h1 tabIndex={-1} ref={titulo}>{section === 'Inicio' ? 'Hola, ' + primerNombre(profile.nombres) : section}</h1>

            <p className="muted">
              {(
                {
                  Inicio: isAdmin ? mayusculaInicial(new Intl.DateTimeFormat('es-EC', {
                    timeZone: 'America/Guayaquil', dateStyle: 'full',
                  }).format(new Date())) : role.description,
                  Horarios: 'Asigna los turnos y publícalos para que cada pasante los vea.',
                  Usuarios: 'Crea y edita las cuentas de pasantes y guardias.',
                  Pasantes: 'Completa la ficha de cada pasante y entrega su credencial.',
                  'Control QR': 'Escanea la credencial y registra la entrada o la salida.',
                  Asistencia: 'Revisa quién llegó, quién falta y las horas de cada turno.',
                  Auditoría: 'Mira qué se cambió en el sistema, quién lo hizo y cuándo.',
                  Reportes: 'Elige las fechas, genera el reporte y descárgalo.',
                  'Escáner de códigos QR': 'Escanea la credencial y confirma la identidad antes de registrar cada movimiento.',
                  'Registro de entradas y salidas': 'Revisa la entrada, la salida y el detalle de los turnos que verificaste.',
                  'Credencial QR personal': 'Muestra este código al guardia cuando entres y cuando salgas.',
                  'Mi horario y alimentación': 'Consulta tus turnos publicados y el horario de alimentación.',
                  'Mi asistencia': 'Revisa tus entradas, salidas y horas registradas.',
                  'Mi perfil': 'Revisa tus datos y cambia tu contraseña.',
                } as Record<string, string>
              )[section] || role.description}
            </p>
          </div>

          <span className="active-session">
            <span className="dot" />
            Sesión activa
          </span>
        </header>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        {section === 'Inicio' && (
          <Accesos modulos={nav.filter((v) => !['Inicio','Usuarios','Pasantes','Auditoría','Mi perfil'].includes(v))} ir={abrirModulo} />
        )}
        <Suspense fallback={<p role="status">Cargando módulo…</p>}>
          {section === 'Auditoría' && isAdmin && <Auditoria token={token} />}
          {['Inicio', 'Asistencia', 'Mi asistencia', 'Reportes', 'Mi horario y alimentación'].includes(
            section,
          ) && (
            <Asistencia
              key={section}
              modo={section}
              navegar={abrirModulo}
              rol={profile.rol}
              token={token}
            />
          )}


          {section === 'Usuarios' && isAdmin && <Usuario token={token} />}


          {section === 'Pasantes' && isAdmin && <Pasante token={token} />}


          {section === 'Mi perfil' && <Perfil profile={profile} token={token} salir={onExit} />}


          {section === 'Horarios' && isAdmin && <Horarios token={token} />}

          {mostrarQR && <ControlQR key={section} token={token} modo={section} />}
        </Suspense>
        <footer className="dash-footer">Hospital General Dr. Liborio Panchana Sotomayor · Docencia</footer>
      </main>
    </div>
  )
}
