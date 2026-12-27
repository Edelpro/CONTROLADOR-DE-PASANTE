# PostgreSQL y operación en la red hospitalaria

La aplicación utiliza la hora del servidor y la zona America/Guayaquil. Sincroniza los relojes de los puestos de control y de PostgreSQL. La hora indicada por el teléfono sirve de orientación para renovar la credencial.

## Control de acceso

La plantilla de conexión está en backend. Conserva la configuración existente y el archivo oculto de firma local. Restringe la lectura al usuario de servicio y al administrador de respaldos. Usa la misma clave en todos los procesos de una instalación. Rotar la firma invalida los JWT firmados con la clave anterior. Los permisos y la vigencia de la sesión también se verifican en PostgreSQL.

Separa el propietario de las migraciones de la cuenta de ejecución. Verifica los permisos de tablas y secuencias. Limita la escritura sobre ajustes, reglas, versiones, marcas y auditoría a las operaciones necesarias. Mantén la información de Docencia en su base separada. Registra únicamente datos académicos y administrativos pertinentes.

## Copias de seguridad y recuperación

La copia anterior al cambio está en la carpeta externa indicada en INFORME.md. El archivo institucional.dump corresponde al estado inicial. El archivo actualizado.dump corresponde a la ampliación del esquema. El primero incluye la información previa, y el segundo añade la estructura para asistencia y versiones. Confirma su identidad con el archivo de comprobación SHA-256.

1. Detén temporalmente las asignaciones y las lecturas. Revisa las sesiones abiertas con pgAdmin y registra la fecha del corte.
2. Desde pgAdmin elige la base correcta y Backup. Elige formato Custom, estructura y datos. Selecciona una ruta nueva con acceso restringido y almacenamiento cifrado. Guarda la configuración, firma y código en un respaldo protegido del mismo corte.
3. Verifica con las utilidades de PostgreSQL. El siguiente bloque solicita la ubicación local, calcula el hash y comprueba la lectura del índice sin mostrar contenido de las tablas.

```powershell
$archivo = Read-Host "Ubicación del respaldo autorizado"
Get-FileHash -LiteralPath $archivo -Algorithm SHA256
& "C:\Program Files\PostgreSQL\19\bin\pg_restore.exe" --list $archivo | Measure-Object
```

4. Registra el hash, fecha, operador y resultado. Los respaldos pueden contener credenciales cifradas, sesiones, fotografías y justificativos. Almacénalos fuera de la raíz de publicación. Define con TI y Docencia frecuencia, plazo de conservación y custodios. Valida periódicamente la recuperación.
5. Para recuperar, crea otra base vacía de acceso restringido. Usa Restore de pgAdmin, el archivo Custom y la opción de limpieza de objetos desactivada. Si el propietario es distinto, adapta propietarios y privilegios a los de la base receptora.
6. Comprueba integridad, roles, usuarios, pasantes, horarios y marcas en otra instancia, con un puerto distinto. Conserva el original. Concilia las operaciones posteriores al respaldo antes de conmutar.
7. Para el retorno funcional restaura los archivos anteriores en una carpeta independiente y comprueba las consultas de migrations/revertir.sql. Las tres ampliaciones son aditivas. Los módulos anteriores pueden ignorar sus objetos conservando la evidencia. Las justificaciones y ajustes se rectifican con una nueva acción motivada que preserve el historial.
8. El programa migrar.py ejecuta por orden los scripts numerados de backend/migrations en una sola transacción. Usa --prueba para el destino de ensayos y --institucional únicamente con el respaldo validado y acceso de mantenimiento. Se conservó la restricción original de inicio único por pasante.

## HTTPS en la red interna

Para móviles, solicita a TI un nombre DNS interno y un certificado que cubra ese nombre, emitido por una autoridad de confianza instalada en los teléfonos institucionales. Configura la cadena completa y la renovación. Verifica que el navegador muestre conexión segura y permita la cámara.

Para la red hospitalaria utiliza el servidor integrado de este proyecto en loopback, sin recarga y con un servicio administrado. Coloca delante un proxy HTTPS institucional, limita el acceso a las redes autorizadas y conserva el prefijo /api. El frontend compilado y la API utilizan el mismo origen. Evita publicar la raíz del proyecto, los volcados de PostgreSQL y las herramientas de desarrollo.

Ejemplo de proxy para adaptar con el nombre y certificado internos. Las rutas son marcadores.

```nginx
server {
    listen 443 ssl;
    server_name docencia.interno.example;
    ssl_certificate /ruta/institucional/cadena.pem;
    ssl_certificate_key /ruta/institucional/privada.pem;
    client_max_body_size 6m;
    add_header Permissions-Policy "camera=(self), microphone=(), geolocation=()" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
    location ~ ^/api/(docs|redoc|openapi\.json) { return 403; }
    location / {
        proxy_pass http://127.0.0.1:8017;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 120s;
        access_log off;
    }
}
```

Restringe el puerto 443 a las redes acordadas. Limita el acceso a PostgreSQL al servidor de aplicación y a los puestos de administración. Evita registrar cuerpos de peticiones, credenciales y cadenas de consulta con información de identificación. Aplica límites de solicitudes de acceso por origen en el proxy.

## Verificación de puesta en servicio

Usa equipos y cuentas de prueba. Comprueba el selector de cámara del teléfono, permiso denegado, luz deficiente y cámara posterior. Para el lector físico verifica distribución de teclado, guiones, guiones bajos y finalizador Enter. Prueba la renovación con código caducado y la consulta después del escaneo. Confirma en un equipo distinto que el movimiento solo apareció una vez. El guardia debe cotejar al titular antes de confirmar cualquier movimiento.



## Credenciales permanentes

Antes de iniciar la nueva versión, aplica también la migración aditiva 004_credencial.sql. Las credenciales temporales anteriores conservan su vencimiento. Cada titular tiene una sola fila en doc_qr. Un movimiento confirmado conserva el QR permanente. La versión evita cambios simultáneos sobre una ficha desactualizada. Los movimientos se autorizan por jornada y requieren confirmación de identidad.

La primera emisión crea el archivo privado backend/.qr.local. Respalda esa clave en almacenamiento cifrado con acceso restringido y consérvala en la restauración del mismo entorno. Compártela solo entre los procesos autorizados de esa instancia. Una reinstalación sin la clave impide mostrar los códigos existentes. La sustitución desde Pasantes permite emitir otra credencial e invalida la copia previa. Mantén la base de ensayos y sus archivos de firma separados.
