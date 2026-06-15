import hashlib
import hmac
import os
from datetime import date, datetime
from decimal import Decimal


ITERACOES_SENHA = 240000
ITERACOES_SENHA_ANTIGA = 120000


def gerar_hash_senha(senha):
    salt = os.urandom(16).hex()
    digest = hashlib.pbkdf2_hmac("sha256", senha.encode("utf-8"), salt.encode("utf-8"), ITERACOES_SENHA).hex()
    return f"{salt}${digest}"


def verificar_senha(senha, senha_salva):
    if not senha_salva:
        return False

    if "$" not in senha_salva:
        return hmac.compare_digest(str(senha), str(senha_salva))

    salt, digest_salvo = senha_salva.split("$", 1)

    for iteracoes in (ITERACOES_SENHA, ITERACOES_SENHA_ANTIGA):
        digest = hashlib.pbkdf2_hmac("sha256", senha.encode("utf-8"), salt.encode("utf-8"), iteracoes).hex()
        if hmac.compare_digest(digest, digest_salvo):
            return True

    return False


def senha_precisa_rehash(senha_salva):
    return not senha_salva or "$" not in senha_salva


def limpar_valor(valor):
    if isinstance(valor, Decimal):
        return float(valor)
    if isinstance(valor, (date, datetime)):
        return valor.isoformat()
    return valor


def limpar_registro(registro):
    if not registro:
        return registro
    return {chave: limpar_valor(valor) for chave, valor in dict(registro).items()}


def limpar_lista(registros):
    return [limpar_registro(registro) for registro in registros]


def moeda_para_float(valor):
    if valor is None or valor == "":
        return 0.0
    texto = str(valor).replace("R$", "").replace(" ", "").replace(".", "").replace(",", ".")
    try:
        return float(texto)
    except ValueError:
        return 0.0


def normalizar_texto(texto):
    import unicodedata

    if texto is None:
        return ""
    texto = unicodedata.normalize("NFKD", str(texto))
    texto = "".join(char for char in texto if not unicodedata.combining(char))
    return texto.lower().strip()
