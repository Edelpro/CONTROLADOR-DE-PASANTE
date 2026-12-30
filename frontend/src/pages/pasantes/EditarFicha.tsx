import FormularioEdicion from '../../components/FormularioEdicion'
import { legible } from '../../services/textos'
import type { PasanteListado } from '../../types/pasante'

// Los límites coinciden con los que comprueba el servidor al guardar la ficha.
const campos = [
  { clave: 'universidad', texto: 'Universidad', min: 2, max: 150 },
  { clave: 'carrera', texto: 'Carrera', min: 2, max: 100 },
  { clave: 'servicio', texto: 'Servicio hospitalario', max: 100, opcional: true },
  { clave: 'grupo', texto: 'Grupo', max: 30, opcional: true },
  { clave: 'tutor', texto: 'Tutor responsable', max: 150, opcional: true },
  { clave: 'fecha_inicio', texto: 'Fecha de inicio', tipo: 'date' },
  { clave: 'fecha_fin', texto: 'Fecha de finalización', tipo: 'date' },
] satisfies { clave: keyof PasanteListado; texto: string; tipo?: string; min?: number; max?: number; opcional?: boolean }[]

type Props = { token: string; ficha: PasanteListado; actualizar: () => void }

/** Corrige la ficha académica de un pasante. */
export default function EditarFicha({ token, ficha, actualizar }: Props) {
  return (
    <FormularioEdicion boton="Editar" titulo={ficha.nombres + ' ' + ficha.apellidos} token={token}
      ruta={'/pasantes/' + ficha.id_pasante} metodo="PUT" alGuardar={actualizar}
      // Un dato opcional vacío se guarda como «sin dato».
      preparar={(datos) => Object.fromEntries([...datos].map(([clave, valor]) => [clave, valor || null]))}>
      {campos.map((c) => (
        <label key={c.clave}>
          {c.texto}{'opcional' in c && ' (opcional)'}
          <input name={c.clave} type={'tipo' in c ? c.tipo : 'text'} required={!('opcional' in c)}
            minLength={'min' in c ? c.min : undefined} maxLength={'max' in c ? c.max : undefined}
            defaultValue={ficha[c.clave] ?? ''} />
        </label>
      ))}
      <label>
        Estado académico
        <select name="estado_academico" defaultValue={ficha.estado_academico}>
          {['PENDIENTE', 'ACTIVO', 'SUSPENDIDO', 'FINALIZADO'].map((k) => (
            <option key={k} value={k}>{legible(k)}</option>
          ))}
        </select>
      </label>
    </FormularioEdicion>
  )
}
