import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { mensajeError } from '../../services/api'
import { desplazarDia, dia, diasDelMes, fechaDelMes, MESES } from '../../services/fechas'
import { listarHorarios, listarTiposTurno, publicarHorarios } from '../../services/horarioService'
import { listarPasantes } from '../../services/pasanteService'
import { coincide } from '../../services/textos'
import type { Horario, TipoTurno } from '../../types/horario'
import type { PasanteListado } from '../../types/pasante'
import AsignarTurno from './AsignarTurno'
import DetalleTurno from './DetalleTurno'
import ElegirPasante, { type Seleccion } from './ElegirPasante'
import ImportarHorarios from './ImportarHorarios'
import { MesGeneral, MesPasante } from './Mes'
import TiposDeTurno from './TiposDeTurno'
import VistaSemanal from './VistaSemanal'

const vistas = ['Día', 'Semana', 'Mes']
const enRango = (fecha: string) => fecha >= '2000-01-01' && fecha <= '2100-12-31'

/** Primer día del mes anterior o del siguiente. */
const otroMes = (mes: string, direccion: 1 | -1) =>
  fechaDelMes(direccion > 0 ? desplazarDia(fechaDelMes(mes, diasDelMes(mes)), 1) : desplazarDia(mes + '-01', -1), 1)

/**
 * Lee pasantes, tipos de turno y horarios. Una guardia puede pasar de un mes a otro: por eso se piden
 * también los meses vecinos y se deja una sola copia de cada turno.
 */
async function leerCalendario(token: string, mes: string) {
  const meses = [otroMes(mes, -1), mes + '-01', otroMes(mes, 1)].filter(enRango)
  const [pasantes, turnos, ...lotes] = await Promise.all([
    listarPasantes(token), listarTiposTurno(token), ...meses.map((m) => listarHorarios(token, m)),
  ])
  const horarios = [...new Map((lotes as Horario[][]).flat().map((h) => [h.id_horario, h])).values()]
  return { pasantes, turnos, horarios }
}

type Asignacion = { fecha: string; pasante?: PasanteListado; edicion?: Horario }

/** Sección Horarios: calendario de turnos, asignación, publicación y carga desde archivos. */
export default function Horarios({ token }: { token: string }) {
  // La fecha elegida decide también el mes que se consulta.
  const [fecha, elegirFecha] = useState(dia())
  const [vista, elegirVista] = useState('Semana')
  const [seleccion, seleccionar] = useState<Seleccion>({ servicio: '', texto: '', id: 0 })
  const [ultimoTipo, recordarTipo] = useState(0)
  const [detalle, ver] = useState<Horario>()
  const [asignacion, asignar] = useState<Asignacion>()
  const [importando, importar] = useState(false)
  const [publicando, esperar] = useState(false)
  const [mensaje, informar] = useState('')
  const [error, avisar] = useState('')
  const mes = fecha.slice(0, 7)
  const nombreMes = MESES[Number(mes.slice(5)) - 1]
  const consulta = useDatos(mes, () => leerCalendario(token, mes))
  const { pasantes, turnos, horarios } = consulta.datos ?? { pasantes: [], turnos: [], horarios: [] }

  const activos = pasantes.filter((p) => p.estado_academico === 'ACTIVO').sort((a, b) =>
    (a.apellidos + ' ' + a.nombres).localeCompare(b.apellidos + ' ' + b.nombres, 'es') || a.id_pasante - b.id_pasante)
  const lista = activos.filter((p) =>
    (!seleccion.servicio || p.servicio === seleccion.servicio)
    && coincide(seleccion.texto, p.nombres, p.apellidos, p.nombres, p.cedula, p.universidad, p.carrera))
  const individual = seleccion.id === 0 ? undefined : lista.find((p) => p.id_pasante === seleccion.id) ?? lista[0]
  const servicios = [...new Set(activos.map((p) => p.servicio ?? '').filter(Boolean))].sort()
  const delMes = horarios.filter((h) => dia(h.fecha_hora_inicio).startsWith(mes))
  const borradores = delMes.filter((h) => h.estado === 'BORRADOR')

  function limpiar() {
    informar('')
    avisar('')
  }
  function mover(nueva: string) {
    if (!enRango(nueva)) return avisar('Selecciona una fecha entre 2000 y 2100.')
    limpiar()
    elegirFecha(nueva)
  }
  function abrirAsignacion(datos: Asignacion) {
    limpiar()
    asignar(datos)
  }
  /** Cierra las ventanas, trae el calendario actualizado y explica qué pasó. */
  function terminar(texto: string, destino?: string) {
    ver(undefined)
    asignar(undefined)
    importar(false)
    if (destino) mover(destino)
    consulta.actualizar()
    informar(texto)
  }

  async function publicarMes() {
    if (publicando || !confirm(
      `¿Publicar los ${borradores.length} borradores de ${nombreMes.toLowerCase()}? Incluye a todos los pasantes, también a los que no ves por los filtros.`,
    )) return
    esperar(true)
    limpiar()
    try {
      await publicarHorarios(token, borradores.map((h) => h.id_horario))
      terminar('Borradores publicados correctamente.')
    } catch (e) {
      avisar(mensajeError(e))
    } finally {
      esperar(false)
    }
  }

  const acciones = { abrir: ver, asignar: (f: string, pasante: PasanteListado) => abrirAsignacion({ fecha: f, pasante }) }
  return (
    <section className="horarios-modulo">
      <div className="horarios-panel agenda nocturna">
        <div className="ux-tools">
          <div role="group" aria-label="Período del calendario">
            {vistas.map((v) => (
              <button type="button" key={v} aria-pressed={vista === v} onClick={() => elegirVista(v)}>{v}</button>
            ))}
          </div>
          <div className="horarios-acciones">
            <TiposDeTurno token={token} actualizar={consulta.actualizar} />
            <button type="button" disabled={!consulta.datos} onClick={() => { limpiar(); importar(true) }}>Importar horarios</button>
            {borradores.length > 0 && (
              <button type="button" disabled={publicando} onClick={() => void publicarMes()}>
                {publicando ? 'Publicando…' : 'Publicar mes'}
              </button>
            )}
            <button type="button" className="ux-principal" disabled={!consulta.datos}
              onClick={() => abrirAsignacion({ fecha, pasante: individual })}>＋ Asignar horario</button>
          </div>
        </div>
        {vista === 'Mes' && (
          <div className="horarios-barra">
            <div className="horarios-navegacion">
              <button type="button" aria-label="Mes anterior" onClick={() => mover(otroMes(mes, -1))}>‹</button>
              <h3>{nombreMes} {mes.slice(0, 4)}</h3>
              <button type="button" aria-label="Mes siguiente" onClick={() => mover(otroMes(mes, 1))}>›</button>
              <button type="button" onClick={() => mover(dia())}>Hoy</button>
            </div>
          </div>
        )}
        <ElegirPasante seleccion={seleccion} cambiar={(s) => { limpiar(); seleccionar(s) }} servicios={servicios}
          lista={lista} individual={individual} />
        <div className="ux-infoMes">
          <div className="resumenMes">
            {consulta.datos && (
              <>
                <b>{activos.length} {activos.length === 1 ? 'pasante activo' : 'pasantes activos'}</b>{' '}
                · {delMes.length} turnos · {delMes.reduce((n, h) => n + h.tipo_turno.horas_programadas, 0)} h programadas en {nombreMes.toLowerCase()}
              </>
            )}
          </div>
          <Leyenda turnos={turnos} />
        </div>

        {(error || consulta.error) && <div role="alert" className="horarios-error">{error || consulta.error}</div>}
        {consulta.error && (
          <button type="button" className="horarios-reintentar" onClick={consulta.actualizar}>Reintentar consulta</button>
        )}
        {mensaje && <div role="status" className="horarios-exito">{mensaje}</div>}
        {consulta.datos && !turnos.length && <p role="alert">No hay tipos de turno activos. Crea uno en «Tipos de turno».</p>}

        {consulta.cargando ? <p className="horarios-vacio">Cargando los turnos…</p>
          : !consulta.datos ? null
          : !lista.length ? (
            <div className="horarios-vacio">
              <h3>No hay pasantes disponibles</h3>
              <p>Cambia los filtros, o revisa en Pasantes que la ficha esté en estado Activo.</p>
            </div>
          ) : vista !== 'Mes' ? (
            <VistaSemanal fecha={fecha} diario={vista === 'Día'} jornadas={horarios} lista={individual ? [individual] : lista}
              mover={mover} asignar={(f) => abrirAsignacion({ fecha: f, pasante: individual })} abrir={ver} />
          ) : individual ? <MesPasante mes={mes} horarios={delMes} pasante={individual} {...acciones} />
          : <MesGeneral mes={mes} horarios={delMes} pasantes={lista} {...acciones} />}
        <p className="horarios-nota">Los turnos nuevos quedan como borrador. El pasante los ve cuando los publicas.</p>

        {detalle && (
          <DetalleTurno token={token} horario={detalle} pasante={pasantes.find((p) => p.id_pasante === detalle.id_pasante)}
            cerrar={() => ver(undefined)} listo={terminar}
            editar={() => {
              ver(undefined)
              abrirAsignacion({
                fecha: dia(detalle.fecha_hora_inicio),
                pasante: activos.find((p) => p.id_pasante === detalle.id_pasante),
                edicion: detalle,
              })
            }}
            eliminado={() => {
              // Se quita de inmediato, sin esperar a la nueva consulta.
              consulta.cambiar((d) => ({ ...d, horarios: d.horarios.filter((h) => h.id_horario !== detalle.id_horario) }))
              terminar('Horario eliminado del calendario. Se conservó el historial.')
            }} />
        )}
        {asignacion && (
          <AsignarTurno token={token} pasantes={activos} turnos={turnos} horarios={horarios} {...asignacion}
            tipo={turnos.some((t) => t.id_tipo_turno === ultimoTipo) ? ultimoTipo : turnos[0]?.id_tipo_turno ?? 0}
            cerrar={() => asignar(undefined)}
            guardado={(f, tipo, texto) => {
              recordarTipo(tipo)
              terminar(texto, f)
            }} />
        )}
        {importando && consulta.datos && (
          <ImportarHorarios token={token} mesInicial={mes} pasantes={activos} turnos={turnos} cerrar={() => importar(false)}
            guardado={(m) => {
              elegirVista('Mes')
              terminar('Importación completada. Revisa los borradores del mes antes de publicarlos.', m + '-01')
            }} />
        )}
      </div>
    </section>
  )
}

/** Significado de cada código y color del calendario. */
function Leyenda({ turnos }: { turnos: TipoTurno[] }) {
  return (
    <details className="ux-leyenda">
      <summary>Ver tipos de turno y colores ({turnos.length})</summary>
      <div className="horarios-catalogo">
        {turnos.map((t) => (
          <div key={t.id_tipo_turno} className="horario-turno">
            <span style={{ background: t.color }}>{t.codigo}</span>
            <div>
              <strong>{t.nombre}</strong>
              <small>
                {t.hora_entrada?.slice(0, 5)} a {t.hora_salida?.slice(0, 5)}
                {t.cruza_medianoche && ' (día siguiente)'} · {t.horas_programadas} h
              </small>
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}
