const FINANCE_KEY = "grahaniaFinanceiro";
const FINANCE_VERSION_KEY = "grahaniaFinanceiroVersao";
const FINANCE_VERSION = "empty-data-ready-v1";

const estadoPadrao = {
    cartoes: {},
    transacoes: [],
};

function clonarEstadoPadrao() {
    return JSON.parse(JSON.stringify(estadoPadrao));
}

function carregarFinanceiro() {
    if (localStorage.getItem(FINANCE_VERSION_KEY) !== FINANCE_VERSION) {
        const inicial = clonarEstadoPadrao();
        salvarFinanceiro(inicial);
        localStorage.setItem(FINANCE_VERSION_KEY, FINANCE_VERSION);
        return inicial;
    }

    const salvo = localStorage.getItem(FINANCE_KEY);

    if (!salvo) {
        const inicial = clonarEstadoPadrao();
        salvarFinanceiro(inicial);
        return inicial;
    }

    try {
        const estado = JSON.parse(salvo);
        estado.cartoes ||= clonarEstadoPadrao().cartoes;
        estado.transacoes ||= [];
        return estado;
    } catch {
        const inicial = clonarEstadoPadrao();
        salvarFinanceiro(inicial);
        return inicial;
    }
}

function salvarFinanceiro(estado) {
    localStorage.setItem(FINANCE_KEY, JSON.stringify(estado));
    localStorage.setItem(FINANCE_VERSION_KEY, FINANCE_VERSION);
}

function gerarId(prefixo = "tx") {
    return `${prefixo}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseMoeda(valor) {
    if (!valor) {
        return 0;
    }

    return Number.parseFloat(
        String(valor)
            .replace(/[^\d,.-]/g, "")
            .replace(/\./g, "")
            .replace(",", ".")
    ) || 0;
}

function moeda(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });
}

function dataBR(dataISO) {
    const [ano, mes, dia] = dataISO.split("-");
    return `${dia}/${mes}/${ano}`;
}

function chaveMes(dataISO) {
    return dataISO.slice(0, 7);
}

function nomeMes(anoMes) {
    const [ano, mes] = anoMes.split("-");
    const data = new Date(Number(ano), Number(mes) - 1, 1);
    return data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function somarMes(dataISO, incremento) {
    const [ano, mes, dia] = dataISO.split("-").map(Number);
    const data = new Date(ano, mes - 1 + incremento, dia);
    return data.toISOString().slice(0, 10);
}

function criarArtigoTransacao(transacao) {
    const artigo = document.createElement("article");
    const cabecalho = document.createElement("div");
    const titulo = document.createElement("h3");
    const remover = document.createElement("button");
    const detalhes = document.createElement("p");
    const sinal = transacao.tipo === "receita" ? "+" : "-";
    const parcela = transacao.parcelas > 1 ? ` · ${transacao.parcelaAtual}/${transacao.parcelas} parcelas` : "";
    const fixo = transacao.recorrente ? " · mensal" : "";

    cabecalho.className = "category-item-header";
    titulo.textContent = transacao.descricao;
    remover.type = "button";
    remover.className = "remove-category-button";
    remover.textContent = "Remover";
    remover.setAttribute("aria-label", `Remover lançamento ${transacao.descricao}`);
    remover.addEventListener("click", () => removerTransacao(transacao.id));

    detalhes.textContent = `${dataBR(transacao.data)} · ${transacao.categoria} · ${transacao.tipo === "receita" ? "Receita" : "Despesa"}${parcela}${fixo} · ${sinal}${moeda(transacao.valor)}`;

    cabecalho.append(titulo, remover);
    artigo.append(cabecalho, detalhes);
    return artigo;
}

function removerTransacao(id) {
    if (!window.confirm("Remover este lançamento?")) {
        return;
    }

    const estado = carregarFinanceiro();
    estado.transacoes = estado.transacoes.filter((transacao) => transacao.id !== id);
    recalcularUsoCartoes(estado);
    salvarFinanceiro(estado);
    renderizarTransacoes();
    renderizarFechamento();
    renderizarRecorrencias();
}

function recalcularUsoCartoes(estado) {
    Object.values(estado.cartoes).forEach((cartao) => {
        cartao.usado = 0;
    });

    estado.transacoes.forEach((transacao) => {
        const cartao = estado.cartoes[transacao.conta];

        if (cartao && transacao.tipo === "despesa") {
            cartao.usado += transacao.valor;
        }
    });
}

function transacoesFiltradas(estado) {
    const busca = document.querySelector("[data-transaction-search]")?.value.trim().toLowerCase() || "";
    const tipo = document.querySelector("[data-transaction-type-filter]")?.value || "";

    return estado.transacoes.filter((transacao) => {
        const texto = `${transacao.descricao} ${transacao.categoria} ${transacao.conta}`.toLowerCase();
        const bateBusca = !busca || texto.includes(busca);
        const bateTipo = !tipo || transacao.tipo === tipo;
        return bateBusca && bateTipo;
    });
}

function renderizarTransacoes() {
    const lista = document.querySelector("[data-transaction-list]");

    if (!lista) {
        return;
    }

    const estado = carregarFinanceiro();
    const transacoes = transacoesFiltradas(estado).sort((a, b) => a.data.localeCompare(b.data));
    lista.innerHTML = "";

    if (transacoes.length === 0) {
        const vazio = document.createElement("article");
        vazio.innerHTML = "<h3>Nenhum lançamento encontrado</h3><p>Ajuste o filtro ou registre uma nova transação.</p>";
        lista.appendChild(vazio);
        return;
    }

    transacoes.forEach((transacao) => lista.appendChild(criarArtigoTransacao(transacao)));
}

function atualizarParcelamento() {
    const conta = document.querySelector("#conta-transacao");
    const tipo = document.querySelector("#tipo-transacao");
    const painel = document.querySelector("[data-installment-panel]");
    const feedback = document.querySelector("[data-limit-feedback]");

    if (!conta || !tipo || !painel) {
        return;
    }

    const selecionado = conta.selectedOptions[0];
    const cartao = selecionado?.dataset.kind === "cartao";
    const despesa = tipo.value === "despesa";
    painel.hidden = !(cartao && despesa);

    if (feedback && cartao) {
        const estado = carregarFinanceiro();
        const info = estado.cartoes[conta.value];
        const disponivel = info ? Math.max(info.limite - info.usado, 0) : 0;
        feedback.textContent = `Limite disponível: ${moeda(disponivel)}`;
    }
}

function abrirModalTransacao(evento) {
    evento?.preventDefault();
    const modal = document.querySelector("#nova-transacao");

    if (!modal) {
        return;
    }

    modal.style.display = "block";
    modal.removeAttribute("aria-hidden");
    modal.classList.add("show");
    document.body.classList.add("modal-open");

    if (!document.querySelector("[data-transaction-backdrop]")) {
        const fundo = document.createElement("div");
        fundo.className = "modal-backdrop fade show";
        fundo.setAttribute("data-transaction-backdrop", "");
        fundo.addEventListener("click", fecharModalTransacao);
        document.body.appendChild(fundo);
    }

    modal.querySelector("input, select, button")?.focus();
    atualizarParcelamento();
}

function fecharModalTransacao() {
    const modal = document.querySelector("#nova-transacao");

    if (!modal) {
        return;
    }

    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    modal.style.display = "none";
    document.body.classList.remove("modal-open");
    document.querySelector("[data-transaction-backdrop]")?.remove();
}

function registrarTransacao(evento) {
    evento.preventDefault();

    const formulario = evento.currentTarget;
    const dados = new FormData(formulario);
    const valorTotal = parseMoeda(dados.get("valor"));
    const tipo = String(dados.get("tipo"));
    const conta = String(dados.get("conta"));
    const estado = carregarFinanceiro();
    const cartao = estado.cartoes[conta];
    const parcelas = cartao && tipo === "despesa" ? Number(dados.get("parcelas") || 1) : 1;
    const valorParcela = valorTotal / parcelas;

    if (valorTotal <= 0) {
        window.alert("Informe um valor maior que zero.");
        return;
    }

    if (cartao && tipo === "despesa") {
        const disponivel = cartao.limite - cartao.usado;

        if (valorTotal > disponivel) {
            window.alert(`Limite insuficiente. Disponível: ${moeda(disponivel)}.`);
            return;
        }
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const grupoParcela = parcelas > 1 ? gerarId("parcelas") : "";
    const transacoes = Array.from({ length: parcelas }, (_, indice) => ({
        id: gerarId("tx"),
        data: somarMes(hoje, indice),
        descricao: String(dados.get("descricao")).trim(),
        categoria: String(dados.get("categoria")),
        tipo,
        valor: valorParcela,
        conta,
        recorrente: dados.get("fixo") === "on",
        parcelas,
        parcelaAtual: indice + 1,
        grupoParcela,
    }));

    estado.transacoes.push(...transacoes);
    recalcularUsoCartoes(estado);
    salvarFinanceiro(estado);
    formulario.reset();
    fecharModalTransacao();
    renderizarTransacoes();
}

function configurarTransacoesFinanceiras() {
    document.querySelectorAll("[data-transaction-open]").forEach((botao) => {
        botao.addEventListener("click", abrirModalTransacao);
    });

    document.querySelectorAll("[data-transaction-close]").forEach((botao) => {
        botao.addEventListener("click", fecharModalTransacao);
    });

    document.querySelector("[data-transaction-form]")?.addEventListener("submit", registrarTransacao);
    document.querySelector("#conta-transacao")?.addEventListener("change", atualizarParcelamento);
    document.querySelector("#tipo-transacao")?.addEventListener("change", atualizarParcelamento);
    document.querySelector("[data-transaction-filter]")?.addEventListener("click", renderizarTransacoes);
    document.querySelector("[data-transaction-search]")?.addEventListener("input", renderizarTransacoes);
    document.querySelector("[data-transaction-type-filter]")?.addEventListener("change", renderizarTransacoes);
    renderizarTransacoes();
}

function renderizarFechamento() {
    const lista = document.querySelector("[data-closing-list]");

    if (!lista) {
        return;
    }

    const estado = carregarFinanceiro();
    const atual = "2026-05";
    const futuras = estado.transacoes.filter((transacao) => transacao.tipo === "despesa" && chaveMes(transacao.data) >= atual);
    const ciclos = futuras.reduce((acc, transacao) => {
        const mes = chaveMes(transacao.data);
        acc[mes] ||= [];
        acc[mes].push(transacao);
        return acc;
    }, {});

    lista.innerHTML = "";

    Object.entries(ciclos)
        .sort(([a], [b]) => b.localeCompare(a))
        .forEach(([mes, transacoes]) => {
            const total = transacoes.reduce((soma, transacao) => soma + transacao.valor, 0);
            const card = document.createElement("article");
            card.className = "fechamento-card";
            card.innerHTML = `
                <header>
                    <div>
                        <h3>${nomeMes(mes)}</h3>
                        <p>${transacoes.length} lançamentos previstos</p>
                    </div>
                    <span>${mes === atual ? "Atual" : "Projetado"}</span>
                </header>
                <div class="fechamento-metrics">
                    <div>
                        <p>Balanço</p>
                        <strong>-${moeda(total)}</strong>
                    </div>
                    <div>
                        <p>Saídas</p>
                        <strong>${moeda(total)}</strong>
                    </div>
                </div>
                <button type="button" class="date-button" data-export-cycle="${mes}">Baixar planilha</button>
            `;
            lista.appendChild(card);
        });

    if (lista.children.length === 0) {
        lista.innerHTML = "<article class=\"fechamento-card\"><h3>Nenhum ciclo projetado</h3><p>Compras parceladas aparecerão aqui.</p></article>";
    }

    document.querySelectorAll("[data-export-cycle]").forEach((botao) => {
        botao.addEventListener("click", () => exportarCsv(botao.dataset.exportCycle));
    });
}

function exportarCsv(mes = "2026-05") {
    const estado = carregarFinanceiro();
    const linhas = estado.transacoes
        .filter((transacao) => chaveMes(transacao.data) === mes)
        .map((transacao) => [
            transacao.data,
            transacao.descricao,
            transacao.categoria,
            transacao.tipo,
            transacao.conta,
            transacao.valor.toFixed(2),
        ]);

    const csv = [["data", "descricao", "categoria", "tipo", "conta", "valor"], ...linhas]
        .map((linha) => linha.map((celula) => `"${String(celula).replaceAll('"', '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `grahania-${mes}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

function configurarFechamentoFinanceiro() {
    renderizarFechamento();
    document.querySelector("[data-export-current]")?.addEventListener("click", (evento) => {
        evento.preventDefault();
        exportarCsv("2026-05");
    });
}

function renderizarRecorrencias() {
    const lista = document.querySelector("[data-recurring-list]");

    if (!lista) {
        return;
    }

    const estado = carregarFinanceiro();
    const recorrencias = estado.transacoes.filter((transacao) => transacao.recorrente);
    lista.innerHTML = "";

    if (recorrencias.length === 0) {
        lista.innerHTML = "<article><h3>Nenhum lançamento fixo</h3><p>Marque um lançamento como fixo para ele aparecer aqui.</p></article>";
        return;
    }

    recorrencias.forEach((transacao) => {
        const item = criarArtigoTransacao(transacao);
        lista.appendChild(item);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    configurarTransacoesFinanceiras();
    configurarFechamentoFinanceiro();
    renderizarRecorrencias();
});


