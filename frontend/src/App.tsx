import { useEffect, useState } from 'react'
import type { Session } from './types/usuario'
import { roles } from './services/roles'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'

/**
 * Decide qué se ve: la pantalla de entrada o el panel. La sesión vive solo en la memoria de la
 * página y termina cuando vence, cuando el servidor la rechaza o cuando la persona la cierra.
 */
export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const salir = () => setSession(null)

  useEffect(() => {
    history.replaceState(null, '', '#' + (session ? roles[session.profile.rol].route : '/login'))
    if (!session) return
    const restante = Math.max(0, Date.parse(session.expires) - Date.now())
    const timer = window.setTimeout(salir, restante)
    return () => window.clearTimeout(timer)
  }, [session])

  useEffect(() => {
    window.addEventListener('sesion-vencida', salir)
    return () => window.removeEventListener('sesion-vencida', salir)
  }, [])

  return session ? <Dashboard session={session} onExit={salir} /> : <Login onSession={setSession} />
}
