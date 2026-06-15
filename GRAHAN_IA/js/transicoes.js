const prefereMovimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function prepararTextoRevelado(elemento) {
    if (!elemento || elemento.dataset.textRevealReady || prefereMovimentoReduzido) {
        return;
    }

    if (elemento.children.length > 0) {
        return;
    }

    const texto = elemento.textContent.trim();

    if (!texto || texto.length > 90) {
        return;
    }

    elemento.dataset.textRevealReady = "true";
    elemento.textContent = "";

    [...texto].forEach((letra, indice) => {
        const span = document.createElement("span");
        span.className = "reveal-char";
        span.style.setProperty("--char-index", indice);
        span.textContent = letra === " " ? "\u00a0" : letra;
        elemento.appendChild(span);
    });
}

function configurarRevelacaoAoRolar() {
    if (!document.body.classList.contains("landing-page")) {
        return;
    }

    const seletores = [
        ".home-topbar",
        ".hero-content",
        ".phone-preview",
        ".resource-card",
    ].join(",");

    const elementos = document.querySelectorAll(seletores);

    document.querySelectorAll(".hero-content h1, .home-resources h2").forEach(prepararTextoRevelado);

    if (prefereMovimentoReduzido) {
        elementos.forEach((elemento) => elemento.classList.add("reveal-visible"));
        document.querySelectorAll("[data-text-reveal-ready]").forEach((elemento) => elemento.classList.add("reveal-visible"));
        return;
    }

    const observador = new IntersectionObserver((entradas) => {
        entradas.forEach((entrada) => {
            if (entrada.isIntersecting) {
                entrada.target.classList.add("reveal-visible");
                observador.unobserve(entrada.target);
            }
        });
    }, {
        threshold: 0.12,
        rootMargin: "0px 0px -8% 0px",
    });

    elementos.forEach((elemento, indice) => {
        elemento.classList.add("reveal-on-scroll");
        elemento.style.setProperty("--reveal-order", indice % 6);
        observador.observe(elemento);
    });

    document.querySelectorAll("[data-text-reveal-ready]").forEach((elemento) => {
        elemento.classList.add("reveal-on-scroll");
        observador.observe(elemento);
    });
}

function destinoInternoValido(link) {
    const href = link.getAttribute("href");

    if (!href || href.startsWith("#") || link.target || link.hasAttribute("download")) {
        return false;
    }

    if (link.hasAttribute("data-wallet-open") || link.hasAttribute("data-history-menu") || link.hasAttribute("data-logout")) {
        return false;
    }

    const url = new URL(href, window.location.href);
    const paginaAtual = window.location.origin + window.location.pathname;
    const mesmaPagina = url.origin + url.pathname === paginaAtual;

    if (mesmaPagina && url.hash) {
        return false;
    }

    return url.origin === window.location.origin && url.pathname.endsWith(".html");
}

function configurarTransicaoEntrePaginas() {
    if (prefereMovimentoReduzido) {
        return;
    }

    window.addEventListener("pageshow", () => {
        document.body.classList.remove("page-leaving");
        document.body.classList.add("page-ready");
    });

    document.addEventListener("click", (evento) => {
        const link = evento.target.closest("a");

        if (!link || !destinoInternoValido(link) || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) {
            return;
        }

        evento.preventDefault();
        document.body.classList.add("page-leaving");

        window.setTimeout(() => {
            window.location.href = link.href;
        }, 180);
    });
}

function fecharMenuUsuario(menu) {
    const painel = menu?.querySelector("[data-user-menu-panel]");
    const gatilho = menu?.querySelector("[data-user-menu-trigger]");

    menu?.classList.remove("open");
    painel?.setAttribute("hidden", "");
    gatilho?.setAttribute("aria-expanded", "false");
}

function fecharTodosMenusUsuario(menuIgnorado = null) {
    document.querySelectorAll("[data-user-menu]").forEach((menu) => {
        if (menu !== menuIgnorado) {
            fecharMenuUsuario(menu);
        }
    });
}

function alternarMenuUsuario(menu) {
    const painel = menu.querySelector("[data-user-menu-panel]");
    const gatilho = menu.querySelector("[data-user-menu-trigger]");

    if (!painel || !gatilho) {
        return;
    }

    const abrir = !menu.classList.contains("open");
    fecharTodosMenusUsuario(menu);

    menu.classList.toggle("open", abrir);
    painel.toggleAttribute("hidden", !abrir);
    gatilho.setAttribute("aria-expanded", String(abrir));
}

function configurarMenuUsuario() {
    document.addEventListener("click", (evento) => {
        const gatilho = evento.target.closest("[data-user-menu-trigger]");

        if (gatilho) {
            evento.preventDefault();
            alternarMenuUsuario(gatilho.closest("[data-user-menu]"));
            return;
        }

        if (!evento.target.closest("[data-user-menu]")) {
            fecharTodosMenusUsuario();
        }
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fecharTodosMenusUsuario();
        }
    });
}

function abrirJanelaCategoria(evento) {
    if (evento) {
        evento.preventDefault();
    }

    const janela = document.querySelector("#nova-categoria");

    if (!janela || !janela.classList.contains("modal")) {
        return;
    }

    janela.style.display = "block";
    janela.removeAttribute("aria-hidden");
    janela.classList.add("show");
    document.body.classList.add("modal-open");

    if (!document.querySelector("[data-category-backdrop]")) {
        const fundo = document.createElement("div");
        fundo.className = "modal-backdrop fade show";
        fundo.setAttribute("data-category-backdrop", "");
        fundo.addEventListener("click", fecharJanelaCategoria);
        document.body.appendChild(fundo);
    }

    janela.querySelector("input, select, button")?.focus();
}

function fecharJanelaCategoria() {
    const janela = document.querySelector("#nova-categoria");

    if (!janela || !janela.classList.contains("modal")) {
        return;
    }

    janela.classList.remove("show");
    janela.setAttribute("aria-hidden", "true");
    janela.style.display = "none";
    document.body.classList.remove("modal-open");
    document.querySelector("[data-category-backdrop]")?.remove();
}

function configurarJanelaCategoria() {
    document.querySelectorAll("[data-category-open]").forEach((botao) => {
        botao.addEventListener("click", abrirJanelaCategoria);
    });

    document.querySelectorAll("[data-category-close]").forEach((botao) => {
        botao.addEventListener("click", fecharJanelaCategoria);
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fecharJanelaCategoria();
        }
    });
}

function configurarLogoutUsuario() {
    document.addEventListener("click", (evento) => {
        const link = evento.target.closest("[data-logout]");

        if (!link) {
            return;
        }

        evento.preventDefault();

        if (typeof sairUsuario === "function") {
            sairUsuario();
            return;
        }

        localStorage.removeItem("grahaniaUsuario");
        window.location.href = link.getAttribute("href") || "index.html";
    });
}

document.addEventListener("DOMContentLoaded", () => {
    document.body.classList.add("page-ready");
    configurarMenuUsuario();
    configurarLogoutUsuario();
    configurarJanelaCategoria();
    configurarRevelacaoAoRolar();
    configurarTransicaoEntrePaginas();
});

