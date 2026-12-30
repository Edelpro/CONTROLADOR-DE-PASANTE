/** Consultas y registros que se hacen con la credencial QR. */
import { api, enviar } from './api'
import type { RegistroQR } from '../types/asistencia'

/** Los códigos que emite el sistema siempre tienen 43 caracteres. */
export const LARGO_CODIGO = 43
export const esCodigoValido = (texto: string) => /^[A-Za-z0-9_-]{43}$/.test(texto)

/** Lo que ve el guardia después de leer una credencial. */
export type FichaLeida = {
  entrada: string | null
  comida: string | null
  retorno: string | null
  servicio: string
  nombre: string
  foto: string | null
  turno: string
  inicio: string
  fin: string
  horario: number
  /** Movimientos que el servidor acepta en este momento. */
  acciones: string[]
}

/** Credencial propia del pasante con el turno que corresponde a la hora actual. */
export type CredencialPropia = {
  nombre: string
  codigo: string | null
  turno?: string
  servicio?: string
  inicio?: string
  fin?: string
  foto: string | null
}

export const verCredencial = (token: string) => api<CredencialPropia>('/control-qr/credencial', {}, token)

/** Identifica al pasante. Todavía no registra ninguna marca. */
export const consultarCodigo = (token: string, codigo: string) =>
  enviar<FichaLeida>('/control-qr/consultar', { codigo }, token)

/** Guarda la marca que el guardia confirmó para el turno que revisó en pantalla. */
export const registrarMarca = (token: string, codigo: string, accion: string, horario: number) =>
  enviar<RegistroQR>('/control-qr/registrar', { codigo, accion, horario, identidad_confirmada: true }, token)
