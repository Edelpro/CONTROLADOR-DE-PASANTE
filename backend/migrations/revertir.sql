-- Retorno funcional: restaurar los archivos del respaldo y reiniciar FastAPI.
-- Las tres versiones son aditivas. Las extensiones quedan en reposo con toda su evidencia.
-- Esta verificación es de solo lectura.
SELECT count(*) AS horarios_sin_fecha FROM horarios WHERE fecha_hora_fin<=fecha_hora_inicio;
SELECT count(*) AS marcas_sin_horario FROM doc_marcas m LEFT JOIN horarios h USING(id_horario) WHERE h.id_horario IS NULL;
