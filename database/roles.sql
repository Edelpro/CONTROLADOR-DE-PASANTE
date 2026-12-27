-- Completa el catálogo sin crear cuentas ni reactivar roles suspendidos.
INSERT INTO public.roles(nombre,descripcion,activo)
VALUES ('ADMINISTRADOR','Administración de Docencia',true),
       ('GUARDIA','Verificación de credenciales',true),
       ('PASANTE','Calendario y asistencia propios',true)
ON CONFLICT(nombre) DO NOTHING;
