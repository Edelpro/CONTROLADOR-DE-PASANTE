import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile, Session } from '../types/usuario'
import { api, enviar, mensajeError } from '../services/api'
import { limpiarMarca, validarFormulario } from '../services/validacionFormulario'
import { roles } from '../services/roles'
import Brand from '../components/Brand'
import MedicalArt from '../components/MedicalArt'

/** Pantalla de entrada: pide la cédula y la contraseña. */
export default function Login({ onSession }: { onSession: (session: Session) => void }) {
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Antes de abrir el panel pide el perfil y comprueba que el rol tenga una pantalla. */
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const problema = validarFormulario(e.currentTarget)
    setError(problema)
    if (problema) return
    setBusy(true)
    let token = ''
    try {
      const login = await enviar<{ access_token: string; fecha_expiracion: string }>(
        '/login', { usuario: user.trim(), password }, '',
      )
      token = login.access_token
      const profile = await api<Profile>('/me', {}, token)
      if (!profile.activo || !Object.hasOwn(roles, profile.rol))
        throw new Error('Tu cuenta no tiene acceso al sistema. Consulta a Docencia.')
      onSession({ token, profile, expires: login.fecha_expiracion })
    } catch (e) {
      if (token) await api('/logout', { method: 'POST' }, token).catch(() => {})
      setError(mensajeError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-layout">
      <aside className="institution">
        <Brand />
        <div className="mission">
          <MedicalArt />
          <h1>Tu formación, nuestro compromiso.</h1>
          <p>Gestión de horarios, asistencia y control de accesos.</p>
        </div>
      </aside>
      <section className="login-area">
        <div className="login-card">
          <div className="mobile-brand"><Brand /></div>
          <h2>Bienvenido</h2>
          <p className="muted">Escribe tu cédula y tu contraseña para entrar.</p>
          <form onSubmit={submit} noValidate onInput={limpiarMarca}>
            <label htmlFor="user">Cédula o usuario institucional</label>
            <input id="user" value={user} onChange={(e) => setUser(e.target.value)} placeholder="Ingresa tu cédula"
              autoComplete="username" required maxLength={50} disabled={busy} />
            <label htmlFor="password">Contraseña</label>
            <div className="password-field">
              <input id="password" type={visible ? 'text' : 'password'} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="Ingresa tu contraseña"
                autoComplete="current-password" required maxLength={128} disabled={busy} />
              <button type="button" className="show" onClick={() => setVisible((v) => !v)} aria-pressed={visible}>
                {visible ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Verificando…' : 'Iniciar sesión'} <span aria-hidden="true">→</span>
            </button>
          </form>
          <p className="help">¿Olvidaste tu contraseña? Pide a Docencia que te asigne una nueva.</p>
          <div className="security"><span className="dot" /> Acceso institucional</div>
        </div>
        <footer>Departamento de Docencia</footer>
      </section>
    </main>
  )
}
