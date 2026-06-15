const TEMA_PADRAO = {
    modo: "dark",
    cor: "yellow",
};

function aplicarAparencia() {
    document.body.setAttribute("data-mode", TEMA_PADRAO.modo);
    document.body.setAttribute("data-accent", TEMA_PADRAO.cor);
    localStorage.setItem("grahaniaModo", TEMA_PADRAO.modo);
    localStorage.setItem("grahaniaCor", TEMA_PADRAO.cor);
}

function marcarBotaoAtivo() {
    document.querySelectorAll("[data-mode-button]").forEach((botao) => {
        botao.classList.toggle("theme-button-active", botao.dataset.modeButton === TEMA_PADRAO.modo);
    });
}

function configurarPreferenciasVisuais() {
    aplicarAparencia();
    marcarBotaoAtivo();

    document.querySelectorAll("[data-mode-button]").forEach((botao) => {
        botao.addEventListener("click", () => {
            aplicarAparencia();
            marcarBotaoAtivo();
        });
    });
}

function mudarModo() {
    aplicarAparencia();
    marcarBotaoAtivo();
}

function mudarCor() {
    aplicarAparencia();
    marcarBotaoAtivo();
}

document.addEventListener("DOMContentLoaded", configurarPreferenciasVisuais);
