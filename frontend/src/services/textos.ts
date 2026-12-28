/** Convierte los códigos internos en palabras que cualquier persona reconoce en la pantalla. */
const palabras: Record<string, string> = {
  ENTRADA: 'Entrada', COMIDA: 'Salida a comer', RETORNO: 'Regreso de comer', SALIDA: 'Salida',
  BORRADOR: 'Borrador', PUBLICADO: 'Publicado', CANCELADO: 'Eliminado',
  PENDIENTE: 'Pendiente', ACTIVO: 'Activo', SUSPENDIDO: 'Suspendido', FINALIZADO: 'Finalizado',
  PASANTE: 'Pasante', GUARDIA: 'Guardia', ADMINISTRADOR: 'Administración',
  CORRECCION: 'Corrección de horas', AUSENCIA: 'Ausencia justificada', ATRASO: 'Atraso justificado',
  CREAR: 'Registro nuevo', EDITAR: 'Edición', CLAVE: 'Cambio de contraseña',
  CONFIGURAR: 'Cambio de reglas', DESCARGAR: 'Descarga', LEER: 'Consulta', EXPORTAR: 'Descarga de reporte',
  CATALOGO: 'Cambio en tipos de turno', CANCELAR: 'Eliminación', SUSTITUIR: 'Cambio de turno',
  IMPORTAR: 'Carga desde archivo', PUBLICAR: 'Publicación', EMITIR: 'Credencial emitida',
  REEMPLAZAR: 'Credencial reemplazada', DESACTIVAR: 'Credencial desactivada',
}

export function legible(codigo?: string | null) {
  if (!codigo) return ''
  return palabras[codigo] ?? codigo.charAt(0) + codigo.slice(1).toLowerCase().replaceAll('_', ' ')
}

/** Recibe AAAA-MM-DD y devuelve día/mes/año, el orden que se usa en Ecuador. */
export const fechaComun = (fecha?: string | null) => (fecha || '').slice(0, 10).split('-').reverse().join('/')

/** Muestra el nombre de pila en mayúscula inicial aunque la cuenta lo guarde todo en mayúsculas. */
export function primerNombre(nombres: string) {
  const nombre = nombres.trim().split(/\s+/)[0] || ''
  return nombre.charAt(0).toLocaleUpperCase('es') + nombre.slice(1).toLocaleLowerCase('es')
}

export const mayusculaInicial = (texto: string) => texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1)

const reglas: Record<string, string> = {
  tolerancia: 'tolerancia de entrada', anticipacion: 'entrada anticipada', limite_entrada: 'límite de entrada',
  salida_antes: 'salida antes del fin', margen_salida: 'salida después del fin',
  margen_comida: 'comida anticipada', tolerancia_retorno: 'tolerancia al volver de comer',
}

/** Explica el registro de auditoría. Un formato desconocido se muestra tal como fue guardado. */
export function detalleAuditoria(accion: string, modulo: string, texto: string) {
  const cuenta = /^Cuenta (\d+) \['(\w+)', (True|False)\] a (\w+) activo=(True|False) clave=(True|False) foto=(True|False)$/.exec(texto)
  if (cuenta) {
    const [, id, rolAntes, activoAntes, rol, activo, clave, foto] = cuenta
    const cambios = [
      rolAntes !== rol && 'el rol pasó a ' + legible(rol),
      activoAntes !== activo && (activo === 'True' ? 'se activó la cuenta' : 'se desactivó la cuenta'),
      clave === 'True' && 'se cambió la contraseña',
      foto === 'True' && 'se cambió la foto',
    ].filter(Boolean)
    return 'Cuenta número ' + id + ': ' + (cambios.join(', ') || 'se actualizaron sus datos')
  }
  if (accion === 'CONFIGURAR' && texto.startsWith('{')) {
    try {
      return Object.entries(JSON.parse(texto) as Record<string, number>)
        .filter(([k]) => reglas[k]).map(([k, v]) => reglas[k] + ' ' + v + ' min').join(' · ')
    } catch { return texto }
  }
  const ficha = /^Ficha (\d+) · (\w+)$/.exec(texto)
  if (ficha) return 'Ficha número ' + ficha[1] + ' · ' + legible(ficha[2])
  if (accion === 'IMPORTAR') return texto + ' turnos cargados'
  if (/^\d+$/.test(texto)) {
    const objeto: Record<string, string> = {
      Horarios: 'Turno', Usuarios: 'Cuenta', Perfil: 'Cuenta', Pasantes: 'Ficha', Evidencia: 'Documento', Evidencias: 'Documento',
    }
    return (objeto[modulo] || 'Registro') + ' número ' + texto
  }
  return texto.replace(/\b(BORRADOR|PUBLICADO)\b/g, (v) => legible(v))
}
