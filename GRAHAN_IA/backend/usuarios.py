from fastapi import HTTPException

from database import executar_sql
from helpers import gerar_hash_senha, limpar_registro, senha_precisa_rehash, verificar_senha


def cadastrar_usuario(dados):
    email = str(dados.email).strip().lower()
    existente = executar_sql(
        "select id_usuario from usuario where email = %s",
        [email],
        buscar_um=True,
    )
    if existente:
        raise HTTPException(status_code=409, detail="E-mail ja cadastrado")

    usuario = executar_sql(
        """
        insert into usuario (nome, email, data_nasc, senha, data_cadastro)
        values (%s, %s, %s, %s, now())
        returning id_usuario, nome, email, data_nasc, data_cadastro, telefone
        """,
        [dados.nome.strip(), email, dados.data_nascimento, gerar_hash_senha(dados.senha)],
        buscar_um=True,
    )
    return limpar_registro(usuario)


def autenticar_usuario(dados):
    email = str(dados.email).strip().lower()
    usuario = executar_sql(
        "select id_usuario, nome, email, senha, data_nasc, telefone from usuario where email = %s",
        [email],
        buscar_um=True,
    )
    if not usuario or not verificar_senha(dados.senha, usuario["senha"]):
        raise HTTPException(status_code=401, detail="E-mail ou senha invalidos")

    if senha_precisa_rehash(usuario["senha"]):
        executar_sql(
            "update usuario set senha = %s where id_usuario = %s",
            [gerar_hash_senha(dados.senha), usuario["id_usuario"]],
        )

    usuario = dict(usuario)
    usuario.pop("senha", None)
    return limpar_registro(usuario)


def buscar_usuario(id_usuario):
    usuario = executar_sql(
        """
        select id_usuario, nome, email, data_nasc, data_cadastro, telefone
        from usuario
        where id_usuario = %s
        """,
        [id_usuario],
        buscar_um=True,
    )
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario nao encontrado")
    return limpar_registro(usuario)


def atualizar_contato(id_usuario, dados):
    email = str(dados.email).strip().lower() if dados.email else None

    if email:
        existente = executar_sql(
            "select id_usuario from usuario where email = %s and id_usuario <> %s",
            [email, id_usuario],
            buscar_um=True,
        )
        if existente:
            raise HTTPException(status_code=409, detail="E-mail ja cadastrado")

    usuario = executar_sql(
        """
        update usuario
        set email = coalesce(%s, email), telefone = coalesce(%s, telefone)
        where id_usuario = %s
        returning id_usuario, nome, email, telefone, data_nasc
        """,
        [email, dados.telefone, id_usuario],
        buscar_um=True,
    )
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario nao encontrado")
    return limpar_registro(usuario)


def atualizar_senha(id_usuario, dados):
    usuario = executar_sql(
        "select senha from usuario where id_usuario = %s",
        [id_usuario],
        buscar_um=True,
    )
    if not usuario or not verificar_senha(dados.senha_atual, usuario["senha"]):
        raise HTTPException(status_code=401, detail="Senha atual invalida")

    executar_sql(
        "update usuario set senha = %s where id_usuario = %s",
        [gerar_hash_senha(dados.nova_senha), id_usuario],
    )
    return {"mensagem": "Senha atualizada"}
