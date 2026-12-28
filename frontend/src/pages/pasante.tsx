import CredencialQR from '../components/CredencialQR'
import Administrar from '../components/Administrar'
import FotoUsuario from '../components/FotoUsuario'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

import {
  registrarPasante,
  consultarDirectorioPasantes
} from '../services/pasanteService'

import type { UsuarioListado } from '../services/usuarioService'
import type {
  PasanteListado,
  EstadoAcademico
} from '../types/pasante'

import { ApiError } from '../services/api'
import { validarFormulario, limpiarMarca, marcarCampo } from '../services/validacionFormulario'
import { legible } from '../services/textos'
import './pasante.css'

const universidadesIniciales = [
  'Universidad Estatal Península de Santa Elena',
  'Universidad Católica de Santiago de Guayaquil',
  'Universidad de Guayaquil',
  'Universidad Estatal de Milagro'
]
const normalizarInstitucion = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()

export default function Pasante({ token }: { token: string }) {

  const [pasantes, setPasantes] = useState<PasanteListado[]>([])
  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([])
  const [seleccionado, setSeleccionado] = useState('')
  const [universidad, setUniversidad] = useState('')
  const [buscarUniversidad, setBuscarUniversidad] = useState('')
  const universidades = [...new Map([...universidadesIniciales, ...pasantes.map(p => p.universidad)].map(u => [normalizarInstitucion(u), u])).values()].sort((a,b) => a.localeCompare(b, 'es'))
  const opcionesUniversidad = universidades.filter(u => u === universidad || normalizarInstitucion(u).includes(normalizarInstitucion(buscarUniversidad)))
  const [pagina,paginar]=useState(0)
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState('TODOS')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [errorConsulta, setErrorConsulta] = useState('')
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [revision, setRevision] = useState(0)
  const [abierta, abrir] = useState(false)

  useEffect(() => {
    let vigente = true

    consultarDirectorioPasantes(token)
      .then(({ pasantes: fichas, disponibles }) => {
        if (!vigente) return

        setErrorConsulta('')
        setPasantes(fichas)
        setUsuarios(disponibles)
      })
      .catch((e) => {
        if (vigente) setErrorConsulta(e instanceof Error ? e.message : 'No se pudo consultar el directorio')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })

    return () => {
      vigente = false
    }
  }, [token, revision])

  const usuario = usuarios.find(
    u => u.id_usuario === Number(seleccionado)
  )

  const filtrados = pasantes.filter(p => {

    const normalizar = (v: string) => v.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
    const texto = normalizar([p.nombres, p.apellidos, p.cedula, p.universidad, p.carrera, p.servicio ?? ''].join(' '))
    return texto.includes(normalizar(buscar)) &&
      (filtro === 'TODOS' || p.estado_academico === filtro)
  })

  /**
   * Asocia la ficha académica a una cuenta disponible y vuelve a consultar el directorio para
   * retirar del selector a quien ya tiene ficha.
   */
  async function guardar(e: FormEvent<HTMLFormElement>) {

    e.preventDefault()

    const formulario = e.currentTarget
    const validacion = validarFormulario(formulario)
    if (validacion) { setMensaje(''); setError(validacion); return }
    const datos = new FormData(formulario)

    if (!usuario || Number(seleccionado) !== usuario.id_usuario) { setError('Selecciona un pasante disponible.'); return }

    const institucion = (universidad === '__nueva__' ? String(datos.get('universidad_nueva') || '') : universidad).trim()
    if (institucion.length < 2 || institucion.length > 150) { setError('Universidad: selecciona una institución o escribe un nombre de 2 a 150 caracteres.'); marcarCampo(formulario, universidad === '__nueva__' ? 'universidad_nueva' : 'universidad'); return }
    const universidadFinal = universidades.find(u => normalizarInstitucion(u) === normalizarInstitucion(institucion)) || institucion
    setGuardando(true)
    setError('')
    setMensaje('')

    try {

      if(!confirm('¿Guardar esta ficha académica?'))return
      await registrarPasante(token, {
        id_usuario: Number(seleccionado),
        universidad: universidadFinal,
        carrera: String(datos.get('carrera')),
        servicio: String(datos.get('servicio') || '').trim() || null,
        grupo: String(datos.get("grupo") || "").trim() || null,
        tutor: String(datos.get('tutor') || '').trim() || null,
        fecha_inicio: String(datos.get('fecha_inicio')),
        fecha_fin: String(datos.get('fecha_fin')),
        estado_academico: datos.get('estado_academico') as EstadoAcademico
      })

      setMensaje(datos.get('estado_academico') === 'ACTIVO'
        ? 'Ficha registrada. Ya puedes entregarle su credencial QR y asignarle turnos.'
        : 'Ficha registrada. Cuando empiece su internado, cámbiala a Activo para asignarle turnos.')
      abrir(false)
      setSeleccionado('')
      setUniversidad('')
      setBuscarUniversidad('')
      setCargando(true)
      setRevision(r => r + 1)

    } catch (e) {
      if (e instanceof ApiError) e.campos.forEach(c => marcarCampo(formulario, c))

      setError(
        e instanceof Error ? e.message : 'Error al registrar'
      )

    } finally {

      setGuardando(false)

    }
  }

  return (
    <div className="pasantes-layout">

      <div className="barra-alta">
        <p>{cargando || errorConsulta ? 'Cada pasante necesita una ficha para recibir turnos.'
          : usuarios.length ? (usuarios.length === 1 ? 'Hay 1 pasante sin ficha.' : `Hay ${usuarios.length} pasantes sin ficha.`) + ' Complétala para poder asignarle turnos.'
          : 'Todos los pasantes registrados tienen su ficha.'}</p>
        <button type="button" className="boton-alta" aria-expanded={abierta} disabled={guardando}
          onClick={() => {
            abrir(!abierta)
            setError('')
            setMensaje('')
            setSeleccionado('')
            setUniversidad('')
            setBuscarUniversidad('')
          }}>
          {abierta ? 'Cerrar formulario' : '＋ Nueva ficha'}
        </button>
      </div>
      {!abierta && mensaje && <p className="aviso-listo" role="status">{mensaje}</p>}

      {/* FORMULARIO DE REGISTRO */}

      {abierta && <section className="pasante-card">

        <header className="pasante-header">
          <h2>Nueva ficha académica</h2>
          <p>Elige al pasante y completa sus datos de internado.</p>
        </header>

        <form className="pasante-form" onSubmit={guardar} noValidate onInput={limpiarMarca} onChange={limpiarMarca}>

          <label>
            Pasante

            <select
              autoFocus
              name="id_usuario"
              required
              value={seleccionado}
              onChange={e => setSeleccionado(e.target.value)}
            >
              <option value="">Elige un pasante</option>

              {usuarios.map(u => (
                <option key={u.id_usuario} value={u.id_usuario}>
                  {u.nombres} {u.apellidos}
                </option>
              ))}
            </select>
          </label>

          {!cargando && !errorConsulta && usuarios.length === 0 && <p className="pasante-aviso">No hay usuarios pendientes de ficha. Primero crea su cuenta en la sección Usuarios.</p>}

          {usuario && (
            <div className="pasante-identidad">

              <FotoUsuario persona={usuario} token={token} className="pasante-avatar" />

              <div>
                <strong>
                  {usuario.nombres} {usuario.apellidos}
                </strong>

                <small>{usuario.cedula}</small>
                <small>{usuario.correo}</small>
              </div>

            </div>
          )}

          <h3>Información académica</h3>

          <label>
            Buscar universidad (opcional)
            <input type="search" value={buscarUniversidad} onChange={e => setBuscarUniversidad(e.target.value)} placeholder="Escribe parte del nombre para acortar la lista" />
          </label>
          <label>
            Universidad
            <select name="universidad" required value={universidad} onChange={e => setUniversidad(e.target.value)}>
              <option value="">Elige la universidad</option>
              {opcionesUniversidad.map(u => <option key={u}>{u}</option>)}
              <option value="__nueva__">Mi universidad no está en la lista</option>
            </select>
          </label>
          {universidad === '__nueva__' && <label>Nombre de la nueva universidad
            <input name="universidad_nueva" required minLength={2} maxLength={150} placeholder="Nombre oficial de la institución"/>
            <small>Se incorporará a las opciones cuando guardes la ficha académica.</small>
          </label>}

          <label>
            Carrera
            <input name="carrera" required list="carreras" maxLength={100}/><datalist id="carreras">{[...new Set(pasantes.map(p=>p.carrera))].map(c=><option key={c}>{c}</option>)}

              <option>Medicina</option>
              <option>Enfermería</option>
              <option>Nutrición</option>
              <option>Obstetricia</option>
              </datalist>
          </label>

          <h3>Asignación hospitalaria</h3>

          <label>
            Servicio hospitalario (opcional)
            <input name="servicio" list="servicios-hospital" maxLength={100}
              placeholder="Ejemplo: Emergencia" />
            <datalist id="servicios-hospital">{[...new Set(['Emergencia','Hospitalización','Cirugía','Medicina Interna','Pediatría','Ginecología',...pasantes.map(p => p.servicio).filter(Boolean)])].map(s => <option key={s} value={s || ''}/>)}</datalist>
          </label>

          <label>
            Grupo (opcional)
            <input name="grupo" maxLength={30} />
          </label>
          <label>
            Tutor responsable (opcional)
            <input name="tutor" list="tutores-hospital" maxLength={150}
              placeholder="Nombre del tutor" />
            <datalist id="tutores-hospital">{[...new Set(pasantes.map(p => p.tutor).filter(Boolean))].map(t => <option key={t} value={t || ''}/>)}</datalist>
          </label>

          <h3>Período académico</h3>

          <div className="pasante-fechas">

            <label>
              Fecha de inicio
              <input type="date" name="fecha_inicio" required />
            </label>

            <label>
              Fecha de finalización
              <input type="date" name="fecha_fin" required />
            </label>

          </div>

          <label>
            Estado académico
            <select name="estado_academico" defaultValue="PENDIENTE">
              <option value="PENDIENTE">Pendiente: todavía no recibe turnos</option>
              <option value="ACTIVO">Activo: ya puede recibir turnos</option>
              <option value="FINALIZADO">Finalizado</option>
              <option value="SUSPENDIDO">Suspendido</option>
            </select>
          </label>

          {error && <p className="error" role="alert">{error}</p>}

          <button
            type="submit"
            className="pasante-guardar"
            disabled={guardando || cargando || !!errorConsulta || usuarios.length === 0}
          >
            {guardando ? 'Guardando…' : 'Guardar ficha académica'}
          </button>

        </form>
      </section>}

      {/* DIRECTORIO DE PASANTES */}

      <section className="pasante-card">

        <header className="pasante-header">
          <h2>Pasantes registrados</h2>
          <p>Edita la ficha o abre la credencial de cada persona.</p>
          <button type="button" className="pasante-actualizar" disabled={cargando || guardando} onClick={() => { setCargando(true); setRevision(r => r + 1) }}>Actualizar</button>
        </header>

        <div className="pasante-indicadores">

          <article>
            <span>Registrados</span>
            <strong>{cargando || errorConsulta ? '—' : pasantes.length}</strong>
          </article>

          <article>
            <span>Activos</span>
            <strong>
              {cargando || errorConsulta ? '—' : pasantes.filter(p => p.estado_academico === 'ACTIVO').length}
            </strong>
          </article>

          <article>
            <span>Sin ficha</span>
            <strong>{cargando || errorConsulta ? '—' : usuarios.length}</strong>
          </article>

        </div>

        <div className="pasante-filtros">

          <input
            placeholder="Buscar pasante..."
            aria-label="Buscar pasante"
            value={buscar}
            onChange={e => {paginar(0);setBuscar(e.target.value)}}
          />

          <select
            aria-label="Filtrar por estado"
            value={filtro}
            onChange={e => {paginar(0);setFiltro(e.target.value)}}
          >
            <option value="TODOS">Todos los estados</option>
            <option value="ACTIVO">Activos</option>
            <option value="PENDIENTE">Pendientes</option>
            <option value="FINALIZADO">Finalizados</option>
            <option value="SUSPENDIDO">Suspendidos</option>
          </select>

        </div>

        {cargando ? (
          <p role="status">Cargando pasantes...</p>
        ) : errorConsulta ? <p className="error" role="alert">{errorConsulta}</p> : (
          <div className="pasante-tabla fichas-personal">
            <div className="paginador-lista"><button className="doc-btn" disabled={!pagina} onClick={()=>paginar(pagina-1)}>Anterior</button> Página {pagina+1} de {Math.max(1,Math.ceil(filtrados.length/12))} <button className="doc-btn" disabled={filtrados.length<=(pagina+1)*12} onClick={()=>paginar(pagina+1)}>Siguiente</button></div>
            <table>

              <thead>
                <tr>
                  <th>Pasante</th>
                  <th>Carrera</th>
                  <th>Servicio</th>
                  <th>Estado</th><th>Acciones</th>
                </tr>
              </thead>

              <tbody>

                {filtrados.slice(pagina*12,pagina*12+12).map(p => (
                  <tr key={p.id_pasante}>

                    <td data-titulo="Pasante">
                      <div className="persona-ficha">
                        <FotoUsuario persona={p} token={token} className="foto-ficha" />
                        <div>
                          <strong>{p.nombres} {p.apellidos}</strong>
                          <small>{p.cedula}</small>
                          <small>{p.universidad}</small>
                        </div>
                      </div>
                    </td>

                    <td data-titulo="Carrera">{p.carrera}</td>
                    <td data-titulo="Servicio">{[p.grupo, p.servicio || 'Sin asignar'].filter(Boolean).join(' · ')}</td>

                    <td data-titulo="Estado">
                      <span className={
                        `pasante-estado ${p.estado_academico.toLowerCase()}`
                      }>
                        {legible(p.estado_academico)}
                      </span>
                    </td>

                    <td data-titulo="Ficha"><div className="acciones-directorio">
                      <Administrar ficha={p} token={token} actualizar={()=>setRevision(n=>n+1)}/>
                      <CredencialQR ficha={p} token={token} />
                      </div>
                    </td>
                  </tr>
                ))}

                {filtrados.length === 0 && (
                  <tr>
                    <td colSpan={5}>No hay pasantes que coincidan. Cambia la búsqueda o el estado.</td>
                  </tr>
                )}

              </tbody>

            </table>
          </div>
        )}

      </section>

    </div>
  )
}
