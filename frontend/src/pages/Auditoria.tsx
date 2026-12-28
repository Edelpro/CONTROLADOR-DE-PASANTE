import {useEffect,useState} from 'react'
import {hora} from '../services/asistenciaService'
import {api} from '../services/api'
import {legible,detalleAuditoria} from '../services/textos'
type Evento={id_auditoria:number;modulo:string;accion:string;descripcion:string;fecha_registro:string;autor:string}
type Version={id:number;fecha:string;accion:string;autor:string;inicio:string;fin:string;estado:string;codigo:string;grupo:string;servicio:string}

/**
 * Asocia la respuesta a la ruta consultada. Al elegir otro turno se descarta la respuesta anterior
 * para evitar mezclar dos historiales.
 */
function useLectura<T>(token:string,ruta:string) {
  const [respuesta,guardar]=useState<{ruta:string;filas:T[];error?:string}>()
  useEffect(()=>{
    let vigente=true
    api<T[]>(ruta,{},token).then(filas=>{if(vigente)guardar({ruta,filas})})
      .catch(e=>{if(vigente)guardar({ruta,filas:[],error:e.message})})
    return ()=>{vigente=false}
  },[ruta,token])
  return respuesta?.ruta===ruta?respuesta:null
}

/** Muestra el estado anterior de un turno junto con la fecha y el responsable de cada cambio. */
export function Versiones({id,token}:{id:number;token:string}){
  const datos=useLectura<Version>(token,'/horarios/'+id+'/versiones')
  if(!datos)return <p>Consultando historial…</p>
  if(datos.error)return <p role="alert">{datos.error}</p>
  if(!datos.filas.length)return <p>Sin versiones anteriores.</p>
  return <details><summary>Versiones anteriores · {datos.filas.length}</summary>{datos.filas.map(v=>
    <p key={v.id}>{hora(v.fecha)} · {v.autor} · {legible(v.accion)} · {legible(v.estado)} · {v.codigo} · {hora(v.inicio)} – {hora(v.fin)} · {v.servicio} {v.grupo}</p>)}</details>
}

export default function Auditoria({token}:{token:string}){
  const [pagina,cambiar]=useState(1)
  const datos=useLectura<Evento>(token,'/auditoria?pagina='+pagina)
  return <section className="doc">
    <h2>Historial de cambios</h2>
    {!datos?<p role="status">Consultando los cambios…</p>:datos.error?<p role="alert">{datos.error}</p>:
      !datos.filas.length?<p>Sin cambios registrados en esta página.</p>:
       <div className="doc-tabla fichas-personal fichas-auditoria"><table><thead><tr><th>Fecha y hora</th><th>Quién lo hizo</th><th>Sección</th><th>Qué hizo</th><th>Detalle</th></tr></thead>
       <tbody>{datos.filas.slice(0,25).map(v=><tr key={v.id_auditoria}><td data-titulo="Fecha y hora">{hora(v.fecha_registro)}</td><td data-titulo="Quién lo hizo">{v.autor}</td><td data-titulo="Sección">{v.modulo}</td><td data-titulo="Qué hizo">{legible(v.accion)}</td><td data-titulo="Registro">{detalleAuditoria(v.accion,v.modulo,v.descripcion)}</td></tr>)}</tbody></table></div>}
    <div className="doc-form paginador-lista"><button disabled={pagina===1} onClick={()=>cambiar(pagina-1)}>Anterior</button><span>Página {pagina}</span><button disabled={!datos||datos.filas.length<26} onClick={()=>cambiar(pagina+1)}>Siguiente</button></div>
  </section>
}
