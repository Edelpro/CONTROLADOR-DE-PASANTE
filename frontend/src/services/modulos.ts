/**
 * Textos de cada sección en un solo lugar: menú, accesos del Inicio, encabezado y ayuda.
 * Para cambiar lo que se explica en una pantalla basta con editar este archivo.
 */
import type { Role } from '../types/usuario'

type Modulo = {
  icono: string
  /** Frase corta de los accesos del Inicio. */
  breve: string
  /** Frase que aparece debajo del título. */
  descripcion: string
  /** Pasos de la ventana «¿Cómo se usa?». */
  pasos: string[]
  /** Dato que conviene tener presente. */
  nota?: string
}

const escanear = [
  'Pulsa «Activar cámara» y centra el código en el recuadro. Si tienes un lector conectado, elige «Lector USB».',
  'Pulsa «Consultar identidad». Aparecen la foto, el nombre y el turno del pasante.',
  'Compara la foto con la persona y marca la casilla de identidad.',
  'Pulsa el movimiento que corresponde: entrada, comida, retorno o salida. Confírmalo.',
]

export const modulos: Record<string, Modulo> = {
  Usuarios: {
    icono: 'personas',
    breve: 'Cuentas y permisos',
    descripcion: 'Crea y edita las cuentas de pasantes y guardias.',
    pasos: [
      'Busca primero a la persona por nombre, cédula o correo. Así evitas crearla dos veces.',
      'Si no existe, pulsa «Nuevo usuario», llena los datos y elige si es pasante o guardia.',
      'Entrégale la contraseña temporal. Entrará con su cédula y podrá cambiarla en Mi perfil.',
      'Con «Editar» corriges datos, cambias la foto, pones otra contraseña o desactivas la cuenta.',
    ],
    nota: 'Después de crear un pasante hay que completar su ficha en la sección Pasantes.',
  },
  Pasantes: {
    icono: 'birrete',
    breve: 'Fichas académicas',
    descripcion: 'Completa la ficha de cada pasante y entrega su credencial.',
    pasos: [
      'Pulsa «Nueva ficha», elige a la persona y completa universidad, carrera y fechas del internado.',
      'Deja el estado en «Activo» cuando ya pueda recibir turnos.',
      'Pulsa «Credencial QR» para emitir su código. Puedes imprimirlo o el pasante lo abre en su teléfono.',
      'Si pierde la credencial, usa «Reemplazar QR». El código anterior deja de servir.',
    ],
    nota: 'La persona aparece en la lista de nuevas fichas solo si ya tiene cuenta de pasante.',
  },
  Horarios: {
    icono: 'calendario',
    breve: 'Asignar y publicar turnos',
    descripcion: 'Asigna los turnos y publícalos para que cada pasante los vea.',
    pasos: [
      'Elige al pasante y mira el calendario por día, semana o mes.',
      'Pulsa «Asignar horario», o el signo + de un día, y escoge la fecha y el tipo de turno.',
      'Para repetir el mismo turno abre «Repetir en otros días del mes» y toca cada día.',
      'Revisa los borradores y pulsa «Publicar mes». Desde ese momento los pasantes ven sus turnos.',
      'Pulsa un turno para ver su detalle, copiarlo, editarlo o eliminarlo.',
    ],
    nota: 'Un borrador solo lo ve Docencia. El pasante lo ve cuando se publica.',
  },
  'Control QR': {
    icono: 'qr',
    breve: 'Escanear credenciales',
    descripcion: 'Escanea la credencial y registra la entrada o la salida.',
    pasos: escanear,
    nota: 'Leer el código todavía no registra nada. La marca se guarda cuando confirmas el movimiento.',
  },
  Asistencia: {
    icono: 'visto',
    breve: 'Quién llegó y quién falta',
    descripcion: 'Revisa quién llegó, quién falta y las horas de cada turno.',
    pasos: [
      'La pantalla abre con los turnos de hoy. Usa las flechas para ir a otro día.',
      'Pulsa un estado, por ejemplo «Ausente», para ver solo esos turnos.',
      'Pulsa el nombre del pasante para ver sus marcas, sus horas y el historial.',
      'Cuando el turno ya cerró, dentro del detalle puedes corregir horas o justificar una falta.',
    ],
    nota: 'Las correcciones guardan tu nombre y el motivo. Las marcas originales se conservan.',
  },
  Reportes: {
    icono: 'barras',
    breve: 'Horas y descargas',
    descripcion: 'Elige las fechas, genera el reporte y descárgalo.',
    pasos: [
      'Escoge el tipo de reporte y las fechas.',
      'Si necesitas menos datos, filtra por pasante, estado o servicio.',
      'Pulsa «Generar reporte» y revisa el resumen.',
      'Descárgalo en Excel, PDF o CSV, o imprímelo.',
    ],
    nota: 'Si cambias un filtro, vuelve a pulsar «Generar reporte» antes de descargar.',
  },
  Auditoría: {
    icono: 'historial',
    breve: 'Registro de cambios',
    descripcion: 'Mira qué se cambió en el sistema, quién lo hizo y cuándo.',
    pasos: [
      'Los cambios más recientes aparecen primero.',
      'Lee quién lo hizo, en qué sección y el detalle del cambio.',
      'Pulsa «Siguiente» para ver cambios anteriores.',
    ],
    nota: 'Esta lista es solo de consulta. Nadie puede modificarla desde el sistema.',
  },
  'Escáner de códigos QR': {
    icono: 'qr',
    breve: 'Registrar entrada o salida',
    descripcion: 'Escanea la credencial y confirma la identidad antes de registrar cada movimiento.',
    pasos: escanear,
    nota: 'Leer el código todavía no registra nada. La marca se guarda cuando confirmas el movimiento.',
  },
  'Registro de entradas y salidas': {
    icono: 'visto',
    breve: 'Ver lo que ya registraste',
    descripcion: 'Revisa la entrada, la salida y el detalle de los turnos que verificaste.',
    pasos: [
      'Cada fila es un turno, con su hora de entrada y de salida.',
      '«Sin registrar» significa que todavía falta la salida.',
      'Pulsa el último movimiento para ver todas las marcas de ese turno.',
    ],
    nota: 'Si registraste algo por error, avisa a Docencia. Solo Docencia puede corregirlo.',
  },
  'Mi horario y alimentación': {
    icono: 'calendario',
    breve: 'Mis turnos publicados',
    descripcion: 'Consulta tus turnos publicados y el horario de alimentación.',
    pasos: [
      'Elige el mes que quieres revisar.',
      'Cada turno muestra la hora de entrada, la de salida y la de alimentación.',
      'El día de hoy aparece marcado con un borde dorado.',
      'Abre «Ver detalle de turnos» para revisarlos uno por uno.',
    ],
    nota: 'Si te asignaron un turno y no lo ves, pide a Docencia que revise si ya lo publicó.',
  },
  'Credencial QR personal': {
    icono: 'qr',
    breve: 'Código para mostrar al guardia',
    descripcion: 'Muestra este código al guardia cuando entres y cuando salgas.',
    pasos: [
      'Abre esta pantalla cuando llegues y muestra el código al guardia.',
      'Muéstralo otra vez cuando salgas a comer, cuando regreses y al terminar el turno.',
      'Si Docencia te dio un código nuevo, pulsa «Actualizar credencial».',
    ],
    nota: 'El código es personal. No lo compartas ni envíes capturas.',
  },
  'Mi asistencia': {
    icono: 'visto',
    breve: 'Mis horas registradas',
    descripcion: 'Revisa tus entradas, salidas y horas registradas.',
    pasos: [
      'La pantalla abre con el día de hoy. Usa las flechas o «Filtros» para ver otras fechas.',
      'Pulsa tu nombre para abrir las marcas de cada turno.',
      'Compara las horas programadas con las trabajadas.',
    ],
    nota: 'Si falta una marca o hay un error, avisa a Docencia con la fecha y el turno.',
  },
  'Mi perfil': {
    icono: 'perfil',
    breve: 'Datos y contraseña',
    descripcion: 'Revisa tus datos y cambia tu contraseña.',
    pasos: [
      'Escribe tu contraseña actual.',
      'Escribe dos veces la contraseña nueva, de 8 caracteres o más.',
      'Pulsa «Cambiar contraseña». Se cerrará tu sesión y entrarás con la nueva.',
    ],
    nota: 'Si tus datos tienen un error, pide a Docencia que los corrija.',
  },
}

/** El Inicio cambia según el rol, así que su ayuda también. */
export const inicioPorRol: Record<Role, Pick<Modulo, 'descripcion' | 'pasos' | 'nota'>> = {
  ADMINISTRADOR: {
    descripcion: 'Organiza pasantes, turnos y asistencia.',
    pasos: [
      'Primero crea la cuenta de la persona en Usuarios.',
      'Luego completa su ficha en Pasantes y emite su credencial.',
      'Después asigna sus turnos en Horarios y publícalos.',
      'Cada día revisa en Asistencia quién llegó y quién falta.',
      'Al final del período descarga las horas en Reportes.',
    ],
    nota: 'En cada pantalla este botón explica qué hacer paso a paso.',
  },
  GUARDIA: {
    descripcion: 'Escanea la credencial del pasante para registrar su entrada o salida.',
    pasos: [
      'Pulsa «Escáner de códigos QR» cuando llegue o salga un pasante.',
      'Compara la foto con la persona y confirma el movimiento.',
      'En «Registro de entradas y salidas» revisas lo que ya registraste.',
    ],
    nota: 'Si el sistema rechaza un código, envía al pasante a Docencia.',
  },
  PASANTE: {
    descripcion: 'Aquí ves tu próximo turno, tu credencial y tu asistencia.',
    pasos: [
      'Arriba aparece tu próximo turno, con la fecha y la hora.',
      'Pulsa «Mostrar mi credencial» y enséñala al guardia cuando entres y cuando salgas.',
      'En «Mi asistencia» revisas tus horas registradas.',
    ],
    nota: 'Si no ves tus turnos, es posible que Docencia aún no los haya publicado.',
  },
}

/** Significado de las palabras del sistema que más dudas generan. */
export const glosario: Record<string, string> = {
  Borrador: 'Turno guardado que solo ve Docencia.',
  Publicado: 'Turno que ya ve el pasante y que admite marcas.',
  Marca: 'Registro de una entrada, una salida, una comida o un retorno.',
  Jornada: 'Un turno completo, desde la entrada hasta la salida.',
  'Salida pendiente': 'El turno ya terminó y todavía se puede registrar la salida.',
  Incompleta: 'Faltó registrar una marca y ya no se puede hacer con el lector.',
  Ausente: 'El turno terminó sin ninguna entrada.',
}
