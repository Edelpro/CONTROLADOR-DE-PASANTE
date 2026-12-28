
import { useState } from 'react'
import type { FormEvent } from 'react'
import { crearUsuario } from '../services/usuarioService'
import { ApiError } from '../services/api'
import { validarFormulario, limpiarMarca, marcarCampo } from '../services/validacionFormulario'
import TablaUsuarios from '../components/TablaUsuarios'
import './Usuario.css'

export default function Usuario({ token }: { token: string }) {

  const [foto, setFoto] = useState('')
  const [errorFoto, setErrorFoto] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [revision, setRevision] = useState(0)
  const [abierto, abrir] = useState(false)

  /**
   * Valida los datos y adjunta la fotografía cuando se seleccionó una. Después del alta se actualiza
   * la lista de usuarios.
   */
  async function registrarUsuario(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const formulario = e.currentTarget
    const validacion = validarFormulario(formulario)
    if (validacion) { setError(true); setEstado(validacion); return }
    const datos = Object.fromEntries(new FormData(formulario))

    setGuardando(true)
    setEstado('')
    setError(false)

    try {
      if(!confirm('¿Crear la cuenta con estos datos?')) return
      await crearUsuario(token, {...datos,...(foto?{fotografia:foto}:{})})
      setRevision(r => r + 1)

      setEstado(datos.rol === 'PASANTE'
        ? 'Usuario registrado. Ahora completa su ficha en la sección Pasantes.'
        : 'Usuario registrado. El guardia ya puede entrar con su cédula.')
      abrir(false)
      setFoto('')
      setErrorFoto('')
      setMostrarPassword(false)

    } catch (e) {
      setError(true)
      if (e instanceof ApiError) e.campos.forEach(c => marcarCampo(formulario, c))
      setEstado(
        e instanceof Error
          ? e.message
          : 'Error al registrar el usuario.'
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="usuarios-workspace">
    <div className="barra-alta">
      <p>¿Falta alguien? Crea su cuenta y luego podrá entrar con su cédula.</p>
      <button type="button" className="boton-alta" aria-expanded={abierto} disabled={guardando}
        onClick={() => {
          abrir(!abierto)
          setEstado('')
          setError(false)
          setFoto('')
          setErrorFoto('')
          setMostrarPassword(false)
        }}>
        {abierto ? 'Cerrar formulario' : '＋ Nuevo usuario'}
      </button>
    </div>
    {!abierto && estado && !error && <p className="aviso-listo" role="status">{estado}</p>}
    {abierto && <section className="usuario-card">

      <header className="usuario-header">
        <h2>Nuevo usuario</h2>
        <p>Completa los datos. La fotografía es opcional.</p>
      </header>

      <form
        className="usuario-form"
        onSubmit={registrarUsuario}
        noValidate
        onInput={limpiarMarca}
        onChange={limpiarMarca}
      >

        {/* FOTOGRAFÍA DEL USUARIO */}

        <div className="usuario-fotografia">

          <label className="usuario-cargar-foto">

            <div className="usuario-avatar">

              {foto ? (
                <img
                  src={foto}
                  alt="Fotografía seleccionada del usuario"
                />
              ) : (
                <svg
                  width="60"
                  height="60"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 22v-2a8 8 0 0 1 16 0v2" />
                </svg>
              )}

              <span className="usuario-camara">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </span>

            </div>

            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={(e) => {
                const archivo = e.target.files?.[0]

                setFoto('')
                if (!archivo) return

                if (
                  !['image/jpeg', 'image/png'].includes(archivo.type)
                  || archivo.size > 2 * 1024 * 1024
                ) {
                  setErrorFoto('Selecciona una imagen JPG o PNG de hasta 2 MB.')
                  e.target.value = ''
                  return
                }

                const lector = new FileReader()

                lector.onload = () => {
                  setFoto(String(lector.result))
                  setErrorFoto('')
                }

                lector.readAsDataURL(archivo)
              }}
            />

            <strong>{foto ? 'Cambiar fotografía' : 'Elegir fotografía'}</strong>
            <small>JPG o PNG, hasta 2 MB</small>

          </label>

          {errorFoto && (
            <p className="error" role="alert">{errorFoto}</p>
          )}

          {foto && <small>La foto se guardará al registrar al usuario.</small>}

        </div>

        {/* DATOS PERSONALES */}

        <fieldset className="usuario-seccion">

          <legend>Datos personales</legend>

          <label>
            Cédula
            <input
              name="cedula"
              placeholder="10 números, sin guion"
              autoFocus
              pattern="[0-9]{10}"
              maxLength={10}
              inputMode="numeric"
              required
            />
          </label>

          <label>
            Nombres
            <input
              name="nombres"
              placeholder="Ejemplo: María José"
              minLength={2}
              maxLength={100}
              required
            />
          </label>

          <label>
            Apellidos
            <input
              name="apellidos"
              placeholder="Ejemplo: Vera Tomalá"
              minLength={2}
              maxLength={100}
              required
            />
          </label>

        </fieldset>

        {/* DATOS DE CONTACTO */}

        <fieldset className="usuario-seccion">

          <legend>Datos de contacto</legend>

          <label>
            Correo electrónico
            <input
              name="correo"
              type="email"
              placeholder="usuario@correo.com"
              maxLength={150}
              required
            />
          </label>

        </fieldset>

        {/* ACCESO AL SISTEMA */}

        <fieldset className="usuario-seccion">

          <legend>Acceso al sistema</legend>

          <p className="usuario-pregunta">¿Qué función cumple?</p>

          <div className="usuario-roles">

            <label className="usuario-rol">

              <input
                type="radio"
                name="rol"
                value="PASANTE"
                defaultChecked
              />

              <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="m2 9 10-5 10 5-10 5z" />
                <path d="M6 11v6c4 4 8 4 12 0v-6" />
              </svg>

              <span>Pasante</span>

            </label>

            <label className="usuario-rol">

              <input
                type="radio"
                name="rol"
                value="GUARDIA"
              />

              <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="m12 3 8 4v6c0 5-8 9-8 9s-8-4-8-9V7z" />
                <path d="m8 12 3 3 5-6" />
              </svg>

              <span>Guardia</span>

            </label>

          </div>

          <label>
            Contraseña temporal

            <div className="usuario-password">

              <input
                name="password"
                type={mostrarPassword ? 'text' : 'password'}
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
              />

              <button
                type="button"
                onClick={() => setMostrarPassword(!mostrarPassword)}
              >
                {mostrarPassword ? 'Ocultar' : 'Mostrar'}
              </button>

            </div>
          </label>

          <div className="usuario-aviso">
            Para entrar usará su cédula y esta contraseña temporal.
            Pídele que la cambie en Mi perfil.
          </div>

        </fieldset>

        {estado && error && (
          <p
            className="error"
            role="alert"
          >
            {estado}
          </p>
        )}

        <button
          type="submit"
          className="usuario-guardar"
          disabled={guardando}
        >
          {guardando ? 'Registrando...' : 'Registrar usuario'}
        </button>

      </form>

    </section>}
    <TablaUsuarios token={token} revision={revision} />
    </div>
  )
}
