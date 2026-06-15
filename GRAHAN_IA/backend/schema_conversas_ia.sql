alter table public.interacao_ia add column if not exists id_conversa text;
alter table public.interacao_ia add column if not exists titulo_conversa text;

update public.interacao_ia
set id_conversa = 'conv_' || id_interacao::text
where id_conversa is null;

update public.interacao_ia
set titulo_conversa = left(coalesce(nullif(trim(pergunta_usuario), ''), 'Conversa'), 80)
where titulo_conversa is null;

create index if not exists idx_interacao_ia_usuario_conversa
on public.interacao_ia (fk_usuario_id_usuario, id_conversa, data_hora desc);
