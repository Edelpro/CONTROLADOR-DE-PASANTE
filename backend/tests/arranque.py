"""Iniciar un proceso real de prueba sin usar cuentas institucionales."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from migrar import pruebas
from app.core import database

motor = pruebas()
database.engine = motor
database.SessionLocal.configure(bind=motor)
from servir import local
import uvicorn

if __name__ == "__main__":
    assert motor.url.database == Path("prueba.local").read_text().strip()
    uvicorn.run(
        local,
        host="127.0.0.1",
        port=int(sys.argv[1]),
        log_level="critical",
        access_log=False,
    )
