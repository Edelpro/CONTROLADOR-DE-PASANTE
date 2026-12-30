/** Ficha académica: datos que se envían, respuesta y fila del directorio. */

export type EstadoAcademico =
  | 'PENDIENTE'
  | 'ACTIVO'
  | 'FINALIZADO'
  | 'SUSPENDIDO'

export interface PasanteCrear {
  id_usuario: number
  universidad: string
  carrera: string
  servicio: string | null
  grupo?: string | null
  tutor: string | null
  fecha_inicio: string
  fecha_fin: string
  estado_academico: EstadoAcademico
}

export interface PasanteRespuesta extends PasanteCrear {
  id_pasante: number
  fecha_creacion: string
}

export interface PasanteListado extends PasanteRespuesta {
  tiene_foto: boolean
  cedula: string
  nombres: string
  apellidos: string
  correo: string
}
