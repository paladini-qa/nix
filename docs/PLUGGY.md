# Meu Pluggy no Nix

O piloto importa lançamentos de faturas fechadas de um cartão de crédito em reais. A fila é privada da conta Nix vinculada. A busca usa o `itemId` de uma conexão existente no Meu Pluggy.

## Ativação

1. Conecte o banco no Meu Pluggy. No dashboard da Pluggy, siga o guia de uso pessoal para vincular as conexões existentes à sua aplicação e copiar o `itemId` da instituição.
2. Em **Supabase → Edge Functions → Secrets**, configure os segredos abaixo. Os valores da Pluggy ficam no projeto Supabase.

| Segredo | Origem |
| --- | --- |
| `PLUGGY_CLIENT_ID` | Identificador da aplicação no dashboard da Pluggy |
| `PLUGGY_CLIENT_SECRET` | Segredo da aplicação no dashboard da Pluggy |
| `PLUGGY_ITEM_ID` | ID da conexão da instituição |
| `PLUGGY_OWNER_USER_ID` | UUID da conta Nix em **Supabase → Authentication → Users** |
| `PLUGGY_WEBHOOK_SECRET` | Segredo de assinatura da aplicação, completo com o prefixo `whsec_` |
| `PLUGGY_CRON_SECRET` | Token aleatório para a busca diária, se usar Supabase Cron |

3. Registre um webhook para `item/updated` apontando para `https://<project-ref>.supabase.co/functions/v1/pluggy-pilot/webhook`. Habilite a assinatura de webhook na aplicação Pluggy. Se a conexão pessoal emitir o evento, o Nix consulta a API após a atualização.
4. No Nix, abra **Perfil → Conexões bancárias**, escolha o cartão, selecione o método de pagamento correspondente e toque em **Vincular cartão**. Use **Buscar agora** para testar com a fatura fechada mais recente.

A função `pluggy-pilot` valida a sessão no Supabase Auth e permite consultar a Pluggy apenas para a conta configurada. As rotas `/webhook` e `/scheduled` usam autenticação própria. A função deve ser publicada conforme o `supabase/config.toml`.

- [Guia oficial do Meu Pluggy](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use)
- [Assinatura de webhooks da Pluggy](https://docs.pluggy.ai/en/docs/developer-tools/webhook-security)

## Busca diária de contingência

No Supabase Vault, crie um segredo `pluggy_cron_token` com o mesmo valor de `PLUGGY_CRON_SECRET`. Em **Supabase Cron**, crie o job `nix-pluggy-daily` com a expressão `0 12 * * *` (9h em Brasília) e o SQL abaixo. O projeto precisa do Supabase Cron e da extensão `pg_net`. Substitua `<project-ref>` pela referência do projeto.

```sql
select net.http_post(
  url := 'https://<project-ref>.supabase.co/functions/v1/pluggy-pilot/scheduled',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (
      select decrypted_secret from vault.decrypted_secrets where name = 'pluggy_cron_token'
    )
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 60000
);
```

**Buscar agora** e o Cron consultam o último retrato entregue pela Pluggy. O Meu Pluggy segue a cadência da conexão, aproximadamente a cada 24 horas.

## Conferência do primeiro lote

- Execute duas buscas da mesma fatura. A segunda deve trazer zero novos lançamentos.
- Edite e salve um rascunho. Abra o lançamento novamente e confira os campos.
- Aprove uma compra e verifique o vencimento, o método de pagamento e o status de pagamento pendente em **Transações**.
- Se a compra já estiver registrada, escolha a sugestão e vincule para manter um único lançamento.
- Descarte uma linha e execute uma nova busca. A linha deve continuar fora da fila.

Uma reconexão pode gerar novos IDs no provedor. Nessa situação, use as sugestões da fila para vincular compras já registradas. Cartões sem faturas fechadas ou sem a identificação da fatura em cada lançamento podem retornar uma fila vazia.
