/**
 * Convierte un archivo de Excel, CSV, Word o PDF en turnos por revisar. Aquí no se guarda nada y no
 * hay nada visual: cada función recibe datos y devuelve datos, o un error con el texto que se mostrará.
 */
import { api } from '../../services/api'
import { diasDelMes, fechaDelMes } from '../../services/fechas'
import { normalizar } from '../../services/textos'
import type { HorarioCrear, TipoTurno } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'

export type Fila = { ubicacion: string; nombre: string; turno: HorarioCrear }
type Matriz = string[][]

const MAX_BYTES = 5000000
const MAX_FILAS = 3000
const DIAS_MAX = 31

/** Descarga una hoja con la columna de cédula y una columna por día del mes. */
export async function descargarPlantilla(mes: string) {
  const XLSX = await import('xlsx')
  const libro = XLSX.utils.book_new()
  const dias = Array.from({ length: diasDelMes(mes) }, (_, i) => String(i + 1))
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([['cedula', ...dias]]), 'Horarios')
  XLSX.writeFile(libro, `Plantilla-${mes}.xlsx`)
}

async function leerExcel(archivo: File): Promise<Matriz> {
  const XLSX = await import('xlsx')
  const contenido = await archivo.arrayBuffer()
  let hoja
  try {
    const libro = XLSX.read(contenido, { type: 'array', raw: true, sheets: 0 })
    hoja = libro.Sheets[libro.SheetNames[0]]
  } catch {
    throw new Error('No se pudo leer el archivo. Ábrelo en Excel, guárdalo otra vez e inténtalo de nuevo.')
  }
  if (!hoja?.['!ref']) throw new Error('La primera hoja está vacía. Usa la plantilla del mes.')
  const { s: inicio, e: fin } = XLSX.utils.decode_range(hoja['!ref'])
  if (inicio.r || inicio.c || fin.c > DIAS_MAX || fin.r > MAX_FILAS)
    throw new Error('Empieza en A1 con Cédula. Usa hasta 31 días y 3000 filas. Elimina columnas o filas sobrantes.')
  return XLSX.utils.sheet_to_json<string[]>(hoja, { header: 1, raw: false, defval: '', blankrows: true })
}

/**
 * Lee la tabla del archivo. `dudosa` indica que viene de una imagen y que una persona debe
 * compararla con el original. Word y PDF se leen en el servidor.
 */
export async function leerTabla(archivo: File, token: string): Promise<{ matriz: Matriz; dudosa: boolean }> {
  if (!/\.(xlsx?|csv|docx|pdf)$/i.test(archivo.name) || !archivo.size)
    throw new Error('Elige una tabla Excel, CSV, PDF o Word.')
  if (archivo.size > MAX_BYTES) throw new Error('El archivo supera 5 MB.')
  if (!/\.(pdf|docx)$/i.test(archivo.name)) return { matriz: await leerExcel(archivo), dudosa: false }
  const datos = new FormData()
  datos.append('archivo', archivo)
  const r = await api<{ matriz: Matriz; ocr: boolean }>('/planificacion/extraer', { method: 'POST', body: datos }, token)
  return { matriz: r.matriz, dudosa: r.ocr }
}

/** Lee el texto que corrigió una persona. Las lecturas dudosas llegan marcadas con un signo de pregunta. */
export function leerTranscripcion(texto: string): Matriz {
  if (texto.includes('?'))
    throw new Error('Revisa cada signo de interrogación y reemplaza la lectura por el dato comprobado.')
  const matriz = texto.trim().split(/\r?\n/).map((f) => f.split(';').map((v) => v.trim()))
  if (matriz.length > MAX_FILAS + 1 || matriz.some((f) => f.length > DIAS_MAX + 1))
    throw new Error('Revisa las filas y columnas de la tabla transcrita.')
  return matriz
}

type Contexto = {
  mes: string
  pasantes: PasanteListado[]
  turnos: TipoTurno[]
  /** Pregunta a la persona si el nombre leído corresponde a esa ficha. */
  confirmar: (pregunta: string) => boolean
}

/** Busca al pasante de una fila. Devuelve un texto cuando no se puede identificar con seguridad. */
function identificar(valor: string, porNombre: boolean, { pasantes, confirmar }: Contexto): PasanteListado | string {
  if (!porNombre) {
    if (!/^\d{9,10}$/.test(valor)) return 'Revisa la cédula.'
    // Excel suele quitar el cero inicial.
    return pasantes.find((p) => p.cedula === valor.padStart(10, '0')) ?? 'Cédula sin pasante activo.'
  }
  const candidatos = pasantes.filter((p) =>
    [p.apellidos + ' ' + p.nombres, p.nombres + ' ' + p.apellidos].map(normalizar).includes(normalizar(valor)))
  // Con dos personas del mismo nombre hay que usar la cédula.
  if (candidatos.length !== 1) return 'Nombre ambiguo o inexistente. Identifica por cédula.'
  const [p] = candidatos
  return confirmar(`¿Confirmas ${valor} · ${p.cedula} · ${p.universidad}?`) ? p : 'Identidad sin confirmar.'
}

/** Convierte la tabla en turnos y anota cada problema con su fila y su columna. */
export function interpretar(matriz: Matriz, contexto: Contexto) {
  const { mes, turnos } = contexto
  const texto = (v: unknown) => String(v ?? '').trim()
  const cabecera = (matriz[0] ?? []).map(texto)
  const porNombre = ['nombre', 'nombres', 'pasante'].includes(normalizar(cabecera[0] ?? ''))
  if (!porNombre && normalizar(cabecera[0] ?? '') !== 'cedula')
    throw new Error('La primera columna debe llamarse cedula. Usa la plantilla.')
  const dias = cabecera.slice(1).map(Number)
  if (!dias.length || new Set(dias).size !== dias.length
    || dias.some((d) => !Number.isInteger(d) || d < 1 || d > diasDelMes(mes)))
    throw new Error('Las columnas deben ser días válidos y únicos del mes.')

  const filas: Fila[] = []
  const problemas: string[] = []
  const usados = new Set<string>()
  matriz.slice(1).forEach((valores, i) => {
    const fila = valores.map(texto)
    const lugar = 'Fila ' + (i + 2)
    if (!fila.some(Boolean)) return
    // Un documento de varias páginas puede repetir el encabezado.
    if (fila.length === cabecera.length && fila.every((v, j) => normalizar(v) === normalizar(cabecera[j]))) return
    if (fila.length > cabecera.length) {
      problemas.push(lugar + ' · Hay celdas sin encabezado.')
      return
    }
    const p = identificar(fila[0], porNombre, { ...contexto, confirmar: (v) => contexto.confirmar(lugar + ' · ' + v) })
    if (typeof p === 'string') {
      problemas.push(lugar + ' · ' + p)
      return
    }
    fila.slice(1).forEach((valor, j) => {
      if (!valor) return
      const codigo = valor.toUpperCase()
      const ubicacion = lugar + ', columna ' + (j + 2)
      const tipo = turnos.find((t) => t.codigo.toUpperCase() === codigo)
      const fecha = fechaDelMes(mes, dias[j])
      const clave = p.id_pasante + '/' + fecha
      if (!tipo) problemas.push(`${ubicacion} · Código de turno desconocido (${codigo}).`)
      else if (fecha < p.fecha_inicio || fecha > p.fecha_fin) problemas.push(ubicacion + ' · Fecha fuera del período académico.')
      else if (usados.has(clave)) problemas.push(ubicacion + ' · El pasante ya tiene un turno ese día en el archivo.')
      else {
        usados.add(clave)
        filas.push({
          ubicacion,
          nombre: p.apellidos + ' ' + p.nombres,
          turno: { id_pasante: p.id_pasante, id_tipo_turno: tipo.id_tipo_turno, fecha, servicio: p.servicio },
        })
      }
    })
  })
  if (filas.length > MAX_FILAS) throw new Error('Divide la carga en archivos de hasta 3000 turnos.')
  if (!filas.length && !problemas.length) problemas.push('No hay turnos para importar.')
  return { filas, problemas }
}
