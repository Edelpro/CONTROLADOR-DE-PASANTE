import { useState } from 'react'
import type { FormEvent } from 'react'
import FotoUsuario from '../../components/FotoUsuario'
import { ApiError, mensajeError } from '../../services/api'
import { registrarPasante } from '../../services/pasanteService'
import { coincide, normalizar } from '../../services/textos'
import { limpiarMarca, marcarCampo, validarFormulario } from '../../services/validacionFormulario'
import type { EstadoAcademico, PasanteListado } from '../../types/pasante'
import type { UsuarioListado } from '../../types/usuario'

// Sugerencias iniciales. Las listas crecen con lo que ya consta en las fichas guardadas.
const universidadesBase = [
  'Universidad Estatal Península de Santa Elena',
  'Universidad Católica de Santiago de Guayaquil',
  'Universidad de Guayaquil',
  'Universidad Estatal de Milagro',
]
const carrerasBase = ['Medicina', 'Enfermería', 'Nutrición', 'Obstetricia']
const serviciosBase = ['Emergencia', 'Hospitalización', 'Cirugía', 'Medicina Interna', 'Pediatría', 'Ginecología']
const OTRA = '__nueva__'

/** Une las sugerencias con los datos guardados y descarta los que solo cambian en tildes o mayúsculas. */
const sinRepetir = (valores: (string | null)[]) =>
  [...new Map(valores.filter((v): v is string => !!v).map((v) => [normalizar(v), v])).values()]
    .sort((a, b) => a.localeCompare(b, 'es'))

function Sugerencias({ id, valores }: { id: string; valores: (string | null)[] }) {
  return <datalist id={id}>{sinRepetir(valores).map((v) => <option key={v} value={v} />)}</datalist>
}

type Props = {
  token: string
  pasantes: PasanteListado[]
  /** Cuentas de pasante que todavía no tienen ficha. */
  disponibles: UsuarioListado[]
  /** Falso mientras el directorio no se haya leído correctamente. */
  consultado: boolean
  guardando: boolean
  guardar: (valor: boolean) => void
  listo: (mensaje: string) => void
}

/** Formulario que completa los datos académicos de una cuenta de pasante. */
export default function NuevaFicha({ token, pasantes, disponibles, consultado, guardando, guardar, listo }: Props) {
  const [seleccionado, seleccionar] = useState('')
  const [universidad, elegirUniversidad] = useState('')
  const [busqueda, buscar] = useState('')
  const [error, setError] = useState('')
  const usuario = disponibles.find((u) => u.id_usuario === Number(seleccionado))
  const universidades = sinRepetir([...universidadesBase, ...pasantes.map((p) => p.universidad)])

  async function registrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulario = e.currentTarget
    const problema = validarFormulario(formulario)
    setError(problema)
    if (problema) return
    if (!usuario) {
      setError('Selecciona un pasante disponible.')
      return
    }
    const datos = new FormData(formulario)
    const texto = (campo: string) => String(datos.get(campo) || '').trim()
    const escrita = universidad === OTRA ? texto('universidad_nueva') : universidad
    if (escrita.length < 2) {
      setError('Universidad: escribe un nombre de 2 a 150 caracteres.')
      marcarCampo(formulario, 'universidad_nueva')
      return
    }
    if (!confirm('¿Guardar esta ficha académica?')) return
    const estado = texto('estado_academico') as EstadoAcademico
    guardar(true)
    try {
      await registrarPasante(token, {
        id_usuario: usuario.id_usuario,
        // Si la universidad escrita ya existe con otra tilde o mayúscula, se usa la registrada.
        universidad: universidades.find((u) => normalizar(u) === normalizar(escrita)) || escrita,
        carrera: texto('carrera'),
        servicio: texto('servicio') || null,
        grupo: texto('grupo') || null,
        tutor: texto('tutor') || null,
        fecha_inicio: texto('fecha_inicio'),
        fecha_fin: texto('fecha_fin'),
        estado_academico: estado,
      })
      listo(estado === 'ACTIVO'
        ? 'Ficha registrada. Ya puedes entregarle su credencial QR y asignarle turnos.'
        : 'Ficha registrada. Cuando empiece su internado, cámbiala a Activo para asignarle turnos.')
    } catch (e) {
      if (e instanceof ApiError) e.campos.forEach((c) => marcarCampo(formulario, c))
      setError(mensajeError(e))
    } finally {
      guardar(false)
    }
  }

  return (
    <section className="pasante-card">
      <header className="pasante-header">
        <h2>Nueva ficha académica</h2>
        <p>Elige al pasante y completa sus datos de internado.</p>
      </header>
      <form className="pasante-form" onSubmit={registrar} noValidate onInput={limpiarMarca} onChange={limpiarMarca}>
        <label>
          Pasante
          <select name="id_usuario" autoFocus required value={seleccionado} onChange={(e) => seleccionar(e.target.value)}>
            <option value="">Elige un pasante</option>
            {disponibles.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombres} {u.apellidos}</option>)}
          </select>
        </label>
        {consultado && !disponibles.length && (
          <p className="pasante-aviso">No hay usuarios pendientes de ficha. Primero crea su cuenta en la sección Usuarios.</p>
        )}
        {usuario && (
          <div className="pasante-identidad">
            <FotoUsuario persona={usuario} token={token} className="pasante-avatar" />
            <div>
              <strong>{usuario.nombres} {usuario.apellidos}</strong>
              <small>{usuario.cedula}</small>
              <small>{usuario.correo}</small>
            </div>
          </div>
        )}

        <h3>Información académica</h3>
        <label>
          Buscar universidad (opcional)
          <input type="search" value={busqueda} onChange={(e) => buscar(e.target.value)}
            placeholder="Escribe parte del nombre para acortar la lista" />
        </label>
        <label>
          Universidad
          <select name="universidad" required value={universidad} onChange={(e) => elegirUniversidad(e.target.value)}>
            <option value="">Elige la universidad</option>
            {universidades.filter((u) => u === universidad || coincide(busqueda, u)).map((u) => <option key={u}>{u}</option>)}
            <option value={OTRA}>Mi universidad no está en la lista</option>
          </select>
        </label>
        {universidad === OTRA && (
          <label>
            Nombre de la nueva universidad
            <input name="universidad_nueva" required minLength={2} maxLength={150} placeholder="Nombre oficial de la institución" />
            <small>Se incorporará a las opciones cuando guardes la ficha académica.</small>
          </label>
        )}
        <label>
          Carrera
          <input name="carrera" required list="carreras" minLength={2} maxLength={100} placeholder="Ejemplo: Medicina" />
          <Sugerencias id="carreras" valores={[...carrerasBase, ...pasantes.map((p) => p.carrera)]} />
        </label>

        <h3>Asignación hospitalaria</h3>
        <label>
          Servicio hospitalario (opcional)
          <input name="servicio" list="servicios-hospital" maxLength={100} placeholder="Ejemplo: Emergencia" />
          <Sugerencias id="servicios-hospital" valores={[...serviciosBase, ...pasantes.map((p) => p.servicio)]} />
        </label>
        <label>
          Grupo (opcional)
          <input name="grupo" maxLength={30} />
        </label>
        <label>
          Tutor responsable (opcional)
          <input name="tutor" list="tutores-hospital" maxLength={150} placeholder="Nombre del tutor" />
          <Sugerencias id="tutores-hospital" valores={pasantes.map((p) => p.tutor)} />
        </label>

        <h3>Período académico</h3>
        <div className="pasante-fechas">
          <label>Fecha de inicio<input type="date" name="fecha_inicio" required /></label>
          <label>Fecha de finalización<input type="date" name="fecha_fin" required /></label>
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
        <button type="submit" className="pasante-guardar" disabled={guardando || !consultado || !disponibles.length}>
          {guardando ? 'Guardando…' : 'Guardar ficha académica'}
        </button>
      </form>
    </section>
  )
}
