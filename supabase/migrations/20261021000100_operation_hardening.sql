begin;

-- No se reescriben migraciones ya aplicadas. AAL1 conserva la operación diaria;
-- finalizar un movimiento financiero exige un segundo factor verificado.
create function app_private.is_admin_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.is_admin() and coalesce(auth.jwt()->>'aal','') = 'aal2';
$$;
revoke all on function app_private.is_admin_mfa() from public, anon, authenticated;
grant execute on function app_private.is_admin_mfa() to authenticated;
create function app_private.require_payment_mfa() returns trigger
language plpgsql set search_path = '' as $$
begin
  if NEW.status in ('verified','void') and not app_private.is_admin_mfa() then
    raise exception using errcode = '42501', message = 'Se requiere administración con segundo factor para finalizar movimientos.';
  end if;
  return NEW;
end;
$$;
revoke all on function app_private.require_payment_mfa() from public, anon, authenticated;
create trigger payments_mfa before insert or update on public.payments
for each row execute function app_private.require_payment_mfa();
drop policy payments_update on public.payments;
create policy payments_update on public.payments for update to authenticated
using (app_private.is_admin_mfa()) with check (app_private.is_admin_mfa());

-- Conserva la intención original, independiente de las ediciones posteriores.
-- Sin acceso directo desde PostgREST ni permisos de tabla para empleados.
create table app_private.order_creation_requests (
  creation_key uuid primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
revoke all on app_private.order_creation_requests from public, anon, authenticated;
create function app_private.claim_order_creation(p_key uuid, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare original jsonb;
begin
  if not app_private.is_staff() then raise exception using errcode='42501', message='Se requiere personal activo.'; end if;
  if exists(select 1 from public.orders where creation_key=p_key)
    and not exists(select 1 from app_private.order_creation_requests where creation_key=p_key) then
    raise exception using errcode='22023', message='LEGACY_RETRY: revisar el pedido anterior antes de continuar.';
  end if;
  insert into app_private.order_creation_requests(creation_key,payload) values(p_key,p_payload)
  on conflict(creation_key) do nothing;
  select payload into original from app_private.order_creation_requests where creation_key=p_key;
  if original is distinct from p_payload then
    raise exception using errcode='22023', message='IDEMPOTENCY_CONFLICT: la clave ya pertenece a otra solicitud.';
  end if;
end;
$$;
revoke all on function app_private.claim_order_creation(uuid,jsonb) from public, anon, authenticated;
grant execute on function app_private.claim_order_creation(uuid,jsonb) to authenticated;

create or replace function public.create_manual_order(
  p_creation_key uuid, p_customer_id uuid, p_items jsonb,
  p_brand text default 'aurea_lidia', p_source text default 'whatsapp', p_shipping_cents bigint default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare order_id uuid; line jsonb; normalized jsonb;
begin
  if not app_private.is_staff() then raise exception using errcode='42501', message='Se requiere personal activo.'; end if;
  if p_creation_key is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode='22023', message='Clave y partidas obligatorias.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception using errcode='22023', message='Incluye entre 1 y 50 partidas.';
  end if;
  select jsonb_agg(jsonb_build_object('catalog_product_id',v->>'catalog_product_id',
    'name',v->>'name','variation',v->>'variation','description',v->>'description',
    'quantity',coalesce((v->>'quantity')::integer,1),'unit_price_cents',(v->>'unit_price_cents')::bigint) order by n)
    into normalized from jsonb_array_elements(p_items) with ordinality as a(v,n);
  perform app_private.claim_order_creation(p_creation_key,jsonb_build_object(
    'customer_id',p_customer_id,'items',normalized,'brand',p_brand,'source',p_source,'shipping_cents',p_shipping_cents));
  insert into public.orders(creation_key,customer_id,brand,source,shipping_cents)
  values(p_creation_key,p_customer_id,p_brand,p_source,p_shipping_cents)
  on conflict(creation_key) do nothing returning id into order_id;
  if order_id is null then
    select id into order_id from public.orders where creation_key=p_creation_key;
    return order_id;
  end if;
  for line in select value from jsonb_array_elements(normalized) loop
    insert into public.order_items(order_id,catalog_product_id,name_snapshot,variation_snapshot,description,quantity,unit_price_cents)
    values(order_id,line->>'catalog_product_id',line->>'name',line->>'variation',line->>'description',
      (line->>'quantity')::integer,(line->>'unit_price_cents')::bigint);
  end loop;
  return order_id;
end;
$$;
commit;
