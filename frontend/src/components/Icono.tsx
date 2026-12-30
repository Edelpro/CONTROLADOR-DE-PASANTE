/** Dibujos de línea que usa toda la aplicación. Cada nombre corresponde a un trazo de 24 por 24. */
const trazos: Record<string, string> = {
  // Secciones del menú
  inicio: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  personas: 'M4 20v-2a5 5 0 0110 0v2M13 7a4 4 0 11-8 0 4 4 0 018 0M16 5q6 4 0 8M17 15q4 1 4 6',
  birrete: 'M2 9l10-6 10 6-10 5zM6 12v5q6 5 12 0v-5M22 9v8',
  calendario: 'M3 5h18v16H3zM3 10h18M8 2v6m8-6v6M7 14h4m2 0h4',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM15 14h3v3h3v4h-3M14 18v3',
  visto: 'M4 4h16v16H4zM8 12l3 3 6-7',
  barras: 'M3 20h18M6 16V9m6 7V4m6 12v-5',
  historial: 'M3 12a9 9 0 109-9M3 4v8h8M12 7v6l4 2',
  perfil: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0M15 9a3 3 0 11-6 0 3 3 0 016 0M6 18q6-8 12 0',
  // Botones y avisos
  actualizar: 'M20 5v5h-5M4 19v-5h5M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
  camara: 'M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  credencial: 'M2 4h20v16H2z M14 10h5m-5 4h4M5 16q3-5 6 0M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  escaner: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M3 12h18',
  escudo: 'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6',
  lista: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  persona: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  pregunta: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17.5v.1',
  reloj: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  subir: 'M4 14v6h16v-6M12 16V4M7 9l5-5 5 5',
  usb: 'M7 3h10v6H7z M5 9h14v5l-4 4H9l-4-4zM12 18v4M10 6v1m4-1v1',
}

export default function Icono({ nombre, tamano = 20 }: { nombre: string; tamano?: number }) {
  return (
    <svg aria-hidden="true" width={tamano} height={tamano} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={trazos[nombre]} />
    </svg>
  )
}
