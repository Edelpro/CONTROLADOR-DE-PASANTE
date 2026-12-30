import type { ReactNode } from 'react'
import { fechaComun, hora } from '../../services/fechas'
import type { Consulta } from '../../types/asistencia'

type Props = { titulo: string; ocupado: boolean; actualizar: () => void; children?: ReactNode }

/** Título de la consulta con el botón para traer los datos más recientes. */
export default function Cabecera({ titulo, ocupado, actualizar, children }: Props) {
  return (
    <header className="ux-consulta-cabecera">
      <div><h2>{titulo}</h2></div>
      <button disabled={ocupado} onClick={actualizar}>Actualizar</button>
      {children}
    </header>
  )
}

/** Período consultado y hora de la última actualización. */
export function FechasConsulta({ consulta }: { consulta: Consulta }) {
  return (
    <p className="ux-fechas">
      {consulta.desde === consulta.hasta ? fechaComun(consulta.desde)
        : 'Del ' + fechaComun(consulta.desde) + ' al ' + fechaComun(consulta.hasta)}
      {' · '}Actualizado {hora(consulta.generado)}
    </p>
  )
}
