-- Versiones solo para cambios autorizados de jornadas futuras sin marcas.
CREATE TABLE IF NOT EXISTS doc_versiones (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_horario bigint NOT NULL REFERENCES horarios(id_horario),
 responsable bigint NOT NULL REFERENCES usuarios(id_usuario),
 fecha timestamptz NOT NULL DEFAULT clock_timestamp(),
 accion varchar(24) NOT NULL,
 anterior jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS doc_versiones_horario ON doc_versiones(id_horario,id);
