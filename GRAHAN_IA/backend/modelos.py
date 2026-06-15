from datetime import date
from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class CadastroUsuario(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    data_nascimento: date
    senha: str = Field(min_length=8, max_length=128)


class LoginUsuario(BaseModel):
    email: EmailStr
    senha: str = Field(min_length=1, max_length=128)


class AtualizarContato(BaseModel):
    email: Optional[EmailStr] = None
    telefone: Optional[str] = Field(default=None, max_length=30)


class AtualizarSenha(BaseModel):
    senha_atual: str = Field(min_length=1, max_length=128)
    nova_senha: str = Field(min_length=8, max_length=128)


class NovaCarteira(BaseModel):
    id_usuario: int
    nome_conta: str = Field(min_length=2, max_length=80)
    instituicao: str = Field(min_length=2, max_length=80)
    tipo_conta: str = Field(min_length=2, max_length=40)
    saldo: float = Field(default=0, ge=0)
    limite_banco: float = Field(default=0, ge=0)


class NovaCategoria(BaseModel):
    id_usuario: int
    nome: str = Field(min_length=2, max_length=80)
    tipo: str = Field(min_length=2, max_length=20)
    limite_mensal: float = Field(default=0, ge=0)
    descricao: Optional[str] = Field(default=None, max_length=240)
    cor: Optional[str] = Field(default=None, max_length=30)


class NovaTransacao(BaseModel):
    id_usuario: int
    id_carteira: int
    descricao: str = Field(min_length=2, max_length=160)
    valor_total: float = Field(gt=0)
    tipo: str = Field(min_length=2, max_length=20)
    categoria: str = Field(min_length=2, max_length=80)
    data_transacao: Optional[date] = None
    parcelas: int = Field(default=1, ge=1, le=120)
    recorrente: bool = False


class PerguntaIA(BaseModel):
    id_usuario: int
    pergunta: str = Field(min_length=1, max_length=1200)
    id_conversa: Optional[str] = Field(default=None, max_length=80)
    titulo_conversa: Optional[str] = Field(default=None, max_length=80)


class AtualizarConversaIA(BaseModel):
    titulo_conversa: str = Field(min_length=1, max_length=80)

