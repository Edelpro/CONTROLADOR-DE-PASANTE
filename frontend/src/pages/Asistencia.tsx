import RelojJornada from '../components/RelojJornada'
import './Jornadas.css'
import { Agrupar, BalancePeriodo, DetalleReporte, type Dimension } from '../components/ResumenReporte'
import { Actividad } from '../components/InicioDoc'
import CalendarioPersonal from '../components/CalendarioPersonal'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../services/api'
import {
  agruparPor, consultar, descargar, desplazarDia, dia, entradaLocal, fechaEcuador, hora, horas, marcaCorta,
  incidencias, periodo, periodoValido, porHorario, vistas, type RegistroQR,
} from '../services/asistenciaService'
import type { Consulta, Jornada, Panel } from '../types/asistencia'
import type { Role } from '../types/usuario'
import { fechaComun, legible, mayusculaInicial } from '../services/textos'

const acciones = ['ENTRADA', 'COMIDA', 'RETORNO', 'SALIDA']
// Los máximos coinciden con los que acepta el servidor.
const reglasVisibles = [
  { clave: 'anticipacion', texto: 'Llegar antes', ayuda: 'Minutos antes del inicio en que ya se puede registrar la entrada. Con 0, solo desde la hora exacta.', min: 0, max: 180 },
  { clave: 'tolerancia', texto: 'Gracia para la entrada', ayuda: 'Minutos después del inicio que todavía cuentan como puntual.', min: 0, max: 120 },
  { clave: 'limite_entrada', texto: 'Límite para entrar', ayuda: 'Minutos después del inicio en que aún se acepta la entrada.', min: 1, max: 1440 },
  { clave: 'salida_antes', texto: 'Salir antes', ayuda: 'Minutos antes del final en que ya se puede registrar la salida.', min: 0, max: 1440 },
  { clave: 'margen_salida', texto: 'Límite para salir', ayuda: 'Minutos después del final en que aún se acepta la salida.', min: 0, max: 360 },
  { clave: 'margen_comida', texto: 'Comer antes', ayuda: 'Minutos antes de la hora de alimentación en que ya se puede salir a comer.', min: 0, max: 120 },
  { clave: 'tolerancia_retorno', texto: 'Gracia al volver de comer', ayuda: 'Minutos de más permitidos al regresar.', min: 0, max: 120 },
]
const nombresIndicador: Record<string, string> = {
  Programadas: 'Turnos programados',
  Finalizada: 'Turnos terminados',
  Ausente: 'Ausencias',
  Incompleta: 'Turnos incompletos',
  Presente: 'Presentes ahora',
  'En alimentación': 'Comiendo ahora',
  Puntual: 'Entradas puntuales',
  Atrasado: 'Entradas con atraso',
  'Horas registradas': 'Horas cumplidas',
  'Balance cerrado (h)': 'Diferencia de horas',
  'Publicados hoy': 'Turnos de hoy',
}
const estadosRapidos = ['Presente', 'En alimentación', 'Salida pendiente', 'Finalizada', 'Ausente', 'Incompleta']
const estados = [
  'Programada',
  'Sin entrada',
  'Salida pendiente',
  'Presente',
  'En alimentación',
  'Finalizada',
  'Incompleta',
  'Ausente',
  'Puntual',
  'Atrasado',
  'Salida anticipada',
  'Justificada',
]
const fallo = (e: unknown) =>
  e instanceof Error ? e.message : 'No se completó la operación. Actualiza e inténtalo de nuevo.'

function Indicadores({ valores, principales }: { valores: Record<string, number>; principales?: string[] }) {
  const visibles = principales?.filter((k) => k in valores) ?? Object.keys(valores)
  const otros = Object.keys(valores).filter((k) => !visibles.includes(k))
  return (
    <section className="ux-resumen" aria-label="Indicadores">
      <div className="doc-metricas">
        {visibles.map((titulo) => (
          <article key={titulo}>
            <span>{nombresIndicador[titulo] ?? titulo}</span>
            <strong>{valores[titulo].toLocaleString('es-EC')}</strong>
          </article>
        ))}
      </div>
      {otros.length > 0 && (
        <details className="ux-mas">
          <summary>Ver todos los indicadores</summary>
          <Indicadores valores={Object.fromEntries(otros.map((k) => [k, valores[k]]))} />
        </details>
      )}
    </section>
  )
}

/**
 * Docencia revisa la jornada cerrada y elige entre corregir las horas o justificar una incidencia.
 * El motivo acompaña al ajuste en el historial.
 */
function Ajustar({ fila, token, listo }: { fila: Jornada; token: string; listo: () => void }) {
  const [tipo, tipoNuevo] = useState('CORRECCION')
  const [error, avisar] = useState('')
  const [ocupado, esperar] = useState(false)
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (ocupado || !confirm('¿Guardar este ajuste? Quedará registrado con tu nombre.')) return
    esperar(true)
    avisar('')
    try {
      const datos = new FormData(e.currentTarget)
      const pdf = datos.get('pdf') as File
      let evidencia
      if (pdf.size) {
        if (pdf.size > 1400000) throw new Error('Reduce el PDF a 1,4 MB antes de adjuntarlo.')
        evidencia = await new Promise<string>((resolve, reject) => {
          const lector = new FileReader()
          lector.onload = () => resolve(String(lector.result).split(',')[1])
          lector.onerror = () => reject(new Error('No se pudo leer la evidencia. Elige otro PDF.'))
          lector.readAsDataURL(pdf)
        })
      }
      // Una hora omitida conserva el valor anterior. Enviar null indica que Docencia borró esa marca
      // deliberadamente.
      const marcas: Record<string, string | null> = {}
      if (tipo === 'CORRECCION')
        for (const accion of acciones) {
          const valor = String(datos.get(accion) || '')
          if (valor !== entradaLocal(fila.marcas[accion])) marcas[accion] = valor ? valor + '-05:00' : null
        }
      await api(
        '/asistencia/' + fila.id + '/ajustes',
        {
          method: 'POST',
          body: JSON.stringify({
            tipo,
            motivo: datos.get('motivo'),
            evidencia,
            marcas,
            // Al guardar se comprueba que nadie haya ajustado la jornada desde que se abrió el
            // formulario.
            version: fila.version,
          }),
        },
        token,
      )
      listo()
    } catch (e) {
      avisar(fallo(e))
    } finally {
      esperar(false)
    }
  }
  return (
    <form className="doc-form" onSubmit={guardar}>
      <label>
        ¿Qué necesitas hacer?
        <select value={tipo} onChange={(e) => tipoNuevo(e.target.value)}>
          <option value="CORRECCION">Corregir las horas registradas</option>
          <option value="AUSENCIA">Justificar ausencia</option>
          <option value="ATRASO">Justificar atraso</option>
        </select>
      </label>
      {tipo === 'CORRECCION' &&
        acciones.map((k) => (
          <label key={k}>
            {legible(k)}
            <input type="datetime-local" name={k} step="1" defaultValue={entradaLocal(fila.marcas[k])} />
          </label>
        ))}
      <label>
        Motivo (mínimo 5 letras)
        <input name="motivo" required minLength={5} maxLength={500} />
      </label>
      <label>
        Documento de respaldo en PDF, hasta 1,4 MB (opcional)
        <input type="file" name="pdf" accept=".pdf" />
      </label>
      <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar ajuste'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

/**
 * Coordina el panel de inicio, el calendario personal, el reloj diario y los reportes. El modo
 * determina el intervalo inicial y los controles disponibles para cada rol.
 */
export default function Asistencia({
  token,
  rol,
  modo,
  navegar,
}: {
  token: string
  rol: Role
  modo: string
  navegar: (s: string) => void
}) {
  const inicio = modo === 'Inicio'
  const reporte = modo === 'Reportes'
  const reloj = modo === 'Asistencia' || modo === 'Mi asistencia'
  const admin = rol === 'ADMINISTRADOR'
  const guardia = rol === 'GUARDIA'
  const calendario = modo.startsWith('Mi horario')
  const [vista, seleccionarVista] = useState('Asistencia')
  const hoy = dia()
  const [filtros, cambiar] = useState(() => ({
    desde: (inicio && admin) || reloj ? hoy : hoy.slice(0, 8) + '01',
    hasta: calendario
      ? periodo(hoy, 'Mes').hasta
      : inicio && !admin
        ? desplazarDia(hoy, 31)
        : hoy,
    servicio: '',
    grupo: '',
    universidad: '',
    carrera: '',
    pasante: '',
    estado: '',
  }))
  const [grupo, agrupar] = useState<Dimension>(reporte ? 'servicio' : 'universidad')
  const [masFiltros, ampliar] = useState(false)
  const [busqueda, buscar] = useState('')
  // Vista y filtros se aplican juntos para que las descargas correspondan al informe visible.
  const [aplicados, aplicar] = useState({ filtros, vista })
  const [filtrosVisibles, verFiltros] = useState(false)
  const cantidadFiltros = [filtros.pasante, filtros.servicio, filtros.universidad, filtros.carrera, filtros.grupo, filtros.estado].filter(Boolean).length
  function moverDia(dias: number) {
    const fecha = desplazarDia(filtros.desde || hoy, dias)
    cambiar({ ...filtros, desde: fecha, hasta: fecha })
    paginar(0)
  }
  const [revision, revisar] = useState(0)
  const [pagina, paginar] = useState(0)
  const [personas, listar] = useState<
    {
      id_pasante: number
      cedula: string
      nombres: string
      apellidos: string
      universidad: string
      carrera: string
      servicio: string
    }[]
  >([])
  const [consulta, mostrar] = useState<Consulta>()
  const [panel, ver] = useState<Panel>()
  const [error, avisar] = useState('')
  const [mensaje, informar] = useState('')
  const [ocupado, esperar] = useState(false)
  const [pendiente, cargar] = useState(true)
  const [errorDirectorio, avisarDirectorio] = useState('')
  // Compartimos el directorio entre filtros mientras el módulo está abierto.
  useEffect(() => {
    if (!admin || inicio) return
    const controlador = new AbortController()
    api<typeof personas>('/pasantes', { signal: controlador.signal }, token)
      .then((lista) => {
        if (!controlador.signal.aborted) listar(lista)
      })
      .catch((e) => {
        if (!controlador.signal.aborted) avisarDirectorio(fallo(e))
      })
    return () => controlador.abort()
  }, [admin, inicio, token])

  const actuales = reporte ? aplicados.filtros : filtros
  const parametros = new URLSearchParams({
    ...actuales,
    pasante: actuales.pasante || '0',
    calendario: String(calendario),
  }).toString()
  useEffect(() => {
    let vigente = true
    let consultando = false
    async function leer(silencioso = false) {
      if (!vigente || consultando) return
      if (!periodoValido(actuales.desde, actuales.hasta)) {
        mostrar(undefined)
        cargar(false)
        return
      }
      consultando = true
      // La actualización automática mantiene visible el reloj mientras llegan las marcas nuevas.
      if (!silencioso) cargar(true)
      avisar('')
      try {
        const [datos, indicadores] = await Promise.all([
          guardia ? undefined : consultar(token, parametros),
          inicio && (admin || guardia) ? api<Panel>('/panel', {}, token) : undefined,
        ])
        if (vigente) {
          mostrar(datos)
          ver(indicadores)
        }
      } catch (e) {
        if (vigente) {
          if (!silencioso) mostrar(undefined)
          avisar(fallo(e))
        }
      } finally {
        consultando = false
        if (vigente) cargar(false)
      }
    }
    void leer()
    // El calendario también recibe las publicaciones de Docencia al volver a la pestaña.
    // Las consultas históricas solo se actualizan a petición del usuario.
    const enVivo = inicio || calendario || (reloj && actuales.hasta === hoy)
    const refrescar = () => {
      if (!document.hidden) void leer(true)
    }
    const timer = enVivo ? setInterval(refrescar, 60000) : undefined
    if (enVivo) document.addEventListener('visibilitychange', refrescar)
    return () => {
      vigente = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refrescar)
    }
  }, [admin, guardia, inicio, parametros, revision, token, actuales.desde, actuales.hasta, reloj, calendario, hoy])
  function filtro(k: keyof typeof filtros, v: string) {
    if (k === 'estado') seleccionarVista('Asistencia')
    cambiar({ ...filtros, [k]: v })
    paginar(0)
  }
  /**
   * Con un identificador se solicita la evidencia del ajuste. Para un informe se reutilizan los
   * filtros con los que se generó la vista.
   */
  async function descargarArchivo(ext: string, id?: number) {
    esperar(true)
    try {
      await descargar(
        token,
        id
          ? '/asistencia/evidencia/' + id
          : '/reportes/' +
              ext +
              '?' +
              parametros +
              '&titulo=' +
              encodeURIComponent(
                aplicados.vista + ' · ' + grupo + ' · ' + Object.values(actuales).filter(Boolean).join(' · '),
              ),
        id ? 'Evidencia-' + id + '.pdf' : 'Docencia-' + actuales.desde + '.' + ext,
      )
    } catch (e) {
      avisar(fallo(e))
    } finally {
      esperar(false)
    }
  }
  function actualizar(texto: string) {
    informar(texto)
    revisar((r) => r + 1)
  }
  async function configurar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!confirm('¿Guardar estas reglas? Se aplicarán a todos los turnos.')) return
    esperar(true)
    try {
      await api(
        '/asistencia/reglas',
        { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) },
        token,
      )
      actualizar('Reglas guardadas.')
    } catch (e) {
      avisar(fallo(e))
    } finally {
      esperar(false)
    }
  }
  const filas = consulta?.filas || []
  const valido = periodoValido(filtros.desde, filtros.hasta)
  // Cambiar de informe puede dejar intactos todos los filtros. También se compara la vista para
  // impedir una descarga del informe anterior.
  const desactualizado = reporte && (
    vista !== aplicados.vista ||
    (Object.keys(filtros) as (keyof typeof filtros)[]).some((campo) => aplicados.filtros[campo] !== filtros[campo])
  )
  const bloquearExportacion = ocupado || pendiente || !!error || !valido || desactualizado || !filas.length
  const [semana, datosSemana] = useState<Jornada[]>([])
  useEffect(() => {
    let vigente = true
    if (inicio && admin) {
      const desde = desplazarDia(hoy, -6)
      consultar(token, new URLSearchParams({ desde, hasta: hoy }).toString())
        .then((r) => {
          if (vigente) datosSemana(r.filas)
        })
        .catch((e) => {
          if (vigente) avisar(fallo(e))
        })
    }
    return () => {
      vigente = false
    }
  }, [inicio, admin, token, hoy, revision])
  const siguientes = filas.filter(
    (f) => !f.marcas.SALIDA && Date.parse(f.fin) > Date.parse(consulta?.generado || hoy),
  )
  const resumen = consulta?.resumen || {}
  const principales = reporte
    ? ['Programadas', 'Con entrada', 'Horas registradas', 'Ausente']
    : rol === 'PASANTE' ? ['Programadas', 'Finalizada', 'Horas registradas', 'Ausente']
    : ['Programadas', 'Presente', 'Salida pendiente', 'Finalizada']
  const novedades = inicio && admin
    ? filas.filter((f) => f.anticipada || f.atraso || ['Incompleta', 'Ausente'].includes(f.estado))
    : []
  const opciones = {
    universidad: 'Universidad',
    carrera: 'Carrera',
    servicio: 'Servicio',
    nombre: 'Pasante',
  }
  /**
   * Expone movimientos y ajustes de una jornada. El administrador puede corregirla cuando ha vencido
   * el margen de salida.
   */
  function historialDe(f: Jornada, generado: string) {
    return (
      <>
        {f.movimientos.map((m) => (
          <p key={m.accion}>
            {[legible(m.accion), hora(m.instante), m.responsable, m.novedad].filter(Boolean).join(' · ')}
          </p>
        ))}
        {f.historial.map((a) => (
          <div key={a.id}>
            <b>{legible(a.tipo)}</b> · {a.autor} · {hora(a.fecha)}
            <p>{a.motivo}</p>
            {a.tipo === 'CORRECCION' &&
              acciones.map((k) => (
                <p key={k}>
                  {legible(k)}: antes {hora(a.original[k])}, ahora {hora(a.corregido[k])}
                </p>
              ))}
            {admin && a.evidencia && (
              <button onClick={() => descargarArchivo('pdf', a.id)}>
                Descargar evidencia
              </button>
            )}
          </div>
        ))}
        {!f.movimientos.length && !f.historial.length && (
          <p>Sin movimientos registrados.</p>
        )}
        {admin && Date.parse(f.cierre) <= Date.parse(generado) && (
          <Ajustar
            fila={f}
            token={token}
            listo={() => actualizar('Ajuste registrado con historial.')}
          />
        )}
      </>
    )
  }
  return (
    <div
      className={'doc ux-consulta ' + (reloj ? 'con-reloj ' : '') + (calendario ? 'mi-agenda ' : '') + (inicio ? 'ux-inicio' : reporte ? 'ux-reportes' : 'ux-asistencia')}
    >
      {reloj ? (
        <div className="reloj-herramientas">
          <div className="reloj-fecha">
            <button aria-label="Día anterior" disabled={!valido} onClick={() => moverDia(-1)}>‹</button>
            <button aria-expanded={filtrosVisibles} className="reloj-elegir-dia" onClick={() => verFiltros(!filtrosVisibles)}>
              {valido ? filtros.desde === filtros.hasta
                ? mayusculaInicial(fechaEcuador(filtros.desde).toLocaleDateString('es-EC', { weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'America/Guayaquil' }))
                : filtros.desde.split('-').reverse().join('/') + ' – ' + filtros.hasta.split('-').reverse().join('/')
                : 'Revisa las fechas'}
            </button>
            <button aria-label="Día siguiente" disabled={!valido} onClick={() => moverDia(1)}>›</button>
            <button onClick={() => {
              cambiar({ ...filtros, desde: hoy, hasta: hoy, estado: '' })
              paginar(0)
            }}>Hoy</button>
          </div>
          <div className="reloj-acciones">
            <button aria-expanded={filtrosVisibles} onClick={() => verFiltros(!filtrosVisibles)}>
              {filtrosVisibles ? 'Cerrar filtros' : 'Filtros'}{cantidadFiltros > 0 && ' · ' + cantidadFiltros}
            </button>
            <button disabled={pendiente} onClick={() => revisar(n=>n+1)}>Actualizar</button>
          </div>
        </div>
      ) : (
      <header className="ux-consulta-cabecera">
        <div>
          <h2>{inicio ? (admin || guardia ? 'Resumen de hoy' : 'Mi próximo turno') : calendario ? 'Mis turnos' : reporte ? '¿Qué quieres consultar?' : 'Control de asistencia'}</h2>
        </div>
        <button disabled={pendiente || desactualizado} onClick={() => revisar((r) => r + 1)}>
          Actualizar
        </button>
        {inicio && (admin || guardia) && (
          <button
            onClick={() =>
              navegar(guardia ? 'Escáner de códigos QR' : 'Asistencia')
            }
          >
            {guardia ? 'Abrir escáner' : 'Revisar asistencia'}
          </button>
        )}
      </header>
      )}
      {reloj && admin && (
        <div className="reloj-atajos" role="group" aria-label="Consulta rápida">
          <label className="reloj-estado-movil">
            Estado
            <select aria-label="Estado de la jornada" value={filtros.estado}
              onChange={(e) => filtro('estado', e.target.value)}>
              <option value="">Todos</option>
              {estados.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <button aria-pressed={!filtros.estado} onClick={() => filtro('estado', '')}>Todos</button>
          {estadosRapidos.map((estado) => (
            <button key={estado} aria-pressed={filtros.estado === estado}
              onClick={() => filtro('estado', filtros.estado === estado ? '' : estado)}>
              {estado}
            </button>
          ))}
        </div>
      )}
      {reloj && cantidadFiltros > 0 && (
        <button className="reloj-limpiar" onClick={() => {
          buscar('')
          cambiar({ ...filtros, estado:'', grupo:'', carrera:'', universidad:'', servicio:'', pasante:'' })
          paginar(0)
        }}>Quitar filtros</button>
      )}
      {!guardia && !inicio && (!reloj || filtrosVisibles || !valido) && (
        <div className="doc-form ux-filtros">
          <div className="ux-periodos">
          {calendario && (
            <label>
              Mes del horario
              <input
                type="month"
                value={filtros.desde.slice(0, 7)}
                onChange={(e) => {
                  if (!e.target.value) return
                  cambiar({ ...filtros, ...periodo(e.target.value + '-01', 'Mes') })
                  paginar(0)
                }}
              />
            </label>
          )}
          {reporte && (
            <label>
              Reporte
              <select
                value={vista}
                onChange={(e) => {
                  seleccionarVista(e.target.value)
                  cambiar({ ...filtros, estado: incidencias[e.target.value] || '' })
                  paginar(0)
                }}
              >
                {vistas.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Fecha de inicio
            <input type="date" value={filtros.desde} onChange={(e) => filtro('desde', e.target.value)} />
          </label>
          <label>
            Fecha de fin
            <input type="date" value={filtros.hasta} onChange={(e) => filtro('hasta', e.target.value)} />
          </label>
          <div className="ux-atajos-fecha">
          {(['Día', 'Semana', 'Mes'] as const).map((v) => (
            <button
              key={v}
              onClick={() => {
                cambiar({ ...filtros, ...periodo(filtros.desde || hoy, v) })
                paginar(0)
              }}
            >
              {v}
            </button>
          ))}
          </div>
          {admin && (
            <button type="button" aria-expanded={masFiltros} aria-controls="filtros-academicos"
              onClick={() => ampliar(!masFiltros)}>
              {masFiltros ? 'Menos filtros' : 'Más filtros'}
              {[filtros.servicio, filtros.universidad, filtros.carrera, filtros.grupo, filtros.pasante].filter(Boolean).length > 0 && ' •'}
            </button>
          )}
          </div>
          {admin && (
            <div className="ux-seleccion">
              <label>
                <span>Buscar pasante</span>
                <input type="search" aria-label="Buscar pasante" placeholder="Nombre o cédula"
                  value={busqueda}
                  onChange={(e) => { buscar(e.target.value); filtro('pasante', '') }} />
              </label>
              <label>
                Pasante
                <select aria-label="Pasante de la consulta" value={filtros.pasante}
                  onChange={(e) => filtro('pasante', e.target.value)}>
                  <option value="">Todos</option>
                  {personas.filter((p) =>
                    (p.apellidos + ' ' + p.nombres + ' ' + p.apellidos + ' ' + p.cedula)
                      .toLowerCase().includes(busqueda.trim().toLowerCase()),
                  ).map((p) => (
                    <option key={p.id_pasante} value={p.id_pasante}>{p.apellidos} {p.nombres}</option>
                  ))}
                </select>
              </label>
              <label>
                Estado o novedad
                <select value={filtros.estado} onChange={(e) => filtro('estado', e.target.value)}>
                  <option value="">Todos</option>
                  {estados.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            </div>
          )}
          {admin && (
            <div id="filtros-academicos" className="ux-academicos" hidden={!masFiltros}>
              {(['servicio' , 'universidad', 'carrera'] as const).map((k) => (
                <label key={k}>
                  {opciones[k]}
                  <select value={filtros[k]} onChange={(e) => filtro(k, e.target.value)}>
                    <option value="">Todos</option>
                    {[
                      ...new Set(
                        [...personas.map((p) => p[k]), ...filas.map((f) => f[k]), filtros[k]].filter(
                          Boolean,
                        ),
                      ),
                    ]
                      .sort()
                      .map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                  </select>
                </label>
              ))}
              <label>
                Grupo
                <input
                  value={filtros.grupo}
                  list="lista-grupos"
                  onChange={(e) => filtro('grupo', e.target.value)}
                />
                <datalist id="lista-grupos">
                  {[...new Set(filas.map((f) => f.grupo).filter(Boolean))].map((v) => (
                    <option key={v} value={v || ''} />
                  ))}
                </datalist>
              </label>
            </div>
          )}
        </div>
      )}
      {reporte && (
        <div className="ux-tools ux-accionesReporte">
          <button
            className="ux-principal"
            disabled={pendiente || !valido}
            onClick={() => {
              aplicar({ filtros, vista })
              revisar((r) => r + 1)
              paginar(0)
            }}
          >
            Generar reporte
          </button>
          <button
            onClick={() => {
              seleccionarVista('Asistencia')
              buscar('')
              cambiar({
                ...filtros,
                servicio: '',
                universidad: '',
                carrera: '',
                pasante: '',
                grupo: '',
                estado: '',
              })
              paginar(0)
            }}
          >
            Limpiar filtros
          </button>
          <button
            onClick={() => {
              seleccionarVista('Asistencia')
              buscar('')
              const reinicio = {
                ...filtros,
                desde: hoy.slice(0, 8) + '01',
                hasta: hoy,
                servicio: '',
                universidad: '',
                carrera: '',
                pasante: '',
                grupo: '',
                estado: '',
              }
              cambiar(reinicio)
              aplicar({ filtros: reinicio, vista: 'Asistencia' })
              paginar(0)
            }}
          >
            Restablecer
          </button>
        </div>
      )}
      {!valido && (
        <p role="alert">
          Revisa las fechas: la de inicio debe ir antes que la de fin y el período no puede pasar de un año.
        </p>
      )}
      {desactualizado && valido && (
        <p role="status">
          Pulsa Generar reporte para ver los resultados con estos cambios.
        </p>
      )}
      {errorDirectorio && <p role="alert">No se pudo cargar el listado de pasantes. {errorDirectorio}</p>}
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {pendiente ? (
        <p role="status">Cargando los turnos…</p>
      ) : (
        <>
          {panel && <Indicadores valores={panel.indicadores} />}
          {panel?.proximos && panel.proximos.length > 0 && (
            <details className="ux-vencimientos">
              <summary>Períodos que terminan en los próximos 30 días <strong>{panel.proximos.length}</strong></summary>
              <ul>
                {panel.proximos.map((p, i) => (
                  <li key={i}>
                    <span>{p.nombre}</span>
                    <time dateTime={p.fecha_fin}>{p.fecha_fin.split('-').reverse().join('/')}</time>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {guardia && <Movimientos token={token} panel={panel} />}
          {!desactualizado && !error && consulta && (
            <>
              {calendario && (
                <>
                  {!filas.length && <p role="status">Sin turnos publicados en estas fechas. Si ya te asignaron uno, pide a Docencia que revise si sigue en borrador.</p>}
                  <CalendarioPersonal filas={filas} desde={consulta.desde} hasta={consulta.hasta} />
                </>
              )}
              {inicio && !admin && <ProximoTurno turno={siguientes[0]} ahora={consulta.generado} navegar={navegar} />}
              {!reloj && !calendario && <p className="ux-fechas">
                {consulta.desde === consulta.hasta ? fechaComun(consulta.desde)
                  : 'Del ' + fechaComun(consulta.desde) + ' al ' + fechaComun(consulta.hasta)}
                {' · '}Actualizado {hora(consulta.generado)}
              </p>}
              {reporte && <DetalleReporte vista={aplicados.vista} filas={filas} />}
              {inicio && admin && (
                <div className="ux-hoy">
                  <Actividad filas={semana} hoy={hoy} />
                  <section className="ux-novedades">
                    <h3>Novedades de hoy</h3>
                    {novedades.slice(0, 4).map((f) => (
                      <article key={f.id}>
                        <strong>{f.nombre}</strong>
                        <small>{[hora(f.inicio), f.estado, f.puntualidad].filter(Boolean).join(' · ')}
                          {f.anticipada ? ' · Salida anticipada' : ''}
                        </small>
                      </article>
                    ))}
                    {!novedades.length && <p>Sin novedades de asistencia hoy.</p>}
                    <button onClick={() => navegar('Reportes')}>Consultar reportes ›</button>
                  </section>
                </div>
              )}
              {!reloj && !calendario && !(inicio && admin) && (
                <Indicadores valores={resumen} principales={principales} />
              )}
              {admin && (reporte || inicio) && (
                <>
                  <div className="doc-form ux-exportar">
                    <label>
                      Agrupar por
                      <select value={grupo} onChange={(e) => agrupar(e.target.value as typeof grupo)}>
                        {Object.entries(opciones).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!inicio && (
                      <>
                        {['xlsx', 'pdf', 'csv'].map((ext) => (
                          <button key={ext} disabled={bloquearExportacion} onClick={() => descargarArchivo(ext)}>
                            {ext === 'xlsx' ? 'Excel' : ext.toUpperCase()}
                          </button>
                        ))}
                        <button disabled={bloquearExportacion} onClick={() => window.print()}>Imprimir</button>
                      </>
                    )}
                  </div>
                  {reporte ? (
                    filas.length > 0 && <BalancePeriodo filas={filas} campo={grupo} titulo={opciones[grupo]} />
                  ) : (
                  <details className="ux-distribucion" open={inicio}>
                    <summary>Distribución por {opciones[grupo].toLowerCase()}</summary>
                  {inicio && panel?.activos && grupo !== 'nombre' ? (
                    <div className="doc-grupos">
                      {Object.entries(agruparPor(panel.activos, (p) => p[grupo] || 'Sin asignar')).map(
                        ([k, v]) => (
                          <div key={k}>
                            {k} · {v?.length}
                            <meter max={panel.activos?.length || 1} value={v?.length || 0} />
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <Agrupar datos={filas} campo={grupo} />
                  )}
                  </details>
                  )}
                </>
              )}
              {inicio && admin && (
                <details className="ux-mas">
                  <summary>Indicadores de asistencia del día</summary>
                  <Indicadores valores={resumen} />
                </details>
              )}
              {reloj ? (
                <>
                  <RelojJornada
                    key={parametros}
                    filas={filas}
                    generado={consulta.generado}
                    credencial={admin ? undefined : () => navegar('Credencial QR personal')}
                    detalle={(f) => historialDe(f, consulta.generado)}
                  />
                  <details className="reloj-indicadores">
                    <summary>Indicadores de asistencia <time dateTime={consulta.generado}>{marcaCorta(consulta.generado)}</time></summary>
                    <Indicadores valores={resumen} principales={principales} />
                  </details>
                </>
              ) : (
              <>
              <details className={'detalle-periodo' + (filas.length > 0 ? ' plegable' : '')} open={!calendario && filas.length === 0}>
              <summary>{calendario ? 'Ver detalle de turnos' : inicio && admin ? 'Ver los turnos de hoy' : inicio ? 'Ver todos mis turnos' : 'Ver turno por turno'} ({filas.length})</summary>
              <h3 className="ux-resultados">{reporte ? 'Detalle del reporte' : 'Detalle de jornadas'} <span>{filas.length} resultados</span></h3>
              {!filas.length ? (
                <p>No hay turnos publicados con estos datos. Cambia las fechas o quita los filtros.</p>
              ) : (
                <>
                  <div className="doc-tabla ux-registros fichas-personal">
                    <table>
                      <thead>
                        <tr>
                          <th>Pasante y turno</th>
                          <th>Estado</th>
                          <th>Entrada real</th>
                          <th>Salida real</th>
                          <th>Alimentación</th>
                          <th>Horas programadas / cumplidas</th>
                          <th>Detalle</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filas.map((f, i) => (
                          <tr key={f.id} hidden={Math.floor(i / 15) !== pagina}>
                            <td data-titulo="Pasante y turno">
                              <div className="ux-identidad">
                                <span aria-hidden="true">
                                  {f.nombre
                                    .split(' ')
                                    .map((n) => n[0])
                                    .slice(0, 2)
                                    .join('')}
                                </span>
                                <strong>{f.nombre}</strong>
                              </div>
                              <small>
                                {[f.servicio, f.grupo, f.codigo].filter(Boolean).join(' · ')}
                              </small>
                              {hora(f.inicio)} → {hora(f.fin)}
                              <small className="marcas-movil">
                                Entrada · {hora(f.marcas.ENTRADA)}<br />
                                Salida · {f.marcas.SALIDA ? hora(f.marcas.SALIDA) : f.marcas.ENTRADA ? 'Sin registrar' : '—'}
                              </small>
                            </td>
                            <td data-titulo="Estado">
                              <b className="ux-etiqueta" data-estado={f.estado}>
                                {f.estado}
                              </b>
                              <small>
                                {f.puntualidad}
                                {f.atraso ? ' · ' + f.atraso + ' min' : ''}
                              </small>
                              {!!f.anticipada && <small>Salida anticipada · {f.anticipada} min</small>}
                              {!!f.version && (
                                <small>{f.justificada ? 'Justificada' : 'Con ajustes'}</small>
                              )}
                            </td>
                            <td data-titulo="Entrada real">
                              {hora(f.marcas.ENTRADA)}
                            </td>
                            <td data-titulo="Salida real">
                              {f.marcas.SALIDA ? <strong>{hora(f.marcas.SALIDA)}</strong>
                                : f.marcas.ENTRADA ? <span className="sin-marca">Sin registrar</span> : '—'}
                              <small>Prevista · {hora(f.fin)}</small>
                            </td>
                            <td data-titulo="Alimentación">
                              {f.alimentacion == null ? '—' : f.alimentacion + ' min'}
                              {f.comida && f.retorno && <small>
                                Prevista {marcaCorta(f.comida)} a {marcaCorta(f.retorno)}
                              </small>}
                            </td>
                            <td data-titulo="Horas programadas / cumplidas">
                              <strong>{horas(f.programadas)}</strong> / {horas(f.efectivas)}
                              {f.efectivas != null && f.programadas > 0 && (
                                <progress
                                  aria-label="Horas registradas frente a las previstas"
                                  value={Math.min(f.efectivas, f.programadas)}
                                  max={f.programadas}
                                />
                              )}
                              {f.diferencia != null && <small>Diferencia {horas(f.diferencia)}</small>}
                            </td>
                            <td data-titulo="Detalle">
                              <details>
                                <summary>Historial<span className="solo-lector"> de {f.nombre}, {hora(f.inicio)}</span></summary>
                                {historialDe(f, consulta.generado)}
                              </details>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="doc-form ux-paginas">
                    <button disabled={!pagina} onClick={() => paginar(pagina - 1)}>
                      Anterior
                    </button>
                    {pagina + 1} de {Math.ceil(filas.length / 15)}
                    <button
                      disabled={(pagina + 1) * 15 >= filas.length}
                      onClick={() => paginar(pagina + 1)}
                    >
                      Siguiente
                    </button>
                  </div>
                </>
              )}
              </details>
              </>
              )}
              {admin && modo === 'Asistencia' && (
                <details>
                  <summary>Reglas de asistencia</summary>
                  <p>
                    Todos los valores están en minutos y se aplican a todos los turnos. Cámbialos solo con la
                    aprobación de Docencia.
                  </p>
                  <form className="doc-form reglas-asistencia" onSubmit={configurar}>
                    <input type="hidden" name="vigencia" value={consulta.reglas.vigencia} />
                    {reglasVisibles.map((regla) => (
                      <label key={regla.clave}>
                        {regla.texto}
                        <input name={regla.clave} type="number" min={regla.min} max={regla.max}
                          defaultValue={consulta.reglas[regla.clave]} required
                          aria-describedby={'ayuda-' + regla.clave} />
                        <small id={'ayuda-' + regla.clave}>{regla.ayuda}</small>
                      </label>
                    ))}
                    <button disabled={ocupado}>Guardar reglas</button>
                  </form>
                </details>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Responde lo primero que busca el pasante: cuándo entra, dónde y qué debe mostrar. */
function ProximoTurno({ turno, ahora, navegar }: { turno?: Jornada; ahora: string; navegar: (s: string) => void }) {
  if (!turno) return (
    <section className="proximo-turno sin-turno">
      <strong>No tienes turnos próximos publicados.</strong>
      <p>Cuando Docencia publique tu horario, aparecerá aquí.</p>
    </section>
  )
  const enCurso = Date.parse(turno.inicio) <= Date.parse(ahora)
  const fecha = fechaEcuador(dia(turno.inicio))
  const estado = !enCurso ? 'Próximo turno'
    : turno.marcas.ENTRADA ? 'Turno en curso. Recuerda registrar tu salida.'
      : 'Tu turno ya empezó y falta registrar tu entrada.'
  return (
    <section className="proximo-turno">
      <time dateTime={turno.inicio} aria-hidden="true">
        <span>{fecha.toLocaleDateString('es-EC', { month: 'short', timeZone: 'America/Guayaquil' })}</span>
        <b>{Number(dia(turno.inicio).slice(8))}</b>
      </time>
      <div>
        <small>{estado}</small>
        <strong>{mayusculaInicial(fecha.toLocaleDateString('es-EC', {
          weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Guayaquil',
        }))}</strong>
        <p>De {marcaCorta(turno.inicio).slice(-5)} a {marcaCorta(turno.fin).slice(-5)}
          {dia(turno.inicio) !== dia(turno.fin) && ' del día siguiente'}
          {turno.servicio && ' · ' + turno.servicio}</p>
      </div>
      <button onClick={() => navegar('Credencial QR personal')}>Mostrar mi credencial</button>
    </section>
  )
}

/**
 * En el inicio del guardia muestra hasta ocho jornadas recientes, cada una con su entrada, salida
 * real y fin previsto.
 */
function Movimientos({ token, panel }: { token: string; panel?: Panel }) {
  const [entradas, ver] = useState<RegistroQR[]>()
  const [error, aviso] = useState('')
  useEffect(() => {
    // Al salir del módulo, una respuesta tardía del historial ya no debe modificar esta pantalla.
    if (!panel) return
    const controlador = new AbortController()
    api<RegistroQR[]>('/control-qr/historial', { signal: controlador.signal }, token)
      .then((marcas) => {
        if (!controlador.signal.aborted) {
          aviso('')
          ver(porHorario(marcas).slice(0, 8).map(([ultima]) => ultima))
        }
      })
      .catch((e) => {
        if (!controlador.signal.aborted) aviso(fallo(e))
      })
    return () => controlador.abort()
  }, [token, panel])
  return (
    <section className="registros-guardia">
      <h3>Últimos registros</h3>
      {error && <p role="alert">{error}</p>}
      {!entradas && !error && <p role="status">Consultando movimientos…</p>}
      {entradas?.map((r) => (
        <p className="resumen-guardia" key={r.id}>
          <strong>{r.nombre}</strong>
          <span>Entrada · {r.entrada_real ? marcaCorta(r.entrada_real) : 'Sin entrada'}</span>
          <span>Salida · {r.salida_real ? marcaCorta(r.salida_real) : 'Sin registrar'}</span>
          <small>Salida programada · {marcaCorta(r.fin_previsto)}</small>
        </p>
      ))}
      {entradas?.length === 0 && !error && <p>Sin registros recientes.</p>}
    </section>
  )
}
