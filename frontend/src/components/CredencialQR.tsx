import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import type { PasanteListado } from '../types/pasante'
import { api } from '../services/api'
import '../pages/CredencialQR.css'

type Credencial = { version: number; codigo: string | null; habilitado: boolean }
type Operacion = 'EMITIR' | 'REEMPLAZAR' | 'DESACTIVAR'
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'Actualiza la ficha e inténtalo de nuevo.'

export default function CredencialQR({ ficha, token }: { ficha: PasanteListado; token: string }) {
  const [abierta, abrir] = useState(false)
  const [datos, mostrar] = useState<Credencial>()
  const [error, avisar] = useState('')
  const [ocupado, esperar] = useState(false)
  const [estado, informar] = useState('')
  const ventana = useRef<HTMLDialogElement>(null)
  const ruta = '/control-qr/pasantes/' + ficha.id_pasante + '/qr'

  useEffect(() => {
    if (!abierta) return
    const dialogo = ventana.current!
    // La credencial se consulta de nuevo al abrir la ficha. Si se cierra antes de recibirla, se
    // descarta la respuesta.
    dialogo.showModal()
    let vigente = true
    api<Credencial>(ruta, {}, token)
      .then((d) => { if (vigente) mostrar(d) })
      .catch((e) => { if (vigente) avisar(mensaje(e)) })
    return () => {
      vigente = false
      dialogo.close()
    }
  }, [abierta, ruta, token])

  /**
   * Envía la operación junto con la versión que se mostró al abrir la ficha. El servidor detecta si
   * otra persona ya modificó esa credencial.
   */
  async function gestionar(operacion: Operacion) {
    if (!datos || ocupado) return
    const pregunta = operacion === 'EMITIR'
      ? '¿Emitir la credencial de ' + ficha.nombres + ' ' + ficha.apellidos + '?'
      : operacion === 'REEMPLAZAR'
        ? '¿Reemplazar la credencial? El QR anterior dejará de funcionar inmediatamente.'
        : '¿Desactivar la credencial? El pasante necesitará una nueva para registrar asistencia.'
    if (!window.confirm(pregunta)) return
    esperar(true)
    informar('')
    avisar('')
    try {
      const nueva = await api<Credencial>(ruta, {
        method: 'POST',
        body: JSON.stringify({ operacion, version: datos.version }),
      }, token)
      mostrar(nueva)
      informar(nueva.codigo
        ? 'Credencial activa. El pasante ya puede abrirla en su teléfono.'
        : 'Credencial desactivada. El código anterior perdió la validez.')
    } catch (e) {
      mostrar(undefined)
      avisar(mensaje(e))
    } finally {
      esperar(false)
    }
  }

  return (
    <>
      <button type="button" className="qr-acceso" onClick={() => {
        avisar('')
        informar('')
        mostrar(undefined)
        abrir(true)
      }}>Credencial QR</button>
      {abierta && (
        <dialog ref={ventana} className="qr-ficha" aria-labelledby="titulo-qr"
          onCancel={(e) => { e.preventDefault(); if (!ocupado) abrir(false) }}>
          <header>
            <h2 id="titulo-qr">Credencial QR</h2>
            <button type="button" aria-label="Cerrar credencial" disabled={ocupado}
              onClick={() => abrir(false)}>×</button>
          </header>
          <section>
            <strong>{ficha.nombres} {ficha.apellidos}</strong>
            <small>{ficha.servicio || ficha.carrera} · {ficha.universidad}</small>
            {error && <p role="alert">{error}</p>}
            {estado && <p role="status">{estado}</p>}
            {!datos && !error && <p role="status">Consultando credencial…</p>}
            {datos && !datos.habilitado && <p>Revisa la cuenta y el período académico. La emisión requiere una ficha activa.</p>}
            {datos?.habilitado && (datos.codigo ? (
              <>
                <QRCodeSVG value={datos.codigo} size={246} marginSize={4} level="M" />
                <b>QR permanente · Activo</b>
                <small>El mismo código sirve para cada movimiento mientras la ficha siga vigente.</small>
              </>
            ) : <p>El pasante aún no tiene un QR activo.</p>)}
          </section>
          <footer>
            {datos?.codigo ? (
              <>
                <button disabled={ocupado} onClick={() => window.print()}>Imprimir credencial</button>
                <button disabled={ocupado} onClick={() => void gestionar('REEMPLAZAR')}>Reemplazar QR</button>
                <button className="qr-baja" disabled={ocupado} onClick={() => void gestionar('DESACTIVAR')}>Desactivar QR</button>
              </>
            ) : datos?.habilitado && (
              <button className="qr-alta" disabled={ocupado} onClick={() => void gestionar('EMITIR')}>
                {ocupado ? 'Emitiendo…' : 'Emitir QR permanente'}
              </button>
            )}
          </footer>
        </dialog>
      )}
    </>
  )
}
