"""Aplica los cambios de estructura de la carpeta migrations. Uso: --prueba o --institucional."""

from pathlib import Path

from sqlalchemy import create_engine

from app.core.database import engine


# Apunta a la base de ensayo seleccionada y rechaza que coincida con la base institucional.
def pruebas():
    nombre = Path("prueba.local").read_text().strip()
    if not nombre.startswith("prueba_docencia_") or nombre == engine.url.database:
        raise RuntimeError("Se necesita una base de pruebas independiente.")
    return create_engine(
        engine.url.set(database=nombre),
        hide_parameters=True,
        connect_args={"options": "-c timezone=America/Guayaquil"},
    )


# Ejecuta las migraciones numeradas en orden, dentro de una transacción. El bloqueo de
# PostgreSQL serializa dos arranques concurrentes.
def aplicar(motor):
    with motor.begin() as c:
        c.exec_driver_sql("SET LOCAL lock_timeout='4s'")
        c.exec_driver_sql("SELECT pg_advisory_xact_lock(1560626)")
        c.exec_driver_sql("SET LOCAL search_path=public")
        for archivo in sorted(Path("migrations").glob("[0-9]*.sql")):
            c.connection.driver_connection.execute(
                archivo.read_text(encoding="utf-8-sig")
            )
        print("Estructura comprobada.")


if __name__ == "__main__":
    import sys

    if sys.argv[1:] == ["--prueba"]:
        aplicar(pruebas())
    elif sys.argv[1:] == ["--institucional"]:
        aplicar(engine)
    else:
        sys.exit("Selecciona --prueba o --institucional.")
