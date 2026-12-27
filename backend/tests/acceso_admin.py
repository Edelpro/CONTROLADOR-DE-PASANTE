"""Comprueba la consola y la API en una base temporal de Docencia."""

import sys
from io import StringIO
from pathlib import Path
from secrets import token_hex
from unittest.mock import patch

sys.path.insert(0, str(Path.cwd()))
from migrar import pruebas
from app.core import database, jwt_local
from sqlalchemy import text
from fastapi.testclient import TestClient

motor = pruebas()
database.engine = motor
database.SessionLocal.configure(bind=motor)
from app.main import app
from crear_admin import main


def consola(opcion, respuestas=(), claves=(), ok=True):
    with (
        patch.object(sys, "argv", ["crear_admin.py", opcion]),
        patch("sys.stdin.isatty", return_value=True),
        patch("builtins.input", side_effect=respuestas),
        patch("crear_admin.getpass", side_effect=claves),
        patch("sys.stdout", new_callable=StringIO) as salida,
    ):
        assert main() == (0 if ok else 1), salida.getvalue()
        assert all(valor not in salida.getvalue() for valor in claves)


def verificar():
    with motor.begin() as con:
        assert (
            con.scalar(text("SELECT current_database()"))
            == Path("prueba.local").read_text().strip()
        )
        if con.scalar(text("SELECT count(*) FROM usuarios")):
            raise RuntimeError("Usa una base de pruebas recién preparada sin usuarios.")
        assert con.scalar(text("SELECT count(*) FROM roles")) == 3
    consola("--roles")
    consola("--roles")
    consola("--crear", ["12345678"], ok=False)
    alias = "doc" + token_hex(5)
    correo = alias + "@example.org"
    primera, nueva = token_hex(16), token_hex(16)
    consola(
        "--crear", [alias, "0912345675", "Ana", "Ensayo", correo], [primera, primera]
    )
    consola("--crear", ok=False)
    consola("--recuperar", ["cuenta-ajena", correo], ok=False)
    consola("--estado")
    with TestClient(app) as cliente:

        def entrar(clave):
            return cliente.post("/login", json={"usuario": alias, "password": clave})

        token = entrar(primera).json()["access_token"]
        headers = {"Authorization": "Bearer " + token}
        assert cliente.get("/me", headers=headers).status_code == 200
        alta = dict(
            cedula="0912345675",
            nombres="Otra",
            apellidos="Cuenta",
            correo=correo,
            password=nueva,
            rol="ADMINISTRADOR",
        )
        assert cliente.post("/usuarios", json=alta, headers=headers).status_code == 422
        assert cliente.post("/usuarios", json=alta).status_code in (401, 403)
        consola("--recuperar", [alias, "otro@example.org"], ok=False)
        consola("--recuperar", [alias, correo, "NO"], ok=False)
        consola(
            "--recuperar", [alias, correo, "RESTABLECER"], [nueva, primera], ok=False
        )
        assert cliente.get("/me", headers=headers).status_code == 200
        consola("--menu", ["1", alias, correo, "RESTABLECER"], [nueva, nueva])
        assert cliente.get("/me", headers=headers).status_code == 401
        assert entrar(primera).status_code == 401
        assert entrar(nueva).status_code == 200
    with motor.connect() as con:
        assert con.scalar(text("SELECT count(*) FROM usuarios")) == 1
        assert con.scalar(text("SELECT count(*) FROM roles")) == 3
        assert (
            con.scalar(
                text("SELECT count(*) FROM auditoria WHERE accion='RESTABLECER'")
            )
            == 1
        )
    print(
        "OK: roles, alta única, denegación web, cancelación y revocación de sesiones."
    )


if __name__ == "__main__":
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as carpeta:
        jwt_local.RUTA = Path(carpeta) / ".firma.local"
        verificar()
