begin;
create temporary table test_results (label text not null);
grant select, insert on table test_results to anon, authenticated, service_role;
create function pg_temp.assert_true(condition boolean, label text) returns void
language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'FALLO: %', label; end if;
  insert into pg_temp.test_results values (label);
end;
$$;
create function pg_temp.expect_error(statement text, expected_state text, label text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if SQLSTATE <> expected_state then
      raise exception 'FALLO: %, SQLSTATE esperado %, recibido %: %', label, expected_state, SQLSTATE, SQLERRM;
    end if;
    insert into pg_temp.test_results values (label);
    return;
  end;
  raise exception 'FALLO: % no produjo error', label;
end;
$$;


insert into auth.users(id,email) values('11000000-0000-4000-8000-000000000001','hardening@example.invalid');
insert into public.staff_profiles(user_id,role,active) values('11000000-0000-4000-8000-000000000001','admin',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Fixture","quantity":1,"unit_price_cents":25000}]');
select pg_temp.expect_error($q$select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Distinto","quantity":1,"unit_price_cents":25000}]')$q$,'22023','Reintento distinto no reutiliza cabecera');
select pg_temp.expect_error($q$select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Fixture","quantity":1,"unit_price_cents":25000}]','jardin_eterno')$q$,'22023','Marca distinta produce conflicto');
select pg_temp.expect_error($q$select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Fixture","quantity":1,"unit_price_cents":25000}]','aurea_lidia','instagram')$q$,'22023','Origen distinto produce conflicto');
select pg_temp.expect_error($q$select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Fixture","quantity":1,"unit_price_cents":25000}]','aurea_lidia','whatsapp',0)$q$,'22023','Envío distinto produce conflicto');
update public.order_items set name_snapshot='Editado después';
select public.create_manual_order('31000000-0000-4000-8000-000000000001',null,'[{"name":"Fixture","quantity":1,"unit_price_cents":25000}]');
select pg_temp.assert_true((select count(*)=1 from public.orders),'Reintento original sigue válido tras editar pedido');
select pg_temp.expect_error('select * from app_private.order_creation_requests','42501','Personal no lee intenciones originales');
insert into public.payments(id,order_id,amount_cents,method,idempotency_key)
select '41000000-0000-4000-8000-000000000001',id,25000,'cash',gen_random_uuid() from public.orders;
with changed as(update public.payments set status='verified' returning id)
select pg_temp.assert_true((select count(*)=0 from changed),'RLS impide verificar con AAL1');
select pg_temp.expect_error($q$insert into public.payments(order_id,amount_cents,method,status,idempotency_key)
select id,100,'cash','verified',gen_random_uuid() from public.orders$q$,'42501','Trigger impide inserción verificada con AAL1');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
update public.payments set status='verified';
select pg_temp.assert_true((select status='verified' from public.payments),'AAL2 permite verificar manualmente');
reset role;
insert into public.orders(creation_key) values('31000000-0000-4000-8000-000000000002');
set local role authenticated;
select pg_temp.expect_error($q$select public.create_manual_order('31000000-0000-4000-8000-000000000002',null,'[{"name":"Histórico"}]')$q$,'22023','Reintento histórico sin original exige revisión');
select pg_temp.expect_error('select public.web_requests_pending(20)','42501','Personal no puede invocar API de automatización');
select pg_temp.expect_error($q$insert into public.web_requests(creation_key,payload) values(gen_random_uuid(),'{}')$q$,'42501','Personal no inserta solicitudes desde API administrativa');
reset role;
set local role anon;
select pg_temp.expect_error('select * from public.web_requests','42501','Anónimo no puede leer solicitudes web');
select pg_temp.expect_error($q$select public.receive_web_request(gen_random_uuid(),'{}',null,repeat('a',64))$q$,'42501','Anónimo no puede usar recepción interna');
reset role;
set local role service_role;
select public.receive_web_request('51000000-0000-4000-8000-000000000001','{"budget":"250"}',null,repeat('a',64));
select pg_temp.assert_true((public.receive_web_request('51000000-0000-4000-8000-000000000001','{"budget":"250"}',null,repeat('a',64))->>'replayed')::boolean,'Solicitud web repetida conserva recibo');
select pg_temp.expect_error($q$select public.receive_web_request('51000000-0000-4000-8000-000000000001','{"budget":"500"}',null,repeat('a',64))$q$,'22023','Solicitud web modificada produce conflicto');
select pg_temp.assert_true((select count(*)=1 from public.web_requests_pending(20)),'n8n solo obtiene pendientes');
select pg_temp.assert_true(public.web_requests_ready(array[(select id from public.web_requests_pending(20))])=1,'n8n prepara sin crear pedido');
select pg_temp.assert_true((select count(*)=0 from public.web_requests_pending(20)),'Preparada no se procesa otra vez');
select pg_temp.expect_error('select * from app_private.web_request_limits','42501','Servidor no accede directamente a cuotas');
reset role;
select pg_temp.assert_true((select count(*)=2 from public.orders),'Recepción web no genera pedido automáticamente');
select pg_temp.assert_true((select count(*)=1 from public.web_requests),'No hay duplicados web');
select pg_temp.assert_true((select count(*)=2 from app_private.web_request_limits),'Reintentos no incrementan cuotas');
set local role service_role;
select pg_temp.assert_true((public.web_request_admit('51000000-0000-4000-8000-000000000001','{"budget":"250"}',repeat('a',64))->>'replayed')::boolean,'Admisión devuelve recibo original antes de Sheets');
select pg_temp.expect_error($q$select public.web_request_admit('51000000-0000-4000-8000-000000000001','{"budget":"999"}',repeat('a',64))$q$,'22023','Admisión detecta cambio del contenido original');
reset role;
-- Nueve solicitudes adicionales alcanzan diez por la misma IP.
set local role service_role;
do $$begin for i in 1..9 loop perform public.receive_web_request(gen_random_uuid(),'{}',null,repeat('a',64)); end loop; end;$$;
select pg_temp.expect_error($q$select public.receive_web_request(gen_random_uuid(),'{}',null,repeat('a',64))$q$,'54000','Cuota compartida limita IP');
reset role;
select pg_temp.assert_true((select count(*)=10 from public.web_requests),'Rechazo de cuota no deja solicitud huérfana');
-- El límite global también protege ante muchas identidades técnicas distintas.
set local role service_role;
do $$begin for i in 1..199 loop perform public.web_request_admit(gen_random_uuid(),'{}',lpad(to_hex(i+1000),64,'0')); end loop; end;$$;
select pg_temp.expect_error($q$select public.web_request_admit(gen_random_uuid(),'{}',repeat('f',64))$q$,'54000','Cuota HTTP global actúa antes de consultar Sheets');
reset role;
select count(*) as passed_assertions from pg_temp.test_results;
rollback;
