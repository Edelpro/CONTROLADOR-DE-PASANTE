"""Iniciar un proceso real de prueba sin usar cuentas institucionales."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from app.core import database
from migrar import pruebas

motor = pruebas()
database.engine = motor
database.SessionLocal.configure(bind=motor)
import uvicorn

from servir import local

if __name__ == "__main__":
    assert motor.url.database == Path("prueba.local").read_text().strip()
    uvicorn.run(
        local,
        host="127.0.0.1",
        port=int(sys.argv[1]),
        log_level="critical",
        access_log=False,
    )
