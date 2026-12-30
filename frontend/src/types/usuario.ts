/** Perfil, sesión y cuentas del directorio. */

export type Role = 'ADMINISTRADOR' | 'GUARDIA' | 'PASANTE'
export type Profile = { id_usuario: number; nombres: string; apellidos: string; usuario: string; rol: Role; activo: boolean }
export type Session = { token: string; profile: Profile; expires: string }

/** Cuenta de pasante o guardia tal como aparece en el directorio. */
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
