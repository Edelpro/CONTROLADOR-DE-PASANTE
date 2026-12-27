-- Los ajustes guardan el estado previo y el corregido. Las marcas originales del lector se
-- conservan para la auditoría.
CREATE TABLE IF NOT EXISTS doc_ajustes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_horario bigint NOT NULL REFERENCES horarios(id_horario),
 autor bigint NOT NULL REFERENCES usuarios(id_usuario),
 fecha timestamptz NOT NULL DEFAULT clock_timestamp(),
 tipo text NOT NULL CHECK(tipo IN ('AUSENCIA','ATRASO','CORRECCION')),
 motivo text NOT NULL CHECK(length(trim(motivo))>=5),
 evidencia text, original jsonb NOT NULL, corregido jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS doc_ajustes_jornada ON doc_ajustes(id_horario,id);
CREATE TABLE IF NOT EXISTS doc_reglas (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 autor bigint REFERENCES usuarios(id_usuario), fecha timestamptz DEFAULT clock_timestamp(),
 tolerancia int NOT NULL, anticipacion int NOT NULL, margen_salida int NOT NULL,
 margen_comida int NOT NULL, vigencia int NOT NULL, salida_antes int NOT NULL
);
INSERT INTO doc_reglas(tolerancia,anticipacion,margen_salida,margen_comida,vigencia,salida_antes)
 SELECT 0,0,120,0,60,1440 WHERE NOT EXISTS(SELECT 1 FROM doc_reglas);
CREATE TABLE IF NOT EXISTS doc_rechazos (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 responsable bigint NOT NULL REFERENCES usuarios(id_usuario), fecha timestamptz DEFAULT clock_timestamp(),
 estado int NOT NULL
);
ALTER TABLE pasantes ADD COLUMN IF NOT EXISTS grupo varchar(30);
CREATE INDEX IF NOT EXISTS doc_marcas_fecha ON doc_marcas(instante);
CREATE INDEX IF NOT EXISTS doc_rechazos_fecha ON doc_rechazos(responsable,fecha);

INSERT INTO tipos_turno(codigo,nombre,hora_entrada,hora_salida,horas_programadas,cruza_medianoche,requiere_asistencia,color,activo)
VALUES ('GE','Guardia de emergencia','08:00','08:00',24,true,true,'#BFBFBF',true),
 ('AE','Asistencial en emergencia','08:00','13:00',5,false,true,'#FCE4D6',true),
 ('GH','Guardia de hospitalización','08:00','08:00',24,true,true,'#A9D18E',true),
 ('AH','Asistencial en hospitalización','08:00','13:00',5,false,true,'#DDEBF7',true)
ON CONFLICT(codigo) DO NOTHING;
