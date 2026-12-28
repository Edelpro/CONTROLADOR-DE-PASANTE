import type { Jornada } from '../types/asistencia'
import { dia } from '../services/asistenciaService'

const descripciones: Record<string, string> = {
  Usuarios: 'Cuentas y permisos',
  Pasantes: 'Fichas académicas',
  Horarios: 'Asignar y publicar turnos',
  Asistencia: 'Quién llegó y quién falta',
  Reportes: 'Horas y descargas',
  'Control QR': 'Escanear credenciales',
  Auditoría: 'Registro de cambios',
  'Mi perfil': 'Datos y contraseña',
  'Escáner de códigos QR': 'Registrar entrada o salida',
  'Registro de entradas y salidas': 'Ver lo que ya registraste',
  'Mi horario y alimentación': 'Mis turnos publicados',
  'Credencial QR personal': 'Código para mostrar al guardia',
  'Mi asistencia': 'Mis horas registradas',
}
const nombres = ['Usuarios','Pasantes','Horarios','Control QR','Asistencia','Reportes','Auditoría','Mi perfil']
const trazos = [
                  'M4 20v-2a5 5 0 0110 0v2M13 7a4 4 0 11-8 0 4 4 0 018 0M16 5q6 4 0 8M17 15q4 1 4 6',
                  'M2 9l10-6 10 6-10 5zM6 12v5q6 5 12 0v-5M22 9v8',
                  'M3 5h18v16H3zM3 10h18M8 2v6m8-6v6M7 14h4m2 0h4',
                  'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM15 14h3v3h3v4h-3M14 18v3',
                  'M4 4h16v16H4zM8 12l3 3 6-7',
                  'M3 20h18M6 16V9m6 7V4m6 12v-5',
                  'M3 12a9 9 0 109-9M3 4v8h8M12 7v6l4 2',
                  'M21 12a9 9 0 11-18 0 9 9 0 0118 0M15 9a3 3 0 11-6 0 3 3 0 016 0M6 18q6-8 12 0',
                ]
export function IconoModulo({ modulo }: { modulo: string }) {
  const equivalencias: Record<string, string> = {
    'Escáner de códigos QR': 'Control QR',
    'Registro de entradas y salidas': 'Asistencia',
    'Mi horario y alimentación': 'Horarios',
    'Mi asistencia': 'Asistencia',
    'Credencial QR personal': 'Control QR',
  }
  const indice = nombres.indexOf(equivalencias[modulo] || modulo)
  const trazo = trazos[indice] || (modulo === 'Inicio'
    ? 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
    : 'M5 12h14m-6-6 6 6-6 6')
  return (
    <svg aria-hidden="true" width="21" height="21" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d={trazo} />
    </svg>
  )
}

export function Accesos({ modulos, ir }: { modulos: string[]; ir: (destino: string) => void }) {
  return (
    <section className="ux-accesos" aria-label="Acceso a módulos">
      {modulos.map((m) => (
        <button type="button" onClick={() => ir(m)} key={m}>
          <IconoModulo modulo={m} />
          <span>
            <strong>{m}</strong>
            {descripciones[m] && <small>{descripciones[m]}</small>}
          </span>
          <b aria-hidden="true">›</b>
        </button>
      ))}
    </section>
  )
}

/**
 * Cuenta jornadas y entradas por fecha de inicio durante los últimos siete días. Ambas series usan
 * la misma escala para que las alturas sean comparables.
 */
export function Actividad({ filas, hoy }: { filas: Jornada[]; hoy: string }) {
  const datos = Array.from({ length: 7 }, (_, i) => {
    const fecha = dia(new Date(Date.parse(hoy + 'T12:00:00-05:00') - (6 - i) * 86400000))
    const jornadas = filas.filter((f) => dia(f.inicio) === fecha)
    return { fecha, total: jornadas.length, entradas: jornadas.filter((f) => f.marcas.ENTRADA).length }
  })
  const max = Math.max(1, ...datos.map((d) => d.total))
  return (
    <section className="ux-grafico">
      <h3>Asistencia de los últimos 7 días</h3>
      <p>
        <i /> Programadas <i /> Con entrada
      </p>
      <div>
        {datos.map((d) => (
          <article key={d.fecha} title={d.fecha.split('-').reverse().join('/') + ' · ' + d.entradas + ' con entrada de ' + d.total}>
            <span>
              {d.entradas} / {d.total}
            </span>
            <div>
              <b style={{ height: (100 * d.total) / max + '%' }} />
              <b style={{ height: (100 * d.entradas) / max + '%' }} />
            </div>
            <small>
              {d.fecha.slice(-2)}/{d.fecha.slice(5, 7)}
            </small>
          </article>
        ))}
      </div>
    </section>
  )
}
