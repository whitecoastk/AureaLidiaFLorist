begin;

-- Separado del registro manual: los comprobantes de Clip solo los escribe el servidor.
create table public.clip_checkouts (
  order_id uuid primary key references public.orders(id) on delete restrict,
  amount_cents bigint not null check (amount_cents between 100 and 100000000000),
  request_id uuid unique,
  checkout_url text,
  status text not null default 'creating' check (status in ('creating','open','expired','cancelled','paid')),
  receipt text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((status='creating') = (request_id is null and checkout_url is null)),
  check (status='creating' or (request_id is not null and checkout_url is not null)),
  check ((status='paid') = (receipt is not null and paid_at is not null))
);
alter table public.clip_checkouts enable row level security;
revoke all on public.clip_checkouts from public, anon, authenticated, service_role;
grant select on public.clip_checkouts to authenticated;
grant select on public.clip_checkouts to service_role;
create policy clip_staff_read on public.clip_checkouts for select to authenticated using (app_private.is_staff());

create or replace view public.order_balances with (security_invoker = true) as
with items as (
  select order_id, case when count(*) > 0 and count(unit_price_cents)=count(*)
    then sum(quantity::bigint*unit_price_cents) else null end as subtotal_cents
  from public.order_items group by order_id
), movements as (
  select order_id, case when kind='receipt' then amount_cents else -amount_cents end as cents
  from public.payments where status='verified'
  union all select order_id,amount_cents from public.clip_checkouts where status='paid'
), paid as (select order_id,sum(cents) as received_cents from movements group by order_id)
select o.id as order_id,o.currency,i.subtotal_cents,o.shipping_cents,
  i.subtotal_cents+o.shipping_cents as total_cents,coalesce(p.received_cents,0) as received_cents,
  i.subtotal_cents+o.shipping_cents-coalesce(p.received_cents,0) as balance_cents
from public.orders o left join items i on i.order_id=o.id left join paid p on p.order_id=o.id;

create function public.clip_can_manage() returns boolean language sql stable security invoker set search_path='' as $$
  select app_private.is_admin_mfa();
$$;
revoke all on function public.clip_can_manage() from public,anon,authenticated;
grant execute on function public.clip_can_manage() to authenticated;

create function public.clip_reserve(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; c public.clip_checkouts; due numeric;
begin
  select * into o from public.orders where id=p_order for update;
  if not found then raise exception using errcode='22023',message='CLIP_ORDER'; end if;
  select * into c from public.clip_checkouts where order_id=p_order;
  if found then return to_jsonb(c)||jsonb_build_object('reserved',false); end if;
  select balance_cents into due from public.order_balances where order_id=p_order;
  if o.status not in ('confirmed','in_progress','ready') or o.currency<>'MXN' or due is null or due not between 100 and 100000000000
    or exists(select 1 from public.payments where order_id=p_order and status='pending') then
    raise exception using errcode='22023',message='CLIP_ORDER';
  end if;
  insert into public.clip_checkouts(order_id,amount_cents) values(p_order,due::bigint) returning * into c;
  return to_jsonb(c)||jsonb_build_object('reserved',true);
end;
$$;

create function public.clip_save(p_order uuid,p_request uuid,p_url text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.clip_checkouts;
begin
  update public.clip_checkouts set request_id=p_request,checkout_url=p_url,status='open'
  where order_id=p_order and status='creating' returning * into c;
  if not found then raise exception using errcode='22023',message='CLIP_STATE'; end if;
  return to_jsonb(c);
end;
$$;

create function public.clip_reconcile(p_request uuid,p_amount bigint,p_currency text,p_status text,p_receipt text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.clip_checkouts;
begin
  select * into c from public.clip_checkouts where request_id=p_request for update;
  if not found or p_amount is distinct from c.amount_cents or p_currency is distinct from 'MXN' then
    raise exception using errcode='22023',message='CLIP_MISMATCH';
  end if;
  if c.status='open' and p_status in ('paid','expired','cancelled') then
    if p_status='paid' and (p_receipt is null or char_length(p_receipt) not between 1 and 100) then
      raise exception using errcode='22023',message='CLIP_MISMATCH';
    end if;
    update public.clip_checkouts set status=p_status, receipt=case when p_status='paid' then p_receipt end,
      paid_at=case when p_status='paid' then now() end where order_id=c.order_id returning * into c;
  end if;
  return to_jsonb(c);
end;
$$;
revoke all on function public.clip_reserve(uuid),public.clip_save(uuid,uuid,text),public.clip_reconcile(uuid,bigint,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.clip_reserve(uuid),public.clip_save(uuid,uuid,text),public.clip_reconcile(uuid,bigint,text,text,text) to service_role;

create function app_private.guard_clip_order() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.shipping_cents is distinct from old.shipping_cents or new.status in ('request','quoted','cancelled'))
    and exists(select 1 from public.clip_checkouts where order_id=old.id and status in ('creating','open','paid')) then
    raise exception using errcode='23514',message='Revisa el cobro Clip antes de cambiar la cotización.';
  end if;
  return new;
end;
$$;
create trigger orders_clip_guard before update on public.orders for each row execute function app_private.guard_clip_order();

create function app_private.guard_clip_manual_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare clip_status text; due numeric;
begin
  if new.status <> 'verified' then return new; end if;
  perform 1 from public.orders where id=new.order_id for update;
  select status into clip_status from public.clip_checkouts where order_id=new.order_id;
  if clip_status in ('creating','open') then raise exception using errcode='23514',message='Hay un cobro Clip sin resolver.'; end if;
  if clip_status='paid' and new.kind='receipt' then
    select balance_cents into due from public.order_balances where order_id=new.order_id;
    if new.amount_cents>due then raise exception using errcode='23514',message='Este importe ya está cubierto por Clip.'; end if;
  end if;
  return new;
end;
$$;
create trigger payments_clip_guard before insert or update on public.payments for each row execute function app_private.guard_clip_manual_payment();
revoke all on function app_private.guard_clip_order(),app_private.guard_clip_manual_payment() from public,anon,authenticated;
commit;
