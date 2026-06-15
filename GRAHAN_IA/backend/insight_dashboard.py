from concurrent.futures import ThreadPoolExecutor, TimeoutError
from datetime import datetime
import json

from mistralai.client import Mistral

from config import (
    obter_mistral_insight_agent_id,
    obter_mistral_insight_agent_version,
    obter_mistral_insight_api_key,
)
from financeiro import listar_transacoes, resumo_dashboard
from ia_mistral import extrair_texto_resposta
from mercado import obter_indicadores_macro_resumido, obter_noticias_rss


_INSIGHT_CACHE = {}
INSIGHT_CACHE_TTL_SEGUNDOS = 15
INSIGHT_TIMEOUT_SEGUNDOS = 8


def _safe_float(valor):
    try:
        return float(valor or 0)
    except (TypeError, ValueError):
        return 0.0


def _formatar_moeda(valor):
    return f"R$ {_safe_float(valor):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _formatar_percentual(valor):
    return f"{_safe_float(valor):.1f}%".replace(".", ",")


def _noticia_financeira(noticias):
    termos = (
        "ibovespa",
        "bolsa",
        "b3",
        "selic",
        "juros",
        "dolar",
        "dólar",
        "inflacao",
        "inflação",
        "acoes",
        "ações",
        "fundos",
        "fii",
        "mercado",
        "economia",
    )

    for noticia in noticias.get("noticias") or []:
        texto = f"{noticia.get('titulo', '')} {noticia.get('resumo', '')}".lower()
        if any(termo in texto for termo in termos):
            return noticia
    return None


def _formatar_horario_noticia(valor):
    if not valor:
        return "Agora"
    for formato in ("%a, %d %b %Y %H:%M:%S %z", "%d %b %Y %H:%M:%S %z"):
        try:
            data = datetime.strptime(valor, formato)
            return data.strftime("%H:%M")
        except ValueError:
            continue
    return "Agora"


def _fallback_insight(resumo, macro, noticias, transacoes=None):
    transacoes = transacoes or []
    gastos_mes = _safe_float(resumo.get("gastos_mes"))
    gastos_mes_anterior = _safe_float(resumo.get("gastos_mes_anterior"))
    percentual_credito = _safe_float(resumo.get("percentual_credito"))
    limite_credito = _safe_float(resumo.get("limite_credito"))
    patrimonio = _safe_float(resumo.get("patrimonio_liquido"))
    noticia = _noticia_financeira(noticias)
    selic = (macro.get("selic_meta") or {}).get("valor")

    if noticia:
        return {
            "titulo": noticia.get("titulo") or "Mercado brasileiro no radar",
            "descricao": (
                noticia.get("resumo")
                or "Acompanhe essa movimentação porque juros, Bolsa e câmbio podem afetar renda fixa, crédito e decisões de investimento."
            )[:320],
            "destaque_primario_rotulo": "Fonte",
            "destaque_primario_valor": noticia.get("fonte") or "RSS",
            "destaque_secundario_rotulo": "Publicado",
            "destaque_secundario_valor": _formatar_horario_noticia(noticia.get("publicado_em")),
            "fonte": noticia.get("fonte") or "RSS",
        }

    if gastos_mes > 0 or transacoes or patrimonio > 0 or limite_credito > 0:
        if limite_credito > 0 and percentual_credito >= 70:
            titulo = "Atencao ao uso do cartao"
            orientacao = "O uso do limite esta alto; evite novas parcelas e priorize quitar despesas recentes."
        elif gastos_mes_anterior > 0 and gastos_mes > gastos_mes_anterior:
            titulo = "Gastos aceleraram neste mes"
            orientacao = "Revise categorias de maior peso antes de assumir novos compromissos."
        else:
            titulo = "Resumo financeiro do mes"
            orientacao = "Mantenha as categorias atualizadas para a IA identificar desvios mais cedo."

        descricao = (
            f"Voce registrou {_formatar_moeda(gastos_mes)} em gastos no mes "
            f"e esta usando {_formatar_percentual(percentual_credito)} do limite de credito. "
            f"{orientacao}"
        )

        return {
            "titulo": titulo,
            "descricao": descricao,
            "destaque_primario_rotulo": "Gastos do mes",
            "destaque_primario_valor": _formatar_moeda(gastos_mes),
            "destaque_secundario_rotulo": "Limite usado",
            "destaque_secundario_valor": _formatar_percentual(percentual_credito) if limite_credito > 0 else "Sem cartao",
            "fonte": "GrahanIA Analise",
        }

    titulo = "Vida financeira em modo preparacao"
    descricao = (
        "Ainda faltam lancamentos para uma leitura personalizada. "
        "Enquanto isso, acompanhe Selic, dolar e Ibovespa, pois eles influenciam renda fixa, credito e Bolsa brasileira."
    )

    return {
        "titulo": titulo,
        "descricao": descricao[:320],
        "destaque_primario_rotulo": "Selic",
        "destaque_primario_valor": f"{selic:.2f}%" if isinstance(selic, (int, float)) else "Sem dados",
        "destaque_secundario_rotulo": "Foco",
        "destaque_secundario_valor": "Reserva e controle",
        "fonte": "GrahanIA Analise",
    }


def _extrair_json(texto):
    inicio = texto.find("{")
    fim = texto.rfind("}")
    if inicio == -1 or fim == -1 or fim <= inicio:
        raise ValueError("Resposta do insight nao contem JSON")
    return json.loads(texto[inicio : fim + 1])


def _normalizar_insight(dados):
    return {
        "titulo": str(dados.get("titulo") or "Analise financeira do momento").strip()[:90],
        "descricao": str(dados.get("descricao") or "A GrahanIA esta avaliando seus dados e o contexto do mercado.").strip()[:360],
        "destaque_primario_rotulo": str(dados.get("destaque_primario_rotulo") or "Ponto principal").strip()[:60],
        "destaque_primario_valor": str(dados.get("destaque_primario_valor") or "Organizacao").strip()[:80],
        "destaque_secundario_rotulo": str(dados.get("destaque_secundario_rotulo") or "Acao sugerida").strip()[:60],
        "destaque_secundario_valor": str(dados.get("destaque_secundario_valor") or "Revisar gastos").strip()[:80],
        "fonte": str(dados.get("fonte") or "GrahanIA Analise").strip()[:80],
    }


def _consultar_mistral_insight(api_key, agent_id, agent_version, prompt):
    def executar():
        client = Mistral(api_key=api_key)
        resposta = client.beta.conversations.start(
            agent_id=agent_id,
            agent_version=agent_version,
            inputs=[{"role": "user", "content": prompt}],
        )
        texto = extrair_texto_resposta(resposta)
        return _normalizar_insight(_extrair_json(texto))

    executor = ThreadPoolExecutor(max_workers=1)
    futuro = executor.submit(executar)
    try:
        return futuro.result(timeout=INSIGHT_TIMEOUT_SEGUNDOS)
    except TimeoutError as erro:
        futuro.cancel()
        raise RuntimeError("Tempo limite do agente Insight excedido") from erro
    finally:
        executor.shutdown(wait=False, cancel_futures=True)


def _cache_get(id_usuario, atualizar=False):
    if atualizar:
        return None
    item = _INSIGHT_CACHE.get(id_usuario)
    if not item:
        return None
    criado_em, insight = item
    if (datetime.utcnow().timestamp() - criado_em) > INSIGHT_CACHE_TTL_SEGUNDOS:
        return None
    return insight


def _cache_set(id_usuario, insight):
    _INSIGHT_CACHE[id_usuario] = (datetime.utcnow().timestamp(), insight)
    return insight


def _obter_noticias_financeiras(atualizar=False):
    for termo in ("", "Ibovespa", "Selic", "Bolsa", "dolar", "mercado"):
        noticias = obter_noticias_rss(termo=termo, limite=6, atualizar=atualizar)
        if noticias.get("noticias"):
            return noticias
    return obter_noticias_rss(termo="", limite=6, atualizar=atualizar)


def gerar_insight_dashboard(id_usuario, atualizar=False):
    cache = _cache_get(id_usuario, atualizar=atualizar)
    if cache:
        return cache

    resumo = resumo_dashboard(id_usuario)
    transacoes = listar_transacoes(id_usuario)[:8]
    macro = obter_indicadores_macro_resumido(atualizar=atualizar)
    noticias = _obter_noticias_financeiras(atualizar=atualizar)

    api_key = obter_mistral_insight_api_key()
    agent_id = obter_mistral_insight_agent_id()
    agent_version = obter_mistral_insight_agent_version()

    if not api_key or not agent_id:
        return _cache_set(id_usuario, _fallback_insight(resumo, macro, noticias, transacoes))

    contexto = {
        "resumo_dashboard": resumo,
        "transacoes_recentes": transacoes,
        "indicadores_macro": macro,
        "noticias_recentes": noticias.get("noticias", []),
    }

    prompt = (
        "Voce e a IA de insights do GrahamIA, um dashboard financeiro pessoal. "
        "Gere uma analise curta, util e personalizada para o card do dashboard. "
        "Use uma noticia recente de mercado como assunto principal do card e conecte com a vida financeira do usuario. "
        "Se houver dados financeiros, relacione a noticia com gastos do mes, uso do cartao, patrimonio, tendencia ou risco. "
        "Nao copie manchetes literalmente; processe a informacao e explique por que ela importa para a vida financeira do usuario. "
        "Nao invente numeros nem recomendacoes absolutas de compra ou venda. "
        "Retorne somente JSON valido, sem markdown, exatamente com as chaves: "
        "titulo, descricao, destaque_primario_rotulo, destaque_primario_valor, "
        "destaque_secundario_rotulo, destaque_secundario_valor, fonte. "
        "A descricao deve ter no maximo 2 frases objetivas. Os destaques devem caber em cards pequenos.\n\n"
        f"Contexto: {json.dumps(contexto, ensure_ascii=False)}"
    )

    try:
        return _cache_set(id_usuario, _consultar_mistral_insight(api_key, agent_id, agent_version, prompt))
    except Exception as erro:
        fallback = _fallback_insight(resumo, macro, noticias, transacoes)
        fallback["erro_insight"] = str(erro)
        return _cache_set(id_usuario, fallback)

