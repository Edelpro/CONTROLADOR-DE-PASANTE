import { useState } from 'react'
import { glosario, inicioPorRol, modulos } from '../services/modulos'
import type { Role } from '../types/usuario'
import Dialogo from './Dialogo'
import Icono from './Icono'

/** Botón «¿Cómo se usa?» del encabezado. Explica la sección abierta con pasos cortos. */
export default function Ayuda({ seccion, rol }: { seccion: string; rol: Role }) {
  const [abierta, abrir] = useState(false)
  const { pasos, nota } = seccion === 'Inicio' ? inicioPorRol[rol] : modulos[seccion]
  return (
    <>
      <button type="button" className="boton-ayuda" onClick={() => abrir(true)}>
        <Icono nombre="pregunta" /> ¿Cómo se usa?
      </button>
      {abierta && (
        <Dialogo titulo="titulo-ayuda" className="ayuda" cerrar={() => abrir(false)}>
          <header>
            <h2 id="titulo-ayuda">Cómo se usa: {seccion}</h2>
            <button type="button" aria-label="Cerrar ayuda" onClick={() => abrir(false)}>×</button>
          </header>
          <ol>{pasos.map((paso) => <li key={paso}>{paso}</li>)}</ol>
          {nota && <p>{nota}</p>}
          <details>
            <summary>Palabras que verás en el sistema</summary>
            <dl>
              {Object.entries(glosario).map(([palabra, significado]) => (
                <div key={palabra}><dt>{palabra}</dt><dd>{significado}</dd></div>
              ))}
            </dl>
          </details>
          <button type="button" className="ayuda-entendido" onClick={() => abrir(false)}>Entendido</button>
        </Dialogo>
      )}
    </>
  )
}
