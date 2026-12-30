type Props = {
  /** Página visible. La primera es la 0. */
  pagina: number
  cambiar: (pagina: number) => void
  /** Número de páginas, si se conoce. */
  paginas?: number
  /** Indica si hay más datos cuando no se conoce el total. */
  haySiguiente?: boolean
}

/** Botones Anterior y Siguiente. Desaparecen cuando todo cabe en una página. */
export default function Paginador({ pagina, cambiar, paginas, haySiguiente }: Props) {
  const siguiente = paginas === undefined ? !!haySiguiente : pagina + 1 < paginas
  if (!pagina && !siguiente) return null
  return (
    <div className="doc-form paginador-lista">
      <button type="button" className="doc-btn" disabled={!pagina} onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span>Página {pagina + 1}{paginas ? ' de ' + paginas : ''}</span>
      <button type="button" className="doc-btn" disabled={!siguiente} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </div>
  )
}
