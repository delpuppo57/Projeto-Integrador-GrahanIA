from uuid import uuid4

from fastapi import HTTPException
from mistralai.client import Mistral

from config import (
    obter_mistral_agent_id,
    obter_mistral_agent_version,
    obter_mistral_api_key,
)
from database import executar_sql
from financeiro import listar_transacoes, resumo_dashboard
from helpers import limpar_lista
from mercado import obter_contexto_mercado_pergunta


def _formatar_moeda(valor):
    try:
        return f"R$ {float(valor):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    except (TypeError, ValueError):
        return "sem preco"


def _formatar_contexto_mercado(mercado):
    cotacoes = mercado.get("cotacoes") or []
    if not cotacoes:
        return "Nenhuma cotacao de mercado foi solicitada ou encontrada nesta pergunta."

    linhas = []
    for item in cotacoes:
        ticker = item.get("ticker") or item.get("nome") or "Ativo"
        variacao = item.get("variacao_percentual")
        variacao_texto = f"{variacao:.2f}%" if isinstance(variacao, (int, float)) else "sem variacao"
        linhas.append(
            f"{ticker}: preco {_formatar_moeda(item.get('preco'))}, "
            f"variacao {variacao_texto}, fonte {item.get('fonte') or 'mercado'}"
        )

    return " | ".join(linhas)


def montar_contexto_financeiro(id_usuario, pergunta=""):
    resumo = resumo_dashboard(id_usuario)
    recentes = listar_transacoes(id_usuario)[:10]
    mercado = obter_contexto_mercado_pergunta(pergunta)
    return (
        f"Resumo financeiro: {resumo}. "
        f"Ultimas transacoes: {recentes}. "
        f"Dados atuais de mercado consultados pelo backend: {_formatar_contexto_mercado(mercado)}."
    )


def montar_contexto_conversa(id_usuario, id_conversa):
    if not id_conversa:
        return ""

    try:
        mensagens = executar_sql(
            """
            select pergunta_usuario, resposta_ia
            from interacao_ia
            where fk_usuario_id_usuario = %s
              and coalesce(id_conversa, 'conv_' || id_interacao::text) = %s
            order by data_hora asc, id_interacao asc
            limit 8
            """,
            [id_usuario, id_conversa],
            buscar=True,
        )
    except Exception:
        return ""

    if not mensagens:
        return ""

    partes = []
    for item in mensagens:
        partes.append(f"Usuario: {item.get('pergunta_usuario')}")
        partes.append(f"GrahanIA: {item.get('resposta_ia')}")

    return "Historico recente desta conversa, para continuidade natural: " + " | ".join(partes)


def _texto_de_content(content):
    if content is None:
        return ""

    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        partes = []
        for item in content:
            texto = _texto_de_content(item)
            if texto:
                partes.append(texto)
        return "\n".join(partes).strip()

    if isinstance(content, dict):
        for chave in ("text", "content", "value", "message"):
            texto = _texto_de_content(content.get(chave))
            if texto:
                return texto
        return ""

    for atributo in ("text", "content", "value", "message"):
        texto = _texto_de_content(getattr(content, atributo, None))
        if texto:
            return texto

    return ""


def extrair_texto_resposta(resposta):
    import ast
    import re

    outputs = getattr(resposta, "outputs", None) or []
    for item in outputs:
        texto = _texto_de_content(getattr(item, "content", None))
        if texto:
            return texto

    texto_direto = _texto_de_content(getattr(resposta, "content", None))
    if texto_direto:
        return texto_direto

    bruto = str(resposta)

    match = re.search(r"content='((?:\\'|[^'])*)'", bruto, re.DOTALL)
    if match:
        texto = match.group(1)
        try:
            return ast.literal_eval("'" + texto + "'").strip()
        except Exception:
            return texto.replace("\\n", "\n").strip()

    match = re.search(r'content="((?:\\"|[^"])*)"', bruto, re.DOTALL)
    if match:
        texto = match.group(1)
        return texto.replace("\\n", "\n").strip()

    return "Nao foi possivel extrair o texto da resposta da IA."


def _titulo_conversa(pergunta, titulo_informado=None):
    titulo = str(titulo_informado or pergunta or "Conversa").strip()
    if not titulo:
        titulo = "Conversa"
    return titulo[:80]


def _buscar_titulo_conversa(id_usuario, id_conversa):
    if not id_conversa:
        return None

    try:
        registro = executar_sql(
            """
            select titulo_conversa
            from interacao_ia
            where fk_usuario_id_usuario = %s
              and coalesce(id_conversa, 'conv_' || id_interacao::text) = %s
              and titulo_conversa is not null
            order by data_hora asc, id_interacao asc
            limit 1
            """,
            [id_usuario, id_conversa],
            buscar_um=True,
        )
    except Exception:
        return None

    return registro.get("titulo_conversa") if registro else None


def perguntar_ia(dados):
    api_key = obter_mistral_api_key()
    if not api_key:
        raise HTTPException(status_code=500, detail="MISTRAL_API_KEY nao configurada")

    agent_id = obter_mistral_agent_id()
    if not agent_id:
        raise HTTPException(status_code=500, detail="MISTRAL_AGENT_ID nao configurado")

    agent_version = obter_mistral_agent_version()
    contexto = montar_contexto_financeiro(dados.id_usuario, dados.pergunta)
    id_conversa = dados.id_conversa or f"conv_{uuid4().hex[:16]}"
    titulo_existente = _buscar_titulo_conversa(dados.id_usuario, dados.id_conversa)
    titulo = _titulo_conversa(dados.pergunta, dados.titulo_conversa or titulo_existente)
    contexto_conversa = montar_contexto_conversa(dados.id_usuario, dados.id_conversa)

    try:
        client = Mistral(api_key=api_key)
        resposta = client.beta.conversations.start(
            agent_id=agent_id,
            agent_version=agent_version,
            inputs=[
                {
                    "role": "user",
                    "content": (
                        "Voce e o GrahanIA. Responda como um chat financeiro direto e natural. "
                        "Nao use emojis. Nao use markdown pesado. Nao use titulos grandes. "
                        "Para perguntas simples, responda em 2 a 5 frases e no maximo 100 palavras. "
                        "Se fizer sentido, termine com uma pergunta curta para continuar a conversa.\n\n"
                        "Se houver historico recente da conversa, continue daquele ponto. "
                        "Nao se reapresente e nao trate cada pergunta como uma conversa nova. "
                        "Use o historico apenas para entender contexto, nunca para inventar dados financeiros.\n\n"
                        "Quando houver dados atuais de mercado no contexto, use esses dados como fonte principal. "
                        "Nao diga que nao conseguiu buscar a cotacao se o contexto trouxer preco, variacao ou fonte.\n\n"
                        f"{contexto_conversa}\n\n"
                        f"{contexto}\n\n"
                        f"Pergunta do usuario: {dados.pergunta}"
                    ),
                }
            ],
        )
    except Exception as erro:
        raise HTTPException(status_code=502, detail=f"Erro ao consultar a Mistral AI: {erro}")

    conteudo = extrair_texto_resposta(resposta)

    try:
        executar_sql(
            """
            insert into interacao_ia
            (fk_usuario_id_usuario, pergunta_usuario, resposta_ia, data_hora, id_conversa, titulo_conversa)
            values (%s, %s, %s, now(), %s, %s)
            """,
            [dados.id_usuario, dados.pergunta, conteudo, id_conversa, titulo],
        )
    except Exception:
        executar_sql(
            """
            insert into interacao_ia (fk_usuario_id_usuario, pergunta_usuario, resposta_ia, data_hora)
            values (%s, %s, %s, now())
            """,
            [dados.id_usuario, dados.pergunta, conteudo],
        )

    return {"resposta": conteudo, "id_conversa": id_conversa, "titulo_conversa": titulo}


def listar_interacoes(id_usuario):
    try:
        registros = executar_sql(
            """
            select
                coalesce(id_conversa, 'conv_' || id_interacao::text) as id_conversa,
                coalesce(
                    (array_remove(array_agg(titulo_conversa order by data_hora asc, id_interacao asc), null))[1],
                    left((array_agg(pergunta_usuario order by data_hora asc, id_interacao asc))[1], 80)
                ) as titulo_conversa,
                max(data_hora) as data_hora,
                count(*) as total_mensagens
            from interacao_ia
            where fk_usuario_id_usuario = %s
            group by coalesce(id_conversa, 'conv_' || id_interacao::text)
            order by max(data_hora) desc
            """,
            [id_usuario],
            buscar=True,
        )
        return limpar_lista(registros)
    except Exception:
        registros = executar_sql(
            """
            select id_interacao, pergunta_usuario, resposta_ia, data_hora
            from interacao_ia
            where fk_usuario_id_usuario = %s
            order by data_hora desc, id_interacao desc
            """,
            [id_usuario],
            buscar=True,
        )
        return limpar_lista(registros)


def listar_conversa(id_usuario, id_conversa):
    registros = executar_sql(
        """
        select id_interacao, pergunta_usuario, resposta_ia, data_hora,
               coalesce(id_conversa, 'conv_' || id_interacao::text) as id_conversa,
               titulo_conversa
        from interacao_ia
        where fk_usuario_id_usuario = %s
          and coalesce(id_conversa, 'conv_' || id_interacao::text) = %s
        order by data_hora asc, id_interacao asc
        """,
        [id_usuario, id_conversa],
        buscar=True,
    )
    return limpar_lista(registros)


def renomear_conversa(id_usuario, id_conversa, dados):
    titulo = _titulo_conversa(dados.titulo_conversa)
    executar_sql(
        """
        update interacao_ia
        set titulo_conversa = %s
        where fk_usuario_id_usuario = %s
          and coalesce(id_conversa, 'conv_' || id_interacao::text) = %s
        """,
        [titulo, id_usuario, id_conversa],
    )
    return {"mensagem": "Conversa renomeada", "id_conversa": id_conversa, "titulo_conversa": titulo}


def excluir_conversa(id_usuario, id_conversa):
    executar_sql(
        """
        delete from interacao_ia
        where fk_usuario_id_usuario = %s
          and coalesce(id_conversa, 'conv_' || id_interacao::text) = %s
        """,
        [id_usuario, id_conversa],
    )
    return {"mensagem": "Conversa excluida", "id_conversa": id_conversa}

