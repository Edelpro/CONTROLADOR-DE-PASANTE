import { useEffect, useState } from 'react'
import { api } from '../services/api'
import FotoUsuario from './FotoUsuario'
import type { UsuarioListado } from '../services/usuarioService'
import type { PasanteListado } from '../types/pasante'
import type { TipoTurno } from '../types/horario'
import { legible } from '../services/textos'
import '../pages/Asistencia.css'

// Los límites coinciden con los que comprueba el servidor al guardar la ficha.
const camposFicha = [
  { clave: 'universidad', texto: 'Universidad', min: 2, max: 150 },
  { clave: 'carrera', texto: 'Carrera', min: 2, max: 100 },
  { clave: 'servicio', texto: 'Servicio hospitalario (opcional)', max: 100 },
  { clave: 'grupo', texto: 'Grupo (opcional)', max: 30 },
  { clave: 'tutor', texto: 'Tutor responsable (opcional)', max: 150 },
  { clave: 'fecha_inicio', texto: 'Fecha de inicio' },
  { clave: 'fecha_fin', texto: 'Fecha de finalización' },
] as const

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
        {catalogo ? 'Tipos de turno' : 'Editar'}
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
                : 'Tipos de turno'}
          </h2>
          {catalogo && <p>Crea un tipo de turno nuevo o elige uno de la lista para cambiar su horario.</p>}
          {catalogo && (
            <label>
              ¿Qué deseas hacer?
              <select value={codigo} onChange={(e) => elegir(e.target.value)}>
                <option value="">Crear un tipo de turno nuevo</option>
                {lista.map((t) => (
                  <option key={t.codigo} value={t.codigo}>Cambiar {t.codigo} · {t.nombre}</option>
                ))}
              </select>
            </label>
          )}
          <form
            key={codigo}
            className="doc-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (ocupado || leyendoFoto || !confirm('¿Guardar estos cambios?')) return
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
                  <input required minLength={2} maxLength={100} name="nombres" defaultValue={cuenta.nombres} />
                </label>
                <label>
                  Apellidos
                  <input required minLength={2} maxLength={100} name="apellidos" defaultValue={cuenta.apellidos} />
                </label>
                <label>
                  Correo electrónico
                  <input type="email" maxLength={150} required name="correo" defaultValue={cuenta.correo} />
                </label>
                <label>
                  Rol
                  <select name="rol" defaultValue={cuenta.rol}>
                    <option value="PASANTE">Pasante</option>
                    <option value="GUARDIA">Guardia</option>
                  </select>
                </label>
                <label>
                  Contraseña nueva (déjala vacía para no cambiarla)
                  <input
                    name="password"
                    autoComplete="new-password"
                    type="password"
                    minLength={8}
                    maxLength={128}
                  />
                </label>
                <label>
                  Cambiar foto (JPG o PNG, hasta 2 MB)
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
                {camposFicha.map((campo) => (
                  <label key={campo.clave}>
                    {campo.texto}
                    <input
                      name={campo.clave}
                      required={!campo.texto.endsWith('(opcional)')}
                      type={campo.clave.startsWith('fecha') ? 'date' : 'text'}
                      minLength={'min' in campo ? campo.min : undefined}
                      maxLength={'max' in campo ? campo.max : undefined}
                      defaultValue={ficha[campo.clave] || ''}
                    />
                  </label>
                ))}
                <label>
                  Estado académico
                  <select name="estado_academico" defaultValue={ficha.estado_academico}>
                    {['PENDIENTE', 'ACTIVO', 'SUSPENDIDO', 'FINALIZADO'].map((k) => (
                      <option key={k} value={k}>{legible(k)}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {catalogo && (
              <>
                <label>
                  Código corto (letras mayúsculas y números)
                  <input
                    maxLength={10}
                    title="De 1 a 10 letras mayúsculas o números, sin espacios"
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
                  Hora de entrada
                  <input
                    name="hora_entrada"
                    required
                    type="time"
                    defaultValue={turno?.hora_entrada?.slice(0, 5)}
                  />
                </label>
                <label>
                  Hora de salida (la misma de entrada si dura 24 horas)
                  <input
                    name="hora_salida"
                    required
                    type="time"
                    defaultValue={turno?.hora_salida?.slice(0, 5)}
                  />
                </label>
                <label>
                  Color en el calendario
                  <input name="color" type="color" defaultValue={turno?.color || '#E4EEEC'} />
                </label>
                <label>
                  El guardia registra la asistencia de este turno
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
                {cuenta ? 'Cuenta activa: puede entrar al sistema' : 'Disponible para asignar'}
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
