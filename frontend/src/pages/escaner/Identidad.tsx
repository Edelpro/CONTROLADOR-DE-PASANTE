import { useState } from 'react'
import Icono from '../../components/Icono'
import type { FichaLeida } from '../../services/escanerService'
import { marcaCorta } from '../../services/fechas'
import { legible } from '../../services/textos'

type Props = {
  ficha: FichaLeida
  ocupado: boolean
  registrar: (accion: string) => void
  cancelar: () => void
}

/** Datos del pasante leído. Los movimientos se habilitan cuando el guardia confirma la identidad. */
export default function Identidad({ ficha, ocupado, registrar, cancelar }: Props) {
  const [verificada, verificar] = useState(false)
  return (
    <div className="qperson">
      {ficha.foto ? <img src={ficha.foto} alt="Fotografía del pasante" />
        : <p>Sin foto. Revisa la credencial institucional.</p>}
      <h3>{ficha.nombre}</h3>
      <strong>{ficha.turno}{ficha.servicio && ' · ' + ficha.servicio}</strong>
      <p>
        Inicio programado · {marcaCorta(ficha.inicio)}<br />
        Entrada registrada · {ficha.entrada ? marcaCorta(ficha.entrada) : 'Sin registrar'}<br />
        Salida programada · {marcaCorta(ficha.fin)}
      </p>
      {ficha.comida && <p>Comida · {marcaCorta(ficha.comida)} – {marcaCorta(ficha.retorno || ficha.fin)}</p>}
      <label className="qverificar">
        <input type="checkbox" checked={verificada} onChange={(e) => verificar(e.target.checked)} />
        {ficha.foto ? 'Comparé la foto con la persona y confirmé su identidad.'
          : 'Verifiqué su identidad con la credencial institucional.'}
      </label>
      {ficha.acciones.map((accion) => (
        <button key={accion} className="qprimary" disabled={ocupado || !verificada} onClick={() => {
          if (confirm('¿Confirmar ' + legible(accion) + ' de ' + ficha.nombre + '?')) registrar(accion)
        }}>{legible(accion)}</button>
      ))}
      <button className="qmini" disabled={ocupado} onClick={cancelar}>Cancelar</button>
    </div>
  )
}

/** Lo que se ve mientras no se consulta ninguna credencial. */
export function EnEspera({ codigoListo }: { codigoListo: boolean }) {
  return (
    <>
      <div className="qperson">
        <div className="qportrait"><Icono nombre="persona" /><b><Icono nombre="escaner" /></b></div>
        <h3>{codigoListo ? 'Código recibido' : 'En espera de credencial'}</h3>
        <p>
          {codigoListo ? 'Consulta la identidad para revisar el turno publicado.'
            : 'Aquí aparecerán los datos del pasante y su turno al consultar la credencial.'}
        </p>
      </div>
      <div className="qguide">
        <Icono nombre="escudo" />
        <div>
          <strong>Antes de registrar</strong>
          <p>Comprueba la identidad del pasante y confirma el movimiento que corresponda.</p>
        </div>
      </div>
    </>
  )
}
