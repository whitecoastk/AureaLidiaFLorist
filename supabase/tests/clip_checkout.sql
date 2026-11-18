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
insert into auth.users(id,email) values ('12000000-0000-4000-8000-000000000001','clip-fixture@example.invalid');
insert into public.staff_profiles(user_id,role,active) values ('12000000-0000-4000-8000-000000000001','admin',true);
select set_config('request.jwt.claim.sub','12000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
insert into public.orders(id,shipping_cents) values ('13000000-0000-4000-8000-000000000001',2550);
insert into public.order_items(order_id,name_snapshot,quantity,unit_price_cents)
values ('13000000-0000-4000-8000-000000000001','Prueba sintética',1,30000);
set local role anon;
select pg_temp.expect_error('select * from public.clip_checkouts','42501','Anónimo no ve enlaces');
reset role;
set local role authenticated;
select pg_temp.assert_true(public.clip_can_manage(),'Administración con AAL2');
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
select pg_temp.assert_true(not public.clip_can_manage(),'AAL1 no administra Clip');
select pg_temp.expect_error($q$select public.clip_reserve('13000000-0000-4000-8000-000000000001')$q$,'42501','No puede reservar directamente');
reset role;
set local role service_role;
select pg_temp.expect_error($q$select public.clip_reserve('13000000-0000-4000-8000-000000000001')$q$,'22023','No se cobra una solicitud sin confirmar');
reset role;
update public.orders set status='confirmed' where id='13000000-0000-4000-8000-000000000001';
set local role service_role;
select pg_temp.assert_true((public.clip_reserve('13000000-0000-4000-8000-000000000001')->>'reserved')::boolean,'Primera reserva');
select pg_temp.assert_true(not (public.clip_reserve('13000000-0000-4000-8000-000000000001')->>'reserved')::boolean,'Reintento no genera reserva');
select public.clip_save('13000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000002','https://pago.payclip.com/synthetic');
select pg_temp.expect_error($q$select public.clip_reconcile('13000000-0000-4000-8000-000000000002',1,'MXN','paid','fixture')$q$,'22023','Monto discordante');
reset role;
select pg_temp.assert_true((select received_cents=0 from public.order_balances where order_id='13000000-0000-4000-8000-000000000001'),'Un enlace no registra cobro');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
select pg_temp.expect_error($q$update public.orders set shipping_cents=0 where id='13000000-0000-4000-8000-000000000001'$q$,'23514','No cambia la cotización activa');
select pg_temp.expect_error($q$insert into public.payments(order_id,amount_cents,method,status,idempotency_key)
values ('13000000-0000-4000-8000-000000000001',32550,'other','verified',gen_random_uuid())$q$,'23514','Evita cobro manual paralelo');
reset role;
set local role service_role;
select public.clip_reconcile('13000000-0000-4000-8000-000000000002',32550,'MXN','paid','fixture');
select public.clip_reconcile('13000000-0000-4000-8000-000000000002',32550,'MXN','paid','fixture');
select public.clip_reconcile('13000000-0000-4000-8000-000000000002',32550,'MXN','expired',null);
reset role;
set local role authenticated;
select pg_temp.assert_true((select balance_cents=0 and received_cents=32550 from public.order_balances where order_id='13000000-0000-4000-8000-000000000001'),'El saldo cuenta una vez el pago, sin degradarlo');
reset role;
select count(*) as passed_assertions from pg_temp.test_results;
rollback;
