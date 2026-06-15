function obterValorMonetario(valor) {
    if (!valor) {
        return 0;
    }

    const normalizado = valor
        .replace(/[^\d,.-]/g, "")
        .replace(/\./g, "")
        .replace(",", ".");

    return Number.parseFloat(normalizado) || 0;
}

function mostrarAvisoLimite() {
    window.alert(
        "Limite Excedido\n\nEsta compra ultrapassa o limite disponível do cartão selecionado."
    );
}

function formatarMoeda(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 0,
    });
}

function configurarResumoCredito() {
    const resumo = document.querySelector("[data-credit-summary]");

    if (!resumo) {
        return;
    }

    const limite = Number(resumo.dataset.creditLimit) || 0;
    const usado = Number(resumo.dataset.creditUsed) || 0;
    const percentual = limite > 0 ? Math.min((usado / limite) * 100, 100) : 0;

    const usadoTexto = resumo.querySelector("[data-credit-used-text]");
    const limiteTexto = resumo.querySelector("[data-credit-limit-text]");
    const percentualTexto = resumo.querySelector("[data-credit-percent-text]");
    const barra = resumo.querySelector("[data-credit-progress]");

    if (usadoTexto) {
        usadoTexto.textContent = formatarMoeda(usado);
    }

    if (limiteTexto) {
        limiteTexto.textContent = formatarMoeda(limite);
    }

    if (percentualTexto) {
        percentualTexto.textContent = `${percentual.toFixed(1)}% utilizado`;
    }

    if (barra) {
        barra.style.width = `${percentual}%`;
        barra.setAttribute("aria-valuenow", percentual.toFixed(1));
    }
}

function configurarValidacaoLimite() {
    const formulario = document.querySelector("[data-credit-form]");

    if (!formulario) {
        return;
    }

    formulario.addEventListener("submit", (evento) => {
        const tipo = formulario.querySelector("#tipo-transacao")?.value;
        const campoValor = formulario.querySelector("#valor-transacao");
        const limite = Number(formulario.dataset.creditLimit) || 0;
        const usado = Number(formulario.dataset.creditUsed) || 0;
        const disponivel = Math.max(limite - usado, 0);
        const valor = obterValorMonetario(campoValor?.value || "");

        if (tipo === "saida" && valor > disponivel) {
            evento.preventDefault();
            mostrarAvisoLimite();
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    configurarResumoCredito();
    configurarValidacaoLimite();
});

