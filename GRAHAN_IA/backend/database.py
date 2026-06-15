from contextlib import contextmanager

from fastapi import HTTPException
import psycopg
from psycopg import OperationalError
from psycopg.rows import dict_row

from config import obter_database_url


@contextmanager
def abrir_conexao():
    try:
        conexao = psycopg.connect(obter_database_url(), row_factory=dict_row)
    except OperationalError as erro:
        raise HTTPException(
            status_code=503,
            detail=(
                "Nao foi possivel conectar ao Supabase. "
                "Confira sua internet, DNS e a DATABASE_URL do arquivo .env."
            ),
        ) from erro
    try:
        yield conexao
        conexao.commit()
    except Exception:
        conexao.rollback()
        raise
    finally:
        conexao.close()


def executar_sql(sql, parametros=None, buscar=False, buscar_um=False):
    with abrir_conexao() as conexao:
        with conexao.cursor() as cursor:
            cursor.execute(sql, parametros or [])
            if buscar_um:
                return cursor.fetchone()
            if buscar:
                return cursor.fetchall()
            return None
