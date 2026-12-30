import { useState } from 'react'
import type { ReactNode } from 'react'
import { dia, periodo, periodoValido } from '../../services/fechas'
import { coincide } from '../../services/textos'
import type { Filtros, Jornada } from '../../types/asistencia'
import type { PasanteListado } from '../../types/pasante'
import { DIMENSIONES, ESTADOS } from './opciones'

type Props = {
  filtros: Filtros
  cambiar: (filtros: Filtros) => void
  /** Con la lista de pasantes aparecen los filtros de Docencia. */
  personas?: PasanteListado[]
  filas: Jornada[]
  /** Campos propios de la pantalla que van antes de las fechas. */
  children?: ReactNode
}

/** Fechas y filtros de una consulta. Los menos usados quedan bajo «Más filtros». */
export default function FiltrosConsulta({ filtros, cambiar, personas, filas, children }: Props) {
  const [ampliado, ampliar] = useState(false)
  const [busqueda, buscar] = useState('')
  const poner = (campo: keyof Filtros, valor: string) => cambiar({ ...filtros, [campo]: valor })
  const academicos = filtros.servicio || filtros.universidad || filtros.carrera || filtros.grupo
  const valores = (campo: 'servicio' | 'universidad' | 'carrera') =>
    [...new Set([...(personas ?? []), ...filas].map((f) => f[campo]).concat(filtros[campo]).filter(Boolean))].sort()

  return (
    <>
      <div className="doc-form ux-filtros">
        <div className="ux-periodos">
          {children}
          <label>
            Fecha de inicio
            <input type="date" value={filtros.desde} onChange={(e) => poner('desde', e.target.value)} />
          </label>
          <label>
            Fecha de fin
            <input type="date" value={filtros.hasta} onChange={(e) => poner('hasta', e.target.value)} />
          </label>
          <div className="ux-atajos-fecha" role="group" aria-label="Elegir un período completo">
            {(['Día', 'Semana', 'Mes'] as const).map((v) => (
              <button key={v} type="button"
                onClick={() => cambiar({ ...filtros, ...periodo(filtros.desde || dia(), v) })}>{v}</button>
            ))}
          </div>
          {personas && (
            <button type="button" aria-expanded={ampliado} aria-controls="filtros-academicos" onClick={() => ampliar(!ampliado)}>
              {ampliado ? 'Menos filtros' : 'Más filtros'}{academicos && ' •'}
            </button>
          )}
        </div>
        {personas && (
          <>
            <div className="ux-seleccion">
              <label>
                <span>Buscar pasante</span>
                <input type="search" aria-label="Buscar pasante" placeholder="Nombre o cédula" value={busqueda}
                  onChange={(e) => { buscar(e.target.value); poner('pasante', '') }} />
              </label>
              <label>
                Pasante
                <select aria-label="Pasante de la consulta" value={filtros.pasante} onChange={(e) => poner('pasante', e.target.value)}>
                  <option value="">Todos</option>
                  {personas.filter((p) => coincide(busqueda, p.apellidos, p.nombres, p.apellidos, p.cedula)).map((p) => (
                    <option key={p.id_pasante} value={p.id_pasante}>{p.apellidos} {p.nombres}</option>
                  ))}
                </select>
              </label>
              <label>
                Estado o novedad
                <select value={filtros.estado} onChange={(e) => poner('estado', e.target.value)}>
                  <option value="">Todos</option>
                  {ESTADOS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <div id="filtros-academicos" className="ux-academicos" hidden={!ampliado}>
              {(['servicio', 'universidad', 'carrera'] as const).map((k) => (
                <label key={k}>
                  {DIMENSIONES[k]}
                  <select value={filtros[k]} onChange={(e) => poner(k, e.target.value)}>
                    <option value="">Todos</option>
                    {valores(k).map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
              ))}
              <label>
                Grupo
                <input value={filtros.grupo} list="lista-grupos" onChange={(e) => poner('grupo', e.target.value)} />
                <datalist id="lista-grupos">
                  {[...new Set(filas.map((f) => f.grupo))].map((v) => v && <option key={v} value={v} />)}
                </datalist>
              </label>
            </div>
          </>
        )}
      </div>
      {!periodoValido(filtros.desde, filtros.hasta) && (
        <p role="alert">Revisa las fechas: la de inicio debe ir antes que la de fin y el período no puede pasar de un año.</p>
      )}
    </>
  )
}
