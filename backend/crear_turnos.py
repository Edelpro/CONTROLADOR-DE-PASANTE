
from datetime import time

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.tipo_turno import TipoTurno


TURNOS = [
    {
        "codigo": "GH",
        "nombre": "Guardia en hospitalización",
        "hora_entrada": time(8, 0),
        "hora_salida": time(8, 0),
        "horas_programadas": 24,
        "cruza_medianoche": True,
        "requiere_asistencia": True,
        "color": "#A9D18E"
    },
    {
        "codigo": "GE",
        "nombre": "Guardia en emergencia",
        "hora_entrada": time(8, 0),
        "hora_salida": time(8, 0),
        "horas_programadas": 24,
        "cruza_medianoche": True,
        "requiere_asistencia": True,
        "color": "#BFBFBF"
    },
    {
        "codigo": "AH",
        "nombre": "Asistencial en hospitalización",
        "hora_entrada": time(8, 0),
        "hora_salida": time(13, 0),
        "horas_programadas": 5,
        "cruza_medianoche": False,
        "requiere_asistencia": True,
        "color": "#DDEBF7"
    },
    {
        "codigo": "AE",
        "nombre": "Asistencial en emergencia",
        "hora_entrada": time(8, 0),
        "hora_salida": time(13, 0),
        "horas_programadas": 5,
        "cruza_medianoche": False,
        "requiere_asistencia": True,
        "color": "#FCE4D6"
    }
]


# Carga las definiciones iniciales del catálogo. La asignación a una persona y fecha se realiza
# después desde Horarios.
def crear_turnos():
    with SessionLocal() as db:
        try:
            for datos in TURNOS:

                existente = db.scalar(
                    select(TipoTurno).where(
                        TipoTurno.codigo == datos["codigo"]
                    )
                )

                if existente:
                    print(
                        f'{datos["codigo"]}: ya existe'
                    )
                    continue

                nuevo_turno = TipoTurno(
                    **datos,
                    activo=True
                )

                db.add(nuevo_turno)

                print(
                    f'{datos["codigo"]}: preparado'
                )

            db.commit()

            print("\nCatálogo guardado correctamente.")

        except Exception:
            db.rollback()
            raise


if __name__ == "__main__":
    crear_turnos()
