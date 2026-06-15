let conversaSelecionada = null;

function fecharMenuHistorico() {
    const menu = document.querySelector("[data-history-actions]");

    if (menu) {
        menu.hidden = true;
    }
}

function alternarSidebar() {
    document.querySelector("[data-ai-layout]")?.classList.toggle("sidebar-collapsed");
    fecharMenuHistorico();
}

function abrirMenuHistorico(botao) {
    const menu = document.querySelector("[data-history-actions]");
    const item = botao.closest("[data-history-item]");

    if (!menu || !item) {
        return;
    }

    conversaSelecionada = item;

    const posicao = botao.getBoundingClientRect();
    menu.style.left = `${posicao.right + 8}px`;
    menu.style.top = `${posicao.top}px`;
    menu.hidden = false;
}

async function renomearConversa() {
    if (!conversaSelecionada) {
        return;
    }

    const link = conversaSelecionada.querySelector("a");
    const idConversa = conversaSelecionada.dataset.conversaId;
    const usuario = usuarioAtual();
    const nomeAtual = link?.textContent.trim() || "";
    const novoNome = window.prompt("Renomear conversa", nomeAtual);

    if (novoNome && link && idConversa && usuario?.id_usuario) {
        const titulo = novoNome.trim();
        try {
            await apiPatch(`/ia/conversa/${usuario.id_usuario}/${encodeURIComponent(idConversa)}`, {
                titulo_conversa: titulo,
            });
            link.textContent = titulo;
            if (Array.isArray(window.__grahaniaHistoricoIA)) {
                const item = window.__grahaniaHistoricoIA.find((conversa) => String(conversa.id_conversa) === String(idConversa));
                if (item) item.titulo_conversa = titulo;
            }
        } catch (erro) {
            mostrarErro(erro);
        }
    }

    fecharMenuHistorico();
}

async function excluirConversa() {
    if (!conversaSelecionada) {
        return;
    }

    const idConversa = conversaSelecionada.dataset.conversaId;
    const usuario = usuarioAtual();
    const podeExcluir = window.confirm("Excluir esta conversa?");

    if (podeExcluir && idConversa && usuario?.id_usuario) {
        try {
            await apiDelete(`/ia/conversa/${usuario.id_usuario}/${encodeURIComponent(idConversa)}`);
            const estavaAtiva = conversaSelecionada.classList.contains("active");
            conversaSelecionada.remove();
            window.__grahaniaHistoricoIA = (window.__grahaniaHistoricoIA || []).filter((conversa) => String(conversa.id_conversa) !== String(idConversa));
            conversaSelecionada = null;
            if (estavaAtiva) {
                document.querySelector(".new-chat")?.click();
            }
        } catch (erro) {
            mostrarErro(erro);
        }
    }

    fecharMenuHistorico();
}

function configurarHistoricoConsultor() {
    document.querySelectorAll("[data-sidebar-toggle]").forEach((botao) => {
        botao.addEventListener("click", alternarSidebar);
    });

    document.querySelector("[data-history-rename]")?.addEventListener("click", renomearConversa);
    document.querySelector("[data-history-delete]")?.addEventListener("click", excluirConversa);

    document.addEventListener("click", (evento) => {
        const botaoMenu = evento.target.closest("[data-history-menu]");
        if (botaoMenu) {
            evento.preventDefault();
            evento.stopPropagation();
            abrirMenuHistorico(botaoMenu);
            return;
        }

        if (!evento.target.closest("[data-history-actions]")) {
            fecharMenuHistorico();
        }
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fecharMenuHistorico();
        }
    });
}

document.addEventListener("DOMContentLoaded", configurarHistoricoConsultor);

