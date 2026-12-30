"""Ejecutar desde backend. Todas las escrituras se limitan a prueba.local."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from app.core import database
from migrar import pruebas

motor = pruebas()
database.engine = motor
database.SessionLocal.configure(bind=motor)
from datetime import datetime, timedelta
from io import BytesIO
from secrets import randbelow, token_hex

from docx import Document
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
from sqlalchemy import text

from app.core.seguridad import generar_hash
from app.core.validaciones import validar_cedula_ecuatoriana
from app.main import app
from app.services.asistencia_service import ZONA


def cedula():
    base = "09" + str(randbelow(6000000)).zfill(7)
    for i in range(10):
        try:
            return validar_cedula_ecuatoriana(base + str(i))
        except ValueError:
            pass
    raise AssertionError("Cédula")


# Ejercita la API contra PostgreSQL con cuentas de ensayo. El flujo enlaza cada horario,
# credencial, movimiento, corrección y exportación para verificar su persistencia.
def verificar():
    clave = token_hex(16)
    alias = "doc" + token_hex(5)
    with motor.begin() as c:
        assert (
            c.exec_driver_sql("SELECT current_database()").scalar()
            == Path("prueba.local").read_text().strip()
        )
        c.execute(
            text("""INSERT INTO usuarios(id_rol,cedula,nombres,apellidos,correo,usuario,password_hash,activo)
           SELECT id_rol,:c,'Docencia','Ensayo',:correo,:a,:h,true FROM roles WHERE nombre='ADMINISTRADOR'"""),
            dict(
                c=cedula(),
                correo=alias + "@example.org",
                a=alias,
                h=generar_hash(clave),
            ),
        )
        hoy = c.exec_driver_sql("SELECT clock_timestamp()").scalar().astimezone(ZONA)
    api = TestClient(app)

    def peticion(metodo, ruta, token="", datos=None, esperado=200, **kw):
        resp = api.request(
            metodo,
            ruta,
            headers={"Authorization": "Bearer " + token} if token else {},
            json=datos,
            **kw,
        )
        if resp.status_code != esperado:
            print(
                ruta.split("?")[0],
                resp.status_code,
                str(resp.json().get("detail", ""))[:130],
            )
            raise AssertionError("Resultado inesperado")
        if "application/json" in resp.headers.get("content-type", ""):
            return resp.json()
        return resp.content

    def login(usuario):
        return peticion("POST", "/login", datos=dict(usuario=usuario, password=clave))[
            "access_token"
        ]

    assert peticion("GET", "/docs")
    assert len(peticion("GET", "/openapi.json")["paths"]) >= 30
    peticion("GET", "/usuarios", esperado=401)
    admin = login(alias)
    assert len(admin.split(".")) == 3
    peticion("GET", "/me", admin[:-4] + "xxxx", esperado=401)

    def cuenta(rol):
        doc = cedula()
        peticion(
            "POST",
            "/usuarios",
            admin,
            dict(
                cedula=doc,
                nombres="Ensayo",
                apellidos="Docencia",
                correo=doc + "@example.org",
                password=clave,
                rol=rol,
            ),
            201,
        )
        uid = next(
            x["id_usuario"]
            for x in peticion("GET", "/usuarios", admin)
            if x["cedula"] == doc
        )
        return uid, login(doc)

    uid, persona = cuenta("PASANTE")
    gid, guardia = cuenta("GUARDIA")
    peticion("GET", "/usuarios", persona, esperado=403)
    foto = f"/usuarios/{uid}/foto"
    peticion("GET", foto, persona, esperado=403)
    peticion("GET", foto, guardia, esperado=403)
    assert peticion("GET", foto, admin) == {"fotografia": None}
    assert all("fotografia" not in u for u in peticion("GET", "/usuarios", admin))
    peticion("GET", "/panel", guardia)
    peticion("POST", "/control-qr/consultar", guardia, dict(codigo="a" * 43), 409)
    assert peticion("GET", "/panel", guardia)["indicadores"]["Rechazados"] >= 1
    peticion("GET", "/panel", admin)
    ficha = dict(
        id_usuario=uid,
        universidad="Ensayo local",
        carrera="Medicina",
        servicio="Prueba",
        grupo="T",
        tutor="Docencia",
        estado_academico="ACTIVO",
        fecha_inicio=str(hoy.date() - timedelta(days=8)),
        fecha_fin=str(hoy.date() + timedelta(days=8)),
    )
    pid = peticion("POST", "/pasantes", admin, ficha, 201)["id_pasante"]
    peticion("POST", "/pasantes", admin, ficha, 409)
    dia = hoy.date() - timedelta(days=int(hoy.hour < 8))
    tipo = next(
        t for t in peticion("GET", "/horarios/tipos", admin) if t["codigo"] == "GH"
    )
    turno = dict(id_pasante=pid, id_tipo_turno=tipo["id_tipo_turno"], fecha=str(dia))
    peticion(
        "POST",
        "/horarios",
        admin,
        dict(turno, fecha=str(hoy.date() + timedelta(days=8))),
        422,
    )
    peticion(
        "POST",
        "/planificacion/importar",
        admin,
        dict(turnos=[turno, turno], confirmar=True),
        409,
    )
    # Una guardia de 24 horas ya publicada necesita confirmación adicional si está en curso.
    temporal = peticion("POST", "/horarios", admin, turno, 201)
    temporal_id = temporal["id_horario"]
    ruta_retiro = f"/horarios/{temporal_id}/cancelar"
    peticion("POST", "/planificacion/publicar", admin, dict(ids=[temporal_id]))
    with motor.begin() as con:
        inicio_real = con.scalar(
            text("""UPDATE horarios
            SET fecha_hora_inicio=clock_timestamp()-interval '10 minutes',
                fecha_hora_fin=clock_timestamp()+interval '23 hours 50 minutes'
            WHERE id_horario=:id RETURNING fecha_hora_inicio"""),
            dict(id=temporal_id),
        )
    retiro = dict(
        inicio=inicio_real.isoformat(),
        estado="PUBLICADO",
        id_tipo_turno=tipo["id_tipo_turno"],
    )
    peticion("POST", ruta_retiro, persona, retiro, 403)
    peticion("POST", ruta_retiro, guardia, retiro, 403)
    peticion("POST", ruta_retiro, admin, retiro, 409)
    retiro["confirmar_en_curso"] = True
    peticion("POST", ruta_retiro, admin, dict(retiro, estado="BORRADOR"), 409)
    peticion("POST", ruta_retiro, admin, retiro)
    peticion("POST", ruta_retiro, admin, retiro, 409)
    assert (
        peticion("GET", f"/horarios/{temporal_id}/versiones", admin)[0]["accion"]
        == "CANCELAR"
    )
    with motor.connect() as con:
        assert (
            con.scalar(
                text("SELECT activo FROM horarios WHERE id_horario=:id"),
                dict(id=temporal_id),
            )
            is False
        )

    hid = peticion("POST", "/horarios", admin, turno, 201)["id_horario"]
    anterior = peticion(
        "POST", "/horarios", admin, dict(turno, fecha=str(dia - timedelta(days=2))), 201
    )["id_horario"]
    # Publicar desde el detalle no debe revelar los demás borradores del mismo pasante.
    calendario = (
        f"/asistencia?desde={dia - timedelta(days=2)}&hasta={dia}&calendario=true"
    )
    assert not peticion("GET", calendario, persona)["filas"]
    peticion("POST", "/planificacion/publicar", persona, dict(ids=[hid]), 403)
    peticion("POST", "/planificacion/publicar", guardia, dict(ids=[hid]), 403)
    peticion("POST", "/planificacion/publicar", admin, dict(ids=[hid]))
    visibles = peticion("GET", calendario, persona)["filas"]
    assert [fila["id"] for fila in visibles] == [hid]
    peticion("POST", "/planificacion/publicar", admin, dict(ids=[hid]), 409)
    peticion("POST", "/planificacion/publicar", admin, dict(ids=[anterior]))
    with motor.begin() as c:
        c.execute(
            text("""UPDATE horarios SET fecha_hora_inicio=clock_timestamp()-interval '45 minutes',
          fecha_hora_fin=clock_timestamp()+interval '23 hours 15 minutes',
          inicio_alimentacion=clock_timestamp()-interval '5 seconds',
          fin_alimentacion=clock_timestamp()+interval '5 minutes' WHERE id_horario=:id"""),
            dict(id=hid),
        )
    with motor.connect() as con:

        def inicio_turno(id_turno):
            return con.scalar(
                text("SELECT fecha_hora_inicio FROM horarios WHERE id_horario=:id"),
                dict(id=id_turno),
            ).isoformat()

        cerrado = dict(retiro, inicio=inicio_turno(anterior))
        con_marcas = dict(retiro, inicio=inicio_turno(hid))
    peticion("POST", f"/horarios/{anterior}/cancelar", admin, cerrado, 409)
    ruta_qr = f"/control-qr/pasantes/{pid}/qr"
    peticion("POST", "/control-qr/emitir", persona, esperado=403)
    for otro in (persona, guardia):
        peticion("GET", ruta_qr, otro, esperado=403)
        peticion("POST", ruta_qr, otro, dict(operacion="EMITIR", version=0), 403)
    assert peticion("GET", ruta_qr, admin)["codigo"] is None
    primero = peticion("POST", ruta_qr, admin, dict(operacion="EMITIR", version=0))
    peticion("POST", ruta_qr, admin, dict(operacion="EMITIR", version=0), 409)
    codigo = peticion("POST", ruta_qr, admin, dict(operacion="REEMPLAZAR", version=1))[
        "codigo"
    ]
    assert codigo != primero["codigo"]
    peticion(
        "POST", "/control-qr/consultar", guardia, dict(codigo=primero["codigo"]), 409
    )
    assert peticion("GET", "/control-qr/credencial", persona)["codigo"] == codigo
    for accion in ["ENTRADA", "COMIDA", "RETORNO", "SALIDA"]:
        assert peticion("GET", "/control-qr/credencial", persona)["codigo"] == codigo
        consulta = peticion(
            "POST", "/control-qr/consultar", guardia, dict(codigo=codigo)
        )
        assert accion in consulta["acciones"]
        marca = dict(
            horario=hid, accion=accion, codigo=codigo, identidad_confirmada=True
        )
        peticion(
            "POST",
            "/control-qr/registrar",
            guardia,
            {**marca, "identidad_confirmada": False},
            422,
        )
        peticion("POST", "/control-qr/registrar", persona, marca, 403)
        if accion == "ENTRADA":
            from concurrent.futures import ThreadPoolExecutor

            def registrar(_, datos=marca):
                with TestClient(app) as cliente:
                    return cliente.post(
                        "/control-qr/registrar",
                        headers=dict(Authorization="Bearer " + guardia),
                        json=datos,
                    ).status_code

            # Dos lectores intentan registrar la misma entrada. Solo uno debe obtener éxito y el
            # otro debe recibir un conflicto.
            with ThreadPoolExecutor(max_workers=2) as pool:
                assert sorted(pool.map(registrar, range(2))) == [200, 409]
        else:
            peticion("POST", "/control-qr/registrar", guardia, marca)
        peticion("POST", "/control-qr/registrar", guardia, marca, 409)
    # La corrección de planificación no debe ocultar una jornada con asistencia real.
    peticion("POST", f"/horarios/{hid}/cancelar", admin, con_marcas, 409)
    assert peticion("GET", ruta_qr, admin)["codigo"] == codigo
    peticion("POST", ruta_qr, admin, dict(operacion="DESACTIVAR", version=2))
    assert peticion("GET", "/control-qr/credencial", persona)["codigo"] is None
    peticion("POST", "/control-qr/consultar", guardia, dict(codigo=codigo), 409)
    print(
        "QR: emisión administrativa, reemplazo, verificación de identidad, 4 movimientos con el mismo código y baja OK."
    )
    filtro = f"?desde={dia - timedelta(days=2)}&hasta={dia}&pasante={pid}"
    peticion("GET", "/asistencia" + filtro, guardia, esperado=403)
    filas = peticion("GET", "/asistencia" + filtro, persona)["filas"]
    assert all(
        x["id_pasante"] == pid
        for x in peticion("GET", "/asistencia" + filtro.split("&pasante")[0], persona)[
            "filas"
        ]
    )
    assert (
        len(filas) == 2
        and filas[0]["estado"] == "Ausente"
        and filas[1]["estado"] == "Finalizada"
    )
    assert len(filas[1]["movimientos"]) == 4
    assert peticion("GET", "/control-qr/credencial", persona)["nombre"]
    peticion("GET", "/control-qr/credencial", guardia, esperado=403)
    assert not peticion("GET", "/asistencia" + filtro + "&grupo=NOEXISTE", admin)[
        "filas"
    ]
    peticion("GET", "/asistencia" + filtro + "&grupo=T", admin)
    assert all(
        f["id_pasante"] == pid
        for f in peticion("GET", "/asistencia" + filtro.split("&pasante=")[0], persona)[
            "filas"
        ]
    )
    ruta = f"/asistencia/{anterior}/ajustes"
    datos = dict(tipo="AUSENCIA", motivo="Prueba de auditoría", version=0)
    import base64

    evidencia = base64.b64encode(
        peticion("GET", "/reportes/pdf" + filtro, admin)
    ).decode()
    peticion("POST", ruta, admin, dict(datos, evidencia=evidencia))
    peticion("POST", ruta, admin, datos, 409)
    v = peticion("GET", "/asistencia" + filtro, admin)["filas"][0]["version"]
    assert peticion("GET", f"/asistencia/evidencia/{v}", admin).startswith(b"%PDF")
    peticion("GET", f"/asistencia/evidencia/{v}", persona, esperado=403)
    peticion(
        "POST",
        ruta,
        admin,
        dict(
            datos,
            tipo="CORRECCION",
            version=v,
            marcas=dict(ENTRADA=filas[0]["inicio"], SALIDA=filas[0]["fin"]),
        ),
    )
    for fmt in ("xlsx", "pdf", "csv"):
        resp = peticion("GET", "/reportes/" + fmt + filtro, admin)
        if fmt == "xlsx":
            assert load_workbook(BytesIO(resp)).active.max_row == 7
        if fmt == "pdf":
            assert resp.startswith(b"%PDF")
        if fmt == "csv":
            assert "Docencia" in resp.decode("utf8")
    peticion("GET", "/reportes/pdf" + filtro, persona, esperado=403)
    for ext in ("pdf", "docx"):
        doc = BytesIO()
        if ext == "docx":
            libro = Document()
            tabla = libro.add_table(rows=2, cols=2)
            tabla.cell(0, 0).text = "Cedula"
            tabla.cell(0, 1).text = "1"
            tabla.cell(1, 0).text = "0900000000"
            tabla.cell(1, 1).text = "GH"
            libro.save(doc)
        else:
            tabla = Table([["Cedula", "1"], ["0900000000", "GH"]])
            tabla.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, "black")]))
            SimpleDocTemplate(doc).build([tabla])
        assert (
            peticion(
                "POST",
                "/planificacion/extraer",
                admin,
                files={"archivo": ("tabla." + ext, doc.getvalue())},
            )["matriz"][1][1]
            == "GH"
        )
    futuro = dict(turno, fecha=str(dia + timedelta(days=4)))
    id_f = peticion("POST", "/horarios", admin, futuro, 201)["id_horario"]
    nuevo = peticion("PUT", f"/horarios/{id_f}", admin, dict(futuro, grupo="Grupo 2"))[
        "id_horario"
    ]
    assert nuevo == id_f
    peticion("POST", f"/horarios/{nuevo}/cancelar", admin)
    assert len(peticion("GET", f"/horarios/{id_f}/versiones", admin)) == 2
    assert peticion("GET", "/auditoria", admin)
    assert not peticion("GET", "/asistencia" + filtro + "&grupo=Inexistente", admin)[
        "filas"
    ]
    peticion("GET", "/asistencia" + filtro + "&calendario=true", persona)
    peticion("GET", "/asistencia" + filtro + "&calendario=true", guardia, esperado=403)
    peticion("GET", "/control-qr/historial", persona)
    historial = peticion("GET", "/control-qr/historial", guardia)
    movimientos = [r for r in historial if r["id_horario"] == hid]
    assert len(movimientos) == 4
    reloj = {m["accion"]: m["instante"] for m in movimientos}
    assert all(
        m["entrada_real"] == reloj["ENTRADA"] and m["salida_real"] == reloj["SALIDA"]
        for m in movimientos
    )
    assert all(m["fin_previsto"] for m in movimientos)
    print("Guardia: entrada, salida real y salida prevista vinculadas al turno OK.")
    peticion("GET", "/asistencia" + filtro + "&grupo=NoExiste", admin)
    peticion("GET", "/asistencia" + filtro + "&universidad=Ensayo%20local", admin)
    peticion("GET", "/asistencia" + filtro + "&calendario=true", persona)
    peticion("GET", "/asistencia" + filtro + "&calendario=true", guardia, esperado=403)
    peticion("GET", "/control-qr/historial", persona)
    peticion("GET", "/control-qr/historial", guardia)
    peticion("GET", "/auditoria", persona, esperado=403)
    peticion("POST", "/horarios", admin, futuro, 201)
    peticion(
        "POST",
        "/catalogo",
        admin,
        dict(
            codigo="P" + token_hex(3).upper(),
            nombre="Ensayo",
            hora_entrada="08:00",
            hora_salida="13:00",
            color="#294C40",
            requiere_asistencia=False,
            activo=True,
        ),
    )
    peticion(
        "PUT",
        "/pasantes/" + str(pid),
        admin,
        {k: v for k, v in ficha.items() if k != "id_usuario"},
    )
    peticion(
        "PUT",
        "/asistencia/reglas",
        admin,
        peticion("GET", "/asistencia" + filtro, admin)["reglas"],
    )
    g = next(u for u in peticion("GET", "/usuarios", admin) if u["id_usuario"] == gid)
    cambios = {k: g[k] for k in ("nombres", "apellidos", "correo", "rol", "activo")}
    peticion("PUT", f"/usuarios/{gid}", admin, dict(cambios, rol="ADMINISTRADOR"), 422)
    peticion("PUT", f"/usuarios/{gid}", admin, dict(cambios, activo=False))
    peticion("GET", "/me", guardia, esperado=401)
    peticion("PUT", "/usuarios/" + str(gid), admin, dict(cambios, activo=True))
    peticion(
        "PUT",
        "/me/password",
        login(g["cedula"]),
        dict(actual=clave, nueva=token_hex(12)),
    )
    from app.services.asistencia_service import calcular

    ini = datetime.combine(dia, datetime.min.time(), ZONA) + timedelta(hours=8)
    fin = ini + timedelta(hours=24)
    h = dict(
        inicio=ini,
        fin=fin,
        comida=ini + timedelta(hours=5),
        retorno=ini + timedelta(hours=6),
    )
    sim = calcular(
        h,
        dict(ENTRADA=ini, COMIDA=h["comida"], RETORNO=h["retorno"], SALIDA=fin),
        fin,
        0,
    )
    assert sim["efectivas"] == 1380 and sim["diferencia"] == 0
    assert calcular(h, dict(ENTRADA=ini), fin, 0)["efectivas"] is None
    assert (
        calcular(h, dict(ENTRADA=ini, COMIDA=h["comida"], SALIDA=fin), fin, 0)["estado"]
        == "Incompleta"
    )
    assert (
        calcular(h, dict(ENTRADA=ini + timedelta(minutes=5)), fin, 5)["puntualidad"]
        == "Puntual"
    )
    assert (
        calcular(h, dict(ENTRADA=ini + timedelta(minutes=6)), fin, 5)["puntualidad"]
        == "Atrasado"
    )
    peticion("POST", "/logout", persona)
    peticion("GET", "/me", persona, esperado=401)
    import os

    from PIL import Image, ImageDraw, ImageFont

    if os.name == "nt":
        imagen = Image.new("RGB", (1320, 500), "white")
        pincel = ImageDraw.Draw(imagen)
        for i, r in enumerate([["Cedula", "1", "2"], ["0900000000", "GH", "GE"]]):
            for j, valor in enumerate(r):
                pincel.text(
                    (100 + 430 * j, 70 + 150 * i),
                    valor,
                    fill="black",
                    font=ImageFont.truetype("arial.ttf", 52),
                )
        pdf = BytesIO()
        imagen.save(pdf, format="PDF", resolution=180)
        escaneo = peticion(
            "POST",
            "/planificacion/extraer",
            admin,
            files={"archivo": ("escaneo.pdf", pdf.getvalue())},
        )
        assert escaneo["ocr"] and len(escaneo["matriz"]) >= 2
    assert peticion("GET", "/asistencia" + filtro, admin)["filas"]
    with motor.connect() as comprobacion:
        assert (
            comprobacion.execute(
                text("SELECT count(*) FROM doc_versiones WHERE id_horario=:id"),
                dict(id=id_f),
            ).scalar()
            == 3
        )
    motor.dispose()
    with pruebas().connect() as c:
        assert (
            c.execute(
                text("SELECT count(*) FROM doc_marcas WHERE id_horario=:id"),
                dict(id=hid),
            ).scalar()
            == 4
        )
    print(
        "OK: Swagger, cuentas, ficha, lote, período, guardia 24 h, permisos, cuatro movimientos, reutilización, asistencia, ajustes, PDF, Excel, CSV, DOCX y persistencia."
    )


if __name__ == "__main__":
    try:
        verificar()
    except Exception as exc:
        import traceback

        print(type(exc).__name__, getattr(getattr(exc, "orig", None), "sqlstate", ""))
        for linea in traceback.extract_tb(exc.__traceback__):
            if "site-packages" not in linea.filename:
                print(Path(linea.filename).name, linea.lineno)
        if hasattr(exc, "orig"):
            print(str(exc.orig).splitlines()[0].split("DETAIL")[0][:125])
        sys.exit(1)
