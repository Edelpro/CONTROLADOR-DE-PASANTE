"""Reglas independientes del reloj y de la red."""

import sys
import unittest
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient

from app.core.validaciones import responder_validacion, validar_cedula_ecuatoriana
from app.schemas.horario import HorarioCrear
from app.schemas.pasante import PasanteBase
from app.services.asistencia_service import ZONA, calcular, resumir


class MensajesValidacion(unittest.TestCase):
    """El aviso debe señalar el campo también al editar y con la API montada en /api."""

    def setUp(self):
        api = FastAPI()
        api.add_exception_handler(RequestValidationError, responder_validacion)

        @api.post("/pasantes")
        @api.put("/pasantes/{id}")
        def ficha(datos: PasanteBase):
            return {}

        @api.post("/horarios")
        @api.put("/horarios/{id}")
        def turno(datos: HorarioCrear):
            return {}

        integrado = FastAPI()
        integrado.mount("/api", api)
        self.clientes = [(TestClient(api), ""), (TestClient(integrado), "/api")]

    def comprobar(self, modulo, datos, campo):
        for cliente, prefijo in self.clientes:
            for metodo, ruta in [("POST", modulo), ("PUT", modulo + "/7")]:
                r = cliente.request(metodo, prefijo + ruta, json=datos)
                self.assertEqual(r.status_code, 422)
                self.assertEqual([e["campo"] for e in r.json()["errores"]], [campo])

    def test_fechas_invertidas(self):
        self.comprobar(
            "/pasantes",
            dict(
                universidad="Ensayo",
                carrera="Medicina",
                fecha_inicio="2026-05-02",
                fecha_fin="2026-05-01",
                estado_academico="ACTIVO",
            ),
            "fecha_fin",
        )

    def test_alimentacion_incompleta(self):
        self.comprobar(
            "/horarios",
            dict(
                id_pasante=1,
                id_tipo_turno=1,
                fecha="2026-05-01",
                hora_inicio_alimentacion="12:00",
            ),
            "hora_fin_alimentacion",
        )


class Jornadas(unittest.TestCase):
    def setUp(self):
        self.inicio = datetime(2024, 2, 29, 8, tzinfo=ZONA)
        self.fin = self.inicio + timedelta(hours=24)
        self.h = dict(inicio=self.inicio, fin=self.fin)

    def test_futura(self):
        self.assertEqual(
            calcular(self.h, {}, self.inicio - timedelta(seconds=1), 0)["estado"],
            "Programada",
        )

    def test_sin_marcas(self):
        self.assertEqual(calcular(self.h, {}, self.fin, 0)["estado"], "Ausente")

    # Una entrada justo en el límite aún es puntual. El primer segundo posterior ya es atraso.
    def test_tolerancia(self):
        for d, esperado in [(299, "Puntual"), (300, "Puntual"), (301, "Atrasado")]:
            r = calcular(
                self.h, dict(ENTRADA=self.inicio + timedelta(seconds=d)), self.fin, 5
            )
            self.assertEqual(r["puntualidad"], esperado)

    # La pausa atraviesa la medianoche. Restar solo las horas del reloj daría un valor negativo.
    def test_pausa_nocturna(self):
        marcas = dict(
            ENTRADA=self.inicio,
            COMIDA=self.inicio + timedelta(hours=15, minutes=30),
            RETORNO=self.inicio + timedelta(hours=16, minutes=25),
            SALIDA=self.fin - timedelta(minutes=5),
        )
        v = calcular(self.h, marcas, self.fin, 0)
        self.assertEqual(
            (v["efectivas"], v["alimentacion"], v["anticipada"]), (1380, 55, 5)
        )
        self.assertEqual(v["diferencia"], -60)

    def test_falta_extremo(self):
        for marcas in [
            dict(SALIDA=self.fin),
            dict(ENTRADA=self.inicio),
            dict(
                ENTRADA=self.inicio,
                COMIDA=self.inicio + timedelta(hours=1),
                SALIDA=self.fin,
            ),
            dict(ENTRADA=self.inicio, RETORNO=self.fin),
        ]:
            r = calcular(self.h, marcas, self.fin, 0)
            self.assertEqual(r["estado"], "Incompleta")
            self.assertIsNone(r["efectivas"])
            self.assertIsNone(r["diferencia"])

    def test_resumen_sin_registros(self):
        indicadores = resumir([])
        self.assertEqual(len(indicadores), 17)
        self.assertFalse(any(indicadores.values()))

    def test_resumen_con_turno_abierto(self):
        filas = []
        for marcas in (
            dict(ENTRADA=self.inicio, SALIDA=self.fin - timedelta(minutes=30)),
            dict(ENTRADA=self.inicio + timedelta(minutes=10)),
            {},
        ):
            datos = calcular(self.h, marcas, self.fin, 5)
            filas.append(dict(datos, marcas=marcas, justificada=not marcas))
        indicadores = resumir(filas)
        self.assertEqual(indicadores["Programadas"], 3)
        self.assertEqual(indicadores["Con entrada"], 2)
        for clave in (
            "Justificadas",
            "Incompleta",
            "Atrasado",
            "Puntual",
            "Finalizada",
            "Ausente",
            "Salidas anticipadas",
        ):
            self.assertEqual(indicadores[clave], 1, clave)
        self.assertEqual(indicadores["Horas programadas"], 72)
        self.assertEqual(indicadores["Horas registradas"], 23.5)
        self.assertEqual(indicadores["Balance cerrado (h)"], -0.5)

    def test_marcas_simultaneas(self):
        iguales = dict(ENTRADA=self.inicio, SALIDA=self.inicio)
        datos = calcular(self.h, iguales, self.fin, 0)
        self.assertEqual(datos["estado"], "Incompleta")
        self.assertIsNone(datos["efectivas"])

    def test_cedula(self):
        for incorrecta in ("0000000000", "0900000000", "9999999999", "abcdefghij", ""):
            with self.assertRaises(ValueError):
                validar_cedula_ecuatoriana(incorrecta)


if __name__ == "__main__":
    unittest.main()
