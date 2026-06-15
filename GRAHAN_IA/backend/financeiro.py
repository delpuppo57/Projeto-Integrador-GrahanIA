from datetime import date

from calendar import monthrange

from fastapi import HTTPException

from database import executar_sql
from helpers import limpar_lista, limpar_registro, normalizar_texto


from pathlib import Path
from shutil import copyfile

from openpyxl import load_workbook


BASE_DIR = Path(__file__).resolve().parent
TEMPLATE_EXCEL = BASE_DIR / "templates" / "GrahanIA_Base_Template.xlsx"
EXPORT_DIR = BASE_DIR / "exports"
MESES_PT = [
    "Janeiro",
    "Fevereiro",
    "Marco",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
]


def data_para_date(valor):
    if isinstance(valor, date):
        return valor
    return date.fromisoformat(str(valor)[:10])


def inicio_do_mes(valor_data):
    data_obj = data_para_date(valor_data)
    return date(data_obj.year, data_obj.month, 1)


def adicionar_meses(valor_data, meses):
    mes_indice = valor_data.month - 1 + meses
    ano = valor_data.year + mes_indice // 12
    mes = mes_indice % 12 + 1
    dia = min(valor_data.day, monthrange(ano, mes)[1])
    return date(ano, mes, dia)


def data_recorrente_para_mes(mes_inicio, dia_original):
    ultimo_dia = monthrange(mes_inicio.year, mes_inicio.month)[1]
    return date(mes_inicio.year, mes_inicio.month, min(dia_original, ultimo_dia))


def nome_ciclo_excel(valor_data):
    data_obj = data_para_date(valor_data)
    return f"{MESES_PT[data_obj.month - 1]}/{data_obj.year}"


def tipo_excel(tipo):
    tipo_normalizado = normalizar_texto(tipo)
    if tipo_normalizado in ("receita", "entrada"):
        return "Entrada"
    return "Sa\u00edda"


def obter_aba(workbook, trecho_nome):
    for nome in workbook.sheetnames:
        if trecho_nome.lower() in nome.lower():
            return workbook[nome]
    raise HTTPException(status_code=500, detail=f"Aba '{trecho_nome}' nao encontrada no template")


def limpar_intervalo(aba, linha_inicial, linha_final, coluna_inicial, coluna_final):
    for linha in aba.iter_rows(
        min_row=linha_inicial,
        max_row=linha_final,
        min_col=coluna_inicial,
        max_col=coluna_final,
    ):
        for celula in linha:
            celula.value = None


def listar_categorias_excel(id_usuario):
    return executar_sql(
        """
        select id_categoria, nome, tipo
        from categoria
        where fk_usuario_id_usuario = %s
        order by tipo, nome
        """,
        [id_usuario],
        buscar=True,
    )


def listar_transacoes_excel(id_usuario, ano_mes):
    return executar_sql(
        """
        select id_transacao, descricao, valor_total, tipo, categoria,
               data_transacao, parcelas, parcela_atual
        from transacao
        where fk_usuario_id_usuario = %s
          and to_char(data_transacao, 'YYYY-MM') = %s
        order by data_transacao asc, id_transacao asc
        """,
        [id_usuario, ano_mes],
        buscar=True,
    )


def preencher_categorias_excel(workbook, categorias):
    aba = obter_aba(workbook, "Categorias")
    limpar_intervalo(aba, 9, 500, 2, 5)

    linha_entrada = 9
    linha_saida = 9

    for categoria in limpar_lista(categorias):
        if tipo_excel(categoria.get("tipo")) == "Entrada":
            aba.cell(row=linha_entrada, column=2, value=categoria.get("id_categoria"))
            aba.cell(row=linha_entrada, column=3, value=categoria.get("nome"))
            linha_entrada += 1
        else:
            aba.cell(row=linha_saida, column=4, value=categoria.get("id_categoria"))
            aba.cell(row=linha_saida, column=5, value=categoria.get("nome"))
            linha_saida += 1


def preencher_transacoes_excel(workbook, transacoes):
    aba = obter_aba(workbook, "Transa")
    limpar_intervalo(aba, 8, 1000, 2, 11)

    for indice, transacao in enumerate(limpar_lista(transacoes), start=8):
        data_transacao = data_para_date(transacao.get("data_transacao"))
        parcelas = int(transacao.get("parcelas") or 1)
        parcela_atual = int(transacao.get("parcela_atual") or 1)
        valor_total = round(float(transacao.get("valor_total") or 0), 2)

        aba.cell(row=indice, column=2, value=transacao.get("id_transacao"))
        celula_data = aba.cell(row=indice, column=3, value=data_transacao)
        celula_data.number_format = "dd/mm/yyyy"
        aba.cell(row=indice, column=4, value=tipo_excel(transacao.get("tipo")))
        aba.cell(row=indice, column=5, value=transacao.get("categoria"))
        aba.cell(row=indice, column=6, value=transacao.get("descricao"))
        celula_valor = aba.cell(row=indice, column=7, value=valor_total)
        celula_valor.number_format = '"R$" #,##0.00;[Red]-"R$" #,##0.00'
        aba.cell(row=indice, column=8, value=parcelas)
        aba.cell(row=indice, column=9, value=nome_ciclo_excel(data_transacao))
        aba.cell(row=indice, column=10, value="Confirmado")
        aba.cell(
            row=indice,
            column=11,
            value=f"Parcela {parcela_atual}/{parcelas}" if parcelas > 1 else "A vista",
        )


def atualizar_fechamento_excel(workbook, ano_mes):
    ano, mes = ano_mes.split("-")
    aba = obter_aba(workbook, "Fechamento")
    aba["B5"] = f"Ciclo:  {MESES_PT[int(mes) - 1].upper()} / {ano}"
    aba["J5"] = "Status:  Pronto para exportacao"

    try:
        workbook.calculation.fullCalcOnLoad = True
        workbook.calculation.forceFullCalc = True
    except AttributeError:
        pass


def exportar_fechamento_xlsx(id_usuario, ano_mes=None):
    ano_mes = ano_mes or date.today().strftime("%Y-%m")

    if not TEMPLATE_EXCEL.exists():
        raise HTTPException(status_code=500, detail="Template Excel do GrahanIA nao encontrado")

    try:
        date.fromisoformat(f"{ano_mes}-01")
    except ValueError as erro:
        raise HTTPException(status_code=400, detail="Ciclo invalido. Use o formato YYYY-MM") from erro

    categorias = listar_categorias_excel(id_usuario)
    transacoes = listar_transacoes_excel(id_usuario, ano_mes)

    EXPORT_DIR.mkdir(exist_ok=True)
    ano, mes = ano_mes.split("-")
    nome_arquivo = f"GrahanIA_{ano}_{int(mes):02d}.xlsx"
    caminho_saida = EXPORT_DIR / nome_arquivo

    copyfile(TEMPLATE_EXCEL, caminho_saida)
    workbook = load_workbook(caminho_saida)
    preencher_categorias_excel(workbook, categorias)
    preencher_transacoes_excel(workbook, transacoes)
    atualizar_fechamento_excel(workbook, ano_mes)
    workbook.save(caminho_saida)

    return caminho_saida, nome_arquivo


def criar_carteira(dados):
    saldo = 0 if normalizar_texto(dados.tipo_conta) == "cartao de credito" else dados.saldo
    carteira = executar_sql(
        """
        insert into carteira (fk_usuario_id_usuario, nome_conta, instituicao, tipo_conta, saldo, limite_banco)
        values (%s, %s, %s, %s, %s, %s)
        returning id_carteira, nome_conta, instituicao, tipo_conta, saldo, limite_banco
        """,
        [dados.id_usuario, dados.nome_conta, dados.instituicao, dados.tipo_conta, saldo, dados.limite_banco],
        buscar_um=True,
    )
    return limpar_registro(carteira)


def listar_carteiras(id_usuario):
    carteiras = executar_sql(
        """
        select id_carteira, nome_conta, instituicao, tipo_conta, saldo, limite_banco
        from carteira
        where fk_usuario_id_usuario = %s
        order by id_carteira desc
        """,
        [id_usuario],
        buscar=True,
    )
    return limpar_lista(carteiras)


def criar_categoria(dados):
    categoria = executar_sql(
        """
        insert into categoria (fk_usuario_id_usuario, nome, tipo, limite_mensal, descricao, cor)
        values (%s, %s, %s, %s, %s, %s)
        returning id_categoria, nome, tipo, limite_mensal, descricao, cor
        """,
        [dados.id_usuario, dados.nome, dados.tipo, dados.limite_mensal, dados.descricao, dados.cor],
        buscar_um=True,
    )
    return limpar_registro(categoria)


def listar_categorias(id_usuario):
    categorias = executar_sql(
        """
        select id_categoria, nome, tipo, limite_mensal, descricao, cor
        from categoria
        where fk_usuario_id_usuario = %s
        order by tipo, nome
        """,
        [id_usuario],
        buscar=True,
    )
    return limpar_lista(categorias)


def remover_categoria(id_categoria, id_usuario):
    removida = executar_sql(
        """
        delete from categoria
        where id_categoria = %s and fk_usuario_id_usuario = %s
        returning id_categoria
        """,
        [id_categoria, id_usuario],
        buscar_um=True,
    )
    if not removida:
        raise HTTPException(status_code=404, detail="Categoria nao encontrada")
    return {"mensagem": "Categoria removida com sucesso"}


def buscar_carteira(id_carteira, id_usuario=None):
    parametros = [id_carteira]
    filtro_usuario = ""
    if id_usuario is not None:
        filtro_usuario = " and fk_usuario_id_usuario = %s"
        parametros.append(id_usuario)

    carteira = executar_sql(
        f"select id_carteira, tipo_conta, limite_banco from carteira where id_carteira = %s{filtro_usuario}",
        parametros,
        buscar_um=True,
    )
    if not carteira:
        raise HTTPException(status_code=404, detail="Carteira nao encontrada")
    return carteira


def carteira_eh_cartao(carteira):
    tipo = normalizar_texto(carteira.get("tipo_conta"))
    return tipo.startswith("cart") or "credito" in tipo


def calcular_delta_saldo(tipo, valor):
    if tipo == "receita":
        return float(valor)
    if tipo == "despesa":
        return -float(valor)
    raise HTTPException(status_code=400, detail="Tipo de transacao invalido")


def atualizar_saldo_carteira(id_carteira, id_usuario, delta):
    executar_sql(
        """
        update carteira
        set saldo = saldo + %s
        where id_carteira = %s and fk_usuario_id_usuario = %s
        """,
        [delta, id_carteira, id_usuario],
    )


def lancamento_recorrente_existe(base, data_lancamento):
    existente = executar_sql(
        """
        select id_transacao
        from transacao
        where fk_usuario_id_usuario = %s
          and fk_carteira_id_carteira = %s
          and descricao = %s
          and valor_total = %s
          and tipo = %s
          and categoria = %s
          and date_trunc('month', data_transacao) = date_trunc('month', %s::date)
        limit 1
        """,
        [
            base["fk_usuario_id_usuario"],
            base["fk_carteira_id_carteira"],
            base["descricao"],
            base["valor_total"],
            base["tipo"],
            base["categoria"],
            data_lancamento,
        ],
        buscar_um=True,
    )
    return bool(existente)


def criar_lancamento_recorrente_mes(base, data_lancamento):
    transacao = executar_sql(
        """
        insert into transacao
        (fk_usuario_id_usuario, fk_carteira_id_carteira, descricao, valor_total, tipo, categoria, data_transacao, parcelas, parcela_atual, recorrente)
        values (%s, %s, %s, %s, %s, %s, %s, 1, 1, false)
        returning id_transacao
        """,
        [
            base["fk_usuario_id_usuario"],
            base["fk_carteira_id_carteira"],
            base["descricao"],
            base["valor_total"],
            base["tipo"],
            base["categoria"],
            data_lancamento,
        ],
        buscar_um=True,
    )

    carteira = buscar_carteira(base["fk_carteira_id_carteira"], base["fk_usuario_id_usuario"])
    if not carteira_eh_cartao(carteira):
        atualizar_saldo_carteira(
            base["fk_carteira_id_carteira"],
            base["fk_usuario_id_usuario"],
            calcular_delta_saldo(normalizar_texto(base["tipo"]), base["valor_total"]),
        )

    return transacao


def materializar_lancamentos_fixos(id_usuario, ate=None):
    ate = ate or date.today()
    mes_limite = inicio_do_mes(ate)
    bases = executar_sql(
        """
        select id_transacao, fk_usuario_id_usuario, fk_carteira_id_carteira,
               descricao, valor_total, tipo, categoria, data_transacao
        from transacao
        where fk_usuario_id_usuario = %s and recorrente = true
        order by data_transacao asc, id_transacao asc
        """,
        [id_usuario],
        buscar=True,
    )

    criadas = 0
    for base in limpar_lista(bases):
        data_base = data_para_date(base["data_transacao"])
        mes_alvo = adicionar_meses(inicio_do_mes(data_base), 1)

        while mes_alvo <= mes_limite:
            data_lancamento = data_recorrente_para_mes(mes_alvo, data_base.day)
            if not lancamento_recorrente_existe(base, data_lancamento):
                if normalizar_texto(base["tipo"]) == "despesa":
                    validar_limite_cartao(
                        base["fk_carteira_id_carteira"],
                        base["fk_usuario_id_usuario"],
                        float(base["valor_total"] or 0),
                    )
                criar_lancamento_recorrente_mes(base, data_lancamento)
                criadas += 1

            mes_alvo = adicionar_meses(mes_alvo, 1)

    return criadas


def calcular_limite_usado(id_carteira):
    usado = executar_sql(
        """
        select coalesce(sum(valor_total), 0) as total
        from transacao
        where fk_carteira_id_carteira = %s and tipo = 'despesa'
          and data_transacao >= date_trunc('month', current_date)::date
        """,
        [id_carteira],
        buscar_um=True,
    )
    return float(usado["total"] or 0)


def validar_limite_cartao(id_carteira, id_usuario, valor_total):
    carteira = buscar_carteira(id_carteira, id_usuario)
    if normalizar_texto(carteira["tipo_conta"]) != "cartao de credito":
        return

    limite = float(carteira["limite_banco"] or 0)
    disponivel = limite - calcular_limite_usado(id_carteira)
    if valor_total > disponivel:
        raise HTTPException(
            status_code=400,
            detail={
                "titulo": "Limite excedido",
                "mensagem": "Esta compra ultrapassa o limite disponivel do cartao selecionado.",
            },
        )


def criar_transacao(dados):
    if dados.valor_total <= 0:
        raise HTTPException(status_code=400, detail="Valor precisa ser maior que zero")
    if dados.parcelas < 1:
        raise HTTPException(status_code=400, detail="Parcelas precisa ser maior que zero")

    carteira = buscar_carteira(dados.id_carteira, dados.id_usuario)
    tipo_transacao = normalizar_texto(dados.tipo)
    if tipo_transacao not in ("receita", "despesa"):
        raise HTTPException(status_code=400, detail="Tipo de transacao invalido")

    if tipo_transacao == "despesa":
        validar_limite_cartao(dados.id_carteira, dados.id_usuario, dados.valor_total)

    data_base = dados.data_transacao or date.today()
    valor_parcela = dados.valor_total / dados.parcelas
    criadas = []

    for parcela_atual in range(1, dados.parcelas + 1):
        transacao = executar_sql(
            """
            insert into transacao
            (fk_usuario_id_usuario, fk_carteira_id_carteira, descricao, valor_total, tipo, categoria, data_transacao, parcelas, parcela_atual, recorrente)
            values (%s, %s, %s, %s, %s, %s, (%s::date + (%s || ' months')::interval)::date, %s, %s, %s)
            returning id_transacao, descricao, valor_total, tipo, categoria, data_transacao, parcelas, parcela_atual, recorrente
            """,
            [
                dados.id_usuario,
                dados.id_carteira,
                dados.descricao,
                valor_parcela,
                tipo_transacao,
                dados.categoria,
                data_base,
                parcela_atual - 1,
                dados.parcelas,
                parcela_atual,
                dados.recorrente,
            ],
            buscar_um=True,
        )
        criadas.append(transacao)

    if not carteira_eh_cartao(carteira):
        atualizar_saldo_carteira(
            dados.id_carteira,
            dados.id_usuario,
            calcular_delta_saldo(tipo_transacao, dados.valor_total),
        )

    return limpar_lista(criadas)


def listar_transacoes(id_usuario, busca="", tipo=""):
    materializar_lancamentos_fixos(id_usuario)

    filtros = [id_usuario]
    where = ["t.fk_usuario_id_usuario = %s"]

    if busca:
        filtros.extend([f"%{busca.lower()}%", f"%{busca.lower()}%"])
        where.append("(lower(t.descricao) like %s or lower(t.categoria) like %s)")

    if tipo:
        filtros.append(tipo)
        where.append("t.tipo = %s")

    transacoes = executar_sql(
        f"""
        select t.id_transacao, t.descricao, t.valor_total, t.tipo, t.categoria,
               t.data_transacao, t.parcelas, t.parcela_atual, t.recorrente,
               c.id_carteira, c.nome_conta, c.instituicao, c.tipo_conta
        from transacao t
        join carteira c on c.id_carteira = t.fk_carteira_id_carteira
        where {' and '.join(where)}
        order by t.data_transacao desc, t.id_transacao desc
        """,
        filtros,
        buscar=True,
    )
    return limpar_lista(transacoes)


def remover_transacao(id_transacao, id_usuario):
    transacao = executar_sql(
        """
        select t.id_transacao, t.valor_total, t.tipo, t.fk_carteira_id_carteira,
               c.tipo_conta
        from transacao t
        join carteira c on c.id_carteira = t.fk_carteira_id_carteira
        where t.id_transacao = %s and t.fk_usuario_id_usuario = %s
        """,
        [id_transacao, id_usuario],
        buscar_um=True,
    )
    if not transacao:
        raise HTTPException(status_code=404, detail="Transacao nao encontrada")

    removida = executar_sql(
        """
        delete from transacao
        where id_transacao = %s and fk_usuario_id_usuario = %s
        returning id_transacao
        """,
        [id_transacao, id_usuario],
        buscar_um=True,
    )
    if not removida:
        raise HTTPException(status_code=404, detail="Transacao nao encontrada")

    if not carteira_eh_cartao(transacao):
        atualizar_saldo_carteira(
            transacao["fk_carteira_id_carteira"],
            id_usuario,
            -calcular_delta_saldo(normalizar_texto(transacao["tipo"]), transacao["valor_total"]),
        )

    return {"mensagem": "Transacao removida"}


def resumo_dashboard(id_usuario):
    patrimonio = executar_sql(
        "select coalesce(sum(saldo), 0) as total from carteira where fk_usuario_id_usuario = %s and lower(tipo_conta) not like 'cart%%'",
        [id_usuario],
        buscar_um=True,
    )
    credito_limite = executar_sql(
        """
        select coalesce(sum(limite_banco), 0) as limite
        from carteira
        where fk_usuario_id_usuario = %s and lower(tipo_conta) like 'cart%%'
        """,
        [id_usuario],
        buscar_um=True,
    )
    credito_usado = executar_sql(
        """
        select coalesce(sum(t.valor_total), 0) as usado
        from transacao t
        join carteira c on c.id_carteira = t.fk_carteira_id_carteira
        where c.fk_usuario_id_usuario = %s
          and lower(c.tipo_conta) like 'cart%%'
          and t.tipo = 'despesa'
          and t.data_transacao >= date_trunc('month', current_date)::date
        """,
        [id_usuario],
        buscar_um=True,
    )
    gastos_mes = executar_sql(
        """
        select coalesce(sum(valor_total), 0) as total
        from transacao
        where fk_usuario_id_usuario = %s and tipo = 'despesa'
          and date_trunc('month', data_transacao) = date_trunc('month', current_date)
        """,
        [id_usuario],
        buscar_um=True,
    )
    gastos_mes_anterior = executar_sql(
        """
        select coalesce(sum(valor_total), 0) as total
        from transacao
        where fk_usuario_id_usuario = %s and tipo = 'despesa'
          and date_trunc('month', data_transacao) = date_trunc('month', current_date - interval '1 month')
        """,
        [id_usuario],
        buscar_um=True,
    )
    gastos_por_dia = executar_sql(
        """
        select extract(day from data_transacao)::int as dia,
               coalesce(sum(valor_total), 0) as total
        from transacao
        where fk_usuario_id_usuario = %s and tipo = 'despesa'
          and date_trunc('month', data_transacao) = date_trunc('month', current_date)
        group by extract(day from data_transacao)::int
        order by dia
        """,
        [id_usuario],
        buscar=True,
    )
    limite = float(credito_limite["limite"] or 0)
    usado = float(credito_usado["usado"] or 0)
    percentual = (usado / limite * 100) if limite > 0 else 0

    return {
        "patrimonio_liquido": float(patrimonio["total"] or 0),
        "limite_credito": limite,
        "credito_utilizado": usado,
        "credito_disponivel": max(limite - usado, 0),
        "percentual_credito": round(percentual, 2),
        "gastos_mes": float(gastos_mes["total"] or 0),
        "gastos_mes_anterior": float(gastos_mes_anterior["total"] or 0),
        "gastos_por_dia": limpar_lista(gastos_por_dia),
    }


def fechamento_mensal(id_usuario, ano_mes=None):
    ano_mes = ano_mes or date.today().strftime("%Y-%m")
    data_inicio = date.fromisoformat(f"{ano_mes}-01")
    transacoes = executar_sql(
        """
        select id_transacao, descricao, valor_total, tipo, categoria, data_transacao, parcelas, parcela_atual
        from transacao
        where fk_usuario_id_usuario = %s and to_char(data_transacao, 'YYYY-MM') = %s
        order by data_transacao
        """,
        [id_usuario, ano_mes],
        buscar=True,
    )
    saidas = sum(float(item["valor_total"] or 0) for item in transacoes if item["tipo"] == "despesa")
    entradas = sum(float(item["valor_total"] or 0) for item in transacoes if item["tipo"] == "receita")
    ciclos_projetados = ciclos_futuros_cartao(id_usuario, data_inicio)
    return {
        "ano_mes": ano_mes,
        "entradas": entradas,
        "saidas": saidas,
        "balanco": entradas - saidas,
        "transacoes": limpar_lista(transacoes),
        "ciclos_projetados": ciclos_projetados,
    }


def ciclos_futuros_cartao(id_usuario, data_inicio):
    registros = executar_sql(
        """
        select id_transacao, descricao, valor_total, tipo, categoria, data_transacao,
               parcelas, parcela_atual
        from transacao
        where fk_usuario_id_usuario = %s
          and tipo = 'despesa'
          and parcelas > 1
          and data_transacao >= %s
        order by data_transacao asc, id_transacao asc
        """,
        [id_usuario, data_inicio],
        buscar=True,
    )

    ciclos = {}
    for transacao in limpar_lista(registros):
        mes = str(transacao["data_transacao"])[:7]
        ciclo = ciclos.setdefault(
            mes,
            {
                "ano_mes": mes,
                "entradas": 0,
                "saidas": 0,
                "balanco": 0,
                "total_lancamentos": 0,
                "transacoes": [],
            },
        )
        valor = float(transacao["valor_total"] or 0)
        ciclo["saidas"] += valor
        ciclo["balanco"] -= valor
        ciclo["total_lancamentos"] += 1
        ciclo["transacoes"].append(transacao)

    return [ciclos[mes] for mes in sorted(ciclos)]


def listar_lancamentos_fixos(id_usuario):
    registros = executar_sql(
        """
        select id_transacao, descricao, valor_total, tipo, categoria, data_transacao
        from transacao
        where fk_usuario_id_usuario = %s and recorrente = true
        order by data_transacao desc
        """,
        [id_usuario],
        buscar=True,
    )
    return limpar_lista(registros)


