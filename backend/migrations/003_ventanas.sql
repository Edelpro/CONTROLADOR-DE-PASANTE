-- El límite de entrada controla cuándo se admite la primera marca. La tolerancia de retorno
-- permite clasificar el regreso de la pausa.
ALTER TABLE doc_reglas ADD COLUMN IF NOT EXISTS tolerancia_retorno integer NOT NULL DEFAULT 0 CHECK(tolerancia_retorno BETWEEN 0 AND 120);
ALTER TABLE doc_reglas ADD COLUMN IF NOT EXISTS limite_entrada integer NOT NULL DEFAULT 1440 CHECK(limite_entrada BETWEEN 1 AND 1440);
CREATE INDEX IF NOT EXISTS doc_horario_publicado ON horarios(fecha_hora_inicio,id_pasante) WHERE activo AND estado='PUBLICADO';
CREATE INDEX IF NOT EXISTS doc_marcas_responsable ON doc_marcas(responsable,instante);
CREATE INDEX IF NOT EXISTS doc_sesiones_vigentes ON sesiones(id_usuario) WHERE activa;
