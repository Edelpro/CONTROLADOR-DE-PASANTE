import { useState } from 'react'
import FormularioEdicion from '../../components/FormularioEdicion'
import FotoUsuario from '../../components/FotoUsuario'
import { leerFoto } from '../../services/archivos'
import { mensajeError } from '../../services/api'
import type { UsuarioListado } from '../../types/usuario'

type Props = { token: string; cuenta: UsuarioListado; actualizar: () => void }

/** Cambia los datos, la foto, la contraseña o el acceso de una cuenta. */
export default function EditarCuenta({ token, cuenta, actualizar }: Props) {
  const [foto, ver] = useState('')
  const [leyendo, leer] = useState(false)
  const [aviso, avisar] = useState('')

  async function elegirFoto(campo: HTMLInputElement) {
    ver('')
    avisar('')
    const archivo = campo.files?.[0]
    if (!archivo) return
    leer(true)
    try {
      ver(await leerFoto(archivo))
    } catch (e) {
      campo.value = ''
      avisar(mensajeError(e))
    } finally {
      leer(false)
    }
  }

  return (
    <FormularioEdicion boton="Editar" titulo={cuenta.nombres + ' ' + cuenta.apellidos} token={token}
      ruta={'/usuarios/' + cuenta.id_usuario} metodo="PUT" leyendo={leyendo} aviso={aviso} alGuardar={actualizar}
      alAbrir={() => {
        ver('')
        avisar('')
      }}
      preparar={(campos) => {
        const { password, ...datos } = Object.fromEntries(campos)
        return {
          ...datos,
          // Una casilla sin marcar no llega en el formulario.
          activo: campos.has('activo'),
          // La contraseña y la foto solo se envían si cambiaron.
          ...(password && { password }),
          ...(foto && { fotografia: foto }),
        }
      }}>
      <label>
        Nombres
        <input name="nombres" defaultValue={cuenta.nombres} minLength={2} maxLength={100} required />
      </label>
      <label>
        Apellidos
        <input name="apellidos" defaultValue={cuenta.apellidos} minLength={2} maxLength={100} required />
      </label>
      <label>
        Correo electrónico
        <input name="correo" type="email" defaultValue={cuenta.correo} maxLength={150} required />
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
        <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} />
      </label>
      <label>
        Cambiar foto (JPG o PNG, hasta 2 MB)
        {/* Sin nombre, el archivo no se mezcla con los datos del formulario. */}
        <input type="file" accept="image/jpeg,image/png" disabled={leyendo}
          onChange={(e) => void elegirFoto(e.currentTarget)} />
      </label>
      {foto ? <img width={86} src={foto} alt="Nueva foto" />
        : cuenta.tiene_foto && <FotoUsuario persona={cuenta} token={token} className="foto-edicion" />}
      <label>
        Cuenta activa: puede entrar al sistema
        <input type="checkbox" name="activo" defaultChecked={cuenta.activo} />
      </label>
    </FormularioEdicion>
  )
}
