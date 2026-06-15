
function abrirJanelaTransacao(evento) {
    if (evento) evento.preventDefault();

    const janela = document.querySelector("#nova-transacao");
    if (!janela) return;

    janela.style.display = "block";
    janela.removeAttribute("aria-hidden");
    janela.classList.add("show");
    document.body.classList.add("modal-open");

    if (!document.querySelector("[data-transaction-backdrop]")) {
        const fundo = document.createElement("div");
        fundo.className = "modal-backdrop fade show";
        fundo.setAttribute("data-transaction-backdrop", "");
        fundo.addEventListener("click", fecharJanelaTransacao);
        document.body.appendChild(fundo);
    }

    janela.querySelector("input, select, button")?.focus();
}

function fecharJanelaTransacao() {
    const janela = document.querySelector("#nova-transacao");
    if (!janela) return;

    janela.classList.remove("show");
    janela.setAttribute("aria-hidden", "true");
    janela.style.display = "none";
    document.body.classList.remove("modal-open");
    document.querySelector("[data-transaction-backdrop]")?.remove();
}

function configurarJanelaTransacao() {
    document.querySelectorAll("[data-transaction-open]").forEach((botao) => {
        botao.addEventListener("click", abrirJanelaTransacao);
    });

    document.querySelectorAll("[data-transaction-close]").forEach((botao) => {
        botao.addEventListener("click", fecharJanelaTransacao);
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") fecharJanelaTransacao();
    });
}

function preencherUsuarioNaTela(usuario) {
    if (!usuario) return;

    document.querySelectorAll(".user-avatar").forEach((item) => {
        item.textContent = usuario.nome?.split(" ").map((parte) => parte[0]).join("").slice(0, 2).toUpperCase() || "GI";
    });

    document.querySelectorAll(".user-meta strong").forEach((item) => {
        item.textContent = usuario.nome?.split(" ")[0] || "Usuário";
    });

    document.querySelectorAll(".user-meta small").forEach((item) => {
        item.textContent = usuario.email || usuario.nome || "GrahanIA";
    });
}

function ehPaginaProtegida() {
    return ["dashboard", "transacoes", "fechamento", "perfil", "configuracoes", "consultor", "categoria"].some((pagina) => {
        return window.location.pathname.endsWith(`${pagina}.html`);
    });
}

function configurarAutenticacao() {
    const loginForm = document.querySelector("#email-login")?.closest("form");
    const registroForm = document.querySelector("#nome-registro")?.closest("form");

    loginForm?.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        try {
            const dados = new FormData(loginForm);
            const usuario = await apiPost("/usuarios/login", {
                email: dados.get("email"),
                senha: dados.get("senha"),
            });
            salvarUsuario(usuario);
            window.location.href = "dashboard.html";
        } catch (erro) {
            mostrarErro(erro);
        }
    });

    registroForm?.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const dados = new FormData(registroForm);

        if (dados.get("email") !== dados.get("confirmar-email")) {
            window.alert("Os e-mails nao conferem.");
            return;
        }

        if (dados.get("senha") !== dados.get("confirmar-senha")) {
            window.alert("As senhas nao conferem.");
            return;
        }

        try {
            const usuario = await apiPost("/usuarios/cadastro", {
                nome: dados.get("nome"),
                email: dados.get("email"),
                data_nascimento: dados.get("data-nascimento"),
                senha: dados.get("senha"),
            });
            salvarUsuario(usuario);
            window.location.href = "dashboard.html";
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

function montarCardCarteira(carteira) {
    const ehCartao = carteiraEhCartao(carteira);
    const valor = ehCartao ? carteira.limite_banco : carteira.saldo;
    const detalhe = ehCartao ? `Limite: ${moeda(carteira.limite_banco)}` : `Saldo: ${moeda(carteira.saldo)}`;

    return `
        <article class="money-card">
            <div>
                <p>${carteira.nome_conta}</p>
                <h2>${moeda(valor)}</h2>
                <small>${carteira.instituicao} - ${carteira.tipo_conta} - ${detalhe}</small>
            </div>
            <div class="card-icon azul">${ehCartao ? "CC" : "R$"}</div>
        </article>
    `;
}

function normalizarTextoApp(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function carteiraEhCartao(carteira) {
    const tipo = normalizarTextoApp(carteira?.tipo_conta);
    return tipo.startsWith("cart") || tipo.includes("credito") || Number(carteira?.limite_banco || 0) > 0;
}

async function carregarCarteiras(usuario) {
    const carteiras = await apiGet(`/carteiras/${usuario.id_usuario}`);
    const cards = document.querySelector("#carteiras .cards-row");
    const selectConta = document.querySelector("#conta-transacao");
    window.__grahaniaCarteiras = carteiras;

    if (cards) {
        cards.innerHTML = carteiras.length
            ? carteiras.map(montarCardCarteira).join("")
            : `<article class="money-card"><div><p>Nenhuma carteira cadastrada</p><h2>R$ 0,00</h2><small>Adicione uma conta para comecar</small></div><div class="card-icon azul">R$</div></article>`;
    }

    if (selectConta) {
        selectConta.innerHTML = carteiras.length
            ? `<option value="">Escolha</option>${carteiras.map((carteira) => `<option value="${carteira.id_carteira}" data-tipo-conta="${carteira.tipo_conta || ""}" data-limite="${carteira.limite_banco || 0}">${carteira.nome_conta} - ${carteira.instituicao} (${carteira.tipo_conta})</option>`).join("")}`
            : `<option value="">Nenhuma conta/cartão cadastrada</option>`;
    }

    atualizarPainelParcelamento();
    return carteiras;
}

function atualizarPainelParcelamento() {
    const painel = document.querySelector("[data-installment-panel]");
    const selectConta = document.querySelector("#conta-transacao");
    const selectTipo = document.querySelector("#tipo-transacao");
    const selectParcelas = document.querySelector("#parcelas-transacao");
    if (!painel || !selectConta || !selectTipo || !selectParcelas) return;

    const carteiras = window.__grahaniaCarteiras || [];
    const carteira = carteiras.find((item) => String(item.id_carteira) === String(selectConta.value));
    const opcaoSelecionada = selectConta.selectedOptions?.[0];
    const ehCartao = carteiraEhCartao(carteira) || normalizarTextoApp(opcaoSelecionada?.dataset.tipoConta).includes("credito");
    const ehDespesa = selectTipo.value === "despesa";
    const mostrar = ehCartao && ehDespesa;

    painel.hidden = !mostrar;
    if (!mostrar) selectParcelas.value = "1";

    const feedback = painel.querySelector("[data-limit-feedback]");
    if (feedback && mostrar) {
        const limite = Number(carteira?.limite_banco || opcaoSelecionada?.dataset.limite || 0);
        feedback.textContent = limite > 0
            ? `Limite do cartão: ${moeda(limite)}. A compra inteira será validada antes de salvar.`
            : "O limite disponível será validado antes de salvar.";
    }
}

function configurarCarteiras(usuario) {
    const form = document.querySelector("[data-wallet-form]");
    if (!form) return;

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const dados = new FormData(form);

        try {
            await apiPost("/carteiras", {
                id_usuario: usuario.id_usuario,
                nome_conta: dados.get("apelido"),
                instituicao: dados.get("instituicao"),
                tipo_conta: dados.get("tipo"),
                saldo: numeroMoeda(dados.get("saldo")),
                limite_banco: numeroMoeda(dados.get("limite-cartao")),
            });
            form.reset();
            document.querySelector("[data-wallet-close]")?.click();
            await carregarCarteiras(usuario);
            window.alert("Carteira cadastrada com sucesso.");
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

const TRANSACOES_POR_PAGINA = 10;
let paginaTransacoesAtual = 1;
let transacoesHistoricoAtual = [];

function artigoTransacao(transacao) {
    const sinal = transacao.tipo === "receita" ? "+" : "-";
    return `
        <article>
            <div class="category-item-header">
                <h3>${transacao.descricao}</h3>
                <button type="button" class="remove-category-button" data-remove-transaction="${transacao.id_transacao}">Remover</button>
            </div>
            <p>${dataBR(transacao.data_transacao)} - ${transacao.categoria} - ${transacao.nome_conta} - ${sinal}${moeda(transacao.valor_total)}</p>
        </article>
    `;
}

function renderizarPaginacaoTransacoes(totalPaginas) {
    const paginacao = document.querySelector("[data-transaction-pagination]");
    if (!paginacao) return;

    if (totalPaginas <= 1) {
        paginacao.hidden = true;
        paginacao.innerHTML = "";
        return;
    }

    paginacao.hidden = false;
    const botoesPaginas = Array.from({ length: totalPaginas }, (_, indice) => {
        const pagina = indice + 1;
        return `
            <button type="button" class="${pagina === paginaTransacoesAtual ? "is-active" : ""}" data-transaction-page="${pagina}">
                ${pagina}
            </button>
        `;
    }).join("");

    paginacao.innerHTML = `
        <button type="button" data-transaction-page-prev ${paginaTransacoesAtual === 1 ? "disabled" : ""}>Anterior</button>
        ${botoesPaginas}
        <button type="button" data-transaction-page-next ${paginaTransacoesAtual === totalPaginas ? "disabled" : ""}>Proxima</button>
    `;
}

function renderizarHistoricoTransacoes(transacoes) {
    const lista = document.querySelector("[data-transaction-list]");
    if (!lista) return;

    if (!transacoes.length) {
        lista.innerHTML = `<article><h3>Nenhum lançamento encontrado</h3><p>Registre uma nova transação para começar.</p></article>`;
        renderizarPaginacaoTransacoes(0);
        return;
    }

    const totalPaginas = Math.ceil(transacoes.length / TRANSACOES_POR_PAGINA);
    paginaTransacoesAtual = Math.min(Math.max(paginaTransacoesAtual, 1), totalPaginas);
    const inicio = (paginaTransacoesAtual - 1) * TRANSACOES_POR_PAGINA;
    const pagina = transacoes.slice(inicio, inicio + TRANSACOES_POR_PAGINA);

    lista.innerHTML = pagina.map(artigoTransacao).join("");
    renderizarPaginacaoTransacoes(totalPaginas);
}

async function carregarTransacoes(usuario) {
    const busca = document.querySelector("[data-transaction-search]")?.value || "";
    const tipo = document.querySelector("[data-transaction-type-filter]")?.value || "";
    const params = new URLSearchParams();
    if (busca) params.set("busca", busca);
    if (tipo) params.set("tipo", tipo);

    const transacoes = await apiGet(`/transacoes/${usuario.id_usuario}${params.toString() ? `?${params}` : ""}`);
    transacoesHistoricoAtual = transacoes;
    renderizarHistoricoTransacoes(transacoesHistoricoAtual);

    return transacoes;
}

function configurarTransacoes(usuario) {
    const form = document.querySelector("[data-transaction-form]");
    const selectConta = document.querySelector("#conta-transacao");
    const selectTipo = document.querySelector("#tipo-transacao");

    selectConta?.addEventListener("change", atualizarPainelParcelamento);
    selectTipo?.addEventListener("change", atualizarPainelParcelamento);

    form?.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const dados = new FormData(form);

        try {
            await apiPost("/transacoes", {
                id_usuario: usuario.id_usuario,
                id_carteira: Number(dados.get("conta")),
                descricao: dados.get("descricao"),
                valor_total: numeroMoeda(dados.get("valor")),
                tipo: dados.get("tipo"),
                categoria: dados.get("categoria"),
                parcelas: Number(dados.get("parcelas") || 1),
                recorrente: dados.get("fixo") === "on",
            });
            form.reset();
            fecharJanelaTransacao();
            await carregarCarteiras(usuario);
            atualizarPainelParcelamento();
            await carregarTransacoes(usuario);
            await carregarDashboard(usuario);
            await carregarLancamentosFixos(usuario);
            window.alert("Lancamento cadastrado com sucesso.");
        } catch (erro) {
            mostrarErro(erro);
        }
    });

    const recarregarPrimeiraPagina = () => {
        paginaTransacoesAtual = 1;
        carregarTransacoes(usuario).catch(mostrarErro);
    };

    document.querySelector("[data-transaction-search]")?.addEventListener("input", recarregarPrimeiraPagina);
    document.querySelector("[data-transaction-type-filter]")?.addEventListener("change", recarregarPrimeiraPagina);
    document.querySelector("[data-transaction-filter]")?.addEventListener("click", recarregarPrimeiraPagina);

    document.addEventListener("click", async (evento) => {
        const pagina = evento.target.closest("[data-transaction-page]");
        if (pagina) {
            paginaTransacoesAtual = Number(pagina.dataset.transactionPage);
            renderizarHistoricoTransacoes(transacoesHistoricoAtual);
            return;
        }

        if (evento.target.closest("[data-transaction-page-prev]")) {
            paginaTransacoesAtual -= 1;
            renderizarHistoricoTransacoes(transacoesHistoricoAtual);
            return;
        }

        if (evento.target.closest("[data-transaction-page-next]")) {
            paginaTransacoesAtual += 1;
            renderizarHistoricoTransacoes(transacoesHistoricoAtual);
            return;
        }

        const botao = evento.target.closest("[data-remove-transaction]");
        if (!botao) return;
        if (!window.confirm("Remover este lançamento?")) return;

        try {
            await apiDelete(`/transacoes/${botao.dataset.removeTransaction}?id_usuario=${usuario.id_usuario}`);
            await carregarCarteiras(usuario);
            await carregarTransacoes(usuario);
            await carregarDashboard(usuario);
            await carregarLancamentosFixos(usuario);
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

function animarProgressoCredito(barra, percentual) {
    if (!barra) return;

    const alvo = Math.max(0, Math.min(Number(percentual || 0), 100));
    const container = barra.closest("[role='progressbar']");

    if (container) container.setAttribute("aria-valuenow", String(alvo));

    if (!barra.dataset.animado) {
        barra.dataset.animado = "true";
        barra.style.width = "0%";
        requestAnimationFrame(() => {
            barra.style.width = `${alvo}%`;
        });
        return;
    }

    barra.style.width = `${alvo}%`;
}

function renderizarGraficoGastos(resumo) {
    const card = document.querySelector(".dashboard-grid .chart-card");
    if (!card) return;

    const valorPrincipal = card.querySelector(".chart-header h2");
    if (valorPrincipal) valorPrincipal.textContent = moeda(resumo.gastos_mes);

    const blocos = card.querySelectorAll(".simple-stats > div");
    if (blocos[0]) blocos[0].querySelector("strong").textContent = moeda(resumo.gastos_mes);
    if (blocos[1]) blocos[1].querySelector("strong").textContent = moeda(resumo.gastos_mes_anterior);

    const grafico = card.querySelector(".fake-chart");
    if (!grafico) return;

    const pontos = Array.isArray(resumo.gastos_por_dia) && resumo.gastos_por_dia.length
        ? resumo.gastos_por_dia
        : Array.from({ length: 6 }, (_, indice) => ({ dia: indice + 1, total: 0 }));
    const maximo = Math.max(...pontos.map((item) => Number(item.total || 0)), 0);

    grafico.innerHTML = pontos.map((item) => {
        const total = Number(item.total || 0);
        const altura = maximo > 0 ? Math.max(12, Math.round((total / maximo) * 100)) : 6;
        return `<span class="bar" data-height="${altura}" title="Dia ${item.dia}: ${moeda(total)}" style="height: 0%"></span>`;
    }).join("");

    requestAnimationFrame(() => {
        grafico.querySelectorAll(".bar").forEach((barra) => {
            barra.style.height = `${barra.dataset.height}%`;
        });
    });
}

async function carregarDashboard(usuario) {
    if (!document.querySelector("[data-credit-summary]")) return;

    const resumo = await apiGet(`/dashboard/${usuario.id_usuario}`);
    const cards = document.querySelectorAll(".money-card");

    cards[0]?.querySelector("h2") && (cards[0].querySelector("h2").textContent = moeda(resumo.patrimonio_liquido));

    const credito = document.querySelector("[data-credit-summary]");
    if (credito) {
        credito.dataset.creditLimit = resumo.limite_credito;
        credito.dataset.creditUsed = resumo.credito_utilizado;
        credito.querySelector("[data-credit-used-text]").textContent = moeda(resumo.credito_utilizado);
        credito.querySelector("[data-credit-limit-text]").textContent = moeda(resumo.limite_credito);
        credito.querySelector("[data-credit-percent-text]").textContent = `${resumo.percentual_credito}% utilizado`;
        animarProgressoCredito(credito.querySelector("[data-credit-progress]"), resumo.percentual_credito);
    }

    renderizarGraficoGastos(resumo);
}

async function carregarInsightDashboard(usuario, atualizar = false, silencioso = false) {
    const card = document.querySelector(".ia-card");
    const botaoAtualizar = card?.querySelector("[data-refresh-insight]");
    if (!card || !botaoAtualizar) return;

    const titulo = card.querySelector("h2");
    const descricao = card.querySelector("p");
    const destaques = card.querySelectorAll(".ia-stats > div");

    if (!silencioso) {
        if (titulo) titulo.textContent = "Analisando sua vida financeira...";
        if (descricao) descricao.textContent = "A GrahanIA está cruzando seus lançamentos com sinais do mercado brasileiro.";
    }
    if (botaoAtualizar && !silencioso) {
        botaoAtualizar.disabled = true;
        botaoAtualizar.textContent = atualizar ? "Atualizando..." : "Carregando...";
    }

    try {
        const sufixo = atualizar ? "?atualizar=true" : "";
        const insight = await apiGet(`/dashboard/${usuario.id_usuario}/insight${sufixo}`);

        if (titulo) titulo.textContent = insight.titulo || "Análise financeira do momento";
        if (descricao) descricao.textContent = insight.descricao || "Acompanhe seus dados financeiros junto ao contexto da Bolsa brasileira.";

        if (destaques[0]) {
            destaques[0].querySelector("span").textContent = insight.destaque_primario_rotulo || "Fonte";
            destaques[0].querySelector("strong").textContent = insight.destaque_primario_valor || "RSS";
        }

        if (destaques[1]) {
            destaques[1].querySelector("span").textContent = insight.destaque_secundario_rotulo || "Publicado";
            destaques[1].querySelector("strong").textContent = insight.destaque_secundario_valor || "Agora";
        }
    } catch (_erro) {
        if (titulo) titulo.textContent = "Análise em observação";
        if (descricao) descricao.textContent = "Não foi possível processar o insight agora, mas seus dados continuam salvos para a próxima leitura.";
    } finally {
        if (botaoAtualizar && !silencioso) {
            botaoAtualizar.disabled = false;
            botaoAtualizar.textContent = "Atualizar";
        }
    }
}

function configurarInsightDashboard(usuario) {
    if (!document.querySelector("[data-refresh-insight]")) return;

    document.querySelector("[data-refresh-insight]")?.addEventListener("click", () => {
        carregarInsightDashboard(usuario, true).catch(mostrarErro);
    });

    if (window.__grahaniaInsightIntervalo) {
        window.clearInterval(window.__grahaniaInsightIntervalo);
    }

    window.__grahaniaInsightIntervalo = window.setInterval(() => {
        carregarInsightDashboard(usuario, true, true).catch(() => {});
    }, 15000);
}

async function carregarFechamento(usuario) {
    const hero = document.querySelector("#ciclo-atual");
    if (!hero) return;

    const dados = await apiGet(`/fechamento/${usuario.id_usuario}`);
    const ciclos = Array.isArray(dados.ciclos_projetados) ? dados.ciclos_projetados : [];

    hero.querySelector("h2").textContent = nomeMesAno(dados.ano_mes);
    hero.querySelector("span").textContent = `${dados.transacoes.length} lançamento(s) no ciclo atual.`;
    document.querySelector(".page-actions .date-button") && (document.querySelector(".page-actions .date-button").textContent = `Ciclo ${dados.ano_mes}`);

    const cards = document.querySelectorAll("#resumo-fechamento .money-card");
    cards[0]?.querySelector("h2") && (cards[0].querySelector("h2").textContent = moeda(dados.entradas));
    cards[1]?.querySelector("h2") && (cards[1].querySelector("h2").textContent = moeda(dados.saidas));
    cards[0]?.querySelector("small") && (cards[0].querySelector("small").textContent = `${contarPorTipo(dados.transacoes, "receita")} receitas no ciclo`);
    cards[1]?.querySelector("small") && (cards[1].querySelector("small").textContent = `${contarPorTipo(dados.transacoes, "despesa")} despesas no ciclo`);

    renderizarRevisaoFechamento(dados, ciclos);
    renderizarStatusCiclo(dados, ciclos);
    renderizarCronogramaFechamento(usuario, ciclos, dados.ano_mes);
    configurarExportacaoFechamento(usuario, dados);
}

function contarPorTipo(transacoes = [], tipo) {
    return transacoes.filter((item) => item.tipo === tipo).length;
}

function nomeMesAno(anoMes) {
    if (!anoMes) return "Sem dados";
    const [ano, mes] = String(anoMes).split("-");
    const data = new Date(Number(ano), Number(mes) - 1, 1);
    const nome = data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    return nome.charAt(0).toUpperCase() + nome.slice(1);
}

function categoriasPendentes(transacoes = []) {
    return transacoes.filter((item) => {
        const categoria = normalizarTextoApp(item.categoria);
        return !categoria || categoria === "sem categoria" || categoria === "escolha";
    });
}

function renderizarRevisaoFechamento(dados, ciclos) {
    const card = document.querySelector("#pendencias");
    if (!card) return;

    const pendencias = categoriasPendentes(dados.transacoes);
    const saldoFinal = Number(dados.balanco || 0);
    const parcelasFuturas = ciclos.reduce((total, ciclo) => total + Number(ciclo.total_lancamentos || 0), 0);

    card.querySelector("h2").textContent = pendencias.length
        ? `${pendencias.length} lançamento(s) precisam de revisão`
        : "Ciclo pronto para conferência";

    card.querySelector("p").textContent = pendencias.length
        ? "Revise categorias antes de exportar para evitar relatórios incompletos."
        : parcelasFuturas
            ? `Há ${parcelasFuturas} parcela(s) projetadas nos próximos ciclos.`
            : "Nenhuma pendência encontrada no ciclo atual.";

    const destaques = card.querySelectorAll(".ia-stats > div");
    if (destaques[0]) {
        destaques[0].querySelector("span").textContent = "Pendências";
        destaques[0].querySelector("strong").textContent = String(pendencias.length);
    }
    if (destaques[1]) {
        destaques[1].querySelector("span").textContent = "Saldo final";
        destaques[1].querySelector("strong").textContent = moeda(saldoFinal);
    }
}

function renderizarStatusCiclo(dados, ciclos) {
    const card = document.querySelector("[data-cycle-status]");
    if (!card) return;

    const pendencias = categoriasPendentes(dados.transacoes).length;
    const temLancamentos = dados.transacoes.length > 0;
    const temParcelasFuturas = ciclos.some((ciclo) => ciclo.ano_mes !== dados.ano_mes);
    const podeExportar = temLancamentos && pendencias === 0;
    const container = card.closest(".chart-card");
    const titulo = container?.querySelector(".chart-header h2");

    if (titulo) {
        titulo.textContent = podeExportar
            ? "Pronto para exportar"
            : temLancamentos
                ? "Revisão necessária"
                : "Aguardando lançamentos";
    }

    const itens = [
        {
            ok: temLancamentos,
            texto: temLancamentos
                ? `${dados.transacoes.length} lançamento(s) no ciclo atual`
                : "Nenhum lançamento neste ciclo",
        },
        {
            ok: pendencias === 0,
            texto: pendencias === 0
                ? "Categorias revisadas"
                : `${pendencias} categoria(s) pendente(s)`,
        },
        {
            ok: true,
            texto: `Saldo do ciclo: ${moeda(dados.balanco)}`,
        },
        {
            ok: podeExportar,
            texto: podeExportar
                ? "Planilha pronta para exportação"
                : "Revise os dados antes de exportar",
        },
    ];

    card.innerHTML = itens.map((item) => `
        <p class="${item.ok ? "is-ok" : "is-warning"}">${item.texto}</p>
    `).join("");
}

function renderizarCronogramaFechamento(usuario, ciclos, cicloAtual) {
    const lista = document.querySelector("[data-closing-list]");
    if (!lista) return;

    if (!ciclos.length) {
        lista.innerHTML = `
            <article class="fechamento-card">
                <header>
                    <div>
                        <h3>Nenhum ciclo projetado</h3>
                        <p>Compras parceladas no crédito aparecerão aqui.</p>
                    </div>
                    <span>Sem parcelas</span>
                </header>
            </article>
        `;
        return;
    }

    lista.innerHTML = ciclos.map((ciclo) => `
        <article class="fechamento-card">
            <header>
                <div>
                    <h3>${nomeMesAno(ciclo.ano_mes)}</h3>
                    <p>${ciclo.total_lancamentos} parcela(s) previstas</p>
                </div>
                <span>${ciclo.ano_mes === cicloAtual ? "Atual" : "Projetado"}</span>
            </header>
            <div class="fechamento-metrics">
                <div>
                    <p>Fatura</p>
                    <strong>${moeda(ciclo.saidas)}</strong>
                </div>
                <div>
                    <p>Balanço</p>
                    <strong>${moeda(ciclo.balanco)}</strong>
                </div>
            </div>
            <a class="date-button" href="${urlPlanilhaFechamento(usuario, ciclo.ano_mes)}" download="${nomeArquivoPlanilha(ciclo.ano_mes)}" data-export-cycle="${ciclo.ano_mes}">Baixar planilha</a>
        </article>
    `).join("");
}

function urlPlanilhaFechamento(usuario, anoMes) {
    const params = new URLSearchParams();
    if (anoMes) params.set("ano_mes", anoMes);
    const consulta = params.toString();
    return `${API_BASE_URL}/fechamento/${usuario.id_usuario}/exportar${consulta ? `?${consulta}` : ""}`;
}

function nomeArquivoPlanilha(anoMes) {
    const ciclo = anoMes || new Date().toISOString().slice(0, 7);
    const [ano, mes] = ciclo.split("-");
    return `GrahanIA_${ano}_${mes}.xlsx`;
}

function configurarExportacaoFechamento(usuario, dados) {
    const botaoAtual = document.querySelector("[data-export-current]");
    if (botaoAtual) {
        botaoAtual.textContent = "Baixar planilha Excel";
        botaoAtual.dataset.downloadReady = "true";
        botaoAtual.setAttribute("href", urlPlanilhaFechamento(usuario, dados.ano_mes));
        botaoAtual.setAttribute("download", nomeArquivoPlanilha(dados.ano_mes));
        botaoAtual.setAttribute("target", "_blank");
        botaoAtual.setAttribute("rel", "noopener");
    }

    document.querySelectorAll("[data-export-cycle]").forEach((botao) => {
        botao.dataset.downloadReady = "true";
        botao.setAttribute("href", urlPlanilhaFechamento(usuario, botao.dataset.exportCycle));
        botao.setAttribute("download", nomeArquivoPlanilha(botao.dataset.exportCycle));
        botao.setAttribute("target", "_blank");
        botao.setAttribute("rel", "noopener");
    });
}

function configurarFallbackDownloadFechamento() {
    document.addEventListener("click", (evento) => {
        const botao = evento.target.closest("[data-export-current], [data-export-cycle]");
        if (!botao || botao.dataset.downloadReady === "true") return;

        const usuario = usuarioAtual();
        if (!usuario?.id_usuario) return;

        const ciclo = botao.dataset.exportCycle || document.querySelector(".page-actions .date-button")?.textContent?.match(/\d{4}-\d{2}/)?.[0];
        if (!ciclo) return;

        evento.preventDefault();
        window.location.href = urlPlanilhaFechamento(usuario, ciclo);
    });
}

function normalizarTipoCategoria(tipo) {
    const normalizado = normalizarTextoApp(tipo);
    if (["receita", "entrada", "ganho", "ganhos"].includes(normalizado)) return "receita";
    if (["despesa", "saida", "saidas", "gasto", "gastos"].includes(normalizado)) return "despesa";
    return normalizado;
}

function renderizarCategoria(categoria) {
    const detalhe = categoria.descricao || `Limite mensal: ${moeda(categoria.limite_mensal)}`;
    return `
        <article>
            <div class="category-item-header">
                <h3>${categoria.nome}</h3>
                <button type="button" class="remove-category-button" data-remove-category="${categoria.id_categoria}">Remover</button>
            </div>
            <p>${detalhe}</p>
        </article>
    `;
}

function atualizarResumoCategorias(categorias) {
    const total = document.querySelector("[data-category-total]");
    const despesaDestaque = document.querySelector("[data-category-expense]");
    const receitaDestaque = document.querySelector("[data-category-income]");
    const resumo = document.querySelector("[data-category-summary]");
    const categoriasNormalizadas = categorias.map((categoria) => ({
        ...categoria,
        tipo_normalizado: normalizarTipoCategoria(categoria.tipo),
        limite: Number(categoria.limite_mensal || 0),
    }));

    if (total) total.textContent = String(categorias.length);

    const maiorDespesa = categoriasNormalizadas
        .filter((categoria) => categoria.tipo_normalizado === "despesa")
        .sort((a, b) => b.limite - a.limite)[0];
    const maiorReceita = categoriasNormalizadas
        .filter((categoria) => categoria.tipo_normalizado === "receita")
        .sort((a, b) => b.limite - a.limite)[0];

    if (despesaDestaque) despesaDestaque.textContent = maiorDespesa?.nome || "Aguardando dados";
    if (receitaDestaque) receitaDestaque.textContent = maiorReceita?.nome || "Aguardando dados";

    if (resumo) {
        const itens = categoriasNormalizadas
            .sort((a, b) => b.limite - a.limite)
            .slice(0, 4);

        resumo.innerHTML = itens.length
            ? itens.map((categoria) => `<div><span>${categoria.nome}</span><strong>${moeda(categoria.limite)}</strong></div>`).join("")
            : `<div><span>Nenhuma categoria cadastrada</span><strong>${moeda(0)}</strong></div>`;
    }
}

async function carregarCategorias(usuario) {
    const listas = document.querySelectorAll("[data-category-list]");
    const precisaResumo = document.querySelector("[data-category-total], [data-category-summary]");
    if (!listas.length && !precisaResumo) return;

    const categorias = await apiGet(`/categorias/${usuario.id_usuario}`);
    atualizarResumoCategorias(categorias);

    listas.forEach((lista) => {
        const tipo = lista.dataset.categoryList;
        const filtradas = categorias.filter((categoria) => normalizarTipoCategoria(categoria.tipo) === tipo);
        lista.innerHTML = filtradas.length
            ? filtradas.map(renderizarCategoria).join("")
            : `<article><h3>Nenhuma categoria cadastrada</h3><p>Cadastre uma categoria para organizar seus lançamentos.</p></article>`;
    });
}

function configurarCategorias(usuario) {
    const form = document.querySelector("[data-category-form]");

    if (form) {
        form.addEventListener("submit", async (evento) => {
            evento.preventDefault();
            const dados = new FormData(form);

            try {
                await apiPost("/categorias", {
                    id_usuario: usuario.id_usuario,
                    nome: dados.get("nome-categoria"),
                    tipo: dados.get("tipo-categoria"),
                    limite_mensal: numeroMoeda(dados.get("limite-categoria")),
                    descricao: dados.get("descricao-categoria"),
                });
                form.reset();
                document.querySelector("[data-category-close]")?.click();
                await carregarCategorias(usuario);
                window.alert("Categoria cadastrada com sucesso.");
            } catch (erro) {
                mostrarErro(erro);
            }
        });
    }

    document.addEventListener("click", async (evento) => {
        const botao = evento.target.closest("[data-remove-category]");
        if (!botao) return;
        if (!window.confirm("Remover esta categoria?")) return;

        try {
            await apiDelete(`/categorias/${botao.dataset.removeCategory}?id_usuario=${usuario.id_usuario}`);
            await carregarCategorias(usuario);
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

function ocultarSugestoesIA() {
    const bloco = document.querySelector(".ai-suggestion-grid");
    if (bloco) bloco.style.display = "none";
}

function mostrarSugestoesIA() {
    const bloco = document.querySelector(".ai-suggestion-grid");
    if (bloco) bloco.style.display = "grid";
}

function tituloHistorico(texto) {
    const base = (texto || "Conversa").trim();
    return base.length > 38 ? `${base.slice(0, 38)}...` : base;
}

function marcarHistoricoAtivo(idConversa = null) {
    document.querySelectorAll(".ai-history [data-history-item]").forEach((item) => {
        const ativo = idConversa && item.dataset.conversaId === String(idConversa);
        item.classList.toggle("active", Boolean(ativo));
    });
}

async function carregarHistoricoIA(usuario, conversaAtiva = null) {
    const lista = document.querySelector(".ai-history");
    if (!lista) return;

    try {
        const historico = await apiGet(`/ia/historico/${usuario.id_usuario}`);
        const titulo = '<h3>Histórico</h3>';
        window.__grahaniaHistoricoIA = historico;

        if (!historico.length) {
            lista.innerHTML = `${titulo}<div class="history-item active" data-history-item><a href="#">Nova conversa</a><button type="button" class="history-menu-button" data-history-menu aria-label="Opcoes da conversa">...</button></div>`;
            return;
        }

        const itens = historico.map((conversa) => {
            const idConversa = conversa.id_conversa || conversa.id_interacao;
            const tituloCurto = tituloHistorico(conversa.titulo_conversa || conversa.pergunta_usuario);
            const ativa = conversaAtiva
                ? String(idConversa) === String(conversaAtiva)
                : false;

            return `
                <div class="history-item${ativa ? " active" : ""}" data-history-item data-conversa-id="${idConversa}">
                    <a href="#" data-history-open="${idConversa}">${tituloCurto}</a>
                    <button type="button" class="history-menu-button" data-history-menu aria-label="Opcoes da conversa">...</button>
                </div>
            `;
        }).join("");

        lista.innerHTML = `${titulo}${itens}`;
    } catch (_erro) {
    }
}
function configurarConsultor(usuario) {
    const form = document.querySelector(".ai-search-box");
    const textarea = document.querySelector("#mensagem-ia");
    const submit = form?.querySelector('button[type="submit"]');
    const pagina = document.querySelector("[data-ai-page]");
    const thread = document.querySelector("[data-ai-thread]");
    const estadoVazio = document.querySelector("[data-ai-empty-state]");
    if (!form || !textarea || !submit || !pagina || !thread) return;

    let conversaAtualId = null;

    function limparThread() {
        thread.innerHTML = "";
    }

    function ativarModoConversa() {
        pagina.classList.add("ai-has-messages");
        thread.hidden = false;
        if (estadoVazio) estadoVazio.hidden = true;
        ocultarSugestoesIA();
    }

    function voltarModoInicial() {
        pagina.classList.remove("ai-has-messages");
        thread.hidden = true;
        limparThread();
        if (estadoVazio) estadoVazio.hidden = false;
        mostrarSugestoesIA();
        marcarHistoricoAtivo(null);
    }

    function criarMensagem(tipo, texto, classeExtra = "") {
        const artigo = document.createElement("article");
        artigo.className = `ai-message ai-message-${tipo} ${classeExtra}`.trim();
        artigo.innerHTML = `
            <div class="ai-message-label">${tipo === "user" ? "Você" : "GrahanIA"}</div>
            <div class="ai-message-bubble">
                <div class="ai-message-content"></div>
            </div>
        `;
        artigo.querySelector(".ai-message-content").textContent = texto;
        return artigo;
    }

    function adicionarMensagem(tipo, texto, classeExtra = "") {
        const mensagem = criarMensagem(tipo, texto, classeExtra);
        thread.appendChild(mensagem);
        thread.scrollTop = thread.scrollHeight;
        mensagem.scrollIntoView({ behavior: "smooth", block: "end" });
        return mensagem;
    }

    async function abrirConversaHistorica(idConversa) {
        let mensagens = [];

        try {
            mensagens = await apiGet(`/ia/conversa/${usuario.id_usuario}/${encodeURIComponent(idConversa)}`);
        } catch (_erro) {
            const historico = window.__grahaniaHistoricoIA || [];
            const item = historico.find((interacao) => String(interacao.id_interacao) === String(idConversa));
            if (item) mensagens = [item];
        }

        if (!mensagens.length) return;

        ativarModoConversa();
        limparThread();
        conversaAtualId = idConversa;

        mensagens.forEach((item) => {
            adicionarMensagem("user", item.pergunta_usuario || "Pergunta sem texto");
            adicionarMensagem("assistant", item.resposta_ia || "Sem resposta registrada.");
        });

        marcarHistoricoAtivo(idConversa);
    }

    document.querySelectorAll(".ai-suggestion-grid a").forEach((link) => {
        link.addEventListener("click", (evento) => {
            evento.preventDefault();
            textarea.value = link.textContent.trim();
            textarea.focus();
        });
    });

    document.querySelector(".new-chat")?.addEventListener("click", (evento) => {
        evento.preventDefault();
        textarea.value = "";
        conversaAtualId = null;
        voltarModoInicial();
        textarea.focus();
    });

    textarea.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter" || evento.shiftKey) return;

        evento.preventDefault();
        form.requestSubmit();
    });

    document.addEventListener("click", (evento) => {
        const linkHistorico = evento.target.closest("[data-history-open]");
        if (!linkHistorico) return;

        evento.preventDefault();
        abrirConversaHistorica(linkHistorico.dataset.historyOpen).catch(mostrarErro);
    });

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const pergunta = textarea.value.trim();
        if (!pergunta) return;

        ativarModoConversa();
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        adicionarMensagem("user", pergunta);
        textarea.value = "";
        const mensagemTemporaria = adicionarMensagem("assistant", "Pensando na melhor resposta para você...", "is-loading");

        try {
            const dados = await apiPost("/ia/perguntar", {
                id_usuario: usuario.id_usuario,
                pergunta,
                id_conversa: conversaAtualId,
                titulo_conversa: conversaAtualId ? undefined : tituloHistorico(pergunta),
            });
            mensagemTemporaria.remove();
            adicionarMensagem("assistant", dados.resposta);
            conversaAtualId = dados.id_conversa || conversaAtualId;
            await carregarHistoricoIA(usuario, conversaAtualId);
        } catch (erro) {
            mostrarErro(erro);
            mensagemTemporaria.remove();
            adicionarMensagem("assistant", "Não foi possível consultar a IA agora.");
        } finally {
            submit.disabled = false;
            submit.removeAttribute("aria-busy");
        }
    });
}


async function carregarPerfil(usuario) {
    if (!document.querySelector('#dados-fixos')) return;

    try {
        const dados = await apiGet(`/usuarios/${usuario.id_usuario}`);
        const blocos = document.querySelectorAll('#dados-fixos .ia-stats > div');
        if (blocos[0]) blocos[0].querySelector('strong').textContent = dados.nome || usuario.nome;
        if (blocos[1]) blocos[1].querySelector('strong').textContent = dados.email || usuario.email;
        if (blocos[2]) blocos[2].querySelector('strong').textContent = dataBR(dados.data_nasc);
        if (blocos[3]) blocos[3].querySelector('strong').textContent = dados.data_cadastro ? new Date(dados.data_cadastro).toLocaleDateString('pt-BR') : '-';
    } catch (erro) {
        mostrarErro(erro);
    }
}

function configurarContato(usuario) {
    const form = document.querySelector('#contato form');
    if (!form) return;

    form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const dados = new FormData(form);
        try {
            const atualizado = await apiPatch(`/usuarios/${usuario.id_usuario}/contato`, {
                email: dados.get('email') || null,
                telefone: dados.get('telefone') || null,
            });
            salvarUsuario({ ...usuario, ...atualizado });
            preencherUsuarioNaTela({ ...usuario, ...atualizado });
            window.alert('Contato atualizado com sucesso.');
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

function configurarSenha(usuario) {
    const form = document.querySelector('#seguranca form');
    if (!form) return;

    form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const dados = new FormData(form);

        if (dados.get('nova-senha') !== dados.get('confirmar-senha')) {
            window.alert('As senhas nao conferem.');
            return;
        }

        try {
            await apiPatch(`/usuarios/${usuario.id_usuario}/senha`, {
                senha_atual: dados.get('senha-atual'),
                nova_senha: dados.get('nova-senha'),
            });
            form.reset();
            window.alert('Senha atualizada com sucesso.');
        } catch (erro) {
            mostrarErro(erro);
        }
    });
}

async function carregarLancamentosFixos(usuario) {
    const lista = document.querySelector('[data-recurring-list]');
    if (!lista) return;

    const dados = await apiGet(`/configuracoes/${usuario.id_usuario}/lancamentos-fixos`);
    lista.innerHTML = dados.length
        ? dados.map((item) => `
            <article>
                <div class="category-item-header">
                    <h3>${item.descricao}</h3>
                    <button type="button" class="remove-category-button" data-remove-transaction="${item.id_transacao}">Remover</button>
                </div>
                <p>${dataBR(item.data_transacao)} - ${item.categoria} - ${moeda(item.valor_total)}</p>
            </article>
        `).join('')
        : `<article><h3>Nenhum lançamento fixo</h3><p>Marque um lançamento como fixo para ele aparecer aqui.</p></article>`;
}

async function iniciarGrahanIA() {
    configurarAutenticacao();
    configurarJanelaTransacao();
    configurarFallbackDownloadFechamento();

    if (!ehPaginaProtegida()) return;

    const usuario = usuarioObrigatorio();
    if (!usuario) {
        window.alert("Entre com sua conta para usar todas as funcoes e sincronizar com o banco.");
        window.location.href = "login.html";
        return;
    }

    preencherUsuarioNaTela(usuario);
    configurarCarteiras(usuario);
    configurarTransacoes(usuario);
    configurarCategorias(usuario);
    configurarConsultor(usuario);
    configurarContato(usuario);
    configurarSenha(usuario);
    configurarInsightDashboard(usuario);

    try {
        await carregarTransacoes(usuario);
        await Promise.allSettled([
            carregarCarteiras(usuario),
            carregarDashboard(usuario),
            carregarInsightDashboard(usuario),
            carregarFechamento(usuario),
            carregarCategorias(usuario),
            carregarPerfil(usuario),
            carregarLancamentosFixos(usuario),
            carregarHistoricoIA(usuario),
        ]);
    } catch (erro) {
        mostrarErro(erro);
    }
}

document.addEventListener("DOMContentLoaded", iniciarGrahanIA);

