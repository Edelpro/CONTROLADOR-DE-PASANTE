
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
      if(!confirm('¿Confirmas la creación de la cuenta y el rol seleccionado?')) return
      await crearUsuario(token, {...datos,...(foto?{fotografia:foto}:{})})
      setRevision(r => r + 1)

      setEstado('Usuario registrado correctamente.')
      formulario.reset()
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
    <section className="usuario-card">

      <header className="usuario-header">
        <h2>Nuevo usuario</h2>
        <p>Registro de personal institucional</p>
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

            <strong>Seleccionar fotografía</strong>
            <small>JPG o PNG · Máximo 2 MB</small>

          </label>

          {errorFoto && (
            <p className="error" role="alert">{errorFoto}</p>
          )}

          <small>Vista previa · aún no se guarda en el servidor</small>

        </div>

        {/* DATOS PERSONALES */}

        <fieldset className="usuario-seccion">

          <legend>Datos personales</legend>

          <label>
            Cédula
            <input
              name="cedula"
              placeholder="Ingrese su número de cédula"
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
              placeholder="Ingrese los nombres"
              minLength={2}
              maxLength={100}
              required
            />
          </label>

          <label>
            Apellidos
            <input
              name="apellidos"
              placeholder="Ingrese los apellidos"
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

          <label>Seleccione el rol</label>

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
            La cédula será el nombre de usuario para ingresar
            al sistema institucional.
          </div>

        </fieldset>

        {estado && (
          <p
            className={error ? 'error' : 'success'}
            role={error ? "alert" : "status"}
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

    </section>
    <TablaUsuarios token={token} revision={revision} />
    </div>
  )
}
