"""Lectura de filas sin transferir documentos a servicios externos."""

from functools import lru_cache
from threading import Lock

from fastapi import HTTPException

bloqueo = Lock()


@lru_cache(maxsize=1)
def lector():
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR()


# Reconstruye las filas por la posición del texto. Una lectura con confianza inferior al 85 %
# queda marcada con «?» para revisión manual.
def tabla_ocr(imagen):
    import numpy as np

    with bloqueo:
        lectura, _ = lector()(
            np.ascontiguousarray(np.asarray(imagen.convert("RGB"))[:, :, ::-1]),
            text_score=0.35,
            box_thresh=0.25,
        )
    if not lectura:
        raise HTTPException(
            422,
            "El escaneo no contiene texto legible. Revisa la resolución o usa Excel.",
        )
    lineas = []

    def centro(caja):
        return sum(p[1] for p in caja) / 4

    for caja, valor, confianza in sorted(lectura, key=lambda r: centro(r[0])):
        y = centro(caja)
        alto = max(p[1] for p in caja) - min(p[1] for p in caja)
        if not lineas or y - lineas[-1][0] > alto * 0.6:
            lineas.append((y, []))
        lineas[-1][1].append(
            (sum(p[0] for p in caja) / 4, valor.strip(), float(confianza))
        )
    # Se entrega una transcripción editable. Nunca se asignan días por proximidad.
    return [
        [s if confianza >= 0.85 else "?" + s for _, s, confianza in sorted(celdas)]
        for _, celdas in lineas
    ]
