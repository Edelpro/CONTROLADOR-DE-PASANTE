import { useEffect, useState } from 'react'
import Icono from '../../components/Icono'
import { dia, diaMes, soloHora } from '../../services/fechas'
import { iniciales, legible } from '../../services/textos'
import type { Jornada } from '../../types/asistencia'
import { dos, duracion, trabajado } from './tiempos'

export function Avatar({ nombre, id }: { nombre: string; id: number }) {
  return <span aria-hidden="true" className="reloj-avatar" data-tono={id % 5}>{iniciales(nombre)}</span>
}

type Props = { turno?: Jornada; servidor: string; abrir: () => void; credencial?: () => void }

/** Tarjeta con el tiempo trabajado. Avanza cada segundo solo si la persona está dentro. */
export default function Reloj({ turno, servidor, abrir, credencial }: Props) {
  const [segundos, avanzar] = useState(0)
  const { ENTRADA, COMIDA, RETORNO, SALIDA } = turno?.marcas ?? {}
  const corriendo = !!ENTRADA && !SALIDA && (!COMIDA || !!RETORNO)
  useEffect(() => {
    if (!corriendo) return
    const inicio = performance.now()
    const timer = window.setInterval(() => avanzar(Math.floor((performance.now() - inicio) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [corriendo])
  const minutos = turno ? trabajado(turno, Date.parse(servidor) + segundos * 1000) : null
  const marcas = Object.entries(turno?.marcas ?? {}).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
  return (
    <aside className="reloj-lateral">
      <section className="reloj-tarjeta">
        <header><Icono nombre="reloj" tamano={18} /><h3>Reloj de jornada</h3></header>
        {turno ? (
          <>
            <div className="reloj-titular"><Avatar nombre={turno.nombre} id={turno.id_pasante} /><strong>{turno.nombre}</strong></div>
            <div className="reloj-tiempo">
              <strong>{minutos == null && ENTRADA ? 'Sin cierre' : duracion(minutos ?? 0)}</strong>
              {minutos != null && <span>{dos(Math.floor(minutos * 60) % 60)}s</span>}
            </div>
            <small>Programado · {duracion(turno.programadas)}</small>
            <p className="reloj-estado">{turno.estado}</p>
            <h4>Horario · {diaMes(dia(turno.inicio))}</h4>
            <p>{soloHora(turno.inicio)} – {soloHora(turno.fin)}{dia(turno.inicio) !== dia(turno.fin) && ' (+1 día)'}</p>
            <p>{[turno.servicio, turno.codigo].filter(Boolean).join(' · ')}</p>
            <h4>Marcas recientes</h4>
            {marcas.length ? marcas.map(([k, v]) => (
              <div className="reloj-marca" key={k}><span>{legible(k)}</span><b>{soloHora(v)}</b></div>
            )) : <p>Sin marcas en este turno.</p>}
            <button type="button" className="reloj-historial" onClick={abrir}>Historial de marcas</button>
          </>
        ) : <p>Sin jornadas en el período.</p>}
        {credencial && <button type="button" className="reloj-personal" onClick={credencial}>Mostrar mi QR</button>}
      </section>
    </aside>
  )
}
