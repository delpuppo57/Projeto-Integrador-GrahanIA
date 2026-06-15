from typing import Optional

from fastapi import FastAPI, File, UploadFile
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

from config import obter_origens_cors
from csv_importador import preparar_importacao_csv
from financeiro import (
    criar_carteira,
    criar_categoria,
    criar_transacao,
    exportar_fechamento_xlsx,
    fechamento_mensal,
    listar_carteiras,
    listar_categorias,
    listar_lancamentos_fixos,
    listar_transacoes,
    remover_categoria,
    remover_transacao,
    resumo_dashboard,
)
from insight_dashboard import gerar_insight_dashboard
from ia_mistral import excluir_conversa, listar_conversa, listar_interacoes, perguntar_ia, renomear_conversa
from mercado import (
    obter_cotacao_ativo,
    obter_cotacao_crypto,
    obter_indicadores_ativo,
    obter_indicadores_macro,
    obter_noticias_rss,
)
from modelos import (
    AtualizarContato,
    AtualizarConversaIA,
    AtualizarSenha,
    CadastroUsuario,
    LoginUsuario,
    NovaCarteira,
    NovaCategoria,
    NovaTransacao,
    PerguntaIA,
)
from usuarios import autenticar_usuario, atualizar_contato, atualizar_senha, buscar_usuario, cadastrar_usuario

app = FastAPI(title="GrahanIA API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=obter_origens_cors(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/saude")
def saude():
    return {"status": "ok", "servico": "GrahanIA API"}


@app.post("/usuarios/cadastro")
def rota_cadastrar_usuario(dados: CadastroUsuario):
    return cadastrar_usuario(dados)


@app.post("/usuarios/login")
def rota_login(dados: LoginUsuario):
    return autenticar_usuario(dados)


@app.get("/usuarios/{id_usuario}")
def rota_buscar_usuario(id_usuario: int):
    return buscar_usuario(id_usuario)


@app.patch("/usuarios/{id_usuario}/contato")
def rota_atualizar_contato(id_usuario: int, dados: AtualizarContato):
    return atualizar_contato(id_usuario, dados)


@app.patch("/usuarios/{id_usuario}/senha")
def rota_atualizar_senha(id_usuario: int, dados: AtualizarSenha):
    return atualizar_senha(id_usuario, dados)


@app.post("/carteiras")
def rota_criar_carteira(dados: NovaCarteira):
    return criar_carteira(dados)


@app.get("/carteiras/{id_usuario}")
def rota_listar_carteiras(id_usuario: int):
    return listar_carteiras(id_usuario)


@app.post("/categorias")
def rota_criar_categoria(dados: NovaCategoria):
    return criar_categoria(dados)


@app.get("/categorias/{id_usuario}")
def rota_listar_categorias(id_usuario: int):
    return listar_categorias(id_usuario)


@app.delete("/categorias/{id_categoria}")
def rota_remover_categoria(id_categoria: int, id_usuario: int):
    return remover_categoria(id_categoria, id_usuario)


@app.post("/transacoes")
def rota_criar_transacao(dados: NovaTransacao):
    return criar_transacao(dados)


@app.get("/transacoes/{id_usuario}")
def rota_listar_transacoes(id_usuario: int, busca: str = "", tipo: str = ""):
    return listar_transacoes(id_usuario, busca, tipo)


@app.delete("/transacoes/{id_transacao}")
def rota_remover_transacao(id_transacao: int, id_usuario: int):
    return remover_transacao(id_transacao, id_usuario)


@app.get("/dashboard/{id_usuario}")
def rota_dashboard(id_usuario: int):
    return resumo_dashboard(id_usuario)


@app.get("/dashboard/{id_usuario}/insight")
def rota_insight_dashboard(id_usuario: int, atualizar: bool = False):
    return gerar_insight_dashboard(id_usuario, atualizar=atualizar)


@app.get("/mercado/cotacao/{ticker}")
def rota_cotacao_ativo(ticker: str, atualizar: bool = False):
    return obter_cotacao_ativo(ticker, atualizar=atualizar)


@app.get("/mercado/cripto/{moeda}")
def rota_cotacao_crypto(moeda: str, moeda_referencia: str = "BRL", atualizar: bool = False):
    return obter_cotacao_crypto(moeda, moeda_referencia=moeda_referencia, atualizar=atualizar)


@app.get("/mercado/indicadores/{ticker}")
def rota_indicadores_ativo(ticker: str):
    return obter_indicadores_ativo(ticker)


@app.get("/mercado/macro")
def rota_indicadores_macro(atualizar: bool = False):
    return obter_indicadores_macro(atualizar=atualizar)


@app.get("/mercado/noticias")
def rota_noticias_mercado(termo: str = "", limite: int = 5, atualizar: bool = False):
    return obter_noticias_rss(termo=termo, limite=limite, atualizar=atualizar)


@app.get("/fechamento/{id_usuario}")
def rota_fechamento(id_usuario: int, ano_mes: Optional[str] = None):
    return fechamento_mensal(id_usuario, ano_mes)


@app.get("/fechamento/{id_usuario}/exportar")
def rota_exportar_fechamento(id_usuario: int, ano_mes: Optional[str] = None):
    caminho_arquivo, nome_arquivo = exportar_fechamento_xlsx(id_usuario, ano_mes)
    return FileResponse(
        path=caminho_arquivo,
        filename=nome_arquivo,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@app.get("/configuracoes/{id_usuario}/lancamentos-fixos")
def rota_lancamentos_fixos(id_usuario: int):
    return listar_lancamentos_fixos(id_usuario)


@app.post("/ia/perguntar")
def rota_perguntar_ia(dados: PerguntaIA):
    return perguntar_ia(dados)


@app.get("/ia/historico/{id_usuario}")
def rota_historico_ia(id_usuario: int):
    return listar_interacoes(id_usuario)


@app.get("/ia/conversa/{id_usuario}/{id_conversa}")
def rota_conversa_ia(id_usuario: int, id_conversa: str):
    return listar_conversa(id_usuario, id_conversa)


@app.patch("/ia/conversa/{id_usuario}/{id_conversa}")
def rota_renomear_conversa_ia(id_usuario: int, id_conversa: str, dados: AtualizarConversaIA):
    return renomear_conversa(id_usuario, id_conversa, dados)


@app.delete("/ia/conversa/{id_usuario}/{id_conversa}")
def rota_excluir_conversa_ia(id_usuario: int, id_conversa: str):
    return excluir_conversa(id_usuario, id_conversa)


@app.post("/importar/csv/{id_usuario}")
async def rota_importar_csv(id_usuario: int, arquivo: UploadFile = File(...)):
    conteudo = await arquivo.read()
    return preparar_importacao_csv(id_usuario, arquivo.filename, conteudo)

