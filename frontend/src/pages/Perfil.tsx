import { useState } from 'react'
import type { Profile } from '../types/usuario'
import { api } from '../services/api'

/**
 * Al cambiar la contraseña, la API invalida todas las sesiones de la cuenta. La pantalla vuelve al
 * acceso después de recibir la confirmación.
 */
export default function Perfil({
  profile,
  token,
  salir,
}: {
  profile: Profile
  token: string
  salir: () => void
}) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [visible, mostrar] = useState(false)
  return (
    <section className="panel doc perfil-docencia">
      <h2>
        {profile.nombres} {profile.apellidos}
      </h2>
      <p>
        {profile.usuario} · {profile.rol === 'ADMINISTRADOR' ? 'Administración' : profile.rol === 'GUARDIA' ? 'Guardia' : 'Pasante'}
      </p>
      <h3>Cambiar contraseña</h3>
      <p>Al guardarla se cerrará tu sesión y entrarás con la contraseña nueva.</p>
      <form
        className="doc-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const d = new FormData(e.currentTarget)
          if (d.get('nueva') !== d.get('confirmar')) {
            setError('Las dos contraseñas nuevas no coinciden. Escríbelas otra vez.')
            return
          }
          if (!confirm('¿Cambiar la contraseña? Se cerrará tu sesión en todos los equipos.')) return
          setOcupado(true)
          try {
            await api(
              '/me/password',
              { method: 'PUT', body: JSON.stringify({ actual: d.get('actual'), nueva: d.get('nueva') }) },
              token,
            )
            alert('Contraseña actualizada. Inicia sesión nuevamente.')
            salir()
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Actualiza la sesión e inténtalo otra vez.')
          } finally {
            setOcupado(false)
          }
        }}
      >
        <label>
          Contraseña actual
          <input name="actual" required type={visible ? 'text' : 'password'} autoComplete="current-password" />
        </label>
        <label>
          Contraseña nueva (mínimo 8 caracteres)
          <input
            type={visible ? 'text' : 'password'}
            minLength={8}
            maxLength={128}
            name="nueva"
            required
            autoComplete="new-password"
          />
        </label>
        <label>
          Repite la contraseña nueva
          <input name="confirmar" type={visible ? 'text' : 'password'} autoComplete="new-password" required />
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
