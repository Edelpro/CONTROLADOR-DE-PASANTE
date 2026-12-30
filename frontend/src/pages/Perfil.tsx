import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../types/usuario'
import { enviar, mensajeError } from '../services/api'
import { legible } from '../services/textos'

/**
 * Sección Mi perfil: datos de la cuenta y cambio de contraseña. Al cambiarla, el servidor cierra
 * todas las sesiones de la cuenta y la pantalla vuelve a la entrada.
 */
export default function Perfil({ profile, token, salir }: { profile: Profile; token: string; salir: () => void }) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [visible, mostrar] = useState(false)
  const tipo = visible ? 'text' : 'password'

  async function cambiar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { actual, nueva, confirmar } = Object.fromEntries(new FormData(e.currentTarget))
    if (nueva !== confirmar) {
      setError('Las dos contraseñas nuevas no coinciden. Escríbelas otra vez.')
      return
    }
    if (!confirm('¿Cambiar la contraseña? Se cerrará tu sesión en todos los equipos.')) return
    setOcupado(true)
    setError('')
    try {
      await enviar('/me/password', { actual, nueva }, token, 'PUT')
      alert('Contraseña actualizada. Inicia sesión nuevamente.')
      salir()
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="panel doc perfil-docencia">
      <h2>{profile.nombres} {profile.apellidos}</h2>
      <p>{profile.usuario} · {legible(profile.rol)}</p>
      <h3>Cambiar contraseña</h3>
      <p>Al guardarla se cerrará tu sesión y entrarás con la contraseña nueva.</p>
      <form className="doc-form" onSubmit={cambiar}>
        <label>
          Contraseña actual
          <input name="actual" type={tipo} autoComplete="current-password" required />
        </label>
        <label>
          Contraseña nueva (mínimo 8 caracteres)
          <input name="nueva" type={tipo} autoComplete="new-password" minLength={8} maxLength={128} required />
        </label>
        <label>
          Repite la contraseña nueva
          <input name="confirmar" type={tipo} autoComplete="new-password" required />
        </label>
        <label className="ver-claves">
          <input type="checkbox" checked={visible} onChange={(e) => mostrar(e.target.checked)} />
          Mostrar las contraseñas
        </label>
        <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Cambiar contraseña'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
