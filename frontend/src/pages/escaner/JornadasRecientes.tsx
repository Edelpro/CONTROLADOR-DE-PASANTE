import Icono from '../../components/Icono'
import type { useDatos } from '../../hooks/useDatos'
import { porHorario } from '../../services/asistenciaService'
import { marcaCorta } from '../../services/fechas'
import { legible } from '../../services/textos'
import type { RegistroQR } from '../../types/asistencia'

type Props = {
  /** Resultado de leer las marcas con useDatos. */
  consulta: ReturnType<typeof useDatos<RegistroQR[]>>
  titulo: string
  /** Cantidad máxima de turnos que se muestran. */
  limite: number
}

/** Turnos con marcas, del más reciente al más antiguo, con su entrada y su salida reales. */
export default function JornadasRecientes({ consulta, titulo, limite }: Props) {
  const { datos: marcas, error, actualizando, actualizar } = consulta
  return (
    <section className="qbox qlog">
      <header>
        <h2><Icono nombre="reloj" />{titulo}</h2>
        <button className="qmini" disabled={actualizando} onClick={actualizar}><Icono nombre="actualizar" />Actualizar</button>
      </header>
      {error ? <p role="alert" className="qbad">{error}</p>
        : !marcas ? <p role="status">Consultando registros…</p>
        : !marcas.length ? <div className="qnone"><Icono nombre="lista" />Aún no hay movimientos registrados.</div>
        : (
          <div className="qtable turnos-guardia">
            <table>
              <thead>
                <tr><th>Pasante</th><th>Hora de entrada</th><th>Hora de salida</th><th>Último movimiento</th></tr>
              </thead>
              <tbody>{porHorario(marcas).slice(0, limite).map((m) => <Turno key={m[0].id_horario} movimientos={m} />)}</tbody>
            </table>
          </div>
        )}
    </section>
  )
}

/** La marca más reciente ya trae ambos extremos del turno. La salida prevista se muestra aparte. */
function Turno({ movimientos }: { movimientos: RegistroQR[] }) {
  const ultimo = movimientos[0]
  return (
    <tr>
      <td data-label="Pasante"><strong>{ultimo.nombre}</strong><small>{ultimo.servicio}</small></td>
      <td data-label="Entrada">{ultimo.entrada_real ? marcaCorta(ultimo.entrada_real) : 'Sin entrada'}</td>
      <td data-label="Salida">
        {ultimo.salida_real ? <strong className="hora-salida">{marcaCorta(ultimo.salida_real)}</strong>
          : <span className="sin-marca">Sin registrar</span>}
        <small>Prevista {marcaCorta(ultimo.fin_previsto)}</small>
      </td>
      <td data-label="Movimiento">
        <details>
          <summary>{legible(ultimo.accion)} · {marcaCorta(ultimo.instante)}</summary>
          {movimientos.map((m) => (
            <p key={m.id}>
              {legible(m.accion)} · {marcaCorta(m.instante)} · {m.responsable}
              {m.novedad && <small>{m.novedad}</small>}
            </p>
          ))}
        </details>
      </td>
    </tr>
  )
}
