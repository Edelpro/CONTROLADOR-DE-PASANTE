import { useDatos } from '../../hooks/useDatos'
import { consultar } from '../../services/asistenciaService'
import { CADA_MINUTO, desplazarDia, dia, fechaDelMes } from '../../services/fechas'
import Cabecera, { FechasConsulta } from './Cabecera'
import HistorialJornada from './HistorialJornada'
import Indicadores from './Indicadores'
import { INDICADORES_PASANTE, pendientes } from './opciones'
import ProximoTurno from './ProximoTurno'
import TablaJornadas from './TablaJornadas'

/** Inicio del pasante: su próximo turno, sus cifras y todos sus turnos del mes y del mes siguiente. */
export default function InicioPasante({ token, navegar }: { token: string; navegar: (seccion: string) => void }) {
  const hoy = dia()
  const rango = `desde=${fechaDelMes(hoy, 1)}&hasta=${desplazarDia(hoy, 31)}`
  const { datos, error, cargando, actualizando, actualizar } = useDatos(rango, () => consultar(token, rango), CADA_MINUTO)
  return (
    <div className="doc ux-consulta ux-inicio">
      <Cabecera titulo="Mi próximo turno" ocupado={actualizando} actualizar={actualizar} />
      {error && <p role="alert">{error}</p>}
      {cargando && <p role="status">Cargando los turnos…</p>}
      {datos && (
        <>
          <ProximoTurno turno={pendientes(datos.filas, datos.generado)[0]} ahora={datos.generado}
            mostrarCredencial={() => navegar('Credencial QR personal')} />
          <FechasConsulta consulta={datos} />
          <Indicadores valores={datos.resumen} principales={INDICADORES_PASANTE} />
          <TablaJornadas filas={datos.filas} resumen="Ver todos mis turnos" detalle={(f) => (
            <HistorialJornada admin={false} fila={f} token={token} generado={datos.generado} alAjustar={actualizar} />
          )} />
        </>
      )}
    </div>
  )
}
