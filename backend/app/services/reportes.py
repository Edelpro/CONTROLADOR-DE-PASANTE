from io import BytesIO, StringIO
import csv
from fastapi import Response
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from reportlab.lib.pagesizes import A3, landscape
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from app.services.asistencia_service import ZONA

HOSPITAL = "Hospital General Dr. Liborio Panchana Sotomayor"
CAMPOS = [
    "Inicio",
    "Fin",
    "Pasante",
    "Universidad",
    "Carrera",
    "Servicio",
    "Turno",
    "Jornada",
    "Puntualidad",
    "Atraso min",
    "Anticipada min",
    "Comida min",
    "Horas plan",
    "Horas netas",
    "Saldo h",
    "Marcas",
    "Ajustes",
]


# Convierte cada jornada en una fila de exportación con fechas locales, movimientos y
# antecedentes de corrección.
def filas(datos):
    def hora(t):
        return t.astimezone(ZONA).strftime("%d/%m/%Y %H:%M")

    for f in datos["filas"]:
        movimientos = " / ".join(
            k + " " + hora(v)
            for k, v in sorted(f["marcas"].items(), key=lambda par: par[1])
        )
        detalle = " / ".join(
            m["accion"] + " " + m["responsable"] + " " + m["novedad"]
            for m in f["movimientos"]
        )
        ajustes = " / ".join(
            a["tipo"]
            + " "
            + a.get("motivo", "")
            + " · "
            + a.get("autor", "")
            + " "
            + a["fecha"]
            for a in f["historial"]
        )
        if f["historial"]:
            ajustes += " / " + " / ".join(
                "Antes " + str(a["original"]) + " Nuevo " + str(a["corregido"])
                for a in f["historial"]
                if a["tipo"] == "CORRECCION"
            )
        if f.get("grupo"):
            ajustes += " Grupo " + f["grupo"]
        yield [
            hora(f["inicio"]),
            hora(f["fin"]),
            f["nombre"],
            f["universidad"],
            f["carrera"],
            f["servicio"],
            f["codigo"],
            f["estado"],
            f["puntualidad"],
            f["atraso"],
            f["anticipada"],
            f["alimentacion"],
            *[
                round(f[k] / 60, 2) if f[k] != None else None
                for k in ("programadas", "efectivas", "diferencia")
            ],
            movimientos + " " + detalle,
            ajustes,
        ]


# Comparte los datos de asistencia entre PDF, Excel y CSV. Cada formato controla su presentación
# y la respuesta de descarga.
def exportar(formato, titulo, d):
    titulo = " ".join(titulo.split())
    titulo = " ".join(titulo.split())
    encabezado = [
        HOSPITAL,
        "Departamento de Docencia · " + titulo[:90],
        f"{d['desde']} a {d['hasta']} · Generado {d['generado']:%d/%m/%Y %H:%M} · {d['responsable']}",
        " | ".join(f"{k} {v}" for k, v in d["resumen"].items()),
    ]
    out = BytesIO()
    if formato == "pdf":
        ancho, alto = landscape(A3)
        pdf = Canvas(out, pagesize=(ancho, alto))
        medidas = [
            61,
            61,
            100,
            100,
            68,
            68,
            37,
            61,
            58,
            45,
            46,
            43,
            40,
            45,
            40,
            135,
            123,
        ]

        def pagina():
            pdf.setFillColorRGB(0.16, 0.30, 0.25)
            y = alto - 34
            for i, linea in enumerate(encabezado):
                tam = 14 if i == 0 else 10
                pdf.setFont("Helvetica-Bold", tam)
                for parte in simpleSplit(linea, "Helvetica-Bold", tam, ancho - 60):
                    pdf.drawString(28, y, parte)
                    y -= tam + 5
            pdf.drawRightString(ancho - 26, 18, f"Página {pdf.getPageNumber()}")
            x = 28
            pdf.setFont("Helvetica-Bold", 8)
            for titulo_col, w in zip(CAMPOS, medidas):
                pdf.drawString(x, y - 9, titulo_col)
                x += w
            return y - 28

        y = pagina()
        for fila in filas(d):
            columnas = []
            for valor, w in zip(fila, medidas):
                partes = []
                for palabra in str(valor if valor is not None else "").split():
                    limite = int((w - 5) / 8)
                    partes.extend(
                        palabra[i : i + limite] for i in range(0, len(palabra), limite)
                    )
                columnas.append(simpleSplit(" ".join(partes), "Helvetica", 8, w - 4))
            for i in range(max(map(len, columnas))):
                if y < 36:
                    pdf.showPage()
                    y = pagina()
                pdf.setFont("Helvetica", 8)
                x = 28
                for col, w in zip(columnas, medidas):
                    if i < len(col):
                        pdf.drawString(x, y, col[i])
                    x += w
                y -= 11
            pdf.line(28, y + 5, 28 + sum(medidas), y + 5)
            y -= 10
        pdf.save()
        mime = "application/pdf"
    else:

        def seguro(valor):
            # Una hoja de cálculo puede interpretar como fórmula un texto escrito por el usuario.
            if isinstance(valor, str) and valor.lstrip().startswith(
                ("=", "+", "-", "@")
            ):
                return "'" + valor
            return valor

        tabla = [[v] for v in encabezado] + [CAMPOS]
        tabla.extend([seguro(v) for v in fila] for fila in filas(d))
        if formato == "xlsx":
            libro = Workbook()
            hoja = libro.active
            hoja.title = "Docencia"
            for fila in tabla:
                hoja.append(fila)
            for celda in hoja[5]:
                celda.font = Font(color="FFFFFF", bold=True)
                celda.fill = PatternFill("solid", fgColor="294C40")
                hoja.column_dimensions[celda.column_letter].width = 26
            hoja.freeze_panes = "C6"
            hoja.auto_filter.ref = "A5:Q" + str(hoja.max_row)
            hoja.oddFooter.right.text = "Página &P de &N"
            from openpyxl.styles import Alignment

            for celdas in hoja.iter_rows(min_row=6):
                for celda in celdas:
                    celda.alignment = Alignment(wrap_text=True, vertical="top")
            hoja.sheet_properties.pageSetUpPr.fitToPage = True
            hoja.page_setup.fitToWidth = 1
            hoja.page_setup.fitToHeight = 0
            hoja.page_setup.orientation = "landscape"
            hoja.print_title_rows = "1:5"
            grupos = libro.create_sheet("Cumplimiento")
            grupos.append(
                [
                    "Pasante",
                    "Universidad",
                    "Carrera",
                    "Servicio",
                    "Horas previstas",
                    "Horas cerradas",
                    "Porcentaje",
                    "Incompletas",
                ]
            )
            acumulado = {}
            for f in d["filas"]:
                clave = (
                    f["id_pasante"],
                    f["nombre"],
                    f["universidad"],
                    f["carrera"],
                    f["servicio"],
                )
                totales = acumulado.setdefault(clave, [0, 0, 0])
                totales[0] += f["programadas"]
                totales[1] += f["efectivas"] or 0
                totales[2] += int(f["estado"] == "Incompleta")
            for clave, (previstas, efectivas, incompletas) in acumulado.items():
                grupos.append(
                    [seguro(v) for v in clave[1:]]
                    + [
                        round(previstas / 60, 2),
                        round(efectivas / 60, 2),
                        round(efectivas * 100 / previstas, 2) if previstas else None,
                        incompletas,
                    ]
                )
            grupos.freeze_panes = "B2"
            grupos.auto_filter.ref = grupos.dimensions
            for col in "ABCDEFGH":
                grupos.column_dimensions[col].width = 30
            libro.save(out)
            mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            csvfile = StringIO()
            csv.writer(csvfile, delimiter=";").writerows(tabla)
            out.write(csvfile.getvalue().encode("utf-8-sig"))
            mime = "text/csv"
    return Response(
        out.getvalue(),
        media_type=mime,
        headers={
            "Cache-Control": "no-store",
            "Content-Disposition": f"attachment; filename=Docencia-{d['desde']}.{formato}",
        },
    )
