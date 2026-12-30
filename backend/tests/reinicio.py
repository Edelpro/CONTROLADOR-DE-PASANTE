import json
import socket
import sys
from pathlib import Path
from subprocess import Popen
from time import sleep
from urllib.request import urlopen

sys.path.insert(0, str(Path.cwd()))
from sqlalchemy import text

from migrar import pruebas


def revisar():
    with pruebas().connect() as con:
        return [
            con.execute(text("SELECT count(*) FROM " + tabla)).scalar()
            for tabla in (
                "doc_marcas",
                "doc_ajustes",
                "pasantes",
                "horarios",
                "usuarios",
            )
        ]


# Inicia un servidor temporal en un puerto disponible, comprueba API y aplicación web y devuelve
# los recuentos antes de detener el proceso.
def arrancar():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        puerto = s.getsockname()[1]
    servidor = Popen([sys.executable, "-B", "tests/arranque.py", str(puerto)])
    try:
        base = "http://127.0.0.1:" + str(puerto)
        for _ in range(100):
            if servidor.poll() is not None:
                raise RuntimeError("No inició Uvicorn en pruebas.")
            try:
                with urlopen(base + "/api/openapi.json", timeout=3) as r:
                    rutas = json.load(r)["paths"]
                break
            except OSError:
                sleep(0.1)
        assert "/asistencia" in rutas and "/control-qr/registrar" in rutas
        assert b"Swagger UI" in urlopen(base + "/api/docs").read()
        with urlopen(base) as pagina:
            assert b'id="root"' in pagina.read()
            # La página no puede incrustarse en otro sitio y el navegador consulta siempre la versión publicada.
            assert pagina.headers["X-Frame-Options"] == "DENY"
            assert pagina.headers["X-Content-Type-Options"] == "nosniff"
            assert pagina.headers["Cache-Control"] == "no-cache"
        return revisar()
    finally:
        servidor.terminate()
        servidor.wait(10)


if __name__ == "__main__":
    antes = revisar()
    assert all(antes) and arrancar() == antes and arrancar() == antes
    print(
        "OK: dos procesos sucesivos Uvicorn, frontend, Swagger, OpenAPI y conservación de cinco tablas de prueba."
    )
