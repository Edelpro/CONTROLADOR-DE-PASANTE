import { modulos } from '../services/modulos'
import Icono from './Icono'

/** Botones grandes del Inicio, uno por cada sección que se usa a diario. */
export default function Accesos({ secciones, ir }: { secciones: string[]; ir: (destino: string) => void }) {
  return (
    <section className="ux-accesos" aria-label="Acceso a módulos">
      {secciones.map((s) => (
        <button type="button" onClick={() => ir(s)} key={s}>
          <Icono nombre={modulos[s].icono} tamano={21} />
          <span>
            <strong>{s}</strong>
            <small>{modulos[s].breve}</small>
          </span>
          <b aria-hidden="true">›</b>
        </button>
      ))}
    </section>
  )
}
