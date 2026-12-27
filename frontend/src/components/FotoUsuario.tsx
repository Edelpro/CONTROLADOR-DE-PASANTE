import { useEffect, useState } from 'react'
import { api } from '../services/api'
import type { UsuarioListado } from '../services/usuarioService'
import './FotoUsuario.css'

type Persona = Pick<UsuarioListado, 'id_usuario' | 'nombres' | 'apellidos' | 'tiene_foto'>
type Props = { persona: Persona; token: string; className: string }

/** Las iniciales ocupan el mismo espacio mientras llega la foto o si el usuario no ha subido una. */
export default function FotoUsuario({ persona, token, className }: Props) {
  const [imagen, mostrar] = useState<{ persona: Persona; src: string }>()
  useEffect(() => {
    if (!persona.tiene_foto) return
    const controlador = new AbortController()
    api<{ fotografia: string | null }>(
      '/usuarios/' + persona.id_usuario + '/foto',
      { signal: controlador.signal },
      token,
    ).then(({ fotografia }) => {
      if (!controlador.signal.aborted && fotografia) mostrar({ persona, src: fotografia })
    }).catch(() => {
      if (!controlador.signal.aborted) mostrar(undefined)
    })
    return () => controlador.abort()
  }, [persona, token])

  // El selector se reutiliza al cambiar de pasante. Una respuesta anterior nunca
  // debe mostrar la foto de otra persona, ni siquiera durante la carga.
  return (
    <span className={'foto-directorio ' + className} aria-hidden="true">
      {imagen?.persona === persona ? (
        <img src={imagen.src} alt="" onError={() => mostrar(undefined)} />
      ) : (
        persona.nombres[0] + persona.apellidos[0]
      )}
    </span>
  )
}
