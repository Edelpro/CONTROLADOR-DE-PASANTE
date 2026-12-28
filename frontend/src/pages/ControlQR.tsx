import { useEffect, useState, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import jsQR from 'jsqr'
import { api } from '../services/api'
import { marcaCorta, porHorario, type RegistroQR } from '../services/asistenciaService'
import './Jornadas.css'
import './ControlQR.css'

type Ficha = {
  entrada: string | null
  comida: string | null
  retorno: string | null
  servicio: string
  nombre: string
  foto: string | null
  turno: string
  inicio: string
  fin: string
  horario: number
  acciones: string[]
}
const nombres: Record<string, string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida',
  COMIDA: 'Salida a alimentación',
  RETORNO: 'Retorno de alimentación',
}
const fallo = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar la operación.')
/**
 * El pasante presenta su credencial. El guardia utiliza la cámara o el lector para consultar la
 * identidad y luego confirma cada movimiento.
 */
export default function ControlQR({ token, modo }: { token: string; modo: string }) {
  const [identidad, identificar] = useState<{
    nombre: string
    codigo: string | null
    turno?: string
    servicio?: string
    inicio?: string
    fin?: string
    foto: string | null
  }>()
  const panelIdentidad = useRef<HTMLElement>(null)
  const resultado = useRef<HTMLDivElement>(null)
  const [codigo, cambiar] = useState('')
  const [verificada, confirmarIdentidad] = useState(false)
  const [aviso, avisar] = useState('')
  const [error, alertar] = useState('')
  const [ficha, ver] = useState<Ficha | null>(null)
  const [filas, cargar] = useState<RegistroQR[] | null>(null)
  const [ocupado, esperar] = useState(false)
  const [camara, activar] = useState(false)
  const [dispositivos, listar] = useState<MediaDeviceInfo[]>([])
  const [dispositivo, elegir] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const [usb, lector] = useState(false)
  const [revision, actualizar] = useState(0)
  const [problema, informe] = useState('')
  const historial = modo === 'Registro de entradas y salidas'
  const personal = modo === 'Credencial QR personal'
  useEffect(() => {
    let vigente = true
    if (personal) {
      api<NonNullable<typeof identidad>>('/control-qr/credencial', {}, token)
        .then((d) => {
          if (vigente) {
            identificar(d)
            alertar('')
          }
        })
        .catch((e) => {
          if (vigente) {
            identificar(undefined)
            alertar(fallo(e))
          }
        })
    }
    if (!personal)
      api<RegistroQR[]>('/control-qr/historial', {}, token)
        .then((r) => {
          if (vigente) {
            cargar(r)
            informe('')
          }
        })
        .catch((e) => {
          if (vigente) informe(fallo(e))
        })
    return () => {
      vigente = false
    }
  }, [token, personal, revision])
  useEffect(() => {
    // Recupera las marcas y la credencial al volver, sin descartar la ficha que revisa el guardia.
    function revisar() {
      if (document.visibilityState === 'visible') actualizar((n) => n + 1)
    }
    const id = personal || historial ? window.setInterval(revisar, personal ? 30000 : 60000) : undefined
    document.addEventListener('visibilitychange', revisar)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', revisar)
    }
  }, [personal, historial])
  useEffect(() => {
    if (!camara) return
    let activo = true,
      stream: MediaStream | undefined,
      timer = 0
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    // Al perder el dispositivo (otra aplicación o desconexión), el último fotograma
    // puede quedarse congelado aunque el vídeo siga teniendo ancho y alto.
    function interrumpir() {
      if (!activo) return
      activar(false)
      elegir('')
      alertar('Se interrumpió la cámara. Vuelve a activarla para leer la credencial.')
    }
    async function abrir() {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error('La cámara necesita HTTPS o acceso local. También puedes usar un lector USB.')
        stream = await navigator.mediaDevices.getUserMedia({
          video: dispositivo
            ? { deviceId: { exact: dispositivo } }
            : { facingMode: { ideal: 'environment' } },
        })
        const v = video.current
        if (!activo || !v) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        const pista = stream.getVideoTracks()[0]
        if (!pista || pista.readyState === 'ended') {
          interrumpir()
          return
        }
        pista.addEventListener('ended', interrumpir, { once: true })
        v.srcObject = stream
        await v.play()
        const entradas = await navigator.mediaDevices.enumerateDevices?.().catch(() => []) ?? []
        if (activo) listar(entradas.filter((d) => d.kind === 'videoinput'))
        if (!activo) return
        timer = window.setInterval(() => {
          if (!activo || !ctx || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return
          canvas.width = 640
          canvas.height = Math.round((640 * v.videoHeight) / v.videoWidth)
          ctx.drawImage(v, 0, 0, 640, canvas.height)
          // El gráfico se decodifica en el dispositivo. La consulta posterior utiliza el texto leído
          // y no necesita enviar los fotogramas.
          const r = jsQR(ctx.getImageData(0, 0, 640, canvas.height).data, 640, canvas.height)
          if (r) {
            activar(false)
            if (/^[A-Za-z0-9_-]{43}$/.test(r.data)) {
              cambiar(r.data)
              avisar('Código leído. Ahora pulsa Consultar identidad.')
            } else alertar('Este código no pertenece al sistema. Pide la credencial de Docencia.')
          }
        }, 220)
      } catch (e) {
        if (activo) {
          activar(false)
          elegir('')
          const causas: Record<string, string> = {
            NotAllowedError: 'Permite el acceso a la cámara en los ajustes del sitio y vuelve a intentarlo.',
            NotFoundError: 'No se encontró una cámara. Conecta una o usa el lector USB.',
            NotReadableError: 'La cámara está ocupada o no responde. Cierra otras aplicaciones que la usen y vuelve a intentarlo.',
            OverconstrainedError: 'La cámara seleccionada ya no está disponible. Vuelve a activar la selección automática.',
          }
          alertar(e instanceof DOMException
            ? causas[e.name] ?? 'No se pudo abrir la cámara. Revisa el dispositivo y vuelve a intentarlo.'
            : fallo(e))
        }
      }
    }
    void abrir()
    return () => {
      activo = false
      clearInterval(timer)
      // Al cerrar la cámara o cambiar de dispositivo hay que liberar también las pistas de vídeo del
      // teléfono.
      stream?.getVideoTracks().forEach((t) => t.removeEventListener('ended', interrumpir))
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camara, dispositivo])
  /**
   * Sin acción se consulta la identidad. Con acción se envían el horario revisado y la confirmación
   * del guardia. Tras registrar la marca se limpia la ficha para el siguiente escaneo.
   */
  async function procesar(accion?: string) {
    if (ocupado) return
    esperar(true)
    alertar('')
    avisar('')
    const post = <T,>(ruta: string, datos: object) =>
      api<T>('/control-qr/' + ruta, { method: 'POST', body: JSON.stringify(datos) }, token)
    try {
      if (accion && ficha) {
        const r = await post<RegistroQR>('registrar', {
          codigo, accion, horario: ficha.horario, identidad_confirmada: verificada,
        })
        actualizar((n) => n + 1)
        avisar(ficha.nombre + ' · ' + nombres[accion] + ' registrada · ' + marcaCorta(r.instante) + ' ' + r.novedad)
        ver(null)
        cambiar('')
      } else {
        confirmarIdentidad(false)
        ver(await post<Ficha>('consultar', { codigo }))
      }
    } catch (e) {
      alertar(fallo(e))
      ver(null)
      cambiar('')
    } finally {
      esperar(false)
    }
  }
  const jornadas = porHorario(filas ?? [])
  useEffect(() => {
    const destino = ficha ? panelIdentidad.current : (error || aviso ? resultado.current : null)
    if (!destino || !window.matchMedia('(max-width: 1000px)').matches) return
    const borde = destino.getBoundingClientRect()
    if (borde.top < 0 || borde.bottom > window.innerHeight) {
      destino.scrollIntoView({ block: ficha ? 'start' : 'nearest' })
    }
  }, [ficha, aviso, error])
  const actividad = (
    <section className="qbox qlog">
      <header>
        <h2>
          <Icon i="clock" />
          {historial ? 'Entradas y salidas' : 'Jornadas recientes'}
        </h2>
        <button className="qmini" onClick={() => actualizar((n) => n + 1)}>
          <Icon i="refresh" />
          Actualizar
        </button>
      </header>
      {problema ? (
        <p role="alert" className="qbad">
          {problema}
        </p>
      ) : !filas ? (
        <p role="status">Consultando registros…</p>
      ) : !filas.length ? (
        <div className="qnone">
          <Icon i="list" />
          Aún no hay movimientos registrados.
        </div>
      ) : (
        <div className="qtable turnos-guardia">
          <table>
            <thead>
              <tr>
                <th>Personal</th>
                <th>Hora de entrada</th>
                <th>Hora de salida</th>
                <th>Último movimiento</th>
              </tr>
            </thead>
            <tbody>
              {jornadas.slice(0, historial ? 100 : 5).map((movimientos) => {
                // La fila más reciente del turno incluye las marcas de ambos extremos. Si falta
                // salida_real se muestra «Sin registrar» y se deja la hora prevista por separado.
                const f = movimientos[0]
                return (
                <tr key={f.id_horario}>
                  <td data-label="Personal"><strong>{f.nombre}</strong><small>{f.servicio}</small></td>
                  <td data-label="Entrada">{f.entrada_real ? marcaCorta(f.entrada_real) : 'Sin entrada'}</td>
                  <td data-label="Salida">
                    {f.salida_real ? <strong className="hora-salida">{marcaCorta(f.salida_real)}</strong>
                      : <span className="sin-marca">Sin registrar</span>}
                    <small>Prevista {marcaCorta(f.fin_previsto)}</small>
                  </td>
                  <td data-label="Movimiento">
                    <details>
                      <summary>{nombres[f.accion]} · {marcaCorta(f.instante)}</summary>
                      {movimientos.map((m) => (
                        <p key={m.id}>{nombres[m.accion]} · {marcaCorta(m.instante)} · {m.responsable}
                          {m.novedad && <small>{m.novedad}</small>}
                        </p>
                      ))}
                    </details>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
  const noticias = (
    <>
      {error && (
        <p className="qbad" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p role="status" className="qgood">
          {aviso}
        </p>
      )}
    </>
  )
  if (historial) return <div className="qrdesk">{actividad}</div>
  if (personal)
    return (
      <div className="qrdesk">
        <section className="qbox qpass">
          <h2>
            <Icon i="id" />
            Credencial de acceso
          </h2>
          {identidad && (
            <div>
              {identidad.foto && (
                <img
                  width={90}
                  height={90}
                  style={{ objectFit: 'cover', borderRadius: 16 }}
                  src={identidad.foto}
                  alt="Fotografía institucional"
                />
              )}
              <h3>{identidad.nombre}</h3>
              <p>
                {identidad.turno
                  ? identidad.turno +
                    ' · ' +
                    (identidad.servicio ? identidad.servicio + ' · ' : '') +
                    marcaCorta(identidad.inicio) +
                    ' – ' +
                    marcaCorta(identidad.fin)
                  : 'Sin turno publicado para esta hora.'}
              </p>
            </div>
          )}
          {identidad?.codigo ? (
            <>
              <QRCodeSVG value={identidad.codigo} size={248} marginSize={4} level="M" title="Credencial QR personal" />
              <strong>QR permanente</strong>
              <p>Presenta este mismo QR al guardia para cada movimiento. Si pierdes la credencial, solicita su reemplazo en Docencia.</p>
            </>
          ) : identidad ? (
            <p role="status">Aún no tienes una credencial activa. Pide al administrador que la emita desde tu ficha de pasante.</p>
          ) : !error && <p role="status">Consultando tu credencial…</p>}
          <button className="qprimary" onClick={() => actualizar((n) => n + 1)}>
            <Icon i="refresh" />
            Actualizar credencial
          </button>
          {noticias}
        </section>
      </div>
    )
  function cambiarModo(valor: boolean) {
    lector(valor)
    activar(false)
    cambiar('')
    avisar('')
    alertar('')
  }
  return (
    <div className="qrdesk">
      <div className="qwork">
        <section className="qbox qread">
          <header>
            <h2>
              <Icon i="scan" />
              Escanear credencial
            </h2>
            <div className="qtabs">
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  aria-pressed={usb === v}
                  disabled={ocupado || !!ficha}
                  onClick={() => cambiarModo(v)}
                >
                  <Icon i={v ? 'usb' : 'cam'} />
                  {v ? 'Lector USB' : 'Cámara'}
                </button>
              ))}
            </div>
          </header>
          {!usb && dispositivos.length > 0 && (
            <label>
              Cámara{' '}
              <select
                disabled={ocupado || !!ficha}
                value={dispositivo}
                onChange={(e) => {
                  elegir(e.target.value)
                  cambiar('')
                  activar(true)
                }}
              >
                <option value="">Automática</option>
                {dispositivos.map((d, i) => (
                  <option value={d.deviceId} key={d.deviceId}>
                    {d.label || 'Cámara ' + (i + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {usb ? (
            <form
              className="qusb"
              onSubmit={(e) => {
                e.preventDefault()
                if (codigo.length === 43) void procesar()
              }}
            >
              <Icon i="usb" />
              <label htmlFor="lector-qr">Escanea con el lector conectado</label>
              <input
                id="lector-qr"
                type="password"
                autoComplete="off"
                placeholder="Código de la credencial"
                disabled={ocupado || !!ficha}
                value={codigo}
                maxLength={43}
                onChange={(e) => {
                  cambiar(e.target.value.trim())
                  alertar('')
                }}
              />
              {codigo && codigo.length !== 43 && (
                <small>Lectura incompleta. Vuelve a pasar la credencial.</small>
              )}
              <button className="qprimary" disabled={ocupado || codigo.length !== 43 || !!ficha}>
                Consultar identidad
              </button>
            </form>
          ) : (
            <div className="qscan">
              {camara && <video ref={video} playsInline muted />}
              <span className="qstate">
                <i className={camara ? 'on' : ''} />
                {camara ? 'Buscando código' : codigo ? 'Lectura lista' : 'Cámara apagada'}
              </span>
              <Marco activo={camara} leido={!!codigo} />
              <span className="qhint">
                {camara
                  ? 'Centra el código dentro del marco'
                  : codigo
                    ? 'Credencial detectada'
                    : 'Activa la cámara para comenzar'}
              </span>
            </div>
          )}
          {!usb && !ficha && (
            <button
              className="qprimary"
              disabled={ocupado}
              onClick={() => {
                if (codigo) {
                  void procesar()
                  return
                }
                activar(!camara)
                alertar('')
                avisar('')
              }}
            >
              <Icon i={codigo ? 'id' : 'cam'} />
              {ocupado
                ? 'Consultando…'
                : codigo
                  ? 'Consultar identidad'
                  : camara
                    ? 'Cerrar cámara'
                    : 'Activar cámara'}
            </button>
          )}
          {codigo && !ficha && (
            <button className="qmini" disabled={ocupado} onClick={() => cambiarModo(usb)}>
              Descartar lectura
            </button>
          )}
          {(aviso || error) && <div ref={resultado} className="respuesta-qr">{noticias}</div>}
        </section>
        <section ref={panelIdentidad} className="qbox qidentity">
          <header>
            <h2>
              <Icon i="id" />
              Verificación de identidad
            </h2>
          </header>
          {ficha ? (
            <div className="qperson">
              {ficha.foto ? (
                <img src={ficha.foto} alt="Fotografía del pasante" />
              ) : (
                <p>Sin foto. Revisa la credencial institucional.</p>
              )}
              <h3>{ficha.nombre}</h3>
              <strong>
                {ficha.turno}{ficha.servicio && ' · ' + ficha.servicio}
              </strong>
              <p>
                Inicio programado · {marcaCorta(ficha.inicio)}<br />
                Entrada registrada · {ficha.entrada ? marcaCorta(ficha.entrada) : 'Sin registrar'}
                <br />
                Salida programada · {marcaCorta(ficha.fin)}
              </p>
              {ficha.comida && (
                <p>
                  Comida · {marcaCorta(ficha.comida)} – {marcaCorta(ficha.retorno || ficha.fin)}
                </p>
              )}
              <label className="qverificar">
                <input type="checkbox" checked={verificada} onChange={(e) => confirmarIdentidad(e.target.checked)} />
                {ficha.foto
                  ? 'Comparé la foto con la persona y confirmé su identidad.'
                  : 'Verifiqué su identidad con la credencial institucional.'}
              </label>
              {ficha.acciones.map((a) => (
                <button
                  className="qprimary"
                  key={a}
                  disabled={ocupado || !verificada}
                  onClick={() => {
                    if (window.confirm('¿Confirmar ' + nombres[a] + ' de ' + ficha.nombre + '?'))
                      void procesar(a)
                  }}
                >
                  {nombres[a]}
                </button>
              ))}
              <button
                className="qmini"
                disabled={ocupado}
                onClick={() => {
                  ver(null)
                  cambiarModo(usb)
                }}
              >
                Cancelar
              </button>
            </div>
          ) : (
            <>
              <div className="qperson">
                <div className="qportrait">
                  <Icon i="user" />
                  <b>
                    <Icon i="scan" />
                  </b>
                </div>
                <h3>{codigo ? 'Código recibido' : 'En espera de credencial'}</h3>
                <p>
                  {codigo
                    ? 'Consulta la identidad para revisar el turno publicado.'
                    : 'Aquí aparecerán los datos del pasante y su turno al consultar la credencial.'}
                </p>
              </div>
              <div className="qguide">
                <Icon i="shield" />
                <div>
                  <strong>Antes de registrar</strong>
                  <p>Comprueba la identidad del pasante y confirma el movimiento que corresponda.</p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
      {actividad}
    </div>
  )
}
function Marco({ activo = false, leido = false }: { activo?: boolean; leido?: boolean }) {
  return (
    <svg
      className="qframe"
      viewBox="0 0 180 180"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        stroke="#edce78"
        strokeWidth="4"
        d="M5 43V15Q5 5 15 5H43 M137 5H165Q175 5 175 15V43 M175 137V165Q175 175 165 175H137 M43 175H15Q5 175 5 165V137"
      />
      {activo ? (
        <path className="qline" d="M12 90H168" stroke="#a2e9cc" strokeWidth="2" />
      ) : leido ? (
        <path d="M54 90l25 25 48-50" stroke="#bcf5dd" strokeWidth="7" />
      ) : (
        <g stroke="#b6d3c8" strokeWidth="5">
          <path d="M50 50h27v27H50z M103 50h27v27h-27z M50 103h27v27H50z M102 102h11v12h17 M102 127v4 M129 130h1 M129 102h1" />
          <path d="M63 63h1M116 63h1M63 116h1" strokeWidth="8" />
        </g>
      )}
    </svg>
  )
}
const paths: Record<string, string> = {
  cam: 'M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  scan: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M3 12h18',
  id: 'M2 4h20v16H2z M14 10h5m-5 4h4M5 16q3-5 6 0M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  refresh: 'M20 5v5h-5M4 19v-5h5M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
  usb: 'M7 3h10v6H7z M5 9h14v5l-4 4H9l-4-4zM12 18v4M10 6v1m4-1v1',
  shield: 'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
}
function Icon({ i }: { i: string }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d={paths[i]} />
    </svg>
  )
}
