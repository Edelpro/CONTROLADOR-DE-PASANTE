import os
import secrets
import socket
import subprocess
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from app.core import database
from migrar import pruebas

motor = pruebas()
database.engine = motor
database.SessionLocal.configure(bind=motor)
from time import sleep

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from uvicorn import Config, Server

from app.core.seguridad import generar_hash
from app.main import app

externo = FastAPI()
externo.mount("/api", app)
externo.mount("/", StaticFiles(directory="../frontend/dist", html=True))
alias = "doc" + secrets.token_hex(4)
clave = secrets.token_hex(14)
with motor.begin() as c:
    assert (
        c.exec_driver_sql("select current_database()").scalar()
        == Path("prueba.local").read_text().strip()
    )
    c.execute(
        text("""INSERT INTO usuarios(id_rol,cedula,nombres,apellidos,correo,usuario,password_hash,activo)
           SELECT id_rol,:c,'Docencia','Ensayo',:correo,:a,:h,true FROM roles WHERE nombre='ADMINISTRADOR'"""),
        dict(
            c="09" + str(secrets.randbelow(50000000)).zfill(8),
            correo=alias + "@example.org",
            a=alias,
            h=generar_hash(clave),
        ),
    )
from app.core.validaciones import validar_cedula_ecuatoriana


def preparar(rol, con_ficha=True):
    with motor.begin() as c:
        for _ in range(300):
            try:
                doc = validar_cedula_ecuatoriana(
                    "09" + str(secrets.randbelow(50000000)).zfill(8)
                )
            except ValueError:
                continue
            if not c.execute(
                text("select 1 from usuarios where cedula=:id"), dict(id=doc)
            ).first():
                break
        uid = c.execute(
            text("""INSERT INTO usuarios(id_rol,cedula,nombres,apellidos,correo,usuario,password_hash,activo)
            SELECT id_rol,:doc,'Docencia','Ensayo',:correo,:doc,:h,true FROM roles WHERE nombre=:rol RETURNING id_usuario"""),
            dict(doc=doc, correo=doc + "@example.org", h=generar_hash(clave), rol=rol),
        ).scalar_one()
        if rol == "PASANTE" and con_ficha:
            pid = c.execute(
                text("""INSERT INTO pasantes(id_usuario,universidad,carrera,servicio,fecha_inicio,fecha_fin,estado_academico)
                VALUES(:uid,'Ensayo','Enfermería','Ensayo',(CURRENT_DATE-3),CURRENT_DATE+40,'ACTIVO') RETURNING id_pasante"""),
                dict(uid=uid),
            ).scalar_one()
            c.execute(
                text("""INSERT INTO horarios(id_pasante,id_tipo_turno,fecha_hora_inicio,fecha_hora_fin,estado,activo,creado_por,origen)
            SELECT :pid,id_tipo_turno,clock_timestamp()-interval '30 minutes',clock_timestamp()+interval '30 minutes','PUBLICADO',true,(select id_usuario from usuarios where usuario=:a),'MANUAL' FROM tipos_turno WHERE codigo='GH'"""),
                dict(pid=pid, a=alias),
            )
        return doc


guardia = preparar("GUARDIA")
persona = preparar("PASANTE")
pendiente = preparar("PASANTE", con_ficha=False)
s = socket.socket()
s.bind(("127.0.0.1", 0))
puerto = s.getsockname()[1]
server = Server(Config(externo, log_level="critical", access_log=False))
threading.Thread(target=server.run, kwargs={"sockets": [s]}, daemon=True).start()
for i in range(100):
    if server.started:
        break
    sleep(0.05)
r = subprocess.run(
    ["node", Path(__file__).with_name("navegacion.cjs")],
    env={
        **os.environ,
        "TEST_GUARD": guardia,
        "TEST_PERSON": persona,
        "TEST_PENDING": pendiente,
        "TEST_ACCOUNT": alias,
        "TEST_LOGIN": clave,
        "TEST_ORIGIN": "http://127.0.0.1:" + str(puerto),
    },
    timeout=90,
    check=False,
)
server.should_exit = True
sys.exit(r.returncode)
