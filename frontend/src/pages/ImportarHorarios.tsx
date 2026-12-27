import { useEffect, useRef, useState } from 'react'

import { api } from '../services/api'
import type { HorarioCrear, TipoTurno } from '../types/horario'
import type { PasanteListado } from '../types/pasante'

type Fila = { ubicacion: string; nombre: string; codigo: string; turno: HorarioCrear }
export default function ImportarHorarios({
  token,
  periodo,
  pasantes,
  turnos,
  cerrar,
  alGuardar,
}: {
  token: string
  periodo: string
  pasantes: PasanteListado[]
  turnos: TipoTurno[]
  cerrar: () => void
  alGuardar: (mes: string) => void
}) {
  const [mesCarga, setMesCarga] = useState(periodo)
  const [transcripcion, transcribir] = useState('')
  const [filas, setFilas] = useState<Fila[]>([])
  const [errores, setErrores] = useState<string[]>([])
  const [validado, setValidado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const dias = new Date(Number(mesCarga.slice(0, 4)), Number(mesCarga.slice(5)), 0).getDate()
  const dialogo = useRef<HTMLDialogElement>(null)
  const [nombre, nombrar] = useState('')
  useEffect(() => {
    const d = dialogo.current!
    d.showModal()
    return () => d.close()
  }, [])
  /**
   * Prepara una hoja para el mes elegido con las columnas de días que el importador espera al
   * leerla.
   */
  async function plantilla() {
    setOcupado(true)
    try {
      const XLSX = await import('xlsx')
      const libro = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(
        libro,
        XLSX.utils.aoa_to_sheet([['cedula', ...Array.from({ length: dias }, (_, i) => String(i + 1))]]),
        'Horarios',
      )
      XLSX.writeFile(libro, `Plantilla-${mesCarga}.xlsx`)
    } catch {
      setMensaje('No se pudo descargar la plantilla. Revisa la conexión e inténtalo otra vez.')
    } finally {
      setOcupado(false)
    }
  }
  /**
   * Convierte la tabla en propuestas de turno y señala problemas por fila y columna. Revisar el
   * archivo todavía no guarda horarios.
   */
  async function leer(archivo: File, revision?: string) {
    if (ocupado) return
    if (!revision) transcribir('')
    nombrar(archivo.name)
    setOcupado(true)
    setValidado(false)
    setFilas([])
    setErrores([])
    setMensaje('')
    try {
      if (!/\.(xlsx?|csv|docx|pdf)$/i.test(archivo.name) || !archivo.size)
        throw new Error('Elige una tabla Excel, CSV, PDF o Word.')
      if (archivo.size > 5000000) throw new Error('El archivo supera 5 MB.')
      let matriz: string[][]
      if (revision) {
        // El OCR antepone un signo de interrogación a las lecturas dudosas. La persona responsable
        // debe cotejarlas con el original.
        if (revision.includes('?'))
          throw new Error(
            'Revisa cada signo de interrogación y reemplaza la lectura por el dato comprobado.',
          )
        matriz = revision
          .trim()
          .split(/\r?\n/)
          .map((f) => f.split(';').map((v) => v.trim()))
        if (matriz.length > 3001 || matriz.some((v) => v.length > 32))
          throw new Error('Revisa las filas y columnas de la tabla transcrita.')
      } else if (/\.(pdf|docx)$/i.test(archivo.name)) {
        const datos = new FormData()
        datos.append('archivo', archivo)
        const r = await api<{ matriz: string[][]; ocr: boolean }>(
          '/planificacion/extraer',
          { method: 'POST', body: datos },
          token,
        )
        matriz = r.matriz
        if (r.ocr) {
          transcribir(matriz.map((f) => f.join(';')).join('\n'))
          return
        }
        if (
          !confirm(
            (r.ocr ? 'Lectura óptica. ' : '') +
              'Revisa cada fila y cada día contra el original antes de guardar. ¿Abrir la previsualización?',
          )
        )
          return
      } else {
        const XLSX = await import('xlsx')
        if (archivo.size > 5000000) throw new Error('El archivo supera 5 MB.')
        const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', raw: true, sheets: 0 })
        const hoja = libro.Sheets[libro.SheetNames[0]]
        if (!hoja?.['!ref']) throw new Error('La primera hoja está vacía. Usa la plantilla del mes.')
        const rango = XLSX.utils.decode_range(hoja['!ref'])
        if (rango.s.r || rango.s.c || rango.e.c > 31 || rango.e.r > 3000)
          throw new Error(
            'Empieza en A1 con Cédula. Usa hasta 31 días y 3000 filas. Elimina columnas o filas sobrantes.',
          )
        matriz = XLSX.utils.sheet_to_json<string[]>(libro.Sheets[libro.SheetNames[0]], {
          header: 1,
          raw: false,
          defval: '',
          blankrows: true,
        })
      }
      const normal = (v: string) =>
        v
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
      const porNombre = ['nombre', 'nombres', 'pasante'].includes(normal(matriz[0]?.[0] || ''))
      const cab = matriz[0] || []
      if (!porNombre && String(cab[0]).trim().toLowerCase().replace('é', 'e') !== 'cedula')
        throw new Error('La primera columna debe llamarse cedula. Usa la plantilla.')
      const diasCab = cab.slice(1).map((v) => Number(v))
      if (
        !diasCab.length ||
        diasCab.some((d) => !Number.isInteger(d) || d < 1 || d > dias) ||
        new Set(diasCab).size !== diasCab.length
      )
        throw new Error('Las columnas deben ser días válidos y únicos del mes.')
      const nuevas: Fila[] = []
      const problemas: string[] = []
      const vistos = new Set<string>()
      matriz.slice(1).forEach((r, i) => {
        if (!r.some((v) => String(v).trim())) return
        if (r.length > cab.length) {
          problemas.push('Fila ' + (i + 2) + ' · Hay celdas sin encabezado.')
          return
        }
        if (
          normal(String(r[0])) === normal(cab[0]) &&
          r.slice(1).every((v, i) => String(v).trim() === String(cab[i + 1]).trim())
        )
          return
        const valor = String(r[0]).trim()
        let p: PasanteListado | undefined
        if (porNombre) {
          const candidatos = pasantes.filter((p) =>
            [p.apellidos + ' ' + p.nombres, p.nombres + ' ' + p.apellidos]
              .map(normal)
              .includes(normal(valor)),
          )
          // Si el nombre coincide con varias fichas, hay que resolver la identidad antes de asignar
          // guardias.
          if (candidatos.length !== 1) {
            problemas.push('Fila ' + (i + 2) + ' · Nombre ambiguo o inexistente. Identifica por cédula.')
            return
          }
          p = candidatos[0]
          if (
            !confirm(
              'Fila ' + (i + 2) + ' · ¿Confirmas ' + valor + ' · ' + p.cedula + ' · ' + p.universidad + '?',
            )
          ) {
            problemas.push('Fila ' + (i + 2) + ' · Identidad sin confirmar.')
            return
          }
        } else {
          if (!/^\d{9,10}$/.test(valor)) {
            problemas.push('Fila ' + (i + 2) + ' · Revisa la cédula.')
            return
          }
          p = pasantes.find((p) => p.cedula === valor.padStart(10, '0'))
        }
        if (!p) {
          problemas.push(`Fila ${i + 2}: cédula sin pasante activo.`)
          return
        }
        r.slice(1).forEach((v, j) => {
          const codigo = String(v).trim().toUpperCase()
          if (!codigo) return
          const ubicacion = `Fila ${i + 2}, columna ${j + 2}`
          const t = turnos.find((t) => t.codigo.toUpperCase() === codigo)
          if (!t || !diasCab[j]) {
            problemas.push(`${ubicacion}: código o día inválido (${codigo}).`)
            return
          }
          const fecha = `${mesCarga}-${String(diasCab[j]).padStart(2, '0')}`
          // Una combinación de pasante y fecha solo puede aparecer una vez en el lote, aunque cambie
          // el código del turno.
          const clave = `${p.id_pasante}/${fecha}`
          if (fecha < p.fecha_inicio || fecha > p.fecha_fin) {
            problemas.push(ubicacion + ' · Fecha fuera del período académico.')
            return
          }
          if (vistos.has(clave)) {
            problemas.push(`${ubicacion}: turno duplicado.`)
            return
          }
          vistos.add(clave)
          nuevas.push({
            ubicacion,
            nombre: `${p.apellidos} ${p.nombres}`,
            codigo,
            turno: {
              id_pasante: p.id_pasante,
              id_tipo_turno: t.id_tipo_turno,
              fecha,
              servicio: p.servicio,
            },
          })
        })
      })
      if (nuevas.length > 3000) throw new Error('Divide la carga en archivos de hasta 3000 turnos.')
      setFilas(nuevas)
      setErrores(problemas)
      if (!nuevas.length && !problemas.length) setErrores(['No hay turnos para importar.'])
    } catch (e) {
      setErrores([
        archivo.name &&
        e instanceof Error &&
        !/^(Unsupported|Invalid|Cannot|Bad|File|Corrupt|Unrecognized)/i.test(e.message)
          ? e.message
          : 'No se pudo leer el archivo.',
      ])
    } finally {
      setOcupado(false)
    }
  }
  /**
   * La primera solicitud simula el lote en el servidor. La segunda vuelve a validarlo y, con
   * confirmación, guarda los borradores.
   */
  async function enviar(confirmar: boolean) {
    if (confirmar && !confirm('¿Guardar el lote completo como borradores?')) return
    setOcupado(true)
    setMensaje('')
    setValidado(false)
    try {
      await api(
        '/planificacion/importar',
        { method: 'POST', body: JSON.stringify({ turnos: filas.map((f) => f.turno), confirmar }) },
        token,
      )
      if (confirmar) alGuardar(mesCarga)
      else {
        setValidado(true)
        setMensaje('Validación correcta. Puedes confirmar la importación.')
      }
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo procesar el lote.')
    } finally {
      setOcupado(false)
    }
  }
  return (
    <dialog
      className="excelDoc"
      ref={dialogo}
      aria-labelledby="tituloCarga"
      onCancel={(e) => {
        e.preventDefault()
        if (!ocupado) cerrar()
      }}
    >
      <header>
        <div>
          <small>DOCENCIA / {periodo}</small>
          <h2 id="tituloCarga">Importar horarios</h2>
        </div>
        <button aria-label="Cerrar" disabled={ocupado} onClick={cerrar}>
          ×
        </button>
      </header>
      <div className="cuerpoCarga">
        <label>
          Mes y año{' '}
          <input
            type="month"
            value={mesCarga}
            min="2000-01"
            max="2100-12"
            disabled={ocupado}
            onChange={(e) => {
              if (e.target.value) {
                transcribir('')
                setMesCarga(e.target.value)
                setFilas([])
                setValidado(false)
                nombrar('')
                setErrores([])
                setMensaje('')
              }
            }}
          />
        </label>
        {ocupado && <progress aria-label="Procesando lote" />}
        <ol>
          {['Archivo', 'Revisión', 'Confirmación'].map((v, i) => (
            <li key={v} aria-current={i === (validado ? 2 : nombre ? 1 : 0) ? 'step' : undefined}>
              0{i + 1} {v}
            </li>
          ))}
        </ol>
        <div className="pasoCarga">
          <b>Plantilla mensual</b>
          <button disabled={ocupado} onClick={() => void plantilla()}>
            ↓ Descargar Excel
          </button>
        </div>
        <p>
          En la primera hoja coloca la cédula o el nombre completo (encabezado Nombre, requiere
          confirmación) y un código por día. Las celdas vacías se omiten. Verifica que el archivo
          corresponda a {mesCarga}.
        </p>
        <label
          className="soltarDoc"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files[0]
            if (f) void leer(f)
          }}
        >
          <input
            type="file"
            aria-label="Seleccionar archivo de horarios"
            accept=".xlsx,.xls,.csv,.docx,.pdf"
            disabled={ocupado}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void leer(f)
            }}
          />
          <svg
            width="38"
            height="38"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 19v7h22v-7M16 21V4m-7 7 7-7 7 7" />
          </svg>
          <strong>{nombre || 'Arrastra tu archivo o pulsa para elegirlo'}</strong>
          <span>{nombre ? 'Pulsa para cambiar de archivo' : 'Excel, CSV, Word o PDF · Máximo 5 MB'}</span>
        </label>
        {transcripcion && (
          <div>
            <label>
              Lectura óptica · Revisión manual obligatoria
              <p>
                Comprueba los días y espacios vacíos contra el original. Separa las columnas con punto y
                coma. Sustituye cada lectura dudosa marcada con ?. Ejemplo: Cédula;1;2;3
              </p>
              <textarea
                style={{ width: '100%' }}
                rows={7}
                disabled={ocupado}
                value={transcripcion}
                onChange={(e) => {
                  transcribir(e.target.value)
                  setFilas([])
                  setValidado(false)
                  setMensaje('')
                }}
              />
            </label>
            <button
              disabled={ocupado}
              onClick={() => {
                if (confirm('¿Comprobaste identificación, turnos, huecos y días contra el documento?'))
                  void leer(new File([transcripcion], 'Revision.csv'), transcripcion)
              }}
            >
              Confirmar transcripción
            </button>
          </div>
        )}
        {!!errores.length && (
          <div role="alert">
            <b>Corrige el archivo y vuelve a cargarlo · {errores.length} incidencias</b>
            {errores.slice(0, 30).map((v, i) => (
              <div key={i}>{v}</div>
            ))}
            {errores.length > 30 && 'Se muestran las primeras 30.'}
          </div>
        )}
        {mensaje && <p role={validado ? 'status' : 'alert'}>{mensaje}</p>}
        {!!filas.length && (
          <>
            <h3>
              {filas.length} turnos · {new Set(filas.map((f) => f.turno.id_pasante)).size} pasantes
            </h3>
            <div className="revisionDoc">
              <table>
                <thead>
                  <tr>
                    <th>Origen</th>
                    <th>Pasante</th>
                    <th>Fecha</th>
                    <th>Turno</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.ubicacion}>
                      <td>{f.ubicacion}</td>
                      <td>{f.nombre}</td>
                      <td>{f.turno.fecha}</td>
                      <td>
                        <select
                          aria-label={f.ubicacion}
                          value={f.turno.id_tipo_turno}
                          disabled={ocupado}
                          onChange={(e) => {
                            const t = turnos.find((t) => t.id_tipo_turno === Number(e.target.value))
                            if (t) {
                              setValidado(false)
                              setMensaje('')
                              setFilas((prev) =>
                                prev.map((v) =>
                                  v === f
                                    ? {
                                        ...v,
                                        codigo: t.codigo,
                                        turno: { ...v.turno, id_tipo_turno: t.id_tipo_turno },
                                      }
                                    : v,
                                ),
                              )
                            }
                          }}
                        >
                          {turnos.map((t) => (
                            <option key={t.id_tipo_turno} value={t.id_tipo_turno}>
                              {t.codigo}
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={ocupado}
                          onClick={() => {
                            setFilas((prev) => prev.filter((v) => v !== f))
                            setValidado(false)
                            setMensaje('')
                          }}
                        >
                          Omitir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <footer>
        <button disabled={ocupado} onClick={cerrar}>
          Cancelar
        </button>
        <button
          disabled={ocupado || !!errores.length || !filas.length}
          onClick={() => void enviar(validado)}
        >
          {ocupado ? 'Procesando…' : validado ? 'Guardar como borradores' : 'Validar turnos →'}
        </button>
      </footer>
    </dialog>
  )
}
