function abrirJanelaCarteira(evento) {
    if (evento) {
        evento.preventDefault();
    }

    if (typeof usuarioAtual === "function" && !usuarioAtual()) {
        window.alert("Entre ou crie uma conta para adicionar bancos e cartões.");
        return;
    }

    const janela = document.querySelector("#nova-carteira");

    if (!janela) {
        return;
    }

    janela.style.display = "block";
    janela.removeAttribute("aria-hidden");
    janela.classList.add("show");
    document.body.classList.add("modal-open");

    const fundo = document.createElement("div");
    fundo.className = "modal-backdrop fade show";
    fundo.setAttribute("data-wallet-backdrop", "");
    fundo.addEventListener("click", fecharJanelaCarteira);
    document.body.appendChild(fundo);

    janela.querySelector("input, select, button")?.focus();
}

function fecharJanelaCarteira() {
    const janela = document.querySelector("#nova-carteira");

    if (!janela) {
        return;
    }

    janela.classList.remove("show");
    janela.setAttribute("aria-hidden", "true");
    janela.style.display = "none";
    document.body.classList.remove("modal-open");
    document.querySelector("[data-wallet-backdrop]")?.remove();
}

function atualizarCampoLimite() {
    const tipo = document.querySelector("#tipo-carteira");
    const campoLimite = document.querySelector("[data-credit-limit-field]");
    const saldo = document.querySelector("#saldo-carteira");
    const limite = document.querySelector("#limite-carteira");

    if (!tipo || !campoLimite) {
        return;
    }

    const cartaoSelecionado = tipo.value === "Cartão de crédito";
    campoLimite.hidden = !cartaoSelecionado;

    if (saldo) {
        saldo.disabled = cartaoSelecionado;
        saldo.value = cartaoSelecionado ? "0,00" : saldo.value;
        saldo.placeholder = cartaoSelecionado ? "Inicia em 0" : "0,00";
    }

    if (limite) {
        limite.required = cartaoSelecionado;
    }
}

function configurarJanelaCarteira() {
    document.querySelectorAll("[data-wallet-open]").forEach((botao) => {
        botao.addEventListener("click", abrirJanelaCarteira);
    });

    document.querySelectorAll("[data-wallet-close]").forEach((botao) => {
        botao.addEventListener("click", fecharJanelaCarteira);
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fecharJanelaCarteira();
        }
    });


    document.querySelector("#tipo-carteira")?.addEventListener("change", atualizarCampoLimite);
    atualizarCampoLimite();
}

document.addEventListener("DOMContentLoaded", configurarJanelaCarteira);

