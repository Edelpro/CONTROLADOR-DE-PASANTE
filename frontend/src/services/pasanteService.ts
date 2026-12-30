/** Consultas y altas de fichas académicas. */
import { api, enviar } from './api'
import { listarUsuarios } from './usuarioService'
import type { PasanteCrear, PasanteListado, PasanteRespuesta } from '../types/pasante'

export const listarPasantes = (token: string, opciones: RequestInit = {}) =>
  api<PasanteListado[]>('/pasantes', opciones, token)

export const registrarPasante = (token: string, datos: PasanteCrear) =>
  enviar<PasanteRespuesta>('/pasantes', datos, token)

/** Devuelve las fichas y las cuentas activas de pasante que todavía no tienen una. */
export async function consultarDirectorioPasantes(token: string) {
  const [usuarios, pasantes] = await Promise.all([listarUsuarios(token), listarPasantes(token)])
  const conFicha = new Set(pasantes.map((p) => p.id_usuario))
  const disponibles = usuarios.filter((u) => u.rol === 'PASANTE' && u.activo && !conFicha.has(u.id_usuario))
  return { pasantes, disponibles }
}
