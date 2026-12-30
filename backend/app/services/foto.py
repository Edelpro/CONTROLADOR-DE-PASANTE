"""Fotografías de identificación."""

from base64 import b64decode, b64encode
from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps


# Abre y valida la imagen, ajusta su orientación y produce un JPEG reducido para la
# identificación visual.
def foto_segura(valor):
    if not valor:
        return None
    try:
        prefijo, cuerpo = valor.split(",", 1)
        if prefijo not in ("data:image/jpeg;base64", "data:image/png;base64"):
            raise ValueError
        with Image.open(
            BytesIO(b64decode(cuerpo, validate=True)), formats=("PNG", "JPEG")
        ) as foto:
            if foto.width * foto.height > 16000000:
                raise ValueError
            foto.thumbnail((480, 480))
            imagen = ImageOps.exif_transpose(foto).convert("RGB")
            salida = BytesIO()
            imagen.save(salida, "JPEG", quality=83, optimize=True)
            return "data:image/jpeg;base64," + b64encode(salida.getvalue()).decode()
    except Exception as exc:
        raise HTTPException(
            422,
            "Fotografía inválida. Elige un JPG o PNG de hasta 2 MB y 16 megapíxeles.",
        ) from exc


# Solo se entregan imágenes con el formato que produce el sistema. Un valor antiguo o extraño se
# trata como si no hubiera foto.
def foto_visible(valor):
    prefijos = ("data:image/jpeg;base64,", "data:image/png;base64,")
    return valor if valor and valor.startswith(prefijos) else None
