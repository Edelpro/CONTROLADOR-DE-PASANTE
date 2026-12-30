import type { RefObject } from 'react'
import Icono from '../../components/Icono'
import { LARGO_CODIGO } from '../../services/escanerService'

/** Imagen de la cámara con el marco que ayuda a centrar el código. */
export function VistaCamara({ video, encendida, leido }: {
  video: RefObject<HTMLVideoElement | null>
  encendida: boolean
  leido: boolean
}) {
  return (
    <div className="qscan">
      {encendida && <video ref={video} playsInline muted />}
      <span className="qstate">
        <i className={encendida ? 'on' : ''} />
        {encendida ? 'Buscando código' : leido ? 'Lectura lista' : 'Cámara apagada'}
      </span>
      <svg className="qframe" viewBox="0 0 180 180" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path stroke="#edce78" strokeWidth="4"
          d="M5 43V15Q5 5 15 5H43 M137 5H165Q175 5 175 15V43 M175 137V165Q175 175 165 175H137 M43 175H15Q5 175 5 165V137" />
        {encendida ? <path className="qline" d="M12 90H168" stroke="#a2e9cc" strokeWidth="2" />
          : leido ? <path d="M54 90l25 25 48-50" stroke="#bcf5dd" strokeWidth="7" />
          : (
            <g stroke="#b6d3c8" strokeWidth="5">
              <path d="M50 50h27v27H50z M103 50h27v27h-27z M50 103h27v27H50z M102 102h11v12h17 M102 127v4 M129 130h1 M129 102h1" />
              <path d="M63 63h1M116 63h1M63 116h1" strokeWidth="8" />
            </g>
          )}
      </svg>
      <span className="qhint">
        {encendida ? 'Centra el código dentro del marco'
          : leido ? 'Credencial detectada' : 'Activa la cámara para comenzar'}
      </span>
    </div>
  )
}

/** Un lector USB escribe el código como si fuera un teclado y termina con la tecla Entrar. */
export function LectorUSB({ codigo, cambiar, bloqueado, consultar }: {
  codigo: string
  cambiar: (codigo: string) => void
  bloqueado: boolean
  consultar: () => void
}) {
  const completo = codigo.length === LARGO_CODIGO
  return (
    <form className="qusb" onSubmit={(e) => {
      e.preventDefault()
      if (completo) consultar()
    }}>
      <Icono nombre="usb" />
      <label htmlFor="lector-qr">Escanea con el lector conectado</label>
      <input id="lector-qr" type="password" autoComplete="off" placeholder="Código de la credencial" autoFocus
        disabled={bloqueado} value={codigo} maxLength={LARGO_CODIGO} onChange={(e) => cambiar(e.target.value.trim())} />
      {codigo && !completo && <small>Lectura incompleta. Vuelve a pasar la credencial.</small>}
      <button className="qprimary" disabled={bloqueado || !completo}>Consultar identidad</button>
    </form>
  )
}
