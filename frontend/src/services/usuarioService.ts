import { api } from './api'

export type UsuarioListado = {
  id_usuario: number
  tiene_foto: boolean
  cedula: string
  nombres: string
  apellidos: string
  correo: string
  rol: 'PASANTE' | 'GUARDIA'
  activo: boolean
}

export function listarUsuarios(token: string) {
  return api<UsuarioListado[]>('/usuarios', {}, token)
}

export function crearUsuario(token: string, datos: Record<string, FormDataEntryValue>) {
  return api('/usuarios', { method: 'POST', body: JSON.stringify(datos) }, token)
}
