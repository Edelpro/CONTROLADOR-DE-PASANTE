"""Registro de quién hizo cada cambio y consulta de ese registro."""

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError


# Escribe en la transacción de la operación. Quien confirma el cambio también confirma su
# registro de auditoría.
def auditar(db, persona, accion, modulo, descripcion):
    db.execute(
        text("""INSERT INTO auditoria(id_usuario,accion,modulo,descripcion)
                       VALUES(:u,:a,:m,:d)"""),
        dict(u=persona, a=accion, m=modulo, d=descripcion),
    )


# Cierra la operación. Un dato repetido se explica en lugar de mostrar el error de la base.
def guardar(db):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            409, "Conflicto al guardar. Revisa duplicados y actualiza el listado."
        ) from exc
    return {"mensaje": "Cambios guardados."}


# Devuelve una fila más que las 25 de la página para saber si existe una siguiente.
def listar_auditoria(db, pagina: int):
    if not 1 <= pagina <= 100000:
        raise HTTPException(422, "Número de página no válido. Vuelve al inicio.")
    return (
        db.execute(
            text("""SELECT a.id_auditoria,a.fecha_registro,a.accion,a.modulo,a.descripcion,
        u.nombres||' '||u.apellidos AS autor FROM auditoria a LEFT JOIN usuarios u USING(id_usuario)
        ORDER BY id_auditoria DESC OFFSET :n LIMIT 26"""),
            dict(n=(pagina - 1) * 25),
        )
        .mappings()
        .all()
    )
