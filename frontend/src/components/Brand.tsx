function Logo() {
  return <svg className="brand-mark" viewBox="0 0 64 64" role="img" aria-label="Logotipo provisional de Docencia"><rect width="64" height="64" rx="17" fill="#294C40"/><path d="M13 40V22l19 9 19-9v18L32 51Z" fill="none" stroke="#e7dfc5" strokeWidth="2.5" strokeLinejoin="round"/><path d="M32 31v20M32 8v16M24 16h16" stroke="#C5A14A" strokeWidth="4" strokeLinecap="round"/><path d="M18 28v9l9 5M46 28v9l-9 5" stroke="#e7dfc5" strokeWidth="2" fill="none" strokeLinecap="round"/></svg>
}
/** Logotipo y nombre del sistema. */
export default function Brand() {
  return <div className="brand"><Logo/><div><strong>CONTROL DE INTERNOS</strong><span>Departamento de Docencia</span></div></div>
}
