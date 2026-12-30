import { useDatos } from '../../hooks/useDatos'
import { api } from '../../services/api'
import { listarMarcas, porHorario } from '../../services/asistenciaService'
import { CADA_MINUTO, marcaCorta } from '../../services/fechas'
import type { Panel } from '../../types/asistencia'
import Cabecera from './Cabecera'
import Indicadores from './Indicadores'

/** Inicio del guardia: cifras de hoy y los últimos ocho turnos que registró. */
export default function InicioGuardia({ token }: { token: string }) {
  const panel = useDatos('panel', () => api<Panel>('/panel', {}, token), CADA_MINUTO)
  const marcas = useDatos('marcas', () => listarMarcas(token), CADA_MINUTO)
  const turnos = marcas.datos && porHorario(marcas.datos).slice(0, 8).map(([ultima]) => ultima)
  const error = panel.error || marcas.error
  return (
    <div className="doc ux-consulta ux-inicio">
      <Cabecera titulo="Resumen de hoy" ocupado={marcas.actualizando} actualizar={() => {
        panel.actualizar()
        marcas.actualizar()
      }} />
      {error && <p role="alert">{error}</p>}
      {panel.datos && <Indicadores valores={panel.datos.indicadores} />}
      <section className="registros-guardia">
        <h3>Últimos registros</h3>
        {marcas.cargando && <p role="status">Consultando movimientos…</p>}
        {turnos?.map((r) => (
          <p className="resumen-guardia" key={r.id}>
            <strong>{r.nombre}</strong>
            <span>Entrada · {r.entrada_real ? marcaCorta(r.entrada_real) : 'Sin entrada'}</span>
            <span>Salida · {r.salida_real ? marcaCorta(r.salida_real) : 'Sin registrar'}</span>
            <small>Salida programada · {marcaCorta(r.fin_previsto)}</small>
          </p>
        ))}
        {turnos?.length === 0 && <p>Sin registros recientes.</p>}
      </section>
    </div>
  )
}
