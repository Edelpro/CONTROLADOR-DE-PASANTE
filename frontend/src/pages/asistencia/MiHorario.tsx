import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { consultar } from '../../services/asistenciaService'
import { CADA_MINUTO, desplazarDia, dia, MESES, periodo } from '../../services/fechas'
import CalendarioPersonal from './CalendarioPersonal'
import Cabecera from './Cabecera'
import HistorialJornada from './HistorialJornada'
import TablaJornadas from './TablaJornadas'

/** Calendario del pasante con sus turnos publicados y la hora de alimentación. */
export default function MiHorario({ token }: { token: string }) {
  const [mes, elegir] = useState(dia().slice(0, 7))
  const { desde, hasta } = periodo(mes + '-01', 'Mes')
  const rango = `desde=${desde}&hasta=${hasta}&calendario=true`
  const { datos, error, cargando, actualizando, actualizar } = useDatos(rango, () => consultar(token, rango), CADA_MINUTO)
  const mover = (fecha: string) => elegir(fecha.slice(0, 7))
  return (
    <div className="doc ux-consulta mi-agenda ux-asistencia">
      <Cabecera titulo="Mis turnos" ocupado={actualizando} actualizar={actualizar} />
      <div className="mes-personal">
        <button aria-label="Mes anterior" onClick={() => mover(desplazarDia(desde, -1))}>‹</button>
        <h3>{MESES[Number(mes.slice(5)) - 1]} {mes.slice(0, 4)}</h3>
        <button aria-label="Mes siguiente" onClick={() => mover(desplazarDia(hasta, 1))}>›</button>
        <label>
          Ir a otro mes
          <input type="month" value={mes} min="2000-01" max="2100-12"
            onChange={(e) => { if (e.target.value) elegir(e.target.value) }} />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {cargando && <p role="status">Cargando los turnos…</p>}
      {datos && (
        <>
          {!datos.filas.length && (
            <p role="status">Sin turnos publicados en este mes. Si ya te asignaron uno, pide a Docencia que revise si sigue en borrador.</p>
          )}
          <CalendarioPersonal filas={datos.filas} desde={datos.desde} hasta={datos.hasta} />
          {datos.filas.length > 0 && (
            <TablaJornadas key={mes} filas={datos.filas} resumen="Ver detalle de turnos" detalle={(f) => (
              <HistorialJornada admin={false} fila={f} token={token} generado={datos.generado} alAjustar={actualizar} />
            )} />
          )}
        </>
      )}
    </div>
  )
}
