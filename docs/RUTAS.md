# Rutas y permisos

En el servidor integrado, anteponer /api a las rutas de esta tabla. En la ejecución de desarrollo con Uvicorn directo, usar las rutas indicadas. Swagger expone tipos, cuerpos, ejemplos de estructura y respuestas.

| Operación | Rutas | Acceso |
|---|---|---|
| Estado y autenticación | GET /, POST /login | Público |
| Sesión | GET /me, PUT /me/password, POST /logout | Titular autenticado |
| Roles | GET /roles | Administrador |
| Directorio y cuentas | GET y POST /usuarios, PUT /usuarios/{id}, GET /usuarios/{id}/foto | Administrador |
| Fichas | GET y POST /pasantes, PUT /pasantes/{id} | Administrador |
| Calendario administrativo | GET y POST /horarios, PUT /horarios/{id}, POST /horarios/{id}/cancelar, GET /horarios/{id}/versiones | Administrador |
| Catálogo | GET /horarios/tipos, GET y POST /catalogo | Administrador |
| Carga y publicación | POST /planificacion/extraer, /planificacion/importar y /planificacion/publicar | Administrador |
| Credencial personal | GET /control-qr/credencial | Pasante. Muestra su propio QR vigente y la siguiente jornada |
| Administración del QR | GET y POST /control-qr/pasantes/{id}/qr | Solo administrador. Usar la versión leída para emitir, reemplazar o desactivar |
| Emisión anterior | POST /control-qr/emitir | Devuelve 403. La emisión requiere administración |
| Validación y marcas | POST /control-qr/consultar y /control-qr/registrar | Guardia y administrador |
| Historial | GET /control-qr/historial | Administración ve el registro reciente. El guardia ve sus operaciones y el pasante sus jornadas |
| Jornada publicada | GET /asistencia | Administrador o pasante. El servidor restringe la consulta del pasante al usuario de sesión |
| Ajustes | POST /asistencia/{id}/ajustes, GET /asistencia/evidencia/{id}, PUT /asistencia/reglas | Administrador |
| Indicadores | GET /panel | Administrador y guardia con métricas por rol |
| Reportes | GET /reportes/{formato} | Administrador. Formatos xlsx, pdf y csv |
| Auditoría | GET /auditoria | Administrador, paginado |

## Diagnóstico

- 401 indica que debes entrar nuevamente. La contraseña incorrecta y el bloqueo producen el mismo mensaje de acceso.
- 403 indica que la cuenta o el rol carece del permiso requerido. Revisa el rol y su activación.
- 409 indica un conflicto. Actualiza la ficha o el mes y revisa si otro usuario ya completó la operación. Una credencial desactivada requiere nueva emisión administrativa.
- 422 identifica valores incompatibles. Revisa el mensaje de la jornada, el usuario o la columna y corrige el formulario.
- 500 o 503 indican que el servidor no pudo confirmar el resultado. Comprueba la consulta antes de reenviar.

Los valores del filtro se transmiten en la consulta de asistencia. Evita registros de acceso que incluyan búsquedas. Los informes y archivos de evidencia se entregan a usuarios autorizados. La interfaz recupera por separado cada PDF de evidencia.
