import type { Role } from '../types/usuario'

/** Dirección, nombre visible y secciones de cada rol. Inicio y Mi perfil aparecen en los tres menús. */
export const roles: Record<Role, { route: string; title: string; modules: string[] }> = {
  ADMINISTRADOR: {
    route: '/administracion',
    title: 'Administración',
    modules: ['Usuarios', 'Pasantes', 'Horarios', 'Control QR', 'Asistencia', 'Reportes', 'Auditoría'],
  },
  GUARDIA: {
    route: '/guardia',
    title: 'Control de accesos',
    modules: ['Escáner de códigos QR', 'Registro de entradas y salidas'],
  },
  PASANTE: {
    route: '/pasante',
    title: 'Mi jornada',
    modules: ['Mi horario y alimentación', 'Credencial QR personal', 'Mi asistencia'],
  },
}
