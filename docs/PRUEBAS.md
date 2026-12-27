# Pruebas de regresión

Ejecutar desde la carpeta del proyecto. Las cuentas generadas y los archivos de muestra son sintéticos. La configuración de pruebas exige que el destino tenga el prefijo de pruebas y sea distinto de la base institucional. Revisa el destino antes de ejecutar. Conserva la base de ensayos para poder auditar las operaciones y repetir la prueba de persistencia.

## Frontend

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd run build
Set-Location ..\backend
```

## PostgreSQL y FastAPI

En esta estación ya existe la base de prueba. Para un equipo nuevo, prepara el esquema con el administrador de PostgreSQL y usa un propietario autorizado para crear una base de ensayo. El preparador carga la estructura, los roles y los códigos de turno. No copia filas institucionales. Para una instalación nueva de pruebas usa las dependencias de requirements-test.txt.

```powershell
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe preparar_pruebas.py
.\.venv\Scripts\python.exe migrar.py --prueba
.\.venv\Scripts\python.exe tests\reglas.py
.\.venv\Scripts\python.exe tests\integral.py
.\.venv\Scripts\python.exe tests\reinicio.py
```

- **Reglas** verifica la ausencia, una jornada futura, tolerancia exacta y excedida, jornada de 24 horas, pausa nocturna, marcas incompletas y cédulas incorrectas. También comprueba el resumen sin jornadas, los turnos abiertos, los saldos cerrados y las marcas simultáneas.
- **Integral** prueba las rutas HTTP contra PostgreSQL, incluidas cuentas de los tres roles, filtros y aislamiento personal. Crea turnos, comprueba períodos, valida rollback del lote, publica y registra los cuatro movimientos. Envía dos registros concurrentes del mismo QR, comprueba que un QR permanente permita cuatro movimientos, rechaza repetir la misma marca y prueba reemplazo, desactivación y permisos. Prueba ajustes, versión obsoleta, evidencia PDF y descargas. Comprueba Word, PDF estructurado, OCR sintético, edición de turno, versiones de cancelación, alta posterior, auditoría y revocación de sesiones.
- **Reinicio** crea dos procesos Uvicorn consecutivos en loopback con puertos temporales, revisa Swagger, OpenAPI y la aplicación compilada y coteja cinco tablas antes y después.
- Las pruebas conservan las filas identificadas en el entorno de ensayo y generan cuentas distintas en cada corrida. Deben ejecutarse sobre una base dedicada a QA con acceso restringido.

## Navegación y formularios

El script usa el módulo de Playwright disponible para Node.js y Chrome local. El equipo de pruebas debe tener Playwright accesible en su entorno de herramientas. La interfaz de producción utiliza sus dependencias originales. Ejecuta desde backend con la compilación del frontend ya generada. Si Playwright está en una carpeta externa, define NODE_PATH con la ruta al directorio node_modules de las herramientas. El navegador usado es Google Chrome en su ubicación estándar de Windows.

```powershell
.\.venv\Scripts\python.exe tests\navegacion.py
```

La prueba valida el cierre del menú con Escape y comprueba que al editar un informe se retire la exportación anterior hasta aplicar los filtros. Usa las vistas de 390, 820 y 1440 px. Verifica la respuesta de acceso inválido, navegación por rol, alertas, desbordamiento horizontal de la página, el selector de Vista, el formulario modal, apertura y cierre, descarga de plantillas, CSV y ambos formatos de Excel. El lector por teclado se automatiza sin imprimir la credencial. Las entradas y las credenciales se generan de nuevo en cada ejecución.

## Criterios de aceptación en sede

Usa equipos y cuentas de ensayo aprobados. En un móvil comprueba permiso concedido y denegado, selección de cámara y luz insuficiente. En un puesto con lector USB comprueba la distribución de teclado y la tecla Enter automática. En producción mantén protegidos los archivos exportados y revisa el PDF impreso según el papel y la impresora de la unidad.
