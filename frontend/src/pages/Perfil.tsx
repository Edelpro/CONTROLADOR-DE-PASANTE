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
  return (
    <section className="panel doc perfil-docencia">
      <h2>
        {profile.nombres} {profile.apellidos}
      </h2>
      <p>
        {profile.usuario} · {profile.rol === 'ADMINISTRADOR' ? 'Administración' : profile.rol === 'GUARDIA' ? 'Guardia' : 'Pasante'}
      </p>
      <h3>Cambiar contraseña</h3>
      <form
        className="doc-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const d = new FormData(e.currentTarget)
          if (d.get('nueva') !== d.get('confirmar')) {
            setError('Comprueba la confirmación. Las contraseñas son distintas.')
            return
          }
          if (!confirm('¿Guardar la contraseña y cerrar todas tus sesiones?')) return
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
          <input name="actual" required type="password" autoComplete="current-password" />
        </label>
        <label>
          Nueva · mínimo 8 caracteres
          <input
            type="password"
            minLength={8}
            maxLength={128}
            name="nueva"
            required
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirma la contraseña
          <input name="confirmar" type="password" autoComplete="new-password" required />
        </label>
        <button disabled={ocupado}>Actualizar contraseña</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
