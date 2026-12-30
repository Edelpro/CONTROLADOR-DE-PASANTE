"""Claves privadas que cada instalación genera una sola vez y guarda en su propia carpeta."""

import os
from pathlib import Path


def leer_o_crear(ruta: Path, generar) -> bytes:
    """Devuelve la clave guardada. La primera vez la crea.

    O_EXCL impide que dos procesos que arrancan a la vez escriban claves distintas.
    """
    permisos = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    try:
        with os.fdopen(os.open(ruta, permisos, 0o600), "wb") as archivo:
            archivo.write(generar())
    except FileExistsError:
        pass
    return ruta.read_bytes()
