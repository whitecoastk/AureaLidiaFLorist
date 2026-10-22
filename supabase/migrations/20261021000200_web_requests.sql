begin;
create table public.web_requests (
  id uuid primary key default gen_random_uuid(),
  creation_key uuid not null unique,
  reference text generated always as ('AL-' || creation_key::text) stored unique,
  payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=16000),
  catalog_snapshot jsonb,
  review_state text not null default 'received' check(review_state in ('received','review_ready','reviewed')),
  linked_order_id uuid references public.orders(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index web_requests_queue on public.web_requests(review_state,created_at,id);
alter table public.web_requests enable row level security;
revoke all on public.web_requests from public,anon,authenticated,service_role;
grant select on public.web_requests to authenticated;
grant update(review_state,linked_order_id) on public.web_requests to authenticated;
create policy web_requests_read on public.web_requests for select to authenticated using(app_private.is_staff());
create policy web_requests_review on public.web_requests for update to authenticated using(app_private.is_staff()) with check(app_private.is_staff());
create trigger web_request_stamp before update on public.web_requests for each row execute function app_private.stamp_inquiry();
create trigger web_request_audit after insert or update on public.web_requests for each row execute function app_private.audit_record();

-- Contadores compartidos, sin IP ni contenido personal. Un límite global limita
-- consumo incluso si un atacante distribuye peticiones entre muchas IP.
create table app_private.web_request_limits (
  bucket text not null, window_start timestamptz not null,
  attempts integer not null, primary key(bucket,window_start)
);
revoke all on app_private.web_request_limits from public,anon,authenticated,service_role;
create function public.receive_web_request(p_key uuid,p_payload jsonb,p_catalog jsonb,p_ip_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing public.web_requests; inserted public.web_requests; counter integer;
  window_time timestamptz := to_timestamp(floor(extract(epoch from now())/600)*600);
  bucket_name text;
begin
  if p_key is null or jsonb_typeof(p_payload) is distinct from 'object' or p_ip_hash !~ '^[a-f0-9]{64}$' or p_ip_hash is null then
    raise exception using errcode='22023',message='VALIDATION_ERROR';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_key::text,0));
  select * into existing from public.web_requests where creation_key=p_key;
  if found then
    if existing.payload is distinct from p_payload then
      raise exception using errcode='22023',message='IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('id',existing.id,'reference',existing.reference,'state',existing.review_state,'replayed',true);
  end if;
  foreach bucket_name in array array['global',p_ip_hash] loop
    insert into app_private.web_request_limits(bucket,window_start,attempts) values(bucket_name,window_time,1)
    on conflict(bucket,window_start) do update set attempts=app_private.web_request_limits.attempts+1 returning attempts into counter;
    if counter > (case when bucket_name='global' then 200 else 10 end) then
      raise exception using errcode='54000',message='RATE_LIMITED';
    end if;
  end loop;
  delete from app_private.web_request_limits where window_start < now()-interval '2 days';
  insert into public.web_requests(creation_key,payload,catalog_snapshot) values(p_key,p_payload,p_catalog) returning * into inserted;
  return jsonb_build_object('id',inserted.id,'reference',inserted.reference,'state',inserted.review_state,'replayed',false);
end;
$$;
create function public.web_requests_pending(p_limit integer default 20)
returns table(id uuid,reference text,created_at timestamptz,payload jsonb)
language sql stable security definer set search_path='' as $$
  select r.id,r.reference,r.created_at,r.payload from public.web_requests r
  where r.review_state='received' order by r.created_at,r.id limit greatest(1,least(coalesce(p_limit,20),100));
$$;
-- Comprobar reintentos y limitar llamadas ANTES de consultar Google Sheets.
create function public.web_request_admit(p_key uuid,p_payload jsonb,p_ip_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare existing public.web_requests; counter integer; bucket_name text;
  window_time timestamptz:=to_timestamp(floor(extract(epoch from now())/600)*600);
begin
  if p_key is null or jsonb_typeof(p_payload) is distinct from 'object' or p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='VALIDATION_ERROR';
  end if;
  foreach bucket_name in array array['http:global','http:'||p_ip_hash] loop
    insert into app_private.web_request_limits(bucket,window_start,attempts) values(bucket_name,window_time,1)
    on conflict(bucket,window_start) do update set attempts=app_private.web_request_limits.attempts+1 returning attempts into counter;
    if counter > (case when bucket_name='http:global' then 200 else 10 end) then
      raise exception using errcode='54000',message='RATE_LIMITED';
    end if;
  end loop;
  select * into existing from public.web_requests where creation_key=p_key;
  if found then
    if existing.payload is distinct from p_payload then raise exception using errcode='22023',message='IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('id',existing.id,'reference',existing.reference,'state',existing.review_state,'replayed',true);
  end if;
  return null;
end;
$$;
create function public.web_requests_ready(p_ids uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 100 then raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;
  update public.web_requests set review_state='review_ready' where id=any(p_ids) and review_state='received';
  get diagnostics changed=row_count;
  return changed;
end;
$$;
revoke all on function public.receive_web_request(uuid,jsonb,jsonb,text),public.web_requests_pending(integer),public.web_requests_ready(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.receive_web_request(uuid,jsonb,jsonb,text),public.web_requests_pending(integer),public.web_requests_ready(uuid[]) to service_role;
revoke all on function public.web_request_admit(uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.web_request_admit(uuid,jsonb,text) to service_role;
commit;
