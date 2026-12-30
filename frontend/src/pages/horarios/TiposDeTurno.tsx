import { Fragment, useState } from 'react'
import FormularioEdicion from '../../components/FormularioEdicion'
import { api, mensajeError } from '../../services/api'
import type { TipoTurno } from '../../types/horario'

/** Crea un tipo de turno o cambia el horario de uno existente. */
export default function TiposDeTurno({ token, actualizar }: { token: string; actualizar: () => void }) {
  const [lista, llenar] = useState<TipoTurno[]>([])
  const [codigo, elegir] = useState('')
  const [aviso, avisar] = useState('')
  const turno = lista.find((t) => t.codigo === codigo)

  function consultar() {
    avisar('')
    elegir('')
    api<TipoTurno[]>('/catalogo', {}, token).then(llenar).catch((e) => avisar(mensajeError(e)))
  }

  return (
    <FormularioEdicion boton="Tipos de turno" titulo="Tipos de turno" token={token} ruta="/catalogo" metodo="POST"
      alAbrir={consultar} alGuardar={actualizar} aviso={aviso}
      preparar={(campos) => ({
        ...Object.fromEntries(campos),
        // Una casilla sin marcar no llega en el formulario.
        activo: campos.has('activo'),
        requiere_asistencia: campos.has('requiere_asistencia'),
      })}
      previo={
        <>
          <p>Crea un tipo de turno nuevo o elige uno de la lista para cambiar su horario.</p>
          <label>
            ¿Qué deseas hacer?
            <select value={codigo} onChange={(e) => elegir(e.target.value)}>
              <option value="">Crear un tipo de turno nuevo</option>
              {lista.map((t) => <option key={t.codigo} value={t.codigo}>Cambiar {t.codigo} · {t.nombre}</option>)}
            </select>
          </label>
        </>
      }>
      {/* La clave vuelve a llenar los campos cuando se elige otro turno. */}
      <Fragment key={codigo}>
        <label>
          Código corto (letras mayúsculas y números)
          <input name="codigo" required maxLength={10} pattern="[A-Z0-9]{1,10}" readOnly={!!turno}
            title="De 1 a 10 letras mayúsculas o números, sin espacios" defaultValue={codigo} />
        </label>
        <label>
          Nombre
          <input name="nombre" required defaultValue={turno?.nombre} />
        </label>
        <label>
          Hora de entrada
          <input name="hora_entrada" type="time" required defaultValue={turno?.hora_entrada?.slice(0, 5)} />
        </label>
        <label>
          Hora de salida (la misma de entrada si dura 24 horas)
          <input name="hora_salida" type="time" required defaultValue={turno?.hora_salida?.slice(0, 5)} />
        </label>
        <label>
          Color en el calendario
          <input name="color" type="color" defaultValue={turno?.color || '#E4EEEC'} />
        </label>
        <label>
          El guardia registra la asistencia de este turno
          <input name="requiere_asistencia" type="checkbox" defaultChecked={turno?.requiere_asistencia ?? true} />
        </label>
        <label>
          Disponible para asignar
          <input name="activo" type="checkbox" defaultChecked={turno?.activo ?? true} />
        </label>
      </Fragment>
    </FormularioEdicion>
  )
}
