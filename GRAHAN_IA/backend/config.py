import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"

load_dotenv(dotenv_path=ENV_PATH, override=True, encoding="utf-8-sig")


def obter_variavel(nome, padrao=None):
    return os.getenv(nome, padrao)


def obter_database_url():
    url = obter_variavel("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL nao foi configurada no .env")
    return url


def obter_origens_cors():
    origem = obter_variavel("APP_ORIGIN", "http://127.0.0.1:8080,http://localhost:8080,http://127.0.0.1:5500,http://localhost:5500")
    if origem == "*":
        return ["*"]
    return [item.strip() for item in origem.split(",") if item.strip()]


def obter_mistral_api_key():
    return obter_variavel("MISTRAL_API_KEY")


def obter_mistral_model():
    return obter_variavel("MISTRAL_MODEL", "mistral-small-latest")


def obter_mistral_agent_id():
    return obter_variavel("MISTRAL_AGENT_ID")


def obter_mistral_agent_version():
    valor = obter_variavel("MISTRAL_AGENT_VERSION", "1")
    try:
        return int(valor)
    except ValueError:
        return 1


def obter_mistral_insight_api_key():
    return obter_variavel("MISTRAL_INSIGHT_API_KEY") or obter_mistral_api_key()


def obter_mistral_insight_agent_id():
    return obter_variavel("MISTRAL_INSIGHT_AGENT_ID")


def obter_mistral_insight_agent_version():
    valor = obter_variavel("MISTRAL_INSIGHT_AGENT_VERSION", "1")
    try:
        return int(valor)
    except ValueError:
        return 1


def obter_brapi_token():
    return obter_variavel("BRAPI_TOKEN")


def obter_rss_feeds_mercado():
    feeds = obter_variavel(
        "MARKET_RSS_FEEDS",
        "https://www.infomoney.com.br/feed/,https://www.moneytimes.com.br/feed/,https://www.cnnbrasil.com.br/economia/feed/",
    )
    return [feed.strip() for feed in feeds.split(",") if feed.strip()]

