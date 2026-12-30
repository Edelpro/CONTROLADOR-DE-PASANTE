import { useState } from 'react'
import type { FormEvent } from 'react'
import Icono from '../../components/Icono'
import { ApiError, mensajeError } from '../../services/api'
import { leerFoto } from '../../services/archivos'
import { crearUsuario } from '../../services/usuarioService'
import { limpiarMarca, marcarCampo, validarFormulario } from '../../services/validacionFormulario'

type Props = {
  token: string
  guardando: boolean
  guardar: (valor: boolean) => void
  /** Recibe el mensaje que explica qué hacer después del alta. */
  listo: (mensaje: string) => void
}

/** Formulario para crear la cuenta de un pasante o de un guardia. */
export default function NuevoUsuario({ token, guardando, guardar, listo }: Props) {
  const [foto, setFoto] = useState('')
  const [errorFoto, setErrorFoto] = useState('')
  const [verClave, mostrarClave] = useState(false)
  const [error, setError] = useState('')

  async function elegirFoto(campo: HTMLInputElement) {
    setFoto('')
    setErrorFoto('')
    const archivo = campo.files?.[0]
    if (!archivo) return
    try {
      setFoto(await leerFoto(archivo))
    } catch (e) {
      campo.value = ''
      setErrorFoto(mensajeError(e))
    }
  }

  async function registrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulario = e.currentTarget
    const problema = validarFormulario(formulario)
    setError(problema)
    if (problema || !confirm('¿Crear la cuenta con estos datos?')) return
    const datos = Object.fromEntries(new FormData(formulario))
    guardar(true)
    try {
      await crearUsuario(token, { ...datos, ...(foto && { fotografia: foto }) })
      listo(datos.rol === 'PASANTE'
        ? 'Usuario registrado. Ahora completa su ficha en la sección Pasantes.'
        : 'Usuario registrado. El guardia ya puede entrar con su cédula.')
    } catch (e) {
      if (e instanceof ApiError) e.campos.forEach((c) => marcarCampo(formulario, c))
      setError(mensajeError(e))
    } finally {
      guardar(false)
    }
  }

  return (
    <section className="usuario-card">
      <header className="usuario-header">
        <h2>Nuevo usuario</h2>
        <p>Completa los datos. La fotografía es opcional.</p>
      </header>
      <form className="usuario-form" onSubmit={registrar} noValidate onInput={limpiarMarca} onChange={limpiarMarca}>
        <div className="usuario-fotografia">
          <label className="usuario-cargar-foto">
            <div className="usuario-avatar">
              {foto ? <img src={foto} alt="Fotografía seleccionada del usuario" /> : <Icono nombre="persona" tamano={60} />}
              <span className="usuario-camara"><Icono nombre="camara" tamano={16} /></span>
            </div>
            <input type="file" accept="image/jpeg,image/png" onChange={(e) => void elegirFoto(e.currentTarget)} />
            <strong>{foto ? 'Cambiar fotografía' : 'Elegir fotografía'}</strong>
            <small>JPG o PNG, hasta 2 MB</small>
          </label>
          {errorFoto && <p className="error" role="alert">{errorFoto}</p>}
          {foto && <small>La foto se guardará al registrar al usuario.</small>}
        </div>

        <fieldset className="usuario-seccion">
          <legend>Datos personales</legend>
          <label>
            Cédula
            <input name="cedula" placeholder="10 números, sin guion" autoFocus pattern="[0-9]{10}" maxLength={10}
              inputMode="numeric" required />
          </label>
          <label>
            Nombres
            <input name="nombres" placeholder="Ejemplo: María José" minLength={2} maxLength={100} required />
          </label>
          <label>
            Apellidos
            <input name="apellidos" placeholder="Ejemplo: Vera Tomalá" minLength={2} maxLength={100} required />
          </label>
        </fieldset>

        <fieldset className="usuario-seccion">
          <legend>Datos de contacto</legend>
          <label>
            Correo electrónico
            <input name="correo" type="email" placeholder="usuario@correo.com" maxLength={150} required />
          </label>
        </fieldset>

        <fieldset className="usuario-seccion">
          <legend>Acceso al sistema</legend>
          <p className="usuario-pregunta">¿Qué función cumple?</p>
          <div className="usuario-roles">
            <label className="usuario-rol">
              <input type="radio" name="rol" value="PASANTE" defaultChecked />
              <Icono nombre="birrete" tamano={25} />
              <span>Pasante</span>
            </label>
            <label className="usuario-rol">
              <input type="radio" name="rol" value="GUARDIA" />
              <Icono nombre="escudo" tamano={25} />
              <span>Guardia</span>
            </label>
          </div>
          <label>
            Contraseña temporal
            <div className="usuario-password">
              <input name="password" type={verClave ? 'text' : 'password'} placeholder="Mínimo 8 caracteres"
                minLength={8} maxLength={128} autoComplete="new-password" required />
              <button type="button" onClick={() => mostrarClave(!verClave)}>{verClave ? 'Ocultar' : 'Mostrar'}</button>
            </div>
          </label>
          <div className="usuario-aviso">
            Para entrar usará su cédula y esta contraseña temporal. Pídele que la cambie en Mi perfil.
          </div>
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="usuario-guardar" disabled={guardando}>
          {guardando ? 'Registrando...' : 'Registrar usuario'}
        </button>
      </form>
    </section>
  )
}
