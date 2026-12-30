import { QRCodeSVG } from 'qrcode.react'
import Icono from '../../components/Icono'
import { useDatos } from '../../hooks/useDatos'
import { verCredencial } from '../../services/escanerService'
import { marcaCorta } from '../../services/fechas'

/** Código que el pasante muestra al guardia. Se consulta cada 30 segundos por si Docencia lo cambia. */
export default function CredencialPersonal({ token }: { token: string }) {
  const { datos, error, actualizando, actualizar } = useDatos('credencial', () => verCredencial(token), 30000)
  // Ante un error se oculta el código anterior, porque pudo haber sido reemplazado.
  const credencial = error ? undefined : datos
  return (
    <div className="qrdesk">
      <section className="qbox qpass">
        <h2><Icono nombre="credencial" />Credencial de acceso</h2>
        {credencial && (
          <div>
            {credencial.foto && <img className="foto-credencial" src={credencial.foto} alt="Fotografía institucional" />}
            <h3>{credencial.nombre}</h3>
            <p>
              {credencial.turno
                ? [credencial.turno, credencial.servicio, marcaCorta(credencial.inicio) + ' – ' + marcaCorta(credencial.fin)]
                    .filter(Boolean).join(' · ')
                : 'Sin turno publicado para esta hora.'}
            </p>
          </div>
        )}
        {credencial?.codigo ? (
          <>
            <QRCodeSVG value={credencial.codigo} size={248} marginSize={4} level="M" title="Credencial QR personal" />
            <strong>QR permanente</strong>
            <p>Presenta este mismo QR al guardia para cada movimiento. Si pierdes la credencial, solicita su reemplazo en Docencia.</p>
          </>
        ) : credencial ? (
          <p role="status">Aún no tienes una credencial activa. Pide al administrador que la emita desde tu ficha de pasante.</p>
        ) : !error && <p role="status">Consultando tu credencial…</p>}
        <button className="qprimary" disabled={actualizando} onClick={actualizar}><Icono nombre="actualizar" />Actualizar credencial</button>
        {error && <p className="qbad" role="alert">{error}</p>}
      </section>
    </div>
  )
}
