import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import Dialogo from '../../components/Dialogo'
import { api, enviar, mensajeError } from '../../services/api'
import type { PasanteListado } from '../../types/pasante'

type Credencial = { version: number; codigo: string | null; habilitado: boolean }
type Operacion = 'EMITIR' | 'REEMPLAZAR' | 'DESACTIVAR'
type Props = { ficha: PasanteListado; token: string }

/** Botón que abre la credencial de un pasante para emitirla, imprimirla, reemplazarla o desactivarla. */
export default function CredencialQR(props: Props) {
  const [abierta, abrir] = useState(false)
  return (
    <>
      <button type="button" className="qr-acceso" onClick={() => abrir(true)}>Credencial QR</button>
      {abierta && <Ventana {...props} cerrar={() => abrir(false)} />}
    </>
  )
}

/** La credencial se consulta de nuevo cada vez que se abre la ventana. */
function Ventana({ ficha, token, cerrar }: Props & { cerrar: () => void }) {
  const [datos, mostrar] = useState<Credencial>()
  const [error, avisar] = useState('')
  const [estado, informar] = useState('')
  const [ocupado, esperar] = useState(false)
  const ruta = '/control-qr/pasantes/' + ficha.id_pasante + '/qr'
  const persona = ficha.nombres + ' ' + ficha.apellidos

  useEffect(() => {
    let vigente = true
    api<Credencial>(ruta, {}, token)
      .then((d) => { if (vigente) mostrar(d) })
      .catch((e) => { if (vigente) avisar(mensajeError(e)) })
    return () => { vigente = false }
  }, [ruta, token])

  /** Envía la versión que se ve en pantalla. Así el servidor detecta si otra persona ya la cambió. */
  async function gestionar(operacion: Operacion) {
    if (!datos || ocupado) return
    const preguntas: Record<Operacion, string> = {
      EMITIR: '¿Emitir la credencial de ' + persona + '?',
      REEMPLAZAR: '¿Reemplazar la credencial? El QR anterior dejará de funcionar inmediatamente.',
      DESACTIVAR: '¿Desactivar la credencial? El pasante necesitará una nueva para registrar asistencia.',
    }
    if (!confirm(preguntas[operacion])) return
    esperar(true)
    informar('')
    avisar('')
    try {
      const nueva = await enviar<Credencial>(ruta, { operacion, version: datos.version }, token)
      mostrar(nueva)
      informar(nueva.codigo
        ? 'Credencial activa. El pasante ya puede abrirla en su teléfono.'
        : 'Credencial desactivada. El código anterior perdió la validez.')
    } catch (e) {
      mostrar(undefined)
      avisar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  return (
    <Dialogo titulo="titulo-qr" className="qr-ficha" ocupado={ocupado} cerrar={cerrar}>
      <header>
        <h2 id="titulo-qr">Credencial QR</h2>
        <button type="button" aria-label="Cerrar credencial" disabled={ocupado} onClick={cerrar}>×</button>
      </header>
      <section>
        <strong>{persona}</strong>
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
    </Dialogo>
  )
}
