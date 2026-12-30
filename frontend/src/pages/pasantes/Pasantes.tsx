import { useState } from 'react'
import { useDatos } from '../../hooks/useDatos'
import { consultarDirectorioPasantes } from '../../services/pasanteService'
import NuevaFicha from './NuevaFicha'
import TablaPasantes from './TablaPasantes'

/** Sección Pasantes: fichas académicas, credenciales y altas de fichas nuevas. */
export default function Pasantes({ token }: { token: string }) {
  const consulta = useDatos('pasantes', () => consultarDirectorioPasantes(token))
  const { pasantes, disponibles } = consulta.datos ?? { pasantes: [], disponibles: [] }
  const [abierta, abrir] = useState(false)
  const [guardando, guardar] = useState(false)
  const [mensaje, avisar] = useState('')

  const consultado = !!consulta.datos && !consulta.error
  const total = (n: number) => (consultado ? n : '—')
  const pendientes = !consultado ? 'Cada pasante necesita una ficha para recibir turnos.'
    : !disponibles.length ? 'Todos los pasantes registrados tienen su ficha.'
    : (disponibles.length === 1 ? 'Hay 1 pasante sin ficha.' : `Hay ${disponibles.length} pasantes sin ficha.`)
      + ' Complétala para poder asignarle turnos.'

  return (
    <div className="pasantes-layout">
      <div className="barra-alta">
        <p>{pendientes}</p>
        <button type="button" className="boton-alta" aria-expanded={abierta} disabled={guardando}
          onClick={() => { abrir(!abierta); avisar('') }}>
          {abierta ? 'Cerrar formulario' : '＋ Nueva ficha'}
        </button>
      </div>
      {mensaje && <p className="aviso-listo" role="status">{mensaje}</p>}
      {abierta && (
        <NuevaFicha token={token} pasantes={pasantes} disponibles={disponibles} consultado={consultado}
          guardando={guardando} guardar={guardar} listo={(texto) => {
            abrir(false)
            avisar(texto)
            consulta.actualizar()
          }} />
      )}

      <section className="pasante-card">
        <header className="pasante-header">
          <h2>Pasantes registrados</h2>
          <p>Edita la ficha o abre la credencial de cada persona.</p>
          <button type="button" className="pasante-actualizar" disabled={consulta.actualizando || guardando}
            onClick={consulta.actualizar}>Actualizar</button>
        </header>
        <div className="pasante-indicadores">
          <article><span>Registrados</span><strong>{total(pasantes.length)}</strong></article>
          <article>
            <span>Activos</span>
            <strong>{total(pasantes.filter((p) => p.estado_academico === 'ACTIVO').length)}</strong>
          </article>
          <article><span>Sin ficha</span><strong>{total(disponibles.length)}</strong></article>
        </div>
        {consulta.error ? <p className="error" role="alert">{consulta.error}</p>
          : consulta.cargando ? <p role="status">Cargando pasantes...</p>
          : <TablaPasantes token={token} pasantes={pasantes} actualizar={consulta.actualizar} />}
      </section>
    </div>
  )
}
