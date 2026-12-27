import { useEffect, useState } from 'react'
import { api } from '../services/api'
import FotoUsuario from './FotoUsuario'
import type { UsuarioListado } from '../services/usuarioService'
import type { PasanteListado } from '../types/pasante'
import type { TipoTurno } from '../types/horario'
import '../pages/Asistencia.css'

type Props = { token: string; actualizar: () => void; cuenta?: UsuarioListado; ficha?: PasanteListado }
/**
 * Reutiliza el diálogo para editar cuentas, fichas académicas o el catálogo de turnos. Las
 * propiedades recibidas determinan qué formulario se abre.
 */
export default function Administrar({ token, actualizar, cuenta, ficha }: Props) {
  const [abierto, abrir] = useState(false)
  const [ocupado, esperar] = useState(false)
  const [error, avisar] = useState('')
  const [lista, tipos] = useState<TipoTurno[]>([])
  const [codigo, elegir] = useState('')
  const [foto, ver] = useState('')
  const [leyendoFoto, leerFoto] = useState(false)
  const turno = lista.find((t) => t.codigo === codigo)
  const catalogo = !cuenta && !ficha
  useEffect(() => {
    if (abierto && catalogo)
      api<TipoTurno[]>('/catalogo', {}, token)
        .then(tipos)
        .catch((e) => avisar(e.message))
  }, [abierto, catalogo, token])
  const ruta = cuenta
    ? '/usuarios/' + cuenta.id_usuario
    : ficha
      ? '/pasantes/' + ficha.id_pasante
      : '/catalogo'
  return (
    <div className="doc administracion-ficha" style={{ padding: 0, border: 0, boxShadow: 'none', background: 'transparent' }}>
      <button
        type="button"
        onClick={() => {
          abrir(true)
          avisar('')
          ver('')
        }}
      >
        {catalogo ? 'Catálogo de turnos' : 'Editar'}
      </button>
      {abierto && (
        <dialog aria-labelledby="titulo-edicion"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={(e) => {
            e.preventDefault()
            if (!ocupado && !leyendoFoto) abrir(false)
          }}
        >
          <h2 id="titulo-edicion">
            {cuenta
              ? cuenta.nombres + ' ' + cuenta.apellidos
              : ficha
                ? ficha.nombres + ' ' + ficha.apellidos
                : 'Catálogo de turnos'}
          </h2>
          {catalogo && (
            <label>
              Selecciona un código
              <select value={codigo} onChange={(e) => elegir(e.target.value)}>
                <option value="">Crear turno</option>
                {lista.map((t) => (
                  <option key={t.codigo}>{t.codigo}</option>
                ))}
              </select>
            </label>
          )}
          <form
            key={codigo}
            className="doc-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (ocupado || leyendoFoto || !confirm('¿Guardar estos cambios en el registro institucional?')) return
              const form = new FormData(e.currentTarget)
              const datos: Record<string, unknown> = Object.fromEntries(form)
              // Las casillas desmarcadas se omiten en FormData. Solo el catálogo admite requiere_asistencia.
              if (!ficha) datos.activo = form.has('activo')
              if (catalogo) datos.requiere_asistencia = form.has('requiere_asistencia')
              if (cuenta) {
                if (!datos.password) delete datos.password
                if (foto) datos.fotografia = foto
              }
              if (ficha) for (const k of ['servicio', 'tutor', 'grupo']) if (!datos[k]) datos[k] = null
              esperar(true)
              try {
                await api(ruta, { method: catalogo ? 'POST' : 'PUT', body: JSON.stringify(datos) }, token)
                abrir(false)
                actualizar()
              } catch (e) {
                avisar(e instanceof Error ? e.message : 'Verifica los datos.')
              } finally {
                esperar(false)
              }
            }}
          >
            {cuenta && (
              <>
                <label>
                  Nombres
                  <input required name="nombres" defaultValue={cuenta.nombres} />
                </label>
                <label>
                  Apellidos
                  <input required name="apellidos" defaultValue={cuenta.apellidos} />
                </label>
                <label>
                  Correo
                  <input type="email" required name="correo" defaultValue={cuenta.correo} />
                </label>
                <label>
                  Rol
                  <select name="rol" defaultValue={cuenta.rol}>
                    <option>PASANTE</option>
                    <option>GUARDIA</option>
                  </select>
                </label>
                <label>
                  Nueva contraseña opcional
                  <input
                    name="password"
                    autoComplete="new-password"
                    type="password"
                    minLength={8}
                    maxLength={128}
                  />
                </label>
                <label>
                  Reemplazar foto
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    disabled={ocupado || leyendoFoto}
                    onChange={(e) => {
                      avisar('')
                      ver('')
                      const archivo = e.target.files?.[0]
                      if (!archivo) return
                      if (archivo.size > 2000000) {
                        avisar('Elige una imagen de hasta 2 MB.')
                        e.target.value = ''
                        return
                      }
                      const campo = e.currentTarget
                      const r = new FileReader()
                      leerFoto(true)
                      r.onloadend = () => leerFoto(false)
                      r.onerror = () => {
                        campo.value = ''
                        avisar('No se pudo leer la foto. Selecciona otra imagen.')
                      }
                      r.onload = () => ver(String(r.result))
                      r.readAsDataURL(archivo)
                    }}
                  />
                </label>
                {foto ? (
                  <img width={86} src={foto} alt="Nueva foto" />
                ) : cuenta.tiene_foto && (
                  <FotoUsuario persona={cuenta} token={token} className="foto-edicion" />
                )}
              </>
            )}
            {ficha && (
              <>
                {(
                  [
                    'universidad',
                    'carrera',
                    'servicio',
                    'grupo',
                    'tutor',
                    'fecha_inicio',
                    'fecha_fin',
                  ] as const
                ).map((k) => (
                  <label key={k}>
                    {k.replace('_', ' ')}
                    <input
                      name={k}
                      required={['universidad', 'carrera', 'fecha_inicio', 'fecha_fin'].includes(k)}
                      type={k.startsWith('fecha') ? 'date' : 'text'}
                      defaultValue={ficha[k] || ''}
                    />
                  </label>
                ))}
                <label>
                  Estado académico
                  <select name="estado_academico" defaultValue={ficha.estado_academico}>
                    {['PENDIENTE', 'ACTIVO', 'SUSPENDIDO', 'FINALIZADO'].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {catalogo && (
              <>
                <label>
                  Código
                  <input
                    name="codigo"
                    required
                    pattern="[A-Z0-9]{1,10}"
                    readOnly={!!turno}
                    defaultValue={codigo}
                  />
                </label>
                <label>
                  Nombre
                  <input name="nombre" required defaultValue={turno?.nombre} />
                </label>
                <label>
                  Entrada
                  <input
                    name="hora_entrada"
                    required
                    type="time"
                    defaultValue={turno?.hora_entrada?.slice(0, 5)}
                  />
                </label>
                <label>
                  Salida · misma hora para 24 h
                  <input
                    name="hora_salida"
                    required
                    type="time"
                    defaultValue={turno?.hora_salida?.slice(0, 5)}
                  />
                </label>
                <label>
                  Color
                  <input name="color" type="color" defaultValue={turno?.color || '#E4EEEC'} />
                </label>
                <label>
                  Requiere asistencia
                  <input
                    type="checkbox"
                    name="requiere_asistencia"
                    defaultChecked={turno?.requiere_asistencia ?? true}
                  />
                </label>
              </>
            )}
            {!ficha && (
              <label>
                Activo
                <input
                  type="checkbox"
                  name="activo"
                  defaultChecked={cuenta?.activo ?? turno?.activo ?? true}
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button type="button" disabled={ocupado || leyendoFoto} onClick={() => abrir(false)}>
              Cancelar
            </button>
            <button disabled={ocupado || leyendoFoto}>
              {leyendoFoto ? 'Leyendo foto…' : 'Guardar cambios'}
            </button>
          </form>
        </dialog>
      )}
    </div>
  )
}
