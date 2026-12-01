begin;

create table public.pluggy_card_mappings (
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null,
  item_id text not null,
  first_invoice_due_on date,
  payment_method text not null check (length(btrim(payment_method)) between 1 and 120),
  last_synced_at timestamptz,
  primary key (user_id)
);

create table public.pluggy_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null,
  external_id text not null,
  provider_id text,
  original_description text not null,
  original_amount numeric(12,2) not null check (original_amount > 0),
  original_date date not null,
  description text not null check (length(btrim(description)) between 1 and 300),
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('expense', 'income')),
  category text check (length(category) <= 120),
  payment_method text not null check (length(btrim(payment_method)) between 1 and 120),
  date date not null,
  invoice_due_date date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'discarded')),
  transaction_id uuid references public.transactions(id) on delete set null,
  unique (user_id, account_id, external_id)
);

create unique index pluggy_imports_provider_key
  on public.pluggy_imports (user_id, account_id, provider_id) where provider_id is not null;
create unique index pluggy_imports_transaction_key
  on public.pluggy_imports (transaction_id) where transaction_id is not null;
create index pluggy_imports_pending_idx
  on public.pluggy_imports (user_id, date desc, id) where status = 'pending';

alter table public.pluggy_imports enable row level security;
alter table public.pluggy_card_mappings enable row level security;
revoke all on public.pluggy_imports, public.pluggy_card_mappings from public, anon, authenticated;
grant select on public.pluggy_imports to authenticated;
grant select, insert, update on public.pluggy_imports, public.pluggy_card_mappings to service_role;
create policy pluggy_imports_read_owner on public.pluggy_imports for select to authenticated
  using (user_id = (select auth.uid()));

-- Lock the mapping through staging so switching cards cannot import a stale snapshot.
create function public.stage_pluggy_imports(
  p_user uuid, p_item text, p_account text, p_method text, p_first_due date, p_rows jsonb
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_mapping public.pluggy_card_mappings%rowtype;
  v_imported integer;
begin
  select * into v_mapping from public.pluggy_card_mappings
    where user_id = p_user and item_id = p_item
      and account_id = p_account and payment_method = p_method for update;
  if not found then
    raise exception 'O cartão vinculado mudou durante a busca.';
  end if;

  insert into public.pluggy_imports (
    user_id, account_id, external_id, provider_id, original_description, original_amount,
    original_date, description, amount, type, payment_method, date, invoice_due_date
  )
  select p_user, p_account, external_id, provider_id, description, amount,
    date, description, amount, type, p_method, date, invoice_due_date
  from pg_catalog.jsonb_to_recordset(p_rows) as r(
    external_id text, provider_id text, description text, amount numeric(12,2),
    type text, date date, invoice_due_date date
  )
  where invoice_due_date >= coalesce(v_mapping.first_invoice_due_on, p_first_due)
  on conflict do nothing;
  get diagnostics v_imported = row_count;

  update public.pluggy_card_mappings set first_invoice_due_on = coalesce(first_invoice_due_on, p_first_due),
    last_synced_at = pg_catalog.now() where user_id = p_user;
  return v_imported;
end;
$$;
revoke all on function public.stage_pluggy_imports(uuid, text, text, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.stage_pluggy_imports(uuid, text, text, text, date, jsonb) to service_role;

create function public.review_pluggy_import(
  p_id uuid, p_action text, p_draft jsonb default null, p_transaction_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_import public.pluggy_imports%rowtype;
  v_transaction_id uuid;
  v_owner uuid := auth.uid();
begin
  select * into v_import from public.pluggy_imports
    where id = p_id and user_id = v_owner for update;
  if not found then
    raise exception 'Transação pendente não encontrada.' using errcode = 'P0002';
  end if;
  if v_import.status = 'approved' and p_action in ('approve', 'link') then
    return v_import.transaction_id;
  end if;
  if v_import.status = 'discarded' and p_action = 'discard' then
    return null;
  end if;
  if v_import.status <> 'pending' then
    raise exception 'Esta transação já foi revisada.';
  end if;

  case p_action
    when 'discard' then
      update public.pluggy_imports set status = 'discarded' where id = p_id;
      return null;
    when 'link' then
      select id into v_transaction_id from public.transactions
        where id = p_transaction_id and user_id = v_owner and type = v_import.type
        for update;
      if not found then
        raise exception 'Lançamento compatível não encontrado.';
      end if;
    when 'save', 'approve' then
      update public.pluggy_imports set
        description = btrim(p_draft->>'description'),
        amount = (p_draft->>'amount')::numeric,
        date = (p_draft->>'date')::date,
        invoice_due_date = (p_draft->>'invoice_due_date')::date,
        payment_method = btrim(p_draft->>'payment_method'),
        category = nullif(btrim(p_draft->>'category'), '')
      where id = p_id
      returning * into v_import;

      if p_action = 'save' then return null; end if;
      if v_import.category is null or v_import.payment_method = '' then
        raise exception 'Preencha a categoria e o método de pagamento para aprovar.';
      end if;
      insert into public.transactions (
        user_id, description, amount, type, category, payment_method, date, invoice_due_date, is_paid
      ) values (
        v_owner, v_import.description, v_import.amount, v_import.type, v_import.category,
        v_import.payment_method, v_import.date, v_import.invoice_due_date, false
      )
      returning id into v_transaction_id;
    else
      raise exception 'Ação de revisão inválida.';
  end case;

  update public.pluggy_imports set status = 'approved', transaction_id = v_transaction_id
    where id = p_id;
  return v_transaction_id;
end;
$$;
revoke all on function public.review_pluggy_import(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.review_pluggy_import(uuid, text, jsonb, uuid) to authenticated;

commit;
