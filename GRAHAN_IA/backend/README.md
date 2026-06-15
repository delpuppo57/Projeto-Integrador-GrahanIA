# Backend GrahanIA

Backend simples em FastAPI para conectar o front do GrahanIA ao PostgreSQL/Supabase usando SQL puro.

## Estrutura

```text
backend/
  main.py            Rotas da API
  config.py          Variaveis de ambiente
  database.py        Conexao PostgreSQL e execucao de SQL puro
  modelos.py         Modelos de entrada da API
  usuarios.py        Funcoes de cadastro, login e conta
  financeiro.py      Carteiras, categorias, transacoes, dashboard e fechamento
  ia_mistral.py      Integracao com Mistral AI
  csv_importador.py  Recebimento inicial de CSV
  helpers.py         Senha, conversoes e normalizacao
```

## Tecnologias

- Python
- FastAPI
- PostgreSQL/Supabase
- SQL puro com psycopg2
- Mistral AI

## Como preparar

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Depois preencha o `.env` com a `DATABASE_URL` do Supabase e a chave da Mistral.

## Como rodar

```bash
uvicorn main:app --reload
```

A API fica em:

```text
http://127.0.0.1:8000
```

Documentacao automatica:

```text
http://127.0.0.1:8000/docs
```

## Rotas principais

- `POST /usuarios/cadastro`
- `POST /usuarios/login`
- `GET /usuarios/{id_usuario}`
- `PATCH /usuarios/{id_usuario}/contato`
- `PATCH /usuarios/{id_usuario}/senha`
- `POST /carteiras`
- `GET /carteiras/{id_usuario}`
- `POST /categorias`
- `GET /categorias/{id_usuario}`
- `POST /transacoes`
- `GET /transacoes/{id_usuario}`
- `DELETE /transacoes/{id_transacao}`
- `GET /dashboard/{id_usuario}`
- `GET /dashboard/{id_usuario}/insight`
- `GET /mercado/cotacao/{ticker}`
- `GET /mercado/cripto/{moeda}`
- `GET /mercado/indicadores/{ticker}`
- `GET /mercado/macro`
- `GET /mercado/noticias`
- `GET /fechamento/{id_usuario}`
- `GET /configuracoes/{id_usuario}/lancamentos-fixos`
- `POST /ia/perguntar`
- `GET /ia/historico/{id_usuario}`
- `POST /importar/csv/{id_usuario}`

## Observacao sobre banco

O banco ja foi alinhado no Supabase para as tabelas principais:

- `usuario`
- `carteira`
- `categoria`
- `transacao`
- `interacao_ia`

As tabelas `clientes` e `possui` ficaram como legado, fora do fluxo principal.

## Dados de mercado

O GrahamIA usa fontes gratuitas ou com token simples:

- `brapi.dev` para cotacoes e dados basicos de ativos
- `AwesomeAPI` para criptoativos como BTC/BRL quando a brapi nao liberar cripto no plano atual
- Banco Central SGS para indicadores macroeconomicos
- Feeds RSS publicos para noticias de mercado
- Agente Mistral Insight para resumir o card amarelo do dashboard
