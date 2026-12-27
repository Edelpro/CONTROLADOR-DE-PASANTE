from io import BytesIO
from zipfile import ZipFile


import pdfplumber
from docx import Document
from fastapi import Depends, HTTPException, UploadFile
from app.core.dependencies import requerir_administrador


# Convierte las tablas de Word o PDF en una matriz para revisión. Cuando el PDF carece de tablas
# detectables se intenta leer la imagen con OCR.
def extraer(archivo: UploadFile, admin=Depends(requerir_administrador)):
    contenido = archivo.file.read(5000001)
    if len(contenido) > 5000000:
        raise HTTPException(413, "Reduce el documento a 5 MB.")
    fuente = BytesIO(contenido)
    filas = []
    ocr = False
    try:
        if (archivo.filename or "").lower().endswith(".docx"):
            with ZipFile(fuente) as z:
                if sum(i.file_size for i in z.infolist()) > 25000000:
                    raise HTTPException(
                        413, "Divide el documento de Word en tablas menores."
                    )
            for tabla in Document(fuente).tables:
                filas.extend([[c.text.strip() for c in r.cells] for r in tabla.rows])
        elif contenido.startswith(b"%PDF-"):
            with pdfplumber.open(fuente) as pdf:
                if len(pdf.pages) > 30:
                    raise HTTPException(
                        422, "Divide el PDF en documentos de hasta 30 páginas."
                    )
                for pagina in pdf.pages:
                    tablas = pagina.extract_tables()
                    for tabla in tablas:
                        filas.extend(tabla)
                    if not tablas:
                        if (
                            pagina.width * pagina.height > 1300000
                            or len(pdf.pages) > 10
                        ):
                            raise HTTPException(
                                422,
                                "Divide el escaneo en lotes de hasta diez hojas A4.",
                            )
                        from app.services.ocr import tabla_ocr

                        ocr = True
                        filas.extend(
                            tabla_ocr(pagina.to_image(resolution=180).original)
                        )

        else:
            raise HTTPException(422, "Selecciona un PDF o DOCX que contenga una tabla.")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            422,
            "No se pudo extraer la tabla. Comprueba el archivo y usa la plantilla de Excel.",
        )
    if not filas or len(filas) > 3001 or any(len(r) > 32 for r in filas):
        raise HTTPException(
            422, "Usa una tabla de hasta 3000 filas, con identificación y días del mes."
        )
    return dict(matriz=[[str(c or "").strip() for c in r] for r in filas], ocr=ocr)
