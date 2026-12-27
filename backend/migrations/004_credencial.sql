-- La versión permite detectar si otro administrador cambió la credencial desde que se abrió la
-- ficha.
-- Los códigos de un solo uso anteriores conservan su vencimiento.
ALTER TABLE doc_qr ADD COLUMN IF NOT EXISTS cifrado bytea;
ALTER TABLE doc_qr ADD COLUMN IF NOT EXISTS version_qr integer NOT NULL DEFAULT 0;
