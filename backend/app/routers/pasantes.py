from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import requerir_administrador
from app.models.usuario import Usuario

from app.schemas.pasante import (
    PasanteCrear,
    PasanteRespuesta,
    PasanteListado
)

from app.services.pasante_service import (
    registrar_pasante,
    listar_pasantes
)


router = APIRouter(
    prefix="/pasantes",
    tags=["Gestión de pasantes"]
)


# Registrar ficha académica
# La ficha académica utiliza una cuenta ya existente. El servicio verifica que siga activa y que
# todavía no tenga otra ficha.
@router.post(
    "",
    response_model=PasanteRespuesta,
    status_code=201
)
def crear_pasante(
    datos: PasanteCrear,
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return registrar_pasante(db, datos, administrador.id_usuario)


# Consultar pasantes registrados
@router.get(
    "",
    response_model=list[PasanteListado]
)
def consultar_pasantes(
    db: Session = Depends(get_db),
    administrador: Usuario = Depends(
        requerir_administrador
    )
):

    return listar_pasantes(db)