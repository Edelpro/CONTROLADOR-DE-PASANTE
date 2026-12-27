export type Role = 'ADMINISTRADOR' | 'GUARDIA' | 'PASANTE'
export type Profile = { id_usuario: number; nombres: string; apellidos: string; usuario: string; rol: Role; activo: boolean }
export type Session = { token: string; profile: Profile; expires: string }
