/** Consultas y altas de cuentas. */
import { api, enviar } from './api'
import type { UsuarioListado } from '../types/usuario'

export const listarUsuarios = (token: string) => api<UsuarioListado[]>('/usuarios', {}, token)

export const crearUsuario = (token: string, datos: object) => enviar('/usuarios', datos, token)
