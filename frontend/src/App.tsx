import { useState, useEffect } from 'react'
import type { Session } from './types/usuario'
import { roles } from './services/roles'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'

/**
 * Mantiene la sesión en memoria. La fecha de expiración y el aviso de la API devuelven al usuario al
 * acceso, incluso si dejó la pestaña abierta.
 */
export default function App(){
  const [session,setSession]=useState<Session|null>(null)
  function enter(s:Session){setSession(s);history.replaceState(null,'','#'+roles[s.profile.rol].route)}
  function exit(){setSession(null);history.replaceState(null,'','#/login')}
  useEffect(()=>{document.title='Control de internos | HGLPS';if(!session){history.replaceState(null,'','#/login');return} const ms=Date.parse(session.expires)-Date.now();const timer=window.setTimeout(()=>{setSession(null);history.replaceState(null,'','#/login')},Math.max(0,ms));return ()=>window.clearTimeout(timer)},[session])
  useEffect(()=>{
    function limpiar(){ setSession(null);history.replaceState(null,'','#/login') }
    window.addEventListener('sesion-vencida',limpiar)
    return ()=>window.removeEventListener('sesion-vencida',limpiar)
  },[])
  return session?<Dashboard session={session} onExit={exit}/>:<Login onSession={enter}/>
}
