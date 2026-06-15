function resolverApiBaseUrl() {
    return "/api";
}
const API_BASE_URL = resolverApiBaseUrl();
const USUARIO_KEY = "grahaniaUsuario";

function usuarioAtual() {
    const salvo = localStorage.getItem(USUARIO_KEY);
    return salvo ? JSON.parse(salvo) : null;
}

function salvarUsuario(usuario) {
    localStorage.setItem(USUARIO_KEY, JSON.stringify(usuario));
}

function sairUsuario() {
    localStorage.removeItem(USUARIO_KEY);
    sessionStorage.clear();
    window.location.href = "index.html";
}

function usuarioObrigatorio() {
    return usuarioAtual();
}
async function respostaJson(resposta) {
    const texto = await resposta.text();
    const dados = texto ? JSON.parse(texto) : null;

    if (!resposta.ok) {
        const detalhe = dados?.detail?.mensagem || dados?.detail || "Não foi possível concluir a ação.";
        throw new Error(typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe));
    }

    return dados;
}

async function apiGet(caminho) {
    const resposta = await fetch(`${API_BASE_URL}${caminho}`);
    return respostaJson(resposta);
}

async function apiPost(caminho, corpo) {
    const resposta = await fetch(`${API_BASE_URL}${caminho}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
    });
    return respostaJson(resposta);
}

async function apiPatch(caminho, corpo) {
    const resposta = await fetch(`${API_BASE_URL}${caminho}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
    });
    return respostaJson(resposta);
}

async function apiDelete(caminho) {
    const resposta = await fetch(`${API_BASE_URL}${caminho}`, { method: "DELETE" });
    return respostaJson(resposta);
}

function mostrarErro(erro) {
    const mensagem = erro?.message || "Não foi possível concluir a ação.";
    window.alert(mensagem === "Failed to fetch" ? `Não consegui conectar com a API (${API_BASE_URL}). Confirme se o backend está ligado.` : mensagem);
}

function moeda(valor) {
    return Number(valor || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });
}

function numeroMoeda(valor) {
    if (!valor) return 0;
    return Number(String(valor).replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")) || 0;
}

function dataBR(dataISO) {
    if (!dataISO) return "";
    const [ano, mes, dia] = dataISO.split("-");
    return `${dia}/${mes}/${ano}`;
}

