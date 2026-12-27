import type { Role } from '../types/usuario'

// Cada perfil define su ruta y sus módulos. Dashboard agrega Inicio y Mi perfil a los tres menús.
export const roles = {
  ADMINISTRADOR: { route: '/administracion', title: 'Administración', description: 'Gestiona las cuentas y permisos del personal.', modules: ['Usuarios', 'Pasantes', 'Horarios', 'Control QR', 'Asistencia', 'Reportes', 'Auditoría'] },
  GUARDIA: { route: '/guardia', title: 'Control de accesos', description: 'Área de verificación para el personal de seguridad.', modules: ['Escáner de códigos QR', 'Registro de entradas y salidas'] },
  PASANTE: { route: '/pasante', title: 'Mi jornada', description: 'Consulta tu información y las actividades de tu internado.', modules: ['Mi horario y alimentación', 'Credencial QR personal', 'Mi asistencia'] },
} satisfies Record<Role, {route:string; title:string; description:string; modules:string[]}>
