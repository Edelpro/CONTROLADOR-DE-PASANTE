import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { listarUsuarios } from '../../services/usuarioService'
import NuevoUsuario from './NuevoUsuario'
import TablaUsuarios from './TablaUsuarios'

/** Sección Usuarios: directorio de cuentas y alta de personas nuevas. */
export default function Usuarios({ token }: { token: string }) {
  const [abierto, abrir] = useState(false)
  const [guardando, guardar] = useState(false)
  const [mensaje, avisar] = useState('')
  const { datos, error, actualizando, actualizar } = useDatos('usuarios', () => listarUsuarios(token))

  return (
    <div className="usuarios-workspace">
      <div className="barra-alta">
        <p>¿Falta alguien? Crea su cuenta y luego podrá entrar con su cédula.</p>
        <button type="button" className="boton-alta" aria-expanded={abierto} disabled={guardando}
          onClick={() => { abrir(!abierto); avisar('') }}>
          {abierto ? 'Cerrar formulario' : '＋ Nuevo usuario'}
        </button>
      </div>
      {mensaje && <p className="aviso-listo" role="status">{mensaje}</p>}
      {abierto && (
        <NuevoUsuario token={token} guardando={guardando} guardar={guardar} listo={(texto) => {
          abrir(false)
          avisar(texto)
          actualizar()
        }} />
      )}
      <TablaUsuarios token={token} usuarios={datos} error={error} ocupado={actualizando} actualizar={actualizar} />
    </div>
  )
}
