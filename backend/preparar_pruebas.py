"""Prepara una base sintética, solo con estructura. Nunca importa filas institucionales."""

from pathlib import Path
from secrets import token_hex

from psycopg import sql
from sqlalchemy import text

from app.core.database import engine
from migrar import aplicar, pruebas


# Reutiliza la base de ensayo seleccionada o crea una nueva con el esquema vacío y los roles
# básicos. Las cuentas sintéticas se generan en las pruebas.
def preparar():
    if Path("prueba.local").exists():
        print("Ya se seleccionó una base aislada. Comprobando estructura.")
        aplicar(pruebas())
        return
    nombre = "prueba_docencia_" + token_hex(8)
    esquema = Path("../database/esquema.sql").read_text(encoding="utf-8-sig")
    if any(
        x in esquema.upper()
        for x in ("COPY PUBLIC.", "INSERT INTO ", "TRUNCATE ", "DROP TABLE")
    ):
        raise RuntimeError("Se requiere exclusivamente DDL sin filas.")
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as c:
        c.connection.driver_connection.execute(
            sql.SQL("CREATE DATABASE {}").format(sql.Identifier(nombre))
        )
    Path("prueba.local").write_text(nombre, encoding="ascii")
    test = pruebas()
    with test.begin() as c:
        if c.exec_driver_sql("SELECT current_database()").scalar() != nombre:
            raise RuntimeError("Revisa el destino de la prueba.")
        c.connection.driver_connection.execute(
            "\n".join(x for x in esquema.splitlines() if not x.startswith("\\"))
        )
        c.execute(
            text("""INSERT INTO public.roles(nombre,descripcion) VALUES
             ('ADMINISTRADOR','Ensayo'),('GUARDIA','Ensayo'),('PASANTE','Ensayo')""")
        )
    aplicar(test)


if __name__ == "__main__":
    preparar()
