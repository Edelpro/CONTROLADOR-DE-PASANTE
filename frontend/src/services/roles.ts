import type { Role } from '../types/usuario'

// Cada perfil define su ruta y sus módulos. Dashboard agrega Inicio y Mi perfil a los tres menús.
export const roles = {
  ADMINISTRADOR: { route: '/administracion', title: 'Administración', description: 'Organiza pasantes, turnos y asistencia.', modules: ['Usuarios', 'Pasantes', 'Horarios', 'Control QR', 'Asistencia', 'Reportes', 'Auditoría'] },
  GUARDIA: { route: '/guardia', title: 'Control de accesos', description: 'Escanea la credencial del pasante para registrar su entrada o salida.', modules: ['Escáner de códigos QR', 'Registro de entradas y salidas'] },
  PASANTE: { route: '/pasante', title: 'Mi jornada', description: 'Aquí ves tu próximo turno, tu credencial y tu asistencia.', modules: ['Mi horario y alimentación', 'Credencial QR personal', 'Mi asistencia'] },
} satisfies Record<Role, {route:string; title:string; description:string; modules:string[]}>
