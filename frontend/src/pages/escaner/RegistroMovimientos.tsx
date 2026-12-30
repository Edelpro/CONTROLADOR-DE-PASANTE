import { useDatos } from '../../hooks/useDatos'
import { listarMarcas } from '../../services/asistenciaService'
import { CADA_MINUTO } from '../../services/fechas'
import JornadasRecientes from './JornadasRecientes'

/** Sección del guardia con todos los turnos que verificó. Se actualiza sola cada minuto. */
export default function RegistroMovimientos({ token }: { token: string }) {
  const consulta = useDatos('marcas', () => listarMarcas(token), CADA_MINUTO)
  return (
    <div className="qrdesk">
      <JornadasRecientes consulta={consulta} titulo="Entradas y salidas" limite={100} />
    </div>
  )
}
