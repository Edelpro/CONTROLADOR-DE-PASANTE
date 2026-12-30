import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { consultar } from '../../services/asistenciaService'
import { CADA_MINUTO, desplazarDia, dia, fechaComun, fechaEscrita, marcaCorta, periodoValido } from '../../services/fechas'
import { listarPasantes } from '../../services/pasanteService'
import { mayusculaInicial } from '../../services/textos'
import type { Filtros } from '../../types/asistencia'
import FiltrosConsulta from './FiltrosConsulta'
import HistorialJornada from './HistorialJornada'
import Indicadores from './Indicadores'
import { contarFiltros, ESTADOS, ESTADOS_RAPIDOS, INDICADORES_DIA, INDICADORES_PASANTE, parametros, SIN_FILTROS } from './opciones'
import ReglasAsistencia from './ReglasAsistencia'
import RelojJornada from './RelojJornada'

type Props = {
  token: string
  /** Docencia ve a todos y puede ajustar. El pasante solo ve lo suyo. */
  admin: boolean
  mostrarCredencial: () => void
}

/** Secciones Asistencia y Mi asistencia: quién llegó, quién falta y cuántas horas lleva cada uno. */
export default function ControlDiario({ token, admin, mostrarCredencial }: Props) {
  const hoy = dia()
  const [filtros, filtrar] = useState<Filtros>({ desde: hoy, hasta: hoy, ...SIN_FILTROS })
  const [abiertos, abrirFiltros] = useState(false)
  const [mensaje, informar] = useState('')
  const valido = periodoValido(filtros.desde, filtros.hasta)
  const activos = contarFiltros(filtros)
  const clave = parametros(filtros)
  const personas = useDatos(admin ? 'pasantes' : null, () => listarPasantes(token))
  // Un día pasado ya no cambia solo, así que únicamente se refresca lo que llega hasta hoy.
  const { datos: consulta, error, cargando, actualizando, actualizar } = useDatos(
    valido ? clave : null, () => consultar(token, clave), filtros.hasta === hoy ? CADA_MINUTO : undefined,
  )

  function cambiar(cambio: Partial<Filtros>) {
    informar('')
    filtrar({ ...filtros, ...cambio })
  }
  function mover(dias: number) {
    const fecha = desplazarDia(filtros.desde, dias)
    cambiar({ desde: fecha, hasta: fecha })
  }
  function listo(texto: string) {
    informar(texto)
    actualizar()
  }

  return (
    <div className="doc ux-consulta con-reloj ux-asistencia">
      <div className="reloj-herramientas">
        <div className="reloj-fecha">
          <button aria-label="Día anterior" disabled={!valido} onClick={() => mover(-1)}>‹</button>
          <button className="reloj-elegir-dia" aria-expanded={abiertos} title="Elegir otra fecha" onClick={() => abrirFiltros(!abiertos)}>
            {!valido ? 'Revisa las fechas'
              : filtros.desde === filtros.hasta
                ? mayusculaInicial(fechaEscrita(filtros.desde, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
                : fechaComun(filtros.desde) + ' – ' + fechaComun(filtros.hasta)}
          </button>
          <button aria-label="Día siguiente" disabled={!valido} onClick={() => mover(1)}>›</button>
          <button onClick={() => cambiar({ desde: hoy, hasta: hoy, estado: '' })}>Hoy</button>
        </div>
        <div className="reloj-acciones">
          <button aria-expanded={abiertos} onClick={() => abrirFiltros(!abiertos)}>
            {abiertos ? 'Cerrar filtros' : 'Filtros'}{activos > 0 && ' · ' + activos}
          </button>
          <button disabled={actualizando} onClick={actualizar}>Actualizar</button>
        </div>
      </div>
      {admin && (
        <div className="reloj-atajos" role="group" aria-label="Consulta rápida">
          <label className="reloj-estado-movil">
            Estado
            <select aria-label="Estado de la jornada" value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value })}>
              <option value="">Todos</option>
              {ESTADOS.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <button aria-pressed={!filtros.estado} onClick={() => cambiar({ estado: '' })}>Todos</button>
          {ESTADOS_RAPIDOS.map((v) => (
            <button key={v} aria-pressed={filtros.estado === v} onClick={() => cambiar({ estado: filtros.estado === v ? '' : v })}>{v}</button>
          ))}
        </div>
      )}
      {activos > 0 && <button className="reloj-limpiar" onClick={() => cambiar(SIN_FILTROS)}>Quitar filtros</button>}
      {(abiertos || !valido) && (
        <FiltrosConsulta filtros={filtros} cambiar={cambiar} filas={consulta?.filas ?? []}
          personas={admin ? personas.datos ?? [] : undefined} />
      )}
      {personas.error && <p role="alert">No se pudo cargar el listado de pasantes. {personas.error}</p>}
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {cargando && <p role="status">Cargando los turnos…</p>}
      {consulta && (
        <>
          <RelojJornada key={clave} filas={consulta.filas} generado={consulta.generado}
            credencial={admin ? undefined : mostrarCredencial}
            detalle={(f) => (
              <HistorialJornada admin={admin} fila={f} token={token} generado={consulta.generado}
                alAjustar={() => listo('Ajuste registrado con historial.')} />
            )} />
          <details className="reloj-indicadores">
            <summary>Indicadores de asistencia <time dateTime={consulta.generado}>{marcaCorta(consulta.generado)}</time></summary>
            <Indicadores valores={consulta.resumen} principales={admin ? INDICADORES_DIA : INDICADORES_PASANTE} />
          </details>
          {admin && <ReglasAsistencia token={token} valores={consulta.reglas} listo={() => listo('Reglas guardadas.')} />}
        </>
      )}
    </div>
  )
}
