# Control de internos · Docencia

Hospital General Dr. Liborio Panchana Sotomayor<br>
Santa Elena, Ecuador · FastAPI, SQLAlchemy y PostgreSQL · React y TypeScript con Vite

## Abrir el proyecto en esta computadora

Abre PowerShell en la carpeta del proyecto. En una instalación nueva, completa primero los pasos de preparación y compilación indicados más abajo. Para ejecutar el sistema integrado, utiliza una sola terminal.

```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -m uvicorn servir:local --host 127.0.0.1 --port 8017 --no-access-log
```

Abre [Inicio](http://127.0.0.1:8017/) o [Swagger local](http://127.0.0.1:8017/api/docs) y utiliza una cuenta institucional existente. Ctrl+C detiene la instancia que acabas de iniciar. Cada cambio en el código del backend requiere reiniciar ese proceso. Para renovar la interfaz compilada, ejecuta `npm.cmd run build` en frontend.

Para desarrollar con recarga automática abre dos terminales de PowerShell.

```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --no-access-log
```

```powershell
Set-Location .\frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

En desarrollo usa [Vite](http://127.0.0.1:5173) y [Swagger](http://127.0.0.1:8000/docs). Vite reenvía /api al backend. Si hay un proceso anterior en los mismos puertos, identifica su propietario antes de reiniciarlo. No ejecutes simultáneamente la compilación integrada y otro despliegue contra versiones incompatibles de la base.

## Preparar otra computadora

1. Usa el mismo código, una instalación compatible de Python, Node.js con npm y PostgreSQL. El entorno comprobado y las versiones están en [el informe](INFORME.md). Obtén las dependencias del repositorio autorizado por la institución o de una caché local verificada.
2. Restaura una copia autorizada en una base nueva. Para una instalación vacía, crea una base independiente UTF-8. Importa `database/esquema.sql` desde psql, con el rol propietario de la estructura, y carga los tres roles autorizados mediante `database/roles.sql`. El esquema es DDL sin información personal. Las credenciales de conexión las administra el responsable de PostgreSQL.
3. En backend crea el entorno y copia la plantilla de configuración únicamente si aún falta el archivo local. Completa los campos localmente. La aplicación genera al iniciar sesión el archivo binario de firma local. Restringe el acceso de lectura al usuario de servicio y al administrador de respaldos. Mantén la misma clave para todos los procesos de la instalación.

```powershell
Set-Location backend
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

4. Con la base correcta configurada, respalda antes de migrar. Usa la cuenta designada para migraciones. `migrar.py` ejecuta los scripts numerados dentro de una sola transacción y se puede repetir. Utiliza `crear_admin.py` exclusivamente en instalaciones nuevas que carezcan de administrador. Recibe los datos interactivos. Evita guardarlos en el historial.

```powershell
.\.venv\Scripts\python.exe migrar.py --institucional
.\.venv\Scripts\python.exe crear_admin.py
Set-Location ..\frontend
npm.cmd ci
npm.cmd run build
npm.cmd run lint
```

5. Inicia el servidor con las instrucciones locales. Revisa la zona horaria y el catálogo desde Horarios antes de publicar.

## Acceso de Docencia en el servidor

Desde la carpeta del proyecto, haz clic derecho en **Administrar-Docencia.cmd** y selecciona **Ejecutar como administrador** en Windows. El acceso de administrador de Windows autoriza el mantenimiento local. El administrador de Docencia autoriza las cuentas adicionales. Comprueba el nombre de la base y el estado del administrador. El programa utiliza la conexión de backend/.env. Restringe el acceso a esa carpeta y a la consola al personal autorizado para administrar PostgreSQL.

- **1. Recuperar acceso.** Para una cuenta existente y activa introduce su alias o cédula y el correo registrado. Escribe RESTABLECER, indica el nuevo usuario o pulsa Enter para conservar el actual y escribe la nueva contraseña dos veces. Se conservan la cédula, la ficha y el historial. La operación cierra las sesiones anteriores y elimina el bloqueo temporal. Queda registrada en Auditoría.
- **2. Crear primer administrador.** Disponible solo en instalaciones sin administrador. Un administrador inactivo también impide crear otro. Revisa esas bajas con el responsable de PostgreSQL.
- **3. Completar roles.** Ejecuta database/roles.sql sobre el esquema existente. Agrega únicamente los roles ausentes y conserva los que estén desactivados. Vuelve a abrir el menú después de completar el catálogo.
- **4. Crear otro administrador.** Autoriza el alta con el usuario y la contraseña de un administrador activo. Ingresa los datos de la otra persona, con una cédula y un correo propios. Confirma con AUTORIZAR. El alta queda vinculada al administrador que la autorizó. Cada administrador tiene los mismos permisos de Docencia.

El menú es local. El formulario web de Usuarios requiere una sesión de administrador y solo permite altas de GUARDIA y PASANTE. Las contraseñas se introducen de forma oculta en la consola. Evita guardarlas en archivos SQL o incluirlas en el repositorio.

Para consultar el estado desde PowerShell sin modificar datos, abre backend y ejecuta `.\.venv\Scripts\python.exe crear_admin.py --estado`.

## Organización del código

- [La API](backend/app/main.py) registra las rutas de cada módulo. Los servicios calculan jornadas, horarios y reportes. Los cambios de estructura se versionan en [backend/migrations](backend/migrations).
- [Dashboard](frontend/src/pages/Dashboard.tsx) utiliza el [menú de cada rol](frontend/src/services/roles.ts). La API verifica los permisos de cada operación.
- [Asistencia](frontend/src/pages/Asistencia.tsx) coordina los filtros y la actualización. [ResumenReporte](frontend/src/components/ResumenReporte.tsx) muestra agrupaciones y totales. El [servicio de asistencia](frontend/src/services/asistenciaService.ts) reúne las fechas locales y las marcas por turno.

## Ayuda y operación

- [Manual para los tres roles](docs/MANUAL.md).
- [Datos, recuperación, despliegue y HTTPS](docs/OPERACION.md).
- [Rutas por perfil](docs/RUTAS.md).
- [Pruebas reproducibles](docs/PRUEBAS.md).
- [Resultados, migraciones y límites técnicos](INFORME.md).
