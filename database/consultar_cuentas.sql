-- Docencia · Directorio de cuentas en PostgreSQL (solo lectura).
-- En pgAdmin, abre Query Tool en la base institucional y ejecuta la consulta completa.
-- Una fila sin usuario indica que existe el rol pero aún no tiene cuentas.
SELECT
    current_database() AS base_de_datos,
    r.nombre AS rol,
    r.activo AS rol_activo,
    u.id_usuario,
    u.usuario,
    u.nombres,
    u.apellidos,
    u.activo AS cuenta_activa,
    CASE
        WHEN u.id_usuario IS NULL THEN 'Sin cuenta'
        WHEN NOT r.activo THEN 'Rol inactivo'
        WHEN NOT u.activo THEN 'Cuenta inactiva'
        WHEN u.bloqueado_hasta > CURRENT_TIMESTAMP THEN 'Bloqueo temporal'
        ELSE 'Habilitada'
    END AS estado_acceso,
    u.ultimo_acceso AT TIME ZONE 'America/Guayaquil' AS ultimo_acceso_ecuador
FROM public.roles AS r
LEFT JOIN public.usuarios AS u ON u.id_rol = r.id_rol
ORDER BY r.nombre, u.id_usuario;
