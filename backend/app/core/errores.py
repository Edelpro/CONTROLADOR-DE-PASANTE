"""Forma corta de rechazar una operación con un mensaje claro para la persona."""

from fastapi import HTTPException


def exigir(ok, mensaje, status=409):
    """Detiene la operación con ese mensaje cuando la condición no se cumple."""
    if not ok:
        raise HTTPException(status, mensaje)
