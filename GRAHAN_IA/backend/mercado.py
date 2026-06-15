from datetime import datetime
from html import unescape
import re
import time
import xml.etree.ElementTree as ET

from fastapi import HTTPException
import requests

from config import obter_brapi_token, obter_rss_feeds_mercado


BRAPI_BASE_URL = "https://brapi.dev/api"
BCB_SGS_BASE_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs"
AWESOMEAPI_BASE_URL = "https://economia.awesomeapi.com.br/json/last"
_CACHE = {}

CRIPTOS_MONITORADAS = ["BTC", "ETH", "SOL", "BNB", "XRP"]
FUNDOS_MONITORADOS = ["MXRF11", "HGLG11", "KNRI11", "XPML11", "VISC11"]


def _request_get(url, headers=None, params=None, timeout=12):
    sessao = requests.Session()
    sessao.trust_env = False
    return sessao.get(url, headers=headers, params=params, timeout=timeout)


def _cache_get(chave, ttl_segundos, atualizar=False):
    if atualizar:
        return None
    item = _CACHE.get(chave)
    if not item:
        return None
    criado_em, valor = item
    if time.time() - criado_em > ttl_segundos:
        return None
    return valor


def _cache_set(chave, valor):
    _CACHE[chave] = (time.time(), valor)
    return valor


def _get_json(url, headers=None, params=None, timeout=12):
    try:
        resposta = _request_get(url, headers=headers, params=params, timeout=timeout)
        resposta.raise_for_status()
        return resposta.json()
    except requests.RequestException as erro:
        raise HTTPException(status_code=502, detail=f"Erro ao consultar fonte externa: {erro}") from erro


def _get_text(url, timeout=12):
    try:
        resposta = _request_get(
            url,
            headers={"User-Agent": "GrahanIA/1.0"},
            timeout=timeout,
        )
        resposta.raise_for_status()
        return resposta.text
    except requests.RequestException:
        return ""


def _normalizar_ticker(ticker):
    return str(ticker or "").strip().upper()


def _headers_brapi():
    token = obter_brapi_token()
    if not token:
        raise HTTPException(status_code=500, detail="BRAPI_TOKEN nao configurado no .env")
    return {"Authorization": f"Bearer {token}"}


def obter_cotacao_ativo(ticker, modules="summaryProfile", atualizar=False):
    ticker = _normalizar_ticker(ticker)
    if not ticker:
        raise HTTPException(status_code=400, detail="Ticker nao informado")

    chave_cache = ("cotacao", ticker, modules)
    cache = _cache_get(chave_cache, ttl_segundos=60, atualizar=atualizar)
    if cache:
        return cache

    dados = _get_json(
        f"{BRAPI_BASE_URL}/quote/{ticker}",
        headers=_headers_brapi(),
        params={"modules": modules},
    )
    resultado = (dados.get("results") or [None])[0]
    if not resultado:
        raise HTTPException(status_code=404, detail="Ativo nao encontrado na brapi")

    return _cache_set(chave_cache, {
        "ticker": resultado.get("symbol"),
        "nome_curto": resultado.get("shortName"),
        "nome_longo": resultado.get("longName"),
        "moeda": resultado.get("currency"),
        "preco": resultado.get("regularMarketPrice"),
        "variacao": resultado.get("regularMarketChange"),
        "variacao_percentual": resultado.get("regularMarketChangePercent"),
        "maxima_dia": resultado.get("regularMarketDayHigh"),
        "minima_dia": resultado.get("regularMarketDayLow"),
        "volume": resultado.get("regularMarketVolume"),
        "fechamento_anterior": resultado.get("regularMarketPreviousClose"),
        "abertura": resultado.get("regularMarketOpen"),
        "valor_mercado": resultado.get("marketCap"),
        "pl": resultado.get("priceEarnings"),
        "lpa": resultado.get("earningsPerShare"),
        "logo": resultado.get("logourl"),
        "setor": (resultado.get("summaryProfile") or {}).get("sectorDisp"),
        "industria": (resultado.get("summaryProfile") or {}).get("industryDisp"),
        "site": (resultado.get("summaryProfile") or {}).get("website"),
        "atualizado_em": resultado.get("regularMarketTime"),
        "fonte": "brapi.dev",
    })


def obter_cotacao_crypto(moeda="BTC", moeda_referencia="BRL", atualizar=False):
    moeda = _normalizar_ticker(moeda or "BTC")
    moeda_referencia = _normalizar_ticker(moeda_referencia or "BRL")
    chave_cache = ("crypto", moeda, moeda_referencia)
    cache = _cache_get(chave_cache, ttl_segundos=60, atualizar=atualizar)
    if cache:
        return cache

    if moeda in {"BTC", "ETH"}:
        return _cache_set(chave_cache, _obter_crypto_awesome(moeda, moeda_referencia))

    try:
        dados = _get_json(
            f"{BRAPI_BASE_URL}/v2/crypto",
            headers=_headers_brapi(),
            params={"coin": moeda, "currency": moeda_referencia},
        )
        resultado = (dados.get("coins") or dados.get("results") or [None])[0]
        if resultado:
            preco = (
                resultado.get("regularMarketPrice")
                or resultado.get("price")
                or resultado.get("currencyRate")
                or resultado.get("coinRate")
            )
            return _cache_set(chave_cache, {
                "ticker": resultado.get("coin") or moeda,
                "nome": resultado.get("coinName") or resultado.get("name") or moeda,
                "moeda": resultado.get("currency") or moeda_referencia,
                "preco": preco,
                "variacao_percentual": resultado.get("regularMarketChangePercent") or resultado.get("changePercent24h"),
                "valor_mercado": resultado.get("marketCap"),
                "atualizado_em": resultado.get("regularMarketTime") or resultado.get("updatedAt"),
                "fonte": "brapi.dev",
            })
    except HTTPException:
        pass

    return _cache_set(chave_cache, _obter_crypto_awesome(moeda, moeda_referencia))


def _obter_crypto_awesome(moeda, moeda_referencia):
    par = f"{moeda}-{moeda_referencia}"
    dados = _get_json(f"{AWESOMEAPI_BASE_URL}/{par}")
    chave = f"{moeda}{moeda_referencia}"
    resultado = dados.get(chave)
    if not resultado:
        raise HTTPException(status_code=404, detail="Criptoativo nao encontrado")

    try:
        preco = float(resultado.get("bid"))
    except (TypeError, ValueError):
        preco = None

    try:
        variacao = float(resultado.get("pctChange"))
    except (TypeError, ValueError):
        variacao = None

    return {
        "ticker": moeda,
        "nome": resultado.get("name") or moeda,
        "moeda": moeda_referencia,
        "preco": preco,
        "variacao_percentual": variacao,
        "maxima_dia": resultado.get("high"),
        "minima_dia": resultado.get("low"),
        "atualizado_em": resultado.get("create_date"),
        "fonte": "AwesomeAPI",
    }


def obter_indicadores_ativo(ticker):
    cotacao = obter_cotacao_ativo(ticker, modules="summaryProfile")
    return {
        "ticker": cotacao["ticker"],
        "preco": cotacao["preco"],
        "pl": cotacao["pl"],
        "lpa": cotacao["lpa"],
        "valor_mercado": cotacao["valor_mercado"],
        "setor": cotacao["setor"],
        "industria": cotacao["industria"],
        "fonte": cotacao["fonte"],
    }


def _buscar_serie_sgs(codigo, nome):
    try:
        dados = _get_json(f"{BCB_SGS_BASE_URL}.{codigo}/dados/ultimos/1", params={"formato": "json"})
    except HTTPException:
        return {"nome": nome, "valor": None, "data": None, "fonte": "Banco Central SGS"}

    item = (dados or [None])[0]
    if not item:
        return {"nome": nome, "valor": None, "data": None}

    valor = str(item.get("valor", "")).replace(",", ".")
    try:
        valor = float(valor)
    except ValueError:
        valor = None

    return {
        "nome": nome,
        "valor": valor,
        "data": item.get("data"),
        "fonte": "Banco Central SGS",
    }


def obter_indicadores_macro(atualizar=False):
    chave_cache = ("macro",)
    cache = _cache_get(chave_cache, ttl_segundos=600, atualizar=atualizar)
    if cache:
        return cache

    series = {
        "selic_meta": (432, "Selic meta"),
        "selic_diaria": (11, "Selic diaria"),
        "cdi": (12, "CDI diario"),
        "ipca": (433, "IPCA"),
        "igpm": (189, "IGP-M"),
        "dolar": (1, "Dolar comercial venda"),
    }
    return _cache_set(chave_cache, {chave: _buscar_serie_sgs(codigo, nome) for chave, (codigo, nome) in series.items()})


def obter_indicadores_macro_resumido(atualizar=False):
    chave_cache = ("macro_resumido",)
    cache = _cache_get(chave_cache, ttl_segundos=600, atualizar=atualizar)
    if cache:
        return cache

    return _cache_set(chave_cache, {
        "selic_meta": _buscar_serie_sgs(432, "Selic meta"),
        "dolar": _buscar_serie_sgs(1, "Dolar comercial venda"),
    })


def _limpar_texto(texto):
    texto = unescape(str(texto or ""))
    texto = re.sub(r"<script\b[^>]*>.*?</script>", " ", texto, flags=re.IGNORECASE | re.DOTALL)
    texto = re.sub(r"<style\b[^>]*>.*?</style>", " ", texto, flags=re.IGNORECASE | re.DOTALL)
    texto = re.sub(r"<img\b[^>]*>", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"<[^>]+>", " ", texto)
    texto = re.sub(r"https?://\S+", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\b(?:src|srcset|sizes|alt|width|height|class|style|loading|decoding|fetchpriority|attachment_id|data-[\w-]+)\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\bwp-[\w-]+\b", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\b(?:medium|thumbnail|full|attachment)\b", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\bappeared first on\b.*$", " ", texto, flags=re.IGNORECASE)
    texto = re.sub(r"[<>=\"']", " ", texto)
    texto = texto.replace("\n", " ").replace("\r", " ")
    texto = " ".join(texto.split())

    frases = re.split(r"(?<=[.!?])\s+", texto)
    texto = " ".join([frase.strip() for frase in frases[:2] if frase.strip()])
    return texto[:280].strip()


def _texto_item_rss(item, nome_tag):
    valor = item.findtext(nome_tag)
    if valor:
        return _limpar_texto(valor)
    return ""


def _parse_rss(conteudo, fonte, termo=""):
    if not conteudo:
        return []

    try:
        raiz = ET.fromstring(conteudo)
    except ET.ParseError:
        return []

    termo = str(termo or "").lower().strip()
    noticias = []

    for item in raiz.findall(".//item"):
        titulo = _texto_item_rss(item, "title")
        resumo = _texto_item_rss(item, "description")
        link = _texto_item_rss(item, "link")
        publicado_em = _texto_item_rss(item, "pubDate")

        texto_busca = f"{titulo} {resumo}".lower()
        if termo and termo not in texto_busca:
            continue

        noticias.append(
            {
                "titulo": titulo,
                "resumo": resumo,
                "url": link,
                "publicado_em": publicado_em,
                "fonte": fonte,
            }
        )

    return noticias


def obter_noticias_rss(termo="", limite=5, atualizar=False):
    limite = max(1, min(int(limite or 5), 10))
    chave_cache = ("rss", str(termo or "").lower(), limite)
    cache = _cache_get(chave_cache, ttl_segundos=15, atualizar=atualizar)
    if cache:
        return cache

    noticias = []

    for feed in obter_rss_feeds_mercado():
        fonte = feed.replace("https://", "").replace("http://", "").split("/")[0]
        noticias.extend(_parse_rss(_get_text(feed), fonte, termo=termo))
        if len(noticias) >= limite:
            break

    return _cache_set(chave_cache, {
        "termo": termo,
        "limite": limite,
        "noticias": noticias[:limite],
        "consultado_em": datetime.utcnow().isoformat() + "Z",
    })


def detectar_ativos_pergunta(pergunta):
    texto = str(pergunta or "").upper()
    tickers = sorted(set(re.findall(r"\b[A-Z]{4}\d{1,2}\b", texto)))

    criptos = []
    aliases_crypto = {
        "BITCOIN": "BTC",
        "BTC": "BTC",
        "ETHEREUM": "ETH",
        "ETHER": "ETH",
        "ETH": "ETH",
        "SOLANA": "SOL",
        "SOL": "SOL",
        "BINANCE COIN": "BNB",
        "BNB": "BNB",
        "XRP": "XRP",
        "RIPPLE": "XRP",
    }
    for alias, simbolo in aliases_crypto.items():
        if re.search(rf"\b{alias}\b", texto):
            criptos.append(simbolo)

    pergunta_sobre_criptos = re.search(r"\b(CRIPTO|CRIPTOMOEDA|CRIPTOMOEDAS|MOEDAS DIGITAIS)\b", texto)
    if pergunta_sobre_criptos and not criptos:
        criptos.extend(CRIPTOS_MONITORADAS)

    pergunta_sobre_fundos = re.search(r"\b(FII|FIIS|FUNDO|FUNDOS|IMOBILIARIO|IMOBILIARIOS)\b", texto)
    if pergunta_sobre_fundos and not tickers:
        tickers.extend(FUNDOS_MONITORADOS)

    return {
        "tickers": sorted(set(tickers), key=lambda item: FUNDOS_MONITORADOS.index(item) if item in FUNDOS_MONITORADOS else 99)[:5],
        "criptos": sorted(set(criptos), key=lambda item: CRIPTOS_MONITORADAS.index(item) if item in CRIPTOS_MONITORADAS else 99)[:5],
    }


def obter_contexto_mercado_pergunta(pergunta):
    detectados = detectar_ativos_pergunta(pergunta)
    contexto = {
        "ativos_detectados": detectados,
        "cotacoes": [],
        "erros": [],
    }

    for ticker in detectados["tickers"]:
        try:
            contexto["cotacoes"].append(obter_cotacao_ativo(ticker, modules="summaryProfile"))
        except HTTPException as erro:
            contexto["erros"].append({"ativo": ticker, "erro": erro.detail})

    for cripto in detectados["criptos"]:
        try:
            contexto["cotacoes"].append(obter_cotacao_crypto(cripto))
        except HTTPException as erro:
            contexto["erros"].append({"ativo": cripto, "erro": erro.detail})

    return contexto
