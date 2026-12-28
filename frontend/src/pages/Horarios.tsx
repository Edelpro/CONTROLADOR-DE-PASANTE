import VistaSemanal from '../components/VistaSemanal'
import { Versiones } from './Auditoria'
import Administrar from '../components/Administrar'
import type { HorarioCrear } from '../types/horario'
import { useEffect, useRef, useState } from 'react'

import { listarTiposTurno, listarHorarios, registrarHorario } from '../services/horarioService'

import { listarPasantes } from '../services/pasanteService'

import type { Horario, TipoTurno } from '../types/horario'

import type { PasanteListado } from '../types/pasante'

import './Horarios.css'
import './AgendaDoc.css'
import ImportarHorarios from './ImportarHorarios'
import { api } from '../services/api'
import { fechaComun, legible } from '../services/textos'

const reloj = (v: string | null) =>
  v
    ? new Date(v).toLocaleTimeString('en-GB', {
        timeZone: 'America/Guayaquil',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null
const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

const fechaLocal = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function obtenerFecha(valor: string) {
  const partes = fechaLocal.formatToParts(new Date(valor))

  const obtener = (tipo: string) => partes.find((p) => p.type === tipo)?.value || ''

  return `${obtener('year')}-${obtener('month')}-${obtener('day')}`
}

export default function Horarios({ token }: { token: string }) {
  const ahora = new Date()
  const hoy = obtenerFecha(ahora.toISOString())

  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)))
  const [mes, setMes] = useState(Number(hoy.slice(5, 7)))

  const [pasantes, setPasantes] = useState<PasanteListado[]>([])
  const [turnos, setTurnos] = useState<TipoTurno[]>([])
  const [horarios, setHorarios] = useState<Horario[]>([])

  const [edicion, editar] = useState<Horario | null>(null)
  const [detalle, ver] = useState<Horario | null>(null)
  const [confirmandoRetiro, confirmarRetiro] = useState(false)
  const [errorRetiro, avisarRetiro] = useState('')
  const [turnoSeleccionado, setTurnoSeleccionado] = useState(0)
  const [servicio, setServicio] = useState('')
  const [importando, setImportando] = useState(false)
  const [revision, setRevision] = useState(0)
  const [listo, setListo] = useState(false)
  const [pendiente, setPendiente] = useState<{ pasante: PasanteListado; dia: number } | null>(null)
  const [inicioComida, setInicioComida] = useState('')
  const [finComida, setFinComida] = useState('')
  const [grupo, setGrupo] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const confirmacionRef = useRef<HTMLDialogElement>(null)
  const [vista, modo] = useState('Semana')
  const [fechaVista, moverDia] = useState(hoy)
  const [fechaAsignacion, cambiarFecha] = useState(hoy)
  const [asignacion, abrirModal] = useState(false)
  const [adicionales, agregarDias] = useState<number[]>([])
  // Mientras tenga valor, la ficha del turno muestra el campo de fecha para guardar una copia.
  const [fechaCopia, elegirCopia] = useState('')
  const [estudiante, seleccionar] = useState(0)
  useEffect(() => {
    const d = confirmacionRef.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [asignacion, pendiente])

  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  const offsetMes = (new Date(anio, mes - 1, 1).getDay() + 6) % 7
  const dias = new Date(anio, mes, 0).getDate()

  const periodo = `${anio}-${String(mes).padStart(2, '0')}`

  useEffect(() => {
    let vigente = true

    async function cargar() {
      setCargando(true)
      setListo(false)
      setHorarios([])
      setError('')

      try {
        // Una guardia puede cruzar el límite del mes. Se consultan los meses vecinos y se conserva
        // una sola copia de cada horario.
        const [p, t, h] = await Promise.all([
          listarPasantes(token),
          listarTiposTurno(token),
          Promise.all(
            [-1, 0, 1].map((d) => {
              const fecha = new Date(anio, mes - 1 + d, 1)
              return fecha.getFullYear() < 2000 || fecha.getFullYear() > 2100
                ? []
                : listarHorarios(token, fecha.getFullYear(), fecha.getMonth() + 1)
            }),
          ).then((lotes) => [...new Map(lotes.flat().map((h) => [h.id_horario, h])).values()]),
        ])

        if (!vigente) return

        setPasantes(p)
        setTurnos(t)
        setHorarios(h)
        setListo(true)

        setTurnoSeleccionado((actual) =>
          t.some((turno) => turno.id_tipo_turno === actual) ? actual : t[0]?.id_tipo_turno || 0,
        )
      } catch (e) {
        if (vigente) {
          setError(e instanceof Error ? e.message : 'No se pudieron cargar los horarios.')
        }
      } finally {
        if (vigente) setCargando(false)
      }
    }

    void Promise.resolve().then(cargar)

    return () => {
      vigente = false
    }
  }, [token, anio, mes, revision])

  const activos = pasantes.filter((p) => p.estado_academico === 'ACTIVO')

  const servicios = [...new Set(activos.map((p) => p.servicio || '').filter(Boolean))].sort()

  const elegido = turnos.find((t) => t.id_tipo_turno === turnoSeleccionado)
  const disponibles = listo && !cargando

  const [persona, seleccionarPersona] = useState<number | null>(0)
  const [textoPersona, buscarPersona] = useState('')
  const normalizar = (x: string) =>
    x
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const candidatos = activos.filter(
    (p) =>
      (!servicio || p.servicio === servicio) &&
      normalizar(
        [p.nombres, p.apellidos, p.nombres, p.cedula, p.universidad, p.carrera].join(' '),
      ).includes(normalizar(textoPersona.trim())),
  )
  const lista = [...candidatos].sort(
    (a, b) =>
      (a.apellidos + ' ' + a.nombres).localeCompare(b.apellidos + ' ' + b.nombres, 'es') ||
      a.id_pasante - b.id_pasante,
  )
  const individual = persona === 0 ? undefined : (lista.find((p) => p.id_pasante === persona) ?? lista[0])
  const indice = individual ? lista.indexOf(individual) : -1
  const visibles = individual ? [individual] : lista
  const bloquear = asignacion || !!pendiente || guardando || !disponibles
  const asignado = detalle && pasantes.find((p) => p.id_pasante === detalle.id_pasante)
  const iniciado = !!detalle && Date.parse(detalle.fecha_hora_inicio) <= ahora.getTime()

  function abrirDetalle(horario: Horario) {
    confirmarRetiro(false)
    elegirCopia('')
    avisarRetiro('')
    setMensaje('')
    setError('')
    ver(horario)
  }

  // El servidor valida y publica exclusivamente los identificadores confirmados.
  async function publicar(ids: number[]) {
    if (guardando || !ids.length) return
    setGuardando(true)
    setError('')
    setMensaje('')
    avisarRetiro('')
    try {
      await api('/planificacion/publicar', {
        method: 'POST', body: JSON.stringify({ ids }),
      }, token)
      ver(null)
      setMensaje(ids.length === 1 ? 'Turno publicado. Ya está visible en el horario del pasante.' : 'Borradores publicados correctamente.')
      setRevision((r) => r + 1)
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo publicar el horario.'
      if (detalle) avisarRetiro(mensaje)
      else setError(mensaje)
    } finally {
      setGuardando(false)
    }
  }

  /** Copia el turno como borrador. Si el servidor lo rechaza, la ficha queda abierta con el motivo. */
  async function copiarHorario(horario: Horario) {
    if (guardando || !fechaCopia) return
    setGuardando(true)
    avisarRetiro('')
    try {
      await api('/horarios', {
        method: 'POST',
        body: JSON.stringify({
          id_pasante: horario.id_pasante,
          id_tipo_turno: horario.id_tipo_turno,
          fecha: fechaCopia,
          grupo: horario.grupo,
          servicio: horario.servicio,
          observaciones: horario.observaciones,
          hora_inicio_alimentacion: reloj(horario.inicio_alimentacion),
          hora_fin_alimentacion: reloj(horario.fin_alimentacion),
        }),
      }, token)
      ver(null)
      mover(fechaCopia)
      setRevision((r) => r + 1)
      setMensaje('Copia guardada como borrador para el ' + fechaComun(fechaCopia) + '.')
    } catch (e) {
      avisarRetiro(e instanceof Error ? e.message : 'No se pudo copiar el turno. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  async function eliminarHorario(horario: Horario) {
    if (guardando) return
    setGuardando(true)
    avisarRetiro('')
    try {
      await api('/horarios/' + horario.id_horario + '/cancelar', {
        method: 'POST',
        body: JSON.stringify({
          inicio: horario.fecha_hora_inicio,
          estado: horario.estado,
          id_tipo_turno: horario.id_tipo_turno,
          confirmar_en_curso: iniciado,
        }),
      }, token)
      // Las dos partes de una guardia nocturna comparten el mismo identificador.
      setHorarios((lista) => lista.filter((h) => h.id_horario !== horario.id_horario))
      ver(null)
      setMensaje('Horario eliminado del calendario. Se conservó el historial.')
    } catch (e) {
      avisarRetiro(e instanceof Error ? e.message : 'No se pudo eliminar el horario. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  function cambiarPersona(id: number) {
    seleccionarPersona(id)
    setMensaje('')
    setError('')
  }
  const horariosMes = horarios.filter((h) => obtenerFecha(h.fecha_hora_inicio).startsWith(periodo))

  const horasTotales = horariosMes.reduce((total, h) => total + h.tipo_turno.horas_programadas, 0)

  function cambiarMes(direccion: number) {
    setMensaje('')
    const fecha = new Date(anio, mes - 1 + direccion, 1)

    if (fecha.getFullYear() < 2000 || fecha.getFullYear() > 2100) return
    setListo(false)
    setAnio(fecha.getFullYear())
    setMes(fecha.getMonth() + 1)
  }

  function buscarHorario(idPasante: number, dia: number) {
    const fecha = `${periodo}-${String(dia).padStart(2, '0')}`

    return horariosMes.find(
      (h) => h.id_pasante === idPasante && obtenerFecha(h.fecha_hora_inicio) === fecha,
    )
  }

  const titular = pendiente?.pasante || activos.find((p) => p.id_pasante === estudiante)
  const fechaModal = pendiente ? periodo + '-' + String(pendiente.dia).padStart(2, '0') : fechaAsignacion
  const foco = fechaVista.startsWith(periodo) ? fechaVista : periodo + '-01'
  function mover(fecha: string) {
    const year = Number(fecha.slice(0, 4))
    if (year < 2000 || year > 2100) {
      setError('Selecciona una fecha entre 2000 y 2100.')
      return
    }
    moverDia(fecha)
    if (!fecha.startsWith(periodo)) {
      setAnio(year)
      setMes(Number(fecha.slice(5, 7)))
    }
  }
  function abrirAsignacion(fecha: string, pasante?: PasanteListado) {
    if (!disponibles || guardando) return
    editar(null)
    agregarDias([])
    seleccionar(pasante?.id_pasante || 0)
    cambiarFecha(fecha)
    setInicioComida('')
    setFinComida('')
    setGrupo(pasante?.grupo || '')
    setObservaciones('')
    setError('')
    setMensaje('')
    abrirModal(true)
  }
  function cerrarAsignacion() {
    editar(null)
    setPendiente(null)
    abrirModal(false)
    setError('')
  }
  /**
   * Anticipa en el formulario los problemas de vigencia y cruce de turnos. El servidor repite la
   * validación al guardar para tener en cuenta cambios de otros usuarios.
   */
  function motivoBloqueo(p: PasanteListado, dia: number, valor?: string) {
    const fecha = valor || periodo + '-' + String(dia).padStart(2, '0')
    if (!disponibles) return 'Actualiza el calendario antes de asignar.'
    if (!elegido) return 'Selecciona un turno del catálogo.'
    if (fecha < p.fecha_inicio || fecha > p.fecha_fin)
      return `El internado de este pasante va del ${fechaComun(p.fecha_inicio)} al ${fechaComun(p.fecha_fin)}. Elige una fecha dentro de esos días.`
    if (
      fecha === p.fecha_fin &&
      elegido.cruza_medianoche &&
      !/^00:00(:00)?$/.test(elegido.hora_salida || '')
    )
      return 'La guardia termina después del último día académico. Elige un día anterior o un turno más corto.'
    if (!elegido.hora_entrada || !elegido.hora_salida) return 'El turno no tiene horas configuradas.'
    // La guardia usa la hora de Ecuador aunque el dispositivo esté configurado en otra zona.
    const a = Date.parse(fecha + 'T' + elegido.hora_entrada + '-05:00')
    const b =
      Date.parse(fecha + 'T' + elegido.hora_salida + '-05:00') + (elegido.cruza_medianoche ? 86400000 : 0)
    if (!(b > a)) return 'Revisa la hora de entrada y salida del turno.'
    if (
      horarios.some(
        (h) =>
          h.id_horario !== edicion?.id_horario &&
          h.id_pasante === p.id_pasante &&
          Date.parse(h.fecha_hora_inicio) < b &&
          Date.parse(h.fecha_hora_fin) > a,
      )
    )
      return 'El pasante ya tiene otro turno a esa hora. Elige otra fecha u otro tipo de turno.'
    return ''
  }

  /**
   * Un día ocupado abre el detalle existente. Un día libre prepara el formulario con el pasante y la
   * fecha seleccionados.
   */
  function solicitarTurno(pasante: PasanteListado, dia: number) {
    setError('')
    setMensaje('')
    const horario = buscarHorario(pasante.id_pasante, dia)
    if (horario) {
      abrirDetalle(horario)
      return
    }
    abrirAsignacion(periodo + '-' + String(dia).padStart(2, '0'), pasante)
  }

  /**
   * Valida la fecha elegida y distingue entre crear una asignación y modificar la que se abrió desde
   * la agenda.
   */
  async function asignarTurno(pasante: PasanteListado, dia: number, valor?: string) {
    if (guardando || !disponibles) return

    setError('')
    setMensaje('')

    const fecha = valor || periodo + '-' + String(dia).padStart(2, '0')
    if (
      valor &&
      horarios.some(
        (h) =>
          h.id_pasante === pasante.id_pasante &&
          h.id_horario !== edicion?.id_horario &&
          obtenerFecha(h.fecha_hora_inicio) === fecha,
      )
    ) {
      setError('Este día ya tiene una jornada. Abre el turno registrado para editarlo.')
      return
    }
    if (!turnoSeleccionado) {
      setError('Selecciona primero un tipo de turno.')
      return
    }

    if (!valor && !edicion && buscarHorario(pasante.id_pasante, dia)) {
      setError('El día ya está ocupado. Abre el turno para editarlo.')
      return
    }

    if (fecha < pasante.fecha_inicio || fecha > pasante.fecha_fin) {
      setError('La fecha está fuera del período académico del pasante.')
      return
    }

    const motivo = motivoBloqueo(pasante, dia, fecha)
    if (motivo) {
      setError(motivo)
      return
    }
    if (Boolean(inicioComida) !== Boolean(finComida) || (inicioComida && inicioComida === finComida)) {
      setError('Alimentación: completa las dos horas y verifica que sean diferentes.')
      return
    }
    if (inicioComida && finComida && elegido?.hora_entrada && elegido.hora_salida) {
      const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
      const desde = minutos(elegido.hora_entrada)
      const duracion = (minutos(elegido.hora_salida) - desde + 1440) % 1440 || 1440
      const desdeComida = (minutos(inicioComida) - desde + 1440) % 1440
      const duracionComida = (minutos(finComida) - minutos(inicioComida) + 1440) % 1440
      if (desdeComida + duracionComida > duracion) {
        setError(
          'El período de alimentación queda fuera del turno. Ajusta las dos horas dentro de la jornada.',
        )
        return
      }
    }
    setGuardando(true)

    try {
      const datos: HorarioCrear = {
        id_pasante: pasante.id_pasante,
        id_tipo_turno: turnoSeleccionado,
        fecha,
        servicio: pasante.servicio,
        grupo: grupo.trim() || null,
        observaciones: observaciones.trim() || null,
        hora_inicio_alimentacion: inicioComida || null,
        hora_fin_alimentacion: finComida || null,
      }
      if (edicion && !confirm('¿Guardar el cambio? Quedará como borrador y tendrás que publicarlo de nuevo.')) return
      if (!edicion && adicionales.length) {
        const fechas = [fecha, ...adicionales.map((d) => fecha.slice(0, 8) + String(d).padStart(2, '0'))]
        if (
          !confirm(
            '¿Guardar ' + fechas.length + ' turnos en ' + MESES[Number(fecha.slice(5, 7)) - 1].toLowerCase() +
              '? Si uno no se puede asignar, no se guardará ninguno.',
          )
        )
          return
        await api(
          '/planificacion/importar',
          {
            method: 'POST',
            body: JSON.stringify({ confirmar: true, turnos: fechas.map((f) => ({ ...datos, fecha: f })) }),
          },
          token,
        )
        cerrarAsignacion()
        mover(fecha)
        setRevision((r) => r + 1)
        setMensaje(fechas.length + ' turnos guardados como borrador. Publícalos para que el pasante los vea.')
        return
      }
      const nuevo = edicion
        ? await api<Horario>(
            '/horarios/' + edicion.id_horario,
            { method: 'PUT', body: JSON.stringify(datos) },
            token,
          )
        : await registrarHorario(token, datos)
      editar(null)

      setHorarios((actuales) => [...actuales.filter((h) => h.id_horario !== edicion?.id_horario), nuevo])
      setPendiente(null)
      abrirModal(false)
      mover(fecha)
      if (!fecha.startsWith(periodo)) {
        setMensaje('Turno guardado como borrador para el ' + fechaComun(fecha) + '.')
        return
      }
      try {
        const confirmados = await listarHorarios(token, anio, mes)
        setHorarios((prev) => [
          ...prev.filter((h) => !obtenerFecha(h.fecha_hora_inicio).startsWith(periodo)),
          ...confirmados,
        ])
        if (!confirmados.some((h) => h.id_horario === nuevo.id_horario)) {
          setError(
            'El servidor aceptó el turno, pero aún no aparece en la consulta. Actualiza antes de repetir.',
          )
          return
        }
      } catch {
        setError(
          'El servidor aceptó el turno, pero no se pudo confirmar la consulta. Actualiza antes de repetir.',
        )
        return
      }

      setMensaje(
        `Turno ${nuevo.tipo_turno.codigo} guardado como borrador para ${pasante.nombres} ${pasante.apellidos}. Abre el turno y pulsa «Publicar este turno» para que lo vea el pasante.`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo asignar el turno.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="horarios-modulo">
      <div className="horarios-panel agenda nocturna">
        <div className="ux-tools">
          <div role="group" aria-label="Período del calendario">
            {['Día', 'Semana', 'Mes'].map((k) => (
              <button
                type="button"
                key={k}
                disabled={bloquear}
                aria-pressed={vista === k}
                onClick={() => modo(k)}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="horarios-acciones">
            <Administrar token={token} actualizar={() => setRevision((r) => r + 1)} />
            <button
              type="button"
              disabled={!disponibles || guardando || !!pendiente}
              onClick={() => setImportando((v) => !v)}
            >
              Importar horarios
            </button>
            {horariosMes.some((h) => h.estado === 'BORRADOR') && (
              <button
                type="button"
                disabled={
                  !disponibles ||
                  guardando ||
                  !!pendiente ||
                  !horariosMes.some((h) => h.estado === 'BORRADOR')
                }
                onClick={() => {
                  const ids = horariosMes.filter((h) => h.estado === 'BORRADOR').map((h) => h.id_horario)
                  if (window.confirm(
                    `¿Publicar los ${ids.length} borradores de ${MESES[mes - 1].toLowerCase()}? Incluye a todos los pasantes, también a los que no ves por los filtros.`,
                  )) void publicar(ids)
                }}
              >
                Publicar mes
              </button>
            )}
            <button
              type="button"
              className="ux-principal"
              disabled={bloquear}
              onClick={() => abrirAsignacion(foco, individual)}
            >
              ＋ Asignar horario
            </button>
          </div>
        </div>
        <div className="horarios-barra" hidden={vista !== 'Mes'}>
          <div className="horarios-navegacion">
            <button
              type="button"
              aria-label="Mes anterior"
              disabled={guardando || cargando || !!pendiente}
              onClick={() => cambiarMes(-1)}
            >
              ‹
            </button>

            <h3>
              {MESES[mes - 1]} {anio}
            </h3>

            <button
              type="button"
              aria-label="Mes siguiente"
              disabled={guardando || cargando || !!pendiente}
              onClick={() => cambiarMes(1)}
            >
              ›
            </button>
              <button type="button" disabled={bloquear} onClick={() => mover(hoy)}>Hoy</button>
          </div>
        </div>

        {detalle && (
          <div className="doc">
            <dialog
              ref={(d) => {
                if (d && !d.open) d.showModal()
              }}
              className="detalle-horario"
              aria-labelledby="titulo-detalle-horario"
              onCancel={(e) => {
                e.preventDefault()
                if (guardando) return
                if (confirmandoRetiro) confirmarRetiro(false)
                else ver(null)
              }}
            >
              <h2 id="titulo-detalle-horario">
                {confirmandoRetiro ? '¿Eliminar este horario?' : detalle.tipo_turno.nombre}
              </h2>
              <div className="resumen-horario">
                <strong>{asignado?.nombres} {asignado?.apellidos}</strong>
                <span>{detalle.tipo_turno.nombre} · {detalle.tipo_turno.horas_programadas} horas · {legible(detalle.estado)}</span>
                <span>
                  {fechaComun(obtenerFecha(detalle.fecha_hora_inicio))}, de {reloj(detalle.fecha_hora_inicio)}
                  {' a '}
                  {reloj(detalle.fecha_hora_fin)}
                  {obtenerFecha(detalle.fecha_hora_fin) !== obtenerFecha(detalle.fecha_hora_inicio) &&
                    ' del ' + fechaComun(obtenerFecha(detalle.fecha_hora_fin))}
                </span>
                <span>{[detalle.servicio, detalle.grupo].filter(Boolean).join(' · ')}</span>
              </div>
              {confirmandoRetiro ? (
                <>
                  <p>
                    {detalle.estado === 'PUBLICADO' && iniciado && 'La jornada ya comenzó. '}
                    Se quitará el turno completo del calendario y de los totales. El historial se conservará.
                  </p>
                  {errorRetiro && <p role="alert" className="horarios-error">{errorRetiro}</p>}
                  <div className="acciones-retiro">
                    <button type="button" disabled={guardando} onClick={() => {
                      confirmarRetiro(false)
                      avisarRetiro('')
                    }}>Volver</button>
                    <button type="button" className="eliminar-horario" disabled={guardando}
                      onClick={() => void eliminarHorario(detalle)}>
                      {guardando ? 'Eliminando…' : 'Sí, eliminar'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {detalle.observaciones && <p>{detalle.observaciones}</p>}
                  {detalle.estado === 'BORRADOR' && (
                    <div className="publicar-turno">
                      <p>El pasante verá este turno cuando lo publiques.</p>
                      <button type="button" disabled={guardando} onClick={() => {
                        const titular = asignado ? asignado.nombres + ' ' + asignado.apellidos : 'el pasante asignado'
                        if (window.confirm(`¿Publicar solo este turno del ${fechaComun(obtenerFecha(detalle.fecha_hora_inicio))} para ${titular}?`)) {
                          void publicar([detalle.id_horario])
                        }
                      }}>Publicar este turno</button>
                    </div>
                  )}
                  {errorRetiro && <p role="alert" className="horarios-error">{errorRetiro}</p>}
                  {fechaCopia && (
                    <div className="copiar-turno">
                      <label>
                        ¿A qué fecha lo copias?
                        <input type="date" value={fechaCopia} disabled={guardando}
                          min={asignado?.fecha_inicio} max={asignado?.fecha_fin}
                          onChange={(e) => { if (e.target.value) elegirCopia(e.target.value) }} />
                      </label>
                      <button type="button" disabled={guardando} onClick={() => void copiarHorario(detalle)}>
                        {guardando ? 'Guardando…' : 'Guardar copia'}
                      </button>
                    </div>
                  )}
                  <Versiones id={detalle.id_horario} token={token} />
                  <div className="doc-form">
                    <button type="button" disabled={guardando} onClick={() => ver(null)}>
                      Cerrar
                    </button>
                    {!fechaCopia && <button type="button" disabled={guardando}
                      onClick={() => {
                        // Se propone el mismo día de la semana siguiente.
                        const inicio = Date.parse(detalle.fecha_hora_inicio) + 7 * 86400000
                        elegirCopia(obtenerFecha(new Date(inicio).toISOString()))
                      }}>
                      Copiar a otra fecha
                    </button>}
                    <button
                      type="button"
                      disabled={guardando || iniciado}
                      title={iniciado ? 'El turno ya comenzó. Solo se pueden editar turnos futuros.' : undefined}
                      onClick={() => {
                        const pasante = activos.find((p) => p.id_pasante === detalle.id_pasante)
                        if (!pasante) return
                        editar(detalle)
                        setTurnoSeleccionado(detalle.id_tipo_turno)
                        setInicioComida(reloj(detalle.inicio_alimentacion) || '')
                        setFinComida(reloj(detalle.fin_alimentacion) || '')
                        setGrupo(detalle.grupo || '')
                        setObservaciones(detalle.observaciones || '')
                        setPendiente({
                          pasante,
                          dia: Number(obtenerFecha(detalle.fecha_hora_inicio).slice(-2)),
                        })
                        ver(null)
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="eliminar-horario"
                      disabled={guardando}
                      onClick={() => confirmarRetiro(true)}
                    >
                      Eliminar horario
                    </button>
                  </div>
                </>
              )}
            </dialog>
          </div>
        )}
        {importando && disponibles && (
          <ImportarHorarios
            key={periodo}
            token={token}
            periodo={periodo}
            pasantes={activos}
            turnos={turnos}
            cerrar={() => setImportando(false)}
            alGuardar={(carga) => {
              setAnio(Number(carga.slice(0, 4)))
              setMes(Number(carga.slice(5)))
              moverDia(carga + '-01')
              modo('Mes')
              setMensaje('Importación completada. Revisa los borradores del mes antes de publicarlos.')
              setImportando(false)
              setRevision((r) => r + 1)
            }}
          />
        )}
        <div className="controlesMes">
          <label>
            Servicio
            <select
              disabled={bloquear}
              value={servicio}
              onChange={(e) => {
                setServicio(e.target.value)
                seleccionarPersona(null)
                setError('')
                setMensaje('')
              }}
            >
              <option value="">Todos los servicios</option>
              {servicios.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Buscar pasante
            <input
              type="search"
              placeholder="Nombre, cédula o universidad"
              value={textoPersona}
              disabled={bloquear}
              onChange={(e) => {
                buscarPersona(e.target.value)
                seleccionarPersona(null)
              }}
            />
          </label>
          {disponibles && lista.length > 0 && (
            <section className="selectorDoc" aria-label="Cambiar de pasante">
              <button
                type="button"
                aria-label="Pasante anterior"
                disabled={bloquear || indice <= 0}
                onClick={() => cambiarPersona(lista[indice - 1].id_pasante)}
              >
                ‹
              </button>
              <label>
                Pasante {individual ? '· ' + (indice + 1) + ' de ' + lista.length : ''}
                <select
                  disabled={bloquear}
                  value={individual?.id_pasante ?? 0}
                  onChange={(e) => cambiarPersona(Number(e.target.value))}
                >
                  <option value={0}>Todos los pasantes ({lista.length})</option>
                  {lista.map((p) => (
                    <option key={p.id_pasante} value={p.id_pasante}>
                      {p.cedula} · {p.apellidos} {p.nombres} · {p.universidad}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-label="Pasante siguiente"
                disabled={bloquear || indice >= lista.length - 1}
                onClick={() => cambiarPersona(lista[indice + 1].id_pasante)}
              >
                ›
              </button>
            </section>
          )}
        </div>
        {individual && disponibles && (
          <div className="datosMes" role="status">
            <b>
              {individual.apellidos} {individual.nombres}
            </b>
            <span>Cédula {individual.cedula}</span>
            <span>
              {[individual.universidad, individual.carrera, individual.servicio]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        )}
        <div className="ux-infoMes">
        <div className="resumenMes">
          {disponibles && (
            <>
              <b>
                {activos.length} {activos.length === 1 ? 'pasante activo' : 'pasantes activos'}
              </b>{' '}
              · {horariosMes.length} turnos · {horasTotales} h programadas en el mes
            </>
          )}
        </div>
        <details className="ux-leyenda">
          <summary>Ver tipos de turno y colores ({turnos.length})</summary>
          <div className="horarios-catalogo">
            {turnos.map((t) => (
              <button
                type="button"
                key={t.id_tipo_turno}
                aria-label={[t.codigo, t.nombre, t.hora_entrada?.slice(0, 5), t.hora_salida?.slice(0, 5)].filter(Boolean).join(' · ')}
                aria-pressed={turnoSeleccionado === t.id_tipo_turno}
                className={
                  turnoSeleccionado === t.id_tipo_turno ? 'horario-turno seleccionado' : 'horario-turno'
                }
                disabled={guardando || !!pendiente || !disponibles}
                onClick={() => setTurnoSeleccionado(t.id_tipo_turno)}
              >
                <span style={{ background: t.color }}>{t.codigo}</span>

                <div>
                  <strong>{t.nombre}</strong>
                  <small>
                    {t.hora_entrada?.slice(0, 5)} a {t.hora_salida?.slice(0, 5)}
                    {t.cruza_medianoche ? ' (día siguiente)' : ''} · {t.horas_programadas} h
                  </small>
                </div>
              </button>
            ))}
          </div>
        </details>
        </div>
        {!pendiente && !asignacion && error && (
          <div role="alert" className="horarios-error">
            {error}
          </div>
        )}

        {mensaje && (
          <div role="status" className="horarios-exito">
            {mensaje}
          </div>
        )}

        {!cargando && !listo && (
          <button type="button" className="horarios-reintentar" onClick={() => setRevision((r) => r + 1)}>
            Reintentar consulta
          </button>
        )}
        {disponibles && !turnos.length && <p role="alert">No hay turnos activos. Revisa el catálogo.</p>}
        {(asignacion || pendiente) && (
          <dialog
            ref={confirmacionRef}
            className="ux-modal"
            aria-labelledby="titulo-asignar"
            onCancel={(e) => {
              e.preventDefault()
              if (!guardando) cerrarAsignacion()
            }}
          >
            <form
              noValidate
              onChange={() => setError('')}
              onSubmit={(e) => {
                e.preventDefault()
                if (!titular) {
                  setError('Selecciona un pasante activo para esta jornada.')
                  return
                }
                if (!fechaModal || fechaModal < '2000-01-01' || fechaModal > '2100-12-31') {
                  setError('Elige una fecha entre 2000 y 2100.')
                  return
                }
                if (!e.currentTarget.reportValidity()) return
                void asignarTurno(titular, Number(fechaModal.slice(-2)), fechaModal)
              }}
            >
              <div className="ux-cabecera">
                <h2 id="titulo-asignar">{edicion ? 'Editar horario' : 'Asignar horario'}</h2>
                <button
                  type="button"
                  aria-label="Cerrar asignación"
                  disabled={guardando}
                  onClick={cerrarAsignacion}
                >
                  ×
                </button>
              </div>
              <label>
                Pasante
                <select
                  required
                  disabled={!!edicion || guardando}
                  value={titular?.id_pasante || ''}
                  onChange={(e) => {
                    seleccionar(Number(e.target.value))
                    setError('')
                  }}
                >
                  <option value="">Selecciona un pasante</option>
                  {(edicion && titular ? [titular] : lista).map((p) => (
                    <option key={p.id_pasante} value={p.id_pasante}>
                      {p.apellidos} {p.nombres} · {p.cedula} · {p.universidad}
                    </option>
                  ))}
                </select>
              </label>
              {titular && (
                <p>
                  {titular.servicio && titular.servicio + ' · '}Internado del {fechaComun(titular.fecha_inicio)} al {fechaComun(titular.fecha_fin)}
                </p>
              )}
              <div className="ux-par">
                <label>
                  Fecha
                  <input
                    type="date"
                    required
                    min={titular?.fecha_inicio || '2000-01-01'}
                    max={titular?.fecha_fin || '2100-12-31'}
                    value={fechaModal}
                    onChange={(e) => {
                      setError('')
                      const nueva = e.target.value
                      // Los días marcados pertenecen al mes visible; al cambiar de mes dejan de tener sentido.
                      agregarDias((dias) => nueva.slice(0, 7) === fechaModal.slice(0, 7)
                        ? dias.filter((n) => n !== Number(nueva.slice(8))) : [])
                      cambiarFecha(nueva)
                      setPendiente(null)
                      seleccionar(titular?.id_pasante || 0)
                    }}
                    disabled={guardando}
                  />
                </label>
                <label>
                  Tipo de turno
                  <select
                    required
                    value={turnoSeleccionado || ''}
                    onChange={(e) => {
                      setTurnoSeleccionado(Number(e.target.value))
                      setError('')
                    }}
                    disabled={guardando}
                  >
                    <option value="">Selecciona un turno</option>
                    {turnos.map((t) => (
                      <option key={t.codigo} value={t.id_tipo_turno}>
                        {t.codigo} · {t.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {!edicion && (
                <details className="dias-extra">
                  <summary>Repetir en otros días del mes{adicionales.length > 0 && ' · ' + adicionales.length + ' marcados'}</summary>
                  <div role="group" aria-label="Días del mes para repetir el turno">
                    {Array.from({ length: fechaModal
                      ? new Date(Number(fechaModal.slice(0, 4)), Number(fechaModal.slice(5, 7)), 0).getDate() : 0 }, (_, i) => {
                      const dia = i + 1
                      const fecha = fechaModal.slice(0, 8) + String(dia).padStart(2, '0')
                      const fuera = !!titular && (fecha < titular.fecha_inicio || fecha > titular.fecha_fin)
                      return (
                        <button type="button" key={dia} aria-pressed={fecha === fechaModal || adicionales.includes(dia)}
                          disabled={guardando || fuera || fecha === fechaModal}
                          onClick={() => {
                            setError('')
                            agregarDias((dias) => dias.includes(dia)
                              ? dias.filter((n) => n !== dia) : [...dias, dia].sort((a, b) => a - b))
                          }}>{dia}</button>
                      )
                    })}
                  </div>
                </details>
              )}
              {elegido && (
                <>
                  {' '}
                  <p>
                    {elegido.nombre} · {elegido.hora_entrada?.slice(0, 5)} a{' '}
                    {elegido.hora_salida?.slice(0, 5)}
                    {elegido.cruza_medianoche ? ' del día siguiente' : ''} · {elegido.horas_programadas} horas
                  </p>
                  <div className="horarios-filtros">
                    <label>
                      Sale a comer (opcional)
                      <input
                        type="time"
                        value={inicioComida}
                        onChange={(e) => setInicioComida(e.target.value)}
                        disabled={guardando}
                      />
                    </label>
                    <label>
                      Regresa de comer (opcional)
                      <input
                        type="time"
                        value={finComida}
                        onChange={(e) => setFinComida(e.target.value)}
                        disabled={guardando}
                      />
                    </label>
                    <label>
                      Grupo (opcional)
                      <input
                        maxLength={30}
                        value={grupo}
                        onChange={(e) => setGrupo(e.target.value)}
                        disabled={guardando}
                      />
                    </label>
                    <label>
                      Observaciones (opcional)
                      <input
                        maxLength={500}
                        value={observaciones}
                        onChange={(e) => setObservaciones(e.target.value)}
                        disabled={guardando}
                      />
                    </label>
                  </div>
                </>
              )}
              {!error &&
                titular &&
                elegido &&
                fechaModal &&
                motivoBloqueo(titular, Number(fechaModal.slice(-2)), fechaModal) && (
                  <p className="ux-aviso" role="status">
                    {motivoBloqueo(titular, Number(fechaModal.slice(-2)), fechaModal)}
                  </p>
                )}
              {error && (
                <div role="alert" className="horarios-error">
                  {error}
                </div>
              )}
              <div className="ux-pie">
                <button type="button" disabled={guardando} onClick={cerrarAsignacion}>
                  {edicion ? 'Descartar cambios' : 'Cancelar'}
                </button>
                <button type="submit" className="ux-principal" disabled={guardando || !elegido}>
                  {guardando ? 'Guardando…' : 'Guardar borrador'}
                </button>
              </div>
            </form>
          </dialog>
        )}
        {cargando ? (
          <p className="horarios-vacio">Cargando los turnos…</p>
        ) : !listo ? null : visibles.length === 0 ? (
          <div className="horarios-vacio">
            <h3>No hay pasantes disponibles</h3>
            <p>Cambia los filtros, o revisa en Pasantes que la ficha esté en estado Activo.</p>
          </div>
        ) : vista !== 'Mes' ? (
          <VistaSemanal
            fecha={foco}
            diario={vista === 'Día'}
            jornadas={horarios}
            lista={visibles}
            mover={mover}
            asignar={(v) => abrirAsignacion(v, individual)}
            abrir={abrirDetalle}
          />
        ) : individual ? (
          <section
            className="mesCompleto"
            aria-label={
              MESES[mes - 1] + ' ' + anio + ' · ' + individual.nombres + ' ' + individual.apellidos
            }
          >
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
              <strong key={d}>{d}</strong>
            ))}
            {Array.from({ length: Math.ceil((offsetMes + dias) / 7) * 7 }, (_, i) => {
              const dia = i - offsetMes + 1
              if (dia < 1 || dia > dias) return <span key={i} aria-hidden="true" />
              const fecha = periodo + '-' + String(dia).padStart(2, '0')
              const h = buscarHorario(individual.id_pasante, dia)
              const t = h?.tipo_turno
              const motivo = h ? '' : motivoBloqueo(individual, dia)
              const horas =
                t?.hora_entrada && t.hora_salida
                  ? t.hora_entrada.slice(0, 5) +
                    ' – ' +
                    t.hora_salida.slice(0, 5) +
                    (t.cruza_medianoche ? ' +1' : '')
                  : ''
              return (
                <button
                  type="button"
                  key={i}
                  disabled={bloquear}
                  aria-current={fecha === hoy ? 'date' : undefined}
                  className={h ? 'conTurno' : motivo ? 'noDisponible' : ''}
                  title={motivo || t?.nombre || 'Asignar turno'}
                  aria-label={[
                    dia,
                    MESES[mes - 1],
                    anio,
                    t?.nombre || motivo || 'Asignar turno',
                    horas,
                    legible(h?.estado),
                  ].join(' ')}
                  onClick={() => solicitarTurno(individual, dia)}
                >
                  <b>{dia}</b>
                  {t ? (
                    <>
                      <strong>{t.codigo}</strong>
                      <span>{horas}</span>
                      <small>{legible(h?.estado)}</small>
                    </>
                  ) : (
                    <em>{motivo ? '—' : '+'}</em>
                  )}
                </button>
              )
            })}
          </section>
        ) : (
          <div className="horarios-tabla-scroll">
            <table className="horarios-tabla">
              <thead>
                <tr>
                  <th className="horarios-columna-fija">Pasante</th>

                  {Array.from({ length: dias }, (_, i) => {
                    const dia = i + 1
                    const fecha = new Date(anio, mes - 1, dia)

                    const semana = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][fecha.getDay()]

                    return (
                      <th key={dia}>
                        <small>{semana}</small>
                        {dia}
                      </th>
                    )
                  })}

                  <th>Total</th>
                </tr>
              </thead>

              <tbody>
                {visibles.map((p) => {
                  const horas = horariosMes
                    .filter((h) => h.id_horario !== edicion?.id_horario && h.id_pasante === p.id_pasante)
                    .reduce((total, h) => total + h.tipo_turno.horas_programadas, 0)

                  return (
                    <tr key={p.id_pasante}>
                      <td className="horarios-columna-fija">
                        <strong>
                          {p.apellidos} {p.nombres}
                        </strong>
                        <small>{p.universidad}</small>
                        <small>
                          Del {fechaComun(p.fecha_inicio)} al {fechaComun(p.fecha_fin)}
                        </small>
                        <small>{p.servicio || p.carrera}</small>
                      </td>

                      {Array.from({ length: dias }, (_, i) => {
                        const dia = i + 1

                        const bloqueo = motivoBloqueo(p, dia)
                        const horario = buscarHorario(p.id_pasante, dia)

                        return (
                          <td key={dia}>
                            <button
                              type="button"
                              className="horarios-celda"
                              disabled={guardando || !!pendiente}
                              data-bloqueada={!!bloqueo && !horario}
                              style={{
                                background: horario ? horario.tipo_turno.color : undefined,
                              }}
                              title={horario ? horario.tipo_turno.nombre : bloqueo || 'Asignar turno'}
                              aria-label={`${p.nombres} ${p.apellidos}, día ${dia}: ${horario?.tipo_turno.nombre || bloqueo || 'Asignar turno'}`}
                              onClick={() => solicitarTurno(p, dia)}
                            >
                              {horario?.tipo_turno.codigo || (bloqueo ? '—' : '+')}
                            </button>
                          </td>
                        )
                      })}

                      <td className="horarios-total">{horas} h</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="horarios-nota">Los turnos nuevos quedan como borrador. El pasante los ve cuando los publicas.</p>
      </div>
    </section>
  )
}
