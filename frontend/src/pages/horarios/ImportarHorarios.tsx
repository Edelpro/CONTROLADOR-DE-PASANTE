import { useState } from 'react'
import Dialogo from '../../components/Dialogo'
import Icono from '../../components/Icono'
import { mensajeError } from '../../services/api'
import { fechaComun } from '../../services/fechas'
import { enviarLote } from '../../services/horarioService'
import type { TipoTurno } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'
import { descargarPlantilla, interpretar, leerTabla, leerTranscripcion, type Fila } from './lecturaArchivo'

const MAX_PROBLEMAS = 30
type Props = {
  token: string
  mesInicial: string
  pasantes: PasanteListado[]
  turnos: TipoTurno[]
  cerrar: () => void
  guardado: (mes: string) => void
}

/** Carga los turnos de un mes desde un archivo, en tres pasos: elegirlo, revisarlo y confirmarlo. */
export default function ImportarHorarios({ token, mesInicial, pasantes, turnos, cerrar, guardado }: Props) {
  const [mes, elegirMes] = useState(mesInicial)
  const [archivo, nombrar] = useState('')
  const [transcripcion, transcribir] = useState('')
  const [filas, revisar] = useState<Fila[]>([])
  const [problemas, anotar] = useState<string[]>([])
  const [validado, validar] = useState(false)
  const [mensaje, informar] = useState('')
  const [ocupado, esperar] = useState(false)

  /** Olvida la lectura anterior. */
  function limpiar() {
    revisar([])
    anotar([])
    validar(false)
    informar('')
  }

  /** Cualquier cambio en la lista obliga a validarla otra vez. */
  function corregir(nuevas: Fila[]) {
    revisar(nuevas)
    validar(false)
    informar('')
  }

  function mostrar(matriz: string[][]) {
    const lectura = interpretar(matriz, { mes, pasantes, turnos, confirmar: (pregunta) => confirm(pregunta) })
    revisar(lectura.filas)
    anotar(lectura.problemas)
  }

  async function leer(elegido?: File) {
    if (!elegido || ocupado) return
    limpiar()
    transcribir('')
    nombrar(elegido.name)
    esperar(true)
    try {
      const { matriz, dudosa } = await leerTabla(elegido, token)
      if (dudosa) transcribir(matriz.map((f) => f.join(';')).join('\n'))
      else if (!/\.(pdf|docx)$/i.test(elegido.name)
        || confirm('Revisa cada fila y cada día contra el original antes de guardar. ¿Abrir la previsualización?')) mostrar(matriz)
    } catch (e) {
      anotar([mensajeError(e)])
    } finally {
      esperar(false)
    }
  }

  function usarTranscripcion() {
    if (!confirm('¿Comprobaste identificación, turnos, huecos y días contra el documento?')) return
    limpiar()
    try {
      mostrar(leerTranscripcion(transcripcion))
    } catch (e) {
      anotar([mensajeError(e)])
    }
  }

  async function bajarPlantilla() {
    esperar(true)
    try {
      await descargarPlantilla(mes)
    } catch {
      informar('No se pudo descargar la plantilla. Revisa la conexión e inténtalo otra vez.')
    } finally {
      esperar(false)
    }
  }

  /** Primero el servidor comprueba todos los turnos sin guardar nada. Después, con permiso, los guarda. */
  async function continuar() {
    if (validado && !confirm('¿Guardar el lote completo como borradores?')) return
    esperar(true)
    informar('')
    try {
      await enviarLote(token, filas.map((f) => f.turno), validado)
      if (validado) return guardado(mes)
      validar(true)
      informar('Validación correcta. Puedes confirmar la importación.')
    } catch (e) {
      validar(false)
      informar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  const paso = validado ? 2 : archivo ? 1 : 0
  return (
    <Dialogo titulo="tituloCarga" className="excelDoc" ocupado={ocupado} cerrar={cerrar}>
      <header>
        <h2 id="tituloCarga">Importar horarios</h2>
        <button aria-label="Cerrar" disabled={ocupado} onClick={cerrar}>×</button>
      </header>
      <div className="cuerpoCarga">
        <label>
          Mes y año{' '}
          <input type="month" value={mes} min="2000-01" max="2100-12" disabled={ocupado} onChange={(e) => {
            if (!e.target.value) return
            elegirMes(e.target.value)
            limpiar()
            transcribir('')
            nombrar('')
          }} />
        </label>
        {ocupado && <progress aria-label="Procesando lote" />}
        <ol>
          {['Archivo', 'Revisión', 'Confirmación'].map((v, i) => (
            <li key={v} aria-current={i === paso ? 'step' : undefined}>{i + 1}. {v}</li>
          ))}
        </ol>
        <div className="pasoCarga">
          <b>Plantilla mensual</b>
          <button disabled={ocupado} onClick={() => void bajarPlantilla()}>↓ Descargar Excel</button>
        </div>
        <p>
          Escribe una cédula por fila y, debajo de cada día, el código del turno. Deja vacíos los días libres.
          También puedes usar el nombre completo si la primera columna se llama Nombre.
        </p>
        <label className="soltarDoc" onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
          e.preventDefault()
          void leer(e.dataTransfer.files[0])
        }}>
          <input type="file" aria-label="Seleccionar archivo de horarios" accept=".xlsx,.xls,.csv,.docx,.pdf" disabled={ocupado}
            onChange={(e) => {
              const elegido = e.target.files?.[0]
              // Al vaciar el campo se puede volver a elegir el mismo archivo ya corregido.
              e.target.value = ''
              void leer(elegido)
            }} />
          <Icono nombre="subir" tamano={38} />
          <strong>{archivo || 'Arrastra tu archivo o pulsa para elegirlo'}</strong>
          <span>{archivo ? 'Pulsa para cambiar de archivo' : 'Excel, CSV, Word o PDF · Máximo 5 MB'}</span>
        </label>
        {transcripcion && (
          <div>
            <label>
              Lectura de la imagen · Revisión manual obligatoria
              <p>
                Comprueba los días y espacios vacíos contra el original. Separa las columnas con punto y coma. Sustituye
                cada lectura dudosa marcada con ?. Ejemplo: Cédula;1;2;3
              </p>
              <textarea rows={7} disabled={ocupado} value={transcripcion} onChange={(e) => {
                transcribir(e.target.value)
                limpiar()
              }} />
            </label>
            <button disabled={ocupado} onClick={usarTranscripcion}>Confirmar transcripción</button>
          </div>
        )}
        {problemas.length > 0 && (
          <div role="alert">
            <b>Corrige el archivo y vuelve a cargarlo · {problemas.length === 1 ? '1 problema' : problemas.length + ' problemas'}</b>
            {problemas.slice(0, MAX_PROBLEMAS).map((v) => <div key={v}>{v}</div>)}
            {problemas.length > MAX_PROBLEMAS && 'Se muestran los primeros ' + MAX_PROBLEMAS + '.'}
          </div>
        )}
        {mensaje && <p role={validado ? 'status' : 'alert'}>{mensaje}</p>}
        {filas.length > 0 && (
          <>
            <h3>{filas.length} turnos · {new Set(filas.map((f) => f.turno.id_pasante)).size} pasantes</h3>
            <div className="revisionDoc">
              <table>
                <thead><tr><th>Origen</th><th>Pasante</th><th>Fecha</th><th>Turno</th></tr></thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.ubicacion}>
                      <td>{f.ubicacion}</td>
                      <td>{f.nombre}</td>
                      <td>{fechaComun(f.turno.fecha)}</td>
                      <td>
                        <select aria-label={f.ubicacion} value={f.turno.id_tipo_turno} disabled={ocupado}
                          onChange={(e) => corregir(filas.map((v) =>
                            v === f ? { ...v, turno: { ...v.turno, id_tipo_turno: Number(e.target.value) } } : v))}>
                          {turnos.map((t) => <option key={t.id_tipo_turno} value={t.id_tipo_turno}>{t.codigo}</option>)}
                        </select>
                        <button disabled={ocupado} onClick={() => corregir(filas.filter((v) => v !== f))}>Omitir</button>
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
        <button disabled={ocupado} onClick={cerrar}>Cancelar</button>
        <button disabled={ocupado || problemas.length > 0 || !filas.length} onClick={() => void continuar()}>
          {ocupado ? 'Procesando…' : validado ? 'Guardar como borradores' : 'Validar turnos →'}
        </button>
      </footer>
    </Dialogo>
  )
}
