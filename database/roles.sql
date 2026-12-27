-- Solo para una base NUEVA y vacía.
INSERT INTO roles(nombre,descripcion,activo)
VALUES ('ADMINISTRADOR','Administración de Docencia',true),
       ('GUARDIA','Verificación de credenciales',true),
       ('PASANTE','Calendario y asistencia propios',true)
ON CONFLICT(nombre) DO NOTHING;
