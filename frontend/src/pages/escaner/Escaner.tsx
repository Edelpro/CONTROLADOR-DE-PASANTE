import { useEffect, useRef, useState } from 'react'
import Icono from '../../components/Icono'
import { useCamara } from '../../hooks/useCamara'
import { useDatos } from '../../hooks/useDatos'
import { mensajeError } from '../../services/api'
import { listarMarcas } from '../../services/asistenciaService'
import { consultarCodigo, esCodigoValido, registrarMarca, type FichaLeida } from '../../services/escanerService'
import { CADA_MINUTO, marcaCorta } from '../../services/fechas'
import { legible } from '../../services/textos'
import Identidad, { EnEspera } from './Identidad'
import JornadasRecientes from './JornadasRecientes'
import { LectorUSB, VistaCamara } from './Lector'

/**
 * Pantalla del guardia. Tiene tres pasos: leer el código, consultar la identidad y confirmar el
 * movimiento. Leer el código nunca registra una marca por sí solo.
 */
export default function Escaner({ token }: { token: string }) {
  const [codigo, cambiar] = useState('')
  const [ficha, ver] = useState<FichaLeida>()
  const [aviso, avisar] = useState('')
  const [error, alertar] = useState('')
  const [ocupado, esperar] = useState(false)
  const [usb, usarUSB] = useState(false)
  const marcas = useDatos('marcas', () => listarMarcas(token), CADA_MINUTO)
  const panelIdentidad = useRef<HTMLElement>(null)
  const resultado = useRef<HTMLDivElement>(null)
  const camara = useCamara((texto) => {
    if (!esCodigoValido(texto)) return alertar('Este código no pertenece al sistema. Pide la credencial de Docencia.')
    cambiar(texto)
    avisar('Código leído. Ahora pulsa Consultar identidad.')
  }, alertar)
  const bloqueado = ocupado || !!ficha

  function limpiarAvisos() {
    avisar('')
    alertar('')
  }

  /** Vuelve al primer paso con la cámara o con el lector USB. */
  function empezar(conUSB: boolean) {
    usarUSB(conUSB)
    camara.encender(false)
    ver(undefined)
    cambiar('')
    limpiarAvisos()
  }

  /** Ejecuta una operación. Si falla, hay que leer otra vez la credencial. */
  async function intentar(operacion: () => Promise<void>) {
    if (ocupado) return
    esperar(true)
    limpiarAvisos()
    try {
      await operacion()
    } catch (e) {
      alertar(mensajeError(e))
      ver(undefined)
      cambiar('')
    } finally {
      esperar(false)
    }
  }

  const consultar = () => intentar(async () => ver(await consultarCodigo(token, codigo)))

  const registrar = (leida: FichaLeida, accion: string) => intentar(async () => {
    const marca = await registrarMarca(token, codigo, accion, leida.horario)
    marcas.actualizar()
    avisar([leida.nombre, 'Movimiento registrado: ' + legible(accion), marcaCorta(marca.instante), marca.novedad].filter(Boolean).join(' · '))
    ver(undefined)
    cambiar('')
  })

  // En el teléfono las tarjetas van una debajo de otra: se lleva la vista a lo que acaba de cambiar.
  useEffect(() => {
    const destino = ficha ? panelIdentidad.current : error || aviso ? resultado.current : null
    if (!destino || !window.matchMedia('(max-width: 1000px)').matches) return
    const borde = destino.getBoundingClientRect()
    if (borde.top < 0 || borde.bottom > window.innerHeight)
      destino.scrollIntoView({ block: ficha ? 'start' : 'nearest' })
  }, [ficha, aviso, error])

  return (
    <div className="qrdesk">
      <div className="qwork">
        <section className="qbox qread">
          <header>
            <h2><Icono nombre="escaner" />Escanear credencial</h2>
            <div className="qtabs" role="group" aria-label="Forma de lectura">
              <button aria-pressed={!usb} disabled={bloqueado} onClick={() => empezar(false)}><Icono nombre="camara" />Cámara</button>
              <button aria-pressed={usb} disabled={bloqueado} onClick={() => empezar(true)}><Icono nombre="usb" />Lector USB</button>
            </div>
          </header>
          {!usb && camara.camaras.length > 0 && (
            <label>
              Cámara{' '}
              <select disabled={bloqueado} value={camara.elegida} onChange={(e) => {
                camara.elegir(e.target.value)
                cambiar('')
                camara.encender(true)
              }}>
                <option value="">Automática</option>
                {camara.camaras.map((d, i) => <option value={d.deviceId} key={d.deviceId}>{d.label || 'Cámara ' + (i + 1)}</option>)}
              </select>
            </label>
          )}
          {usb ? (
            <LectorUSB codigo={codigo} bloqueado={bloqueado} consultar={() => void consultar()}
              cambiar={(texto) => { cambiar(texto); alertar('') }} />
          ) : (
            <VistaCamara video={camara.video} encendida={camara.encendida} leido={!!codigo} />
          )}
          {!usb && !ficha && (
            <button className="qprimary" disabled={ocupado} onClick={() => {
              if (codigo) return void consultar()
              limpiarAvisos()
              camara.encender(!camara.encendida)
            }}>
              <Icono nombre={codigo ? 'credencial' : 'camara'} />
              {ocupado ? 'Consultando…' : codigo ? 'Consultar identidad'
                : camara.encendida ? 'Cerrar cámara' : 'Activar cámara'}
            </button>
          )}
          {codigo && !ficha && (
            <button className="qmini" disabled={ocupado} onClick={() => empezar(usb)}>Descartar lectura</button>
          )}
          {(aviso || error) && (
            <div ref={resultado} className="respuesta-qr">
              {error && <p className="qbad" role="alert">{error}</p>}
              {aviso && <p className="qgood" role="status">{aviso}</p>}
            </div>
          )}
        </section>

        <section ref={panelIdentidad} className="qbox qidentity">
          <header><h2><Icono nombre="credencial" />Verificación de identidad</h2></header>
          {ficha
            ? <Identidad ficha={ficha} ocupado={ocupado} registrar={(accion) => void registrar(ficha, accion)}
                cancelar={() => empezar(usb)} />
            : <EnEspera codigoListo={!!codigo} />}
        </section>
      </div>
      <JornadasRecientes consulta={marcas} titulo="Jornadas recientes" limite={5} />
    </div>
  )
}
