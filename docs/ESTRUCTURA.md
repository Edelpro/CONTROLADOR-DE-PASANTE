# Qué hace cada parte del programa

Esta guía explica dónde está cada cosa. No hace falta saber programar para leer la primera parte.

## En pocas palabras

El programa tiene tres partes que trabajan juntas.

| Parte | Carpeta | Qué hace |
|---|---|---|
| Pantallas | `frontend` | Lo que ves en el navegador: botones, formularios y calendarios. |
| Servidor | `backend` | Recibe lo que haces en las pantallas, comprueba los permisos y las reglas, y guarda. |
| Base de datos | `database` y PostgreSQL | Donde quedan guardadas las personas, los turnos y las marcas. |

Ejemplo: el guardia confirma una entrada en la pantalla. El servidor comprueba el código, la persona, el turno y la hora. Si todo coincide, guarda la marca en la base de datos y la pantalla muestra el resultado.

## Carpetas principales

| Lugar | Para qué sirve |
|---|---|
| `Iniciar-Sistema.cmd` | Abre el sistema con doble clic. |
| `Administrar-Docencia.cmd` | Recupera el acceso o crea administradores desde el servidor. |
| `backend` | Código del servidor, cambios de la base y pruebas. |
| `frontend` | Código de las pantallas. |
| `database` | Estructura de la base, sin datos de personas. |
| `docs` | Manual, operación, pruebas, rutas y esta guía. |
| `postman` | Ejemplos para probar el servidor sin las pantallas. |

## Pantallas: `frontend/src`

| Carpeta | Contenido |
|---|---|
| `pages` | Una carpeta por sección del menú. |
| `components` | Piezas que se repiten: ventana, íconos, foto, paginador y ayuda. |
| `hooks` | Comportamientos compartidos: `useDatos` consulta y actualiza datos, `useCamara` maneja la cámara. |
| `services` | Comunicación con el servidor, fechas y textos. |
| `types` | Forma que tienen los datos que envía el servidor. |
| `estilos` | Colores, tamaños y adaptación al teléfono. `index.css` explica el orden. |

### Dónde está cada sección

| Sección | Archivo principal | Archivos que la acompañan |
|---|---|---|
| Entrada | `pages/Login.tsx` | |
| Menú y encabezado | `pages/Dashboard.tsx` | `components/Accesos.tsx`, `components/Ayuda.tsx` |
| Inicio de Docencia | `pages/asistencia/InicioDocencia.tsx` | `Actividad`, `ResumenReporte` |
| Inicio del guardia | `pages/asistencia/InicioGuardia.tsx` | `Indicadores` |
| Inicio del pasante | `pages/asistencia/InicioPasante.tsx` | `ProximoTurno` |
| Usuarios | `pages/usuarios/Usuarios.tsx` | `NuevoUsuario`, `TablaUsuarios`, `EditarCuenta` |
| Pasantes | `pages/pasantes/Pasantes.tsx` | `NuevaFicha`, `TablaPasantes`, `EditarFicha`, `CredencialQR` |
| Horarios | `pages/horarios/Horarios.tsx` | `ElegirPasante`, `VistaSemanal`, `Mes`, `AsignarTurno`, `DetalleTurno`, `Versiones`, `TiposDeTurno`, `ImportarHorarios` |
| Control QR | `pages/escaner/Escaner.tsx` | `Lector`, `Identidad`, `JornadasRecientes` |
| Registro de entradas y salidas | `pages/escaner/RegistroMovimientos.tsx` | |
| Credencial QR personal | `pages/escaner/CredencialPersonal.tsx` | |
| Asistencia y Mi asistencia | `pages/asistencia/ControlDiario.tsx` | `RelojJornada`, `Reloj`, `FiltrosConsulta`, `HistorialJornada`, `AjustarJornada`, `ReglasAsistencia` |
| Mi horario y alimentación | `pages/asistencia/MiHorario.tsx` | `CalendarioPersonal` |
| Reportes | `pages/asistencia/Reportes.tsx` | `ResumenReporte`, `TablaJornadas`, `FiltrosConsulta` |
| Auditoría | `pages/Auditoria.tsx` | |
| Mi perfil | `pages/Perfil.tsx` | |

Las cuentas y comprobaciones que no se ven están separadas de las pantallas: `horarios/reglasTurno.ts` avisa si un turno no se puede asignar, `horarios/lecturaArchivo.ts` interpreta los archivos cargados y `asistencia/tiempos.ts` calcula el reloj.

## Servidor: `backend/app`

Cada pedido recorre las carpetas en este orden.

| Orden | Carpeta | Qué hace |
|---|---|---|
| 1 | `routers` | Recibe el pedido y comprueba el rol. |
| 2 | `schemas` | Comprueba que los datos estén completos y bien escritos. |
| 3 | `services` | Aplica las reglas de Docencia y guarda. |
| 4 | `models` | Describe las tablas de la base. |
| Apoyo | `core` | Conexión, sesiones, contraseñas, zona horaria y mensajes de error. |

### Dónde está cada regla

| Tema | Archivo en `services` |
|---|---|
| Entrada al sistema y bloqueo por intentos | `auth_service.py`, `sesion_service.py` |
| Cuentas y contraseñas | `usuario_service.py` |
| Fichas de pasantes | `pasante_service.py` |
| Asignar, editar y eliminar turnos | `horario_service.py` |
| Tipos de turno | `catalogo_service.py` |
| Cargar archivos y publicar | `planificacion_service.py`, `documentos.py`, `ocr.py` |
| Emitir, reemplazar y desactivar el código | `credencial_service.py` |
| Registrar entrada, comida y salida | `marcacion_service.py` |
| Calcular horas, atrasos y ausencias | `asistencia_service.py` |
| Corregir o justificar y cambiar las reglas | `ajuste_service.py` |
| Cifras del Inicio | `panel_service.py` |
| Descargas en Excel, PDF y CSV | `reportes.py` |
| Registro de cambios | `auditoria_service.py` |

## Quiero cambiar algo, ¿dónde lo hago?

| Cambio | Lugar |
|---|---|
| Un texto de ayuda o la descripción de una sección | `frontend/src/services/modulos.ts` |
| El significado de una palabra del glosario | `frontend/src/services/modulos.ts` |
| Las secciones que ve cada rol | `frontend/src/services/roles.ts` |
| Los colores generales | `frontend/src/estilos/base.css` |
| Los minutos de tolerancia | En el programa: Asistencia, «Reglas de asistencia» |
| Los tipos de turno | En el programa: Horarios, «Tipos de turno» |
| La estructura de la base | Un archivo nuevo y numerado en `backend/migrations` |

Quitar una sección del menú no quita el permiso. Los permisos se comprueban en el servidor, en `backend/app/core/dependencies.py` y en cada archivo de `routers`.

Después de cambiar las pantallas hay que compilar con `npm.cmd run build`. Después de cambiar el servidor hay que reiniciarlo.
