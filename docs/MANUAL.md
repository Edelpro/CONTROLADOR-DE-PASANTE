# Guía rápida del Departamento de Docencia

## Ayuda dentro del programa

Cada sección tiene arriba el botón «¿Cómo se usa?». Muestra los pasos en orden y un glosario con las palabras del sistema, como borrador, jornada o salida pendiente.

Para abrir el sistema en el equipo donde está instalado, haz doble clic en Iniciar-Sistema.cmd.

## Acceso y mensajes

Usa tu cédula de diez dígitos con el cero inicial cuando corresponda. Las cuentas de administración previamente configuradas pueden utilizar su alias. La opción Mostrar permite verificar la escritura de la clave. Ante un bloqueo por intentos repetidos, espera el período de bloqueo. Mi perfil permite cambiar la clave y cierra las sesiones de la cuenta.

Al cerrar el navegador o caducar la sesión, inicia sesión nuevamente. Si aparece un error de conexión después de pulsar Guardar, actualiza la lista y comprueba si la operación quedó registrada antes de repetirla.

## Administración

En Usuarios y en Pasantes aparece primero el directorio. Para agregar a alguien pulsa «Nuevo usuario» o «Nueva ficha».

1. En Usuarios, busca la cédula para comprobar que no haya una cuenta previa. Registra nombre, apellido, correo y rol, confirma la operación y comprueba el estado. Utiliza Editar para modificar la cuenta, cambiar la imagen o restablecer la clave. La desactivación revoca sesiones y conserva el historial. La creación ordinaria admite GUARDIA y PASANTE.
2. En Pasantes, selecciona una cuenta de pasante activa y disponible. Completa universidad, carrera, servicio, grupo, tutor y fechas. Las opciones del directorio se reutilizan en formularios posteriores. Confirma el período y cambia el estado a ACTIVO cuando corresponda.
3. En Horarios, selecciona el servicio y busca al pasante por nombre, cédula o universidad. Alterna Día, Semana y Mes. Selecciona la fecha o pulsa Asignar horario. En el diálogo confirma el titular, el día y el tipo de jornada. Completa ambos extremos de la comida si corresponde. Para varios turnos del mismo mes abre «Repetir en otros días del mes» y toca cada día.
4. Guarda los borradores. Al abrir una jornada puedes consultar el detalle y las versiones, copiarla con «Copiar a otra fecha» o cambiarla con «Editar» si es futura y carece de marcas. Una sustitución vuelve a borrador. Para retirar una asignación equivocada, abre la tarjeta, pulsa «Eliminar horario» y confirma con «Sí, eliminar». Se retira el turno completo y se conserva su historial. Docencia puede retirar borradores y turnos futuros o en curso sin marcas ni ajustes. Las jornadas publicadas ya finalizadas se revisan en Asistencia. «Cancelar» en el formulario solo descarta la edición. Revisa el mes completo antes de publicar, incluso las personas que queden ocultas por filtros. La restricción de inicio por pasante se conserva en PostgreSQL.
5. Tipos de turno permite crear códigos y administrar horarios, color, estado y control de asistencia. Protege el significado histórico de los turnos que ya se usaron. Para cambiar una jornada con historial, crea otro código.
6. En Asistencia, selecciona el período y los filtros. En Historial consulta marcas y responsable. Después del cierre de la ventana de salida, registra una justificación o corrección. Indica el motivo y usa solo la evidencia académica indispensable. La evidencia PDF se ofrece como descarga a administración. Si aparece un conflicto de versión, vuelve a consultar la jornada antes de corregir.
7. En Reportes elige la vista, establece el período, filtra y pulsa Generar reporte. Comprueba las fechas antes de exportar. Excel permite edición y agrega una hoja de cumplimiento. El PDF y el CSV incluyen los resultados del filtro. En Auditoría revisa las acciones administrativas y su autor.

### Importar turnos

Descarga la plantilla del mes, usa cédulas como texto para conservar los ceros iniciales y escribe un código por día. Se aceptan XLSX, XLS, CSV, tablas de Word DOCX y PDF. Un archivo de ejemplo puede tener el encabezado `cedula,1,2,3`. La primera columna también puede titularse Nombre. La coincidencia debe ser única y requiere confirmación. Un código desconocido se trata como incidencia.

Contrasta la matriz del escaneo con el documento original, sobre todo las celdas vacías y las columnas. Un signo de interrogación identifica una lectura dudosa. Corrige las incidencias, confirma la transcripción, revisa los turnos y valida el lote. El primer envío verifica y revierte la transacción. El segundo revalida y guarda borradores. La publicación se hace desde el calendario.

### Credencial permanente

En Pasantes busca al titular y comprueba el nombre y la cédula. Pulsa Credencial QR y confirma Emitir QR permanente. Al volver a abrir la ficha verás el mismo QR y podrás imprimirlo. Si hay una pérdida o se compartió el código, Reemplazar QR invalida la copia anterior. Desactivar QR impide registrar movimientos con él. El historial de marcas se conserva. Solo administración puede realizar estas acciones.

La credencial se mantiene durante el período académico y contempla el cierre de la última guardia. Siguen vigentes los requisitos del turno publicado, la cuenta y la ficha activas, las acciones previas y las ventanas de registro. Cuando se desactiva la ficha o se revoca la credencial se necesita una nueva emisión para volver a usarla.

## Guardia

En Escáner de códigos QR elige Cámara y activa el permiso en un origen seguro. También puedes usar Lector USB. Enfoca la credencial, pulsa Consultar identidad y compara los datos y la foto con la persona presente. Si falta foto, solicita identificación institucional. Confirma la verificación únicamente cuando corresponda. Escoge Entrada, Comida, Retorno o Salida entre las opciones del turno y confirma. Vuelve a escanear el mismo QR para cada movimiento y revisa el historial después del registro.

## Pasante

El Inicio muestra primero el próximo turno, con la fecha, la hora, el servicio y el acceso a la credencial.

Consulta Mi horario para revisar los turnos del mes. Las flechas cambian de mes. Abre Credencial QR personal y presenta el mismo QR al guardia en cada movimiento. Si Docencia acaba de emitirlo o reemplazarlo, pulsa Actualizar credencial. Esta opción consulta el QR vigente. Si falta la credencial o se extravió, avisa a Docencia. No compartas capturas. Revisa las marcas en Mi asistencia e informa a Docencia de cualquier novedad indicando fecha y turno.

## Lectura de indicadores

- Cada fila se atribuye al día de inicio en America/Guayaquil. Una guardia de 24 h que cruza medianoche pertenece a una sola jornada.
- Solo se computan jornadas activas publicadas con requisito de asistencia. En el calendario personal también se ven turnos sin control.
- El estado de la jornada y la puntualidad son dimensiones diferentes. Una jornada finalizada también puede tener atraso. Evita sumar las dos categorías como si correspondieran a personas distintas.
- Las horas programadas se calculan por diferencia entre inicio y fin menos la pausa prevista. Las horas efectivas se calculan con entrada y salida reales y una pausa cerrada cuando corresponde. Si falta una marca necesaria, el tiempo neto y la diferencia quedan sin calcular. El balance agrega jornadas cerradas. La ausencia justificada conserva el estado observado y añade la justificación.
- La configuración inicial de prueba admite entrada sin anticipación y margen de salida de dos horas. Se cambian en Asistencia, dentro de «Reglas de asistencia», donde cada valor tiene su explicación. Requieren validación por Docencia. Modificar la tolerancia afecta también a la puntualidad de consultas históricas.
