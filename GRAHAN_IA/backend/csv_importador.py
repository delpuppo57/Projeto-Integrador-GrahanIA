import csv
import io

from fastapi import HTTPException


def ler_csv_upload(arquivo_bytes):
    try:
        texto = arquivo_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = arquivo_bytes.decode("latin-1")

    leitor = csv.DictReader(io.StringIO(texto))
    return list(leitor)


def preparar_importacao_csv(id_usuario, nome_arquivo, arquivo_bytes):
    if not nome_arquivo.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Envie um arquivo CSV")

    linhas = ler_csv_upload(arquivo_bytes)
    return {
        "id_usuario": id_usuario,
        "arquivo": nome_arquivo,
        "linhas_lidas": len(linhas),
        "amostra": linhas[:5],
        "status": "CSV recebido e pronto para mapeamento",
    }

