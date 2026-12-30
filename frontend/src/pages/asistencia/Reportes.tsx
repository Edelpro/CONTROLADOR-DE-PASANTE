import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { mensajeError } from '../../services/api'
import { consultar, descargar } from '../../services/asistenciaService'
import { dia, fechaComun, fechaDelMes, periodoValido } from '../../services/fechas'
import { listarPasantes } from '../../services/pasanteService'
import type { Dimension, Filtros } from '../../types/asistencia'
import Cabecera, { FechasConsulta } from './Cabecera'
import FiltrosConsulta from './FiltrosConsulta'
import HistorialJornada from './HistorialJornada'
import Indicadores from './Indicadores'
import { DIMENSIONES, INDICADORES_REPORTE, parametros, SIN_FILTROS, VISTA_GENERAL, VISTAS } from './opciones'
import { AgruparPor, BalancePeriodo, DetalleReporte } from './ResumenReporte'
import TablaJornadas from './TablaJornadas'

type Informe = { vista: string; filtros: Filtros }
const formatos = { xlsx: 'Excel', pdf: 'PDF', csv: 'CSV' }

/** Lo que va del mes, sin filtros. */
function informeInicial(): Informe {
  const hoy = dia()
  return { vista: VISTA_GENERAL, filtros: { desde: fechaDelMes(hoy, 1), hasta: hoy, ...SIN_FILTROS } }
}

/**
 * Sección Reportes. Lo que se elige y lo que se ve se guardan por separado: el resultado y las
 * descargas siempre corresponden al último «Generar reporte».
 */
export default function Reportes({ token }: { token: string }) {
  const [elegido, elegir] = useState(informeInicial)
  const [visible, generar] = useState(elegido)
  const [intento, reiniciar] = useState(0)
  const [grupo, agrupar] = useState<Dimension>('servicio')
  const [ocupado, esperar] = useState(false)
  const [errorDescarga, avisar] = useState('')
  const [mensaje, informar] = useState('')
  const clave = parametros(visible.filtros)
  const personas = useDatos('pasantes', () => listarPasantes(token))
  const { datos: consulta, error, cargando, actualizando, actualizar } = useDatos(clave, () => consultar(token, clave))
  const valido = periodoValido(elegido.filtros.desde, elegido.filtros.hasta)
  const cambio = elegido.vista !== visible.vista || parametros(elegido.filtros) !== clave
  const filas = consulta?.filas ?? []
  const sinDescarga = ocupado || actualizando || !!error || !filas.length

  function filtrar(filtros: Filtros) {
    // Elegir un estado a mano deja de corresponder al tipo de reporte que lo había fijado.
    elegir({ filtros, vista: filtros.estado === elegido.filtros.estado ? elegido.vista : VISTA_GENERAL })
  }

  function restablecer() {
    const inicial = informeInicial()
    elegir(inicial)
    generar(inicial)
    reiniciar((n) => n + 1)
  }

  async function bajar(formato: string) {
    const { desde, hasta } = visible.filtros
    const titulo = visible.vista + ' del ' + fechaComun(desde) + ' al ' + fechaComun(hasta)
    esperar(true)
    avisar('')
    try {
      await descargar(token, `/reportes/${formato}?${clave}&titulo=${encodeURIComponent(titulo)}`, `Docencia-${desde}.${formato}`)
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  return (
    <div className="doc ux-consulta ux-reportes">
      <Cabecera titulo="¿Qué quieres consultar?" ocupado={actualizando || cambio} actualizar={actualizar} />
      <FiltrosConsulta key={intento} filtros={elegido.filtros} cambiar={filtrar} filas={filas} personas={personas.datos ?? []}>
        <label>
          Reporte
          <select value={elegido.vista} onChange={(e) => elegir({
            vista: e.target.value, filtros: { ...elegido.filtros, estado: VISTAS[e.target.value] },
          })}>
            {Object.keys(VISTAS).map((v) => <option key={v}>{v}</option>)}
          </select>
        </label>
      </FiltrosConsulta>
      <div className="ux-tools ux-accionesReporte">
        <button className="ux-principal" disabled={actualizando || !valido} onClick={() => {
          informar('')
          generar(elegido)
          // Con los mismos filtros se vuelve a consultar para traer las marcas nuevas.
          if (!cambio) actualizar()
        }}>Generar reporte</button>
        <button onClick={restablecer}>Restablecer</button>
      </div>
      {cambio && valido && <p role="status">Pulsa Generar reporte para ver los resultados con estos cambios.</p>}
      {personas.error && <p role="alert">No se pudo cargar el listado de pasantes. {personas.error}</p>}
      {(error || errorDescarga) && <p role="alert">{error || errorDescarga}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {cargando && <p role="status">Cargando los turnos…</p>}
      {consulta && !cambio && (
        <>
          <FechasConsulta consulta={consulta} />
          <DetalleReporte vista={visible.vista} filas={filas} />
          <Indicadores valores={consulta.resumen} principales={INDICADORES_REPORTE} />
          <div className="doc-form ux-exportar">
            <AgruparPor valor={grupo} cambiar={agrupar} />
            {Object.entries(formatos).map(([formato, nombre]) => (
              <button key={formato} disabled={sinDescarga} onClick={() => void bajar(formato)}>{nombre}</button>
            ))}
            <button disabled={sinDescarga} onClick={() => window.print()}>Imprimir</button>
          </div>
          {filas.length > 0 && <BalancePeriodo filas={filas} campo={grupo} titulo={DIMENSIONES[grupo]} />}
          <TablaJornadas key={clave} filas={filas} resumen="Ver turno por turno" detalle={(f) => (
            <HistorialJornada admin fila={f} token={token} generado={consulta.generado} alAjustar={() => {
              informar('Ajuste registrado con historial.')
              actualizar()
            }} />
          )} />
        </>
      )}
    </div>
  )
}
