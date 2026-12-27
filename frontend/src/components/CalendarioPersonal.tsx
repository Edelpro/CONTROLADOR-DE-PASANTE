import type { Jornada } from '../types/asistencia'
import { dia,hora } from '../services/asistenciaService'

/**
 * Agrupa las jornadas por el día local de entrada, incluso en guardias nocturnas. Los huecos
 * iniciales alinean la primera fecha con la semana de lunes a domingo.
 */
export default function CalendarioPersonal({filas,desde,hasta}:{filas:Jornada[];desde:string;hasta:string}){
  const inicio=new Date(desde+'T12:00:00-05:00')
  const fin=new Date(hasta+'T12:00:00-05:00')
  const dias=(fin.getTime()-inicio.getTime())/86400000+1
  // JavaScript identifica el domingo con cero. Desplazar el índice sitúa el lunes en la primera
  // columna.
  const huecos=(inicio.getUTCDay()+6)%7
  const porDia=new Map<string,Jornada[]>()
  for(const f of filas){
    const k=dia(f.inicio)
    const lista=porDia.get(k)||[]
    lista.push(f)
    porDia.set(k,lista)
  }
  return <div className="personal-periodo">
    <section aria-label="Calendario de turnos" className="personal-calendario">
      {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(v=><b key={v}>{v}</b>)}
      {Array.from({length:Math.ceil((dias+huecos)/7)*7},(_,i)=>{
        if(i<huecos||i>=dias+huecos)return <span aria-hidden="true" key={i}/>
        const fecha=dia(new Date(inicio.getTime()+(i-huecos)*86400000))
        const lista=porDia.get(fecha)||[]
        return <article key={fecha} aria-label={fecha} aria-current={fecha===dia()?'date':undefined}>
          <strong>{Number(fecha.slice(-2))}{fecha.slice(-2)==='01'?' · '+fecha.slice(5,7):''}</strong>
          {lista.map(f=><div key={f.id}>
            <b>{f.codigo}</b> · {f.servicio}
            <small>{hora(f.inicio)} → {hora(f.fin)}</small>
            {f.comida&&<small>Alimentación {hora(f.comida)} – {hora(f.retorno)}</small>}
          </div>)}
        </article>
      })}
    </section>
  </div>
}
