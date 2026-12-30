import type { PasanteListado } from '../../types/pasante'

/** Lo que se eligió para decidir qué calendario se ve. */
export type Seleccion = {
  servicio: string
  texto: string
  /** Pasante elegido, 0 para ver a todos o null para tomar el primero de la lista filtrada. */
  id: number | null
}

type Props = {
  seleccion: Seleccion
  cambiar: (seleccion: Seleccion) => void
  servicios: string[]
  /** Pasantes que cumplen el servicio y la búsqueda. */
  lista: PasanteListado[]
  individual?: PasanteListado
}

/** Filtros de servicio y nombre, con flechas para pasar de un pasante a otro. */
export default function ElegirPasante({ seleccion, cambiar, servicios, lista, individual }: Props) {
  const indice = individual ? lista.indexOf(individual) : -1
  const ir = (id: number) => cambiar({ ...seleccion, id })
  return (
    <>
      <div className="controlesMes">
        <label>
          Servicio
          <select value={seleccion.servicio} onChange={(e) => cambiar({ ...seleccion, servicio: e.target.value, id: null })}>
            <option value="">Todos los servicios</option>
            {servicios.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          Buscar pasante
          <input type="search" placeholder="Nombre, cédula o universidad" value={seleccion.texto}
            onChange={(e) => cambiar({ ...seleccion, texto: e.target.value, id: null })} />
        </label>
        {lista.length > 0 && (
          <section className="selectorDoc" aria-label="Cambiar de pasante">
            <button type="button" aria-label="Pasante anterior" disabled={indice <= 0}
              onClick={() => ir(lista[indice - 1].id_pasante)}>‹</button>
            <label>
              Pasante {individual && '· ' + (indice + 1) + ' de ' + lista.length}
              <select value={individual?.id_pasante ?? 0} onChange={(e) => ir(Number(e.target.value))}>
                <option value={0}>Todos los pasantes ({lista.length})</option>
                {lista.map((p) => (
                  <option key={p.id_pasante} value={p.id_pasante}>{p.cedula} · {p.apellidos} {p.nombres} · {p.universidad}</option>
                ))}
              </select>
            </label>
            <button type="button" aria-label="Pasante siguiente" disabled={indice >= lista.length - 1}
              onClick={() => ir(lista[indice + 1].id_pasante)}>›</button>
          </section>
        )}
      </div>
      {individual && (
        <div className="datosMes" role="status">
          <b>{individual.apellidos} {individual.nombres}</b>
          <span>Cédula {individual.cedula}</span>
          <span>{[individual.universidad, individual.carrera, individual.servicio].filter(Boolean).join(' · ')}</span>
        </div>
      )}
    </>
  )
}
