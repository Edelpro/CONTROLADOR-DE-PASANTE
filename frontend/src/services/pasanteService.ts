import { api } from './api'
import { listarUsuarios } from './usuarioService'

import type {
  PasanteCrear,
  PasanteRespuesta,
  PasanteListado
} from '../types/pasante'

// Consultar fichas académicas
export function listarPasantes(token: string) {
  return api<PasanteListado[]>('/pasantes', {}, token)
}

// Registrar ficha académica
export function registrarPasante(
  token: string,
  datos: PasanteCrear
) {
  return api<PasanteRespuesta>(
    '/pasantes',
    {
      method: 'POST',
      body: JSON.stringify(datos)
    },
    token
  )
}

// Obtener pasantes sin ficha académica
export async function consultarDirectorioPasantes(token: string) {

  const [usuarios, pasantes] = await Promise.all([
    listarUsuarios(token),
    listarPasantes(token)
  ])

  const registrados = new Set(
    pasantes.map(p => p.id_usuario)
  )

  const disponibles = usuarios.filter(
    u =>
      u.rol === 'PASANTE' &&
      u.activo &&
      !registrados.has(u.id_usuario)
  )
  return { pasantes, disponibles }
}
