# Control de internos HGLPS · Informe de entrega local

Departamento de Docencia · Hospital General Dr. Liborio Panchana Sotomayor<br>
26/12/2026 · Proyecto de trabajo local

## Inicio

El enlace de esta computadora es [Control de internos](http://127.0.0.1:8017/). Inicia sesión con tu cuenta habitual. Si el proceso se detuvo, abre PowerShell y ejecuta las dos líneas siguientes.

```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -B -m uvicorn servir:local --host 127.0.0.1 --port 8017 --no-access-log
```

Usa Ctrl+C para cerrar la instancia iniciada desde esa terminal. [README](README.md) describe la instalación, los puertos alternativos de desarrollo y el inicio por separado. El equipo de prueba utilizó Windows, Python 3.14.6, PostgreSQL 19, Node.js 24.15.0 y Chrome. El servidor integrado entrega la compilación de Vite y la API bajo /api.

## Qué cambió

- **Inicio.** Accesos por módulo y perfil, indicadores de la base, distribución de pasantes y accesos de operación. Docencia consulta planificación y novedades. Guardia ve sus movimientos y rechazos. El pasante accede a su calendario y credencial.
- **Horarios.** Vistas mensual, semanal y diaria, selección de pasante y servicio, turnos con colores, asignación en diálogo, días adicionales, alimentación, copia, ajustes, versiones, cancelación y publicación. El usuario ve las fechas de vigencia y recibe avisos por días repetidos, fechas fuera de período o intervalos ocupados.
- **Importación.** Plantilla, previsualización y validación transaccional. Excel, CSV, Word DOCX y PDF con lectura de escaneos. La publicación es una acción posterior. Los códigos desconocidos requieren revisión.
- **Asistencia.** Consulta independiente del lector. El cálculo utiliza horarios publicados y las marcas de la jornada en America/Guayaquil. Se distinguen jornada y puntualidad. Las pausas sin retorno y las fichas incompletas quedan identificadas. Las correcciones guardan motivo, responsable, versión y evidencia cuando se adjunta.
- **Reportes.** Período, filtros, indicadores, movimientos y cumplimiento. Descarga XLSX, CSV o PDF y vista de impresión. El reporte y la tabla utilizan la misma consulta.
- **Usuarios, pasantes y perfil.** Validación de cédula, contacto, fotografía, estado, rol, contraseña, período y datos académicos. Las universidades, carreras y servicios se alimentan de opciones iniciales y fichas. Se pueden incorporar valores al editar la ficha. El catálogo independiente administra tipos de turno.
- **Control QR.** Credencial renovable, comprobación de sesión y turno, hora de servidor, bloqueo de registros concurrentes, caducidad y rechazo de reutilización. Se conservaron las tablas doc_qr y doc_marcas. El sistema usa ENTRADA, SALIDA, COMIDA, RETORNO para mantener compatibilidad con PostgreSQL.
- **Permisos y mensajes.** Sesiones con JWT, revocación, bloqueo de intentos, revisión de roles en el servidor, avisos de validación y manejo de errores de conexión y persistencia. El detalle de permisos está en [Rutas](docs/RUTAS.md). El manual describe el uso para [administradores, guardias y pasantes](docs/MANUAL.md).

## Hallazgos y correcciones

Los siete archivos de Asistencia estaban vacíos. Se implementaron las consultas, cálculos y vistas sobre los movimientos disponibles. En las pruebas de interfaz, la primera versión del modal accedía a la fecha antes de inicializarla. Se corrigió el orden de lectura y se repitió el guardado completo. Se dividió la carga de páginas y exportadores. La compilación final pasó sin advertencias por tamaño de paquetes.

La raíz contenía nueve copias antiguas con dependencias relativas incompletas y el instalador ActualizarImportacion.cjs, capaz de sobrescribir fuentes. La revisión de referencias y de la configuración de TypeScript y ESLint situó el análisis activo dentro del frontend. La raíz carecía de repositorio Git. El color del explorador anterior de VS Code no pudo atribuirse a una extensión específica. Se acotaron las exclusiones de copias y del editor y se archivaron los originales fuera de la carpeta de trabajo.

## Respaldo y migración

El respaldo local contiene el inventario manifest.csv, 126 archivos cotejados por SHA-256 y el directorio historico con las nueve carpetas y el instalador trasladados. El volcado institucional.dump corresponde al estado previo y actualizado.dump al posterior. Los hashes se encuentran en integridad.txt. La estructura se restauró para ensayos en una base separada. La restauración integral con datos debe ensayarse en un destino autorizado. [Operación y recuperación](docs/OPERACION.md).

Se aplicaron las siguientes ampliaciones dentro de transacciones.

1. `001_docencia.sql` añade reglas, ajustes, rechazos y el grupo académico.
2. `002_turnos.sql` incorpora el historial de versiones de horarios.
3. `003_ventanas.sql` añade el límite de entrada y la tolerancia de retorno.

La revisión automática rechazó una propuesta de sustituir la restricción única por pasante e inicio. Se mantuvo la restricción original. Las nuevas versiones se asocian al mismo registro. Se cotejaron las nueve tablas originales antes de confirmar la transacción y tras reconectar. Coincidieron los datos originales, incluidos seis usuarios, una ficha, cuatro tipos de turno y dos horarios en borrador. Al corte había cero marcas. Los indicadores se alimentan de jornadas publicadas y sus movimientos. Las ampliaciones permiten volver a la versión anterior del código conservando las tablas nuevas. El procedimiento de recuperación contempla una base independiente.

## Evidencia de pruebas

| Comprobación | Resultado |
|---|---|
| Frontend | ESLint y compilación de TypeScript y Vite correctos. |
| Backend | Compilación Python, dependencias y comprobación de importaciones y nombres correctas. Seis pruebas de reglas aprobadas. |
| Inicio local | HTTP 200 en inicio, Swagger y OpenAPI. 31 rutas con 35 operaciones. Asistencia y Usuarios devuelven 401 sin sesión. |
| PostgreSQL de ensayo | Alta y ficha, validación de lote con reversión, guardia de 24 h, publicación, QR, cuatro movimientos, rechazo de reutilización y control de acceso entre roles. |
| Asistencia y exportación | Cálculos de pausa nocturna, tolerancias, horas incompletas, ajustes con PDF, conflicto de versión, permisos, auditoría y generación de PDF, Excel y CSV. |
| Persistencia | Dos procesos Uvicorn sucesivos coincidieron con los recuentos iniciales de cinco tablas de la base de ensayo. |
| Navegación | Nueve vistas de administración a 390, 820 y 1440 px. Cero excepciones de página y cero desbordamiento horizontal del documento en las 27 combinaciones. Acceso de guardia y pasante comprobado en escritorio. |
| Formularios | Acceso inválido, correo, fechas de reporte, cambio de vista, selección de pasante, cierre con Escape, borrador guardado, días repetidos y rechazo de solapamiento. |
| Archivos y lectura | CSV, XLS y XLSX en navegador. DOCX, PDF estructurado y escaneo sintético en API. Entrada por teclado para simular el lector. |

Los datos de estos recorridos son de prueba y permanecen en una base separada. [Repetir las pruebas](docs/PRUEBAS.md). [Inventario de archivos](docs/CAMBIOS.md).

## Límites y decisiones que requieren validación en sede

- El OCR confundió un dígito en una muestra escaneada. Comparar la transcripción con el original, confirmar la identidad y revisar columnas antes de guardar.
- Probar la cámara física, los permisos móviles, el lector USB real y la impresión en el equipo de destino. La instancia verificada escucha en loopback. El despliegue de red y el certificado HTTPS interno quedan a cargo de TI.
- Docencia debe validar ventanas, alimentación y tolerancias. Los valores iniciales son configurables. Cambiar la tolerancia puede modificar la clasificación de consultas históricas.
- Las altas y cambios de rol de uso cotidiano están limitados a guardias y pasantes. El administrador inicial se configura durante la instalación. Los catálogos académicos se amplían desde las fichas y carecen de un panel independiente para renombrar opciones de forma masiva.
- Se probó el manejo de errores en los recorridos indicados. Quedan por verificar las combinaciones de fallos de red en cada formulario y la carga concurrente de toda la sede.
- La revisión automática bloqueó la instalación adicional de Playwright desde el registro externo. Se usó el módulo local disponible con Chrome. TestClient produjo una advertencia de compatibilidad futura de Starlette con httpx durante las pruebas.
