"""Conexión con PostgreSQL. Los datos de acceso se leen de backend/.env."""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Localizar el archivo .env
BASE_DIR = Path(__file__).resolve().parents[2]

# Cargar las variables de configuración
load_dotenv(BASE_DIR / ".env")

# Configurar la conexión con PostgreSQL
DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    host=os.environ["DB_HOST"],
    port=int(os.environ["DB_PORT"]),
    database=os.environ["DB_NAME"],
)

# Crear el motor de conexión
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    hide_parameters=True,
    connect_args={"connect_timeout": 5, "options": "-c timezone=America/Guayaquil"},
)

# Crear las sesiones de base de datos
SessionLocal = sessionmaker(bind=engine, autoflush=False)


# Proporcionar una sesión a cada solicitud
# Cada petición utiliza su propia sesión de PostgreSQL. El bloque final libera la conexión
# también cuando falla una validación.
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Base para todos los modelos del sistema
class Base(DeclarativeBase):
    pass
