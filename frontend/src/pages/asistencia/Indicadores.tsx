const nombres: Record<string, string> = {
  Programadas: 'Turnos programados',
  Finalizada: 'Turnos terminados',
  Ausente: 'Ausencias',
  Incompleta: 'Turnos incompletos',
  Presente: 'Presentes ahora',
  'En alimentación': 'Comiendo ahora',
  Puntual: 'Entradas puntuales',
  Atrasado: 'Entradas con atraso',
  'Horas registradas': 'Horas cumplidas',
  'Balance cerrado (h)': 'Diferencia de horas',
  'Publicados hoy': 'Turnos de hoy',
}

/** Cifras en tarjetas. Las que no son principales quedan en un bloque que se despliega. */
export default function Indicadores({ valores, principales }: { valores: Record<string, number>; principales?: string[] }) {
  const visibles = principales?.filter((k) => k in valores) ?? Object.keys(valores)
  const otros = Object.entries(valores).filter(([k]) => !visibles.includes(k))
  return (
    <section className="ux-resumen" aria-label="Indicadores">
      <div className="doc-metricas">
        {visibles.map((k) => (
          <article key={k}>
            <span>{nombres[k] ?? k}</span>
            <strong>{valores[k].toLocaleString('es-EC')}</strong>
          </article>
        ))}
      </div>
      {otros.length > 0 && (
        <details className="ux-mas">
          <summary>Ver todos los indicadores</summary>
          <Indicadores valores={Object.fromEntries(otros)} />
        </details>
      )}
    </section>
  )
}
