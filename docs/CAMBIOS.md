# Inventario de archivos

Comparación SHA-256 contra manifest.csv. Se omiten dependencias instaladas, configuración privada, salida compilada, cachés y este inventario. El archivo de respaldo conserva los nueve directorios históricos y ActualizarImportacion.cjs.

## Modificados (43)

- `.vscode/settings.json`
- `backend/.gitignore`
- `backend/app/core/database.py`
- `backend/app/core/dependencies.py`
- `backend/app/core/tokens.py`
- `backend/app/main.py`
- `backend/app/models/__init__.py`
- `backend/app/models/horario.py`
- `backend/app/models/pasante.py`
- `backend/app/routers/asistencia.py`
- `backend/app/routers/auth.py`
- `backend/app/routers/control_qr.py`
- `backend/app/routers/pasantes.py`
- `backend/app/routers/planificacion.py`
- `backend/app/routers/usuarios.py`
- `backend/app/schemas/asistencia.py`
- `backend/app/schemas/pasante.py`
- `backend/app/schemas/usuario.py`
- `backend/app/services/asistencia_service.py`
- `backend/app/services/auth_service.py`
- `backend/app/services/horario_service.py`
- `backend/app/services/pasante_service.py`
- `backend/app/services/sesion_service.py`
- `backend/app/services/usuario_service.py`
- `frontend/eslint.config.js`
- `frontend/index.html`
- `frontend/src/App.tsx`
- `frontend/src/components/TablaUsuarios.tsx`
- `frontend/src/pages/Asistencia.css`
- `frontend/src/pages/Asistencia.tsx`
- `frontend/src/pages/ControlQR.tsx`
- `frontend/src/pages/Dashboard.css`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Horarios.tsx`
- `frontend/src/pages/ImportarHorarios.tsx`
- `frontend/src/pages/Perfil.tsx`
- `frontend/src/pages/Usuario.tsx`
- `frontend/src/pages/pasante.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/services/asistenciaService.ts`
- `frontend/src/types/asistencia.ts`
- `frontend/src/types/pasante.ts`
- `frontend/tsconfig.json`

## Nuevos (37)

- `.gitignore`
- `INFORME.md`
- `README.md`
- `backend/.env.example`
- `backend/app/core/jwt_local.py`
- `backend/app/routers/gestion.py`
- `backend/app/services/documentos.py`
- `backend/app/services/foto.py`
- `backend/app/services/ocr.py`
- `backend/app/services/reportes.py`
- `backend/migrar.py`
- `backend/migrations/001_docencia.sql`
- `backend/migrations/002_turnos.sql`
- `backend/migrations/003_ventanas.sql`
- `backend/migrations/revertir.sql`
- `backend/preparar_pruebas.py`
- `backend/requirements-test.txt`
- `backend/requirements.txt`
- `backend/servir.py`
- `backend/tests/arranque.py`
- `backend/tests/integral.py`
- `backend/tests/navegacion.cjs`
- `backend/tests/navegacion.py`
- `backend/tests/reglas.py`
- `backend/tests/reinicio.py`
- `database/esquema.sql`
- `database/roles.sql`
- `docs/MANUAL.md`
- `docs/OPERACION.md`
- `docs/PRUEBAS.md`
- `docs/RUTAS.md`
- `frontend/src/components/Administrar.tsx`
- `frontend/src/components/CalendarioPersonal.tsx`
- `frontend/src/components/InicioDoc.tsx`
- `frontend/src/components/VistaSemanal.tsx`
- `frontend/src/pages/Auditoria.tsx`
- `frontend/src/pages/DocenciaUX.css`

## Revisión de claridad, diseño y validación

- Los avisos de fechas y alimentación señalan el campo correcto también al editar y con la aplicación integrada.
- La consulta de evidencias deja un solo registro en Auditoría.
- La aplicación integrada envía cabeceras de protección y evita que el navegador conserve una página anterior.
- Textos, estados, fechas e historial en lenguaje común: `frontend/src/services/textos.ts`.
- Directorio primero en Usuarios y Pasantes, próximo turno en el Inicio del pasante, días por botones y copia con campo de fecha en Horarios: `frontend/src/pages/Claridad.css` y sus componentes.
- Reglas de asistencia con explicación y los mismos límites que acepta el servidor.

## Reorganización del código · 29 de diciembre de 2026

Las listas anteriores conservan los nombres que tenían los archivos en su momento. La ubicación actual está en [ESTRUCTURA.md](ESTRUCTURA.md).

- Las pantallas de Asistencia y Horarios, de más de mil líneas cada una, se dividieron en archivos con una sola tarea. Se agruparon en `frontend/src/pages` por sección.
- Los estilos se reunieron en `frontend/src/estilos` con un orden explicado. Se quitaron los que no se usaban.
- `gestion.py` se repartió entre los módulos a los que pertenecía cada ruta. Las reglas pasaron de `routers` a `services`. Las direcciones y las respuestas de la API no cambiaron.
- Se retiraron los archivos de ejemplo de Vite, `probar_login.py` y una creación de tablas que ya cubre `database/esquema.sql`.
- Se añadió la ayuda «¿Cómo se usa?» en cada sección, el arranque con doble clic y el cambio de mes con flechas en Mi horario.
- «Restablecer» reemplaza a «Limpiar filtros» en Reportes. Las horas se escriben con coma decimal.
