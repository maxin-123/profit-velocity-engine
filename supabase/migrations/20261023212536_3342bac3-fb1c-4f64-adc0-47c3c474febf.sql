-- ===== Schema additions =====
alter table public.products add column if not exists family_id uuid, add column if not exists max_potential_units numeric not null default 0;
alter table public.customers add column if not exists customer_code text, add column if not exists sector text;

create table public.project_settings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  review_frequency text not null default 'Monthly' check (review_frequency in ('Monthly','Quarterly','Annual')),
  horizon_months int not null default 12 check (horizon_months between 1 and 120),
  historic_start date not null,
  forecast_start date not null,
  production_type text not null default 'Discrete' check (production_type in ('Discrete','Process')),
  production_type_set boolean not null default false,
  cycle_formula text not null default 'run_time' check (cycle_formula in ('run_time','units')),
  setup_completed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.periods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  idx int not null, start_date date not null, end_date date not null,
  kind text not null check (kind in ('historic','forecast')), year int not null, month int not null,
  created_at timestamptz not null default now(),
  unique (company_id, start_date)
);
create table public.product_families (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (company_id, name)
);
alter table public.products add constraint products_family_fk foreign key (family_id) references public.product_families(id) on delete set null;
create table public.product_prices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  period_id uuid not null references public.periods(id) on delete cascade,
  scenario_id uuid references public.scenarios(id) on delete cascade,
  selling_price numeric not null check (selling_price >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique nulls not distinct (product_id, period_id, scenario_id)
);
create table public.material_costs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  period_id uuid not null references public.periods(id) on delete cascade,
  scenario_id uuid references public.scenarios(id) on delete cascade,
  unit_cost numeric not null check (unit_cost >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique nulls not distinct (material_id, period_id, scenario_id)
);
create table public.machine_groups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (company_id, name)
);
create table public.machines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  group_id uuid not null references public.machine_groups(id) on delete restrict,
  machine_type text, machine_no text not null, name text not null,
  production_rate numeric not null default 0 check (production_rate >= 0),
  available_hours numeric not null default 0 check (available_hours >= 0),
  target_setup_min numeric not null default 0 check (target_setup_min >= 0),
  upper_setup_min numeric not null default 0 check (upper_setup_min >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (company_id, machine_no)
);
create table public.routings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  machine_id uuid not null references public.machines(id) on delete cascade,
  sequence int not null check (sequence > 0),
  setup_min numeric not null default 0 check (setup_min >= 0),
  cycle_min numeric not null default 0 check (cycle_min >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (product_id, machine_id)
);
create table public.production_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  machine_id uuid not null references public.machines(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  run_date date not null,
  minutes_run numeric check (minutes_run >= 0),
  units numeric check (units >= 0),
  setup_min numeric check (setup_min >= 0),
  actual_cycle_min numeric check (actual_cycle_min >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.prior_financials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  period_id uuid not null references public.periods(id) on delete cascade,
  line text not null, amount numeric not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (period_id, line)
);

do $$ declare t text; begin
  foreach t in array array['project_settings','periods','product_families','product_prices','material_costs','machine_groups','machines','routings','production_runs','prior_financials'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read" on public.%I for select to authenticated using (company_id = public.current_company_id())', t);
    execute format('create policy "write insert" on public.%I for insert to authenticated with check (company_id = public.current_company_id() and public.can_write())', t);
    execute format('create policy "write update" on public.%I for update to authenticated using (company_id = public.current_company_id() and public.can_write()) with check (company_id = public.current_company_id())', t);
    execute format('create policy "writer delete" on public.%I for delete to authenticated using (company_id = public.current_company_id() and public.can_write())', t);
    execute format('create trigger fill_company before insert on public.%I for each row execute function public.fill_company_id()', t);
  end loop;
  foreach t in array array['project_settings','product_families','product_prices','material_costs','machine_groups','machines','routings','production_runs','prior_financials'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

create view public.product_material_cost with (security_invoker = true) as
  select b.company_id, b.product_id, c.period_id, c.scenario_id, sum(b.qty_per_unit * c.unit_cost) as material_cost
  from public.product_materials b join public.material_costs c on c.material_id = b.material_id
  group by b.company_id, b.product_id, c.period_id, c.scenario_id;
grant select on public.product_material_cost to authenticated, service_role;

-- ===== Time-locking =====
create or replace function public.guard_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; sid uuid := coalesce(new.scenario_id, old.scenario_id);
begin
  select kind into k from public.periods where id = coalesce(new.period_id, old.period_id);
  if k = 'historic' then
    if tg_op <> 'INSERT' then raise exception 'Historic periods are locked and cannot be changed'; end if;
    if new.scenario_id is not null then raise exception 'Historic values belong to actuals, not to a scenario'; end if;
  elsif sid is null then
    raise exception 'Forecast values must belong to a scenario';
  end if;
  if sid is not null and exists (select 1 from public.scenarios where id = sid and is_locked) then
    raise exception 'Scenario is locked';
  end if;
  return coalesce(new, old);
end $$;
create trigger guard_history before insert or update or delete on public.product_prices for each row execute function public.guard_history();
create trigger guard_history before insert or update or delete on public.material_costs for each row execute function public.guard_history();

create or replace function public.guard_invoice_price() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.unit_price is distinct from old.unit_price then raise exception 'Unit price is locked at invoice entry'; end if;
  return new;
end $$;
create trigger lock_price before update on public.invoice_lines for each row execute function public.guard_invoice_price();

-- ===== Period generation =====
create or replace function public.generate_periods(_company uuid) returns int
language plpgsql security definer set search_path = public as $$
declare s record; d date; total int; i int;
begin
  if auth.uid() is not null and (_company is distinct from public.current_company_id() or not public.can_write()) then
    raise exception 'Not allowed';
  end if;
  select * into s from public.project_settings where company_id = _company;
  if not found then raise exception 'Project settings missing'; end if;
  if s.forecast_start < (s.historic_start + interval '12 months')::date then
    raise exception 'History must start at least 12 months before the forecast';
  end if;
  total := ((extract(year from s.forecast_start) - extract(year from s.historic_start)) * 12
          + (extract(month from s.forecast_start) - extract(month from s.historic_start)))::int + s.horizon_months;
  for i in 0..total - 1 loop
    d := (s.historic_start + make_interval(months => i))::date;
    insert into public.periods(company_id, idx, start_date, end_date, kind, year, month)
    values (_company, i + 1, d, (d + interval '1 month' - interval '1 day')::date,
            case when d < s.forecast_start then 'historic' else 'forecast' end,
            extract(year from d)::int, extract(month from d)::int)
    on conflict (company_id, start_date) do update
      set idx = excluded.idx,
          kind = case when public.periods.kind = 'historic' then 'historic' else excluded.kind end;
  end loop;
  delete from public.periods p where p.company_id = _company
    and (p.start_date >= (s.historic_start + make_interval(months => total))::date or p.start_date < s.historic_start)
    and p.kind = 'forecast'
    and not exists (select 1 from public.product_prices x where x.period_id = p.id)
    and not exists (select 1 from public.material_costs x where x.period_id = p.id);
  return total;
end $$;
revoke execute on function public.generate_periods(uuid) from public, anon;
grant execute on function public.generate_periods(uuid) to authenticated, service_role;

-- ===== Finance drivers seed =====
create or replace function public.seed_finance_drivers(_company uuid, _scenario uuid, _growth numeric)
returns void language plpgsql security definer set search_path = public as $$
declare dist numeric[] := array[7,8,8,9,9,9,8,8,7,8,9,10]; m int; r record;
begin
  for r in select id, sku from public.products where company_id = _company loop
    insert into public.drivers(company_id,scenario_id,category,key,entity_id,value,unit,period) values
      (_company,_scenario,'vol_method',r.sku,r.id,4,'method',1),
      (_company,_scenario,'vol_annual',r.sku,r.id,_growth,'%',1);
  end loop;
  for m in 1..12 loop
    insert into public.drivers(company_id,scenario_id,category,key,value,unit,period) values (_company,_scenario,'distribution','month',dist[m],'%',m);
  end loop;
  insert into public.drivers(company_id,scenario_id,category,key,value,unit) values
    (_company,_scenario,'opex_pct','conversion_cost',18,'%'),
    (_company,_scenario,'opex_pct','sales_marketing',7,'%'),
    (_company,_scenario,'opex_pct','general_admin',6,'%'),
    (_company,_scenario,'ic','ar_m0',40,'%'),
    (_company,_scenario,'ic','ar_m1',45,'%'),
    (_company,_scenario,'ic','ar_m2',15,'%'),
    (_company,_scenario,'ic','inventory',1.0,'x'),
    (_company,_scenario,'ic','prepaid',0.5,'x'),
    (_company,_scenario,'ic','ap',0.8,'x'),
    (_company,_scenario,'ic','other_payables',0.3,'x'),
    (_company,_scenario,'ic','depreciation_pct',1,'%');
end $$;
revoke execute on function public.seed_finance_drivers(uuid,uuid,numeric) from public, anon, authenticated;
grant execute on function public.seed_finance_drivers(uuid,uuid,numeric) to service_role;

-- ===== Company seed =====
create or replace function public.seed_company_data(_company uuid, _user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cnc uuid; assy uuid; s_actual uuid; s_budget uuid; s_fc uuid; s_sim uuid;
  fs date := date_trunc('month', now())::date; hs date; g_cnc uuid; g_asm uuid; g_fin uuid;
begin
  hs := (fs - interval '12 months')::date;
  insert into public.project_settings(company_id, review_frequency, horizon_months, historic_start, forecast_start, production_type, production_type_set, cycle_formula, setup_completed)
    values (_company,'Monthly',12,hs,fs,'Discrete',true,'run_time',true)
    on conflict (company_id) do update set review_frequency='Monthly', horizon_months=12, historic_start=excluded.historic_start,
      forecast_start=excluded.forecast_start, production_type='Discrete', production_type_set=true, setup_completed=true;
  perform public.generate_periods(_company);

  insert into public.product_families(company_id,name)
    select _company, f from unnest(array['Aerospace','HVAC','Process','Motion','Guarding','Mobility','Aftermarket']) f
    on conflict (company_id,name) do nothing;
  insert into public.products(company_id,sku,name,category,price,freight_per_unit,commission_per_unit,variable_labor) values
   (_company,'TX-900','Titanium Bracket','Aerospace',420,6,12,25),
   (_company,'HV-220','Heat Exchanger','HVAC',980,18,30,60),
   (_company,'PL-55','Polymer Valve','Process',145,3,4,9),
   (_company,'SR-07','Sealed Bearing','Motion',88,2,2,6),
   (_company,'CG-31','Cast Guard','Guarding',210,5,6,18),
   (_company,'AX-14','Axle Assembly','Mobility',560,10,16,40),
   (_company,'MD-3','Motor Drive Housing','Motion',340,7,10,22),
   (_company,'FL-80','Flow Manifold','Process',720,12,20,45),
   (_company,'BR-12','Bracket Kit','Aftermarket',120,3,3,8);
  update public.products p set family_id = f.id from public.product_families f
    where p.company_id = _company and f.company_id = _company and f.name = p.category;
  insert into public.materials(company_id,code,name,unit,unit_cost,currency) values
   (_company,'M-TI','Titanium bar','kg',38,'USD'),
   (_company,'M-AL','Aluminium 6061','kg',4.2,'USD'),
   (_company,'M-SS','Stainless 304','kg',5.5,'EUR'),
   (_company,'M-PR','Polymer resin','kg',3.1,'EUR'),
   (_company,'M-CU','Copper tube','m',9,'USD'),
   (_company,'M-BR','Bearing set','set',18,'CNY'),
   (_company,'M-FS','Fastener pack','pack',6,'CNY');
  insert into public.product_materials(company_id,product_id,material_id,qty_per_unit)
  select _company, p.id, m.id, q.qty from (values
    ('TX-900','M-TI',2.5),('TX-900','M-FS',2),
    ('HV-220','M-CU',22),('HV-220','M-SS',18),('HV-220','M-FS',4),
    ('PL-55','M-PR',4),('PL-55','M-SS',3),
    ('SR-07','M-BR',1),('SR-07','M-SS',1.5),
    ('CG-31','M-AL',12),('CG-31','M-FS',3),
    ('AX-14','M-SS',25),('AX-14','M-BR',2),('AX-14','M-FS',4),
    ('MD-3','M-AL',14),('MD-3','M-FS',3),
    ('FL-80','M-SS',30),('FL-80','M-CU',6),
    ('BR-12','M-AL',4),('BR-12','M-FS',2)) q(sku,code,qty)
  join public.products p on p.sku=q.sku and p.company_id=_company
  join public.materials m on m.code=q.code and m.company_id=_company;
  insert into public.resources(company_id,name,is_constraint,capacity_hours) values (_company,'CNC Line 2',true,400) returning id into cnc;
  insert into public.resources(company_id,name,is_constraint,capacity_hours) values (_company,'Final Assembly',false,620) returning id into assy;
  insert into public.product_resource_times(company_id,product_id,resource_id,minutes_per_unit)
  select _company, p.id, r.rid, case when r.rid = cnc then q.cm else q.am end from (values
    ('TX-900',8,10),('HV-220',22,25),('PL-55',6,5),('SR-07',5,3),('CG-31',18,8),
    ('AX-14',14,20),('MD-3',12,12),('FL-80',16,18),('BR-12',9,4)) q(sku,cm,am)
  join public.products p on p.sku=q.sku and p.company_id=_company
  cross join (select cnc as rid union all select assy) r;

  insert into public.scenarios(company_id,name,version_type,status,is_locked,created_by,description)
    values (_company,'FY26 Actual','Actual','approved',false,_user,'Actuals baseline') returning id into s_actual;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'FY27 Budget','Budget',s_actual,'approved',_user,'Board-approved budget') returning id into s_budget;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'Rolling Forecast','Forecast',s_actual,'draft',_user,'Latest rolling forecast') returning id into s_fc;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'Mix Shift to High PV','Simulation',s_actual,'draft',_user,'Prioritise products with highest throughput per constraint minute') returning id into s_sim;
  perform public.seed_scenario_drivers(_company,s_actual,2000,0,false,280000);
  perform public.seed_scenario_drivers(_company,s_budget,2300,3,false,290000);
  perform public.seed_scenario_drivers(_company,s_fc,2150,2,false,285000);
  perform public.seed_scenario_drivers(_company,s_sim,2150,2,true,285000);
  perform public.seed_finance_drivers(_company,s_actual,0);
  perform public.seed_finance_drivers(_company,s_budget,8);
  perform public.seed_finance_drivers(_company,s_fc,5);
  perform public.seed_finance_drivers(_company,s_sim,6);

  -- dated prices and material costs (company currency)
  insert into public.product_prices(company_id,product_id,period_id,scenario_id,selling_price)
    select _company, p.id, pe.id, null, round(p.price * (0.96 + 0.04 * (pe.idx - 1) / 11.0), 2)
    from public.products p join public.periods pe on pe.company_id=_company and pe.kind='historic' where p.company_id=_company;
  insert into public.product_prices(company_id,product_id,period_id,scenario_id,selling_price)
    select _company, p.id, pe.id, sc.id, round(p.price * (1 + sc.pct / 100.0), 2)
    from public.products p cross join (values (s_actual,0),(s_budget,3),(s_fc,2),(s_sim,2)) sc(id,pct)
    join public.periods pe on pe.company_id=_company and pe.kind='forecast' where p.company_id=_company;
  insert into public.material_costs(company_id,material_id,period_id,scenario_id,unit_cost)
    select _company, m.id, pe.id, null,
      round(m.unit_cost * (case m.currency when 'EUR' then 1.08 when 'CNY' then 0.14 else 1 end) * (0.97 + 0.03 * (pe.idx - 1) / 11.0), 4)
    from public.materials m join public.periods pe on pe.company_id=_company and pe.kind='historic' where m.company_id=_company;
  insert into public.material_costs(company_id,material_id,period_id,scenario_id,unit_cost)
    select _company, m.id, pe.id, sc.id,
      round(m.unit_cost * (case m.currency when 'EUR' then 1.08 when 'CNY' then 0.14 else 1 end) * (1 + 0.03 * (pe.idx - 12) / 12.0), 4)
    from public.materials m cross join (values (s_actual),(s_budget),(s_fc),(s_sim)) sc(id)
    join public.periods pe on pe.company_id=_company and pe.kind='forecast' where m.company_id=_company;

  -- production
  insert into public.machine_groups(company_id,name) values (_company,'CNC') returning id into g_cnc;
  insert into public.machine_groups(company_id,name) values (_company,'Assembly') returning id into g_asm;
  insert into public.machine_groups(company_id,name) values (_company,'Finishing') returning id into g_fin;
  insert into public.machines(company_id,group_id,machine_type,machine_no,name,production_rate,available_hours,target_setup_min,upper_setup_min) values
    (_company,g_cnc,'5-axis CNC','CNC-01','CNC Line 1',6,320,30,45),
    (_company,g_cnc,'5-axis CNC','CNC-02','CNC Line 2',6,320,30,45),
    (_company,g_asm,'Assembly cell','ASM-01','Final Assembly 1',4,480,20,30),
    (_company,g_asm,'Assembly cell','ASM-02','Final Assembly 2',4,480,20,30),
    (_company,g_fin,'Paint & coat','FIN-01','Finishing Booth',10,400,15,25);
  insert into public.routings(company_id,product_id,machine_id,sequence,setup_min,cycle_min)
  select _company, p.id, m.id, x.seq, x.setup, x.cyc from (values
    ('TX-900','CNC-01',8,'ASM-01',10,3),('HV-220','CNC-02',22,'ASM-02',25,6),('PL-55','CNC-01',6,'ASM-01',5,2),
    ('SR-07','CNC-02',5,'ASM-02',3,1),('CG-31','CNC-01',18,'ASM-01',8,4),('AX-14','CNC-02',14,'ASM-02',20,5),
    ('MD-3','CNC-01',12,'ASM-01',12,3),('FL-80','CNC-02',16,'ASM-02',18,4),('BR-12','CNC-01',9,'ASM-01',4,2)) r(sku,cno,cc,ano,ac,fc)
  cross join lateral (values (r.cno,1,30,r.cc),(r.ano,2,20,r.ac),('FIN-01',3,15,r.fc)) x(mno,seq,setup,cyc)
  join public.products p on p.sku=r.sku and p.company_id=_company
  join public.machines m on m.machine_no=x.mno and m.company_id=_company;
  insert into public.production_runs(company_id,machine_id,product_id,run_date,minutes_run,units,setup_min)
  select _company, r.machine_id, r.product_id, (pe.start_date + k * 7)::date,
    round(r.cycle_min * u.units * (1 + (abs(hashtext(r.id::text || pe.idx::text || k::text)) % 15) / 100.0)), u.units,
    round(r.setup_min * (0.8 + (abs(hashtext(r.id::text || k::text || pe.idx::text || 's')) % 90) / 100.0))
  from public.routings r
  join public.periods pe on pe.company_id=_company and pe.kind='historic' and pe.idx > 9
  cross join generate_series(0,3) k
  cross join lateral (select 20 + abs(hashtext(r.product_id::text || pe.idx::text || k::text)) % 40 as units) u
  where r.company_id=_company;

  -- customers and invoices (history only)
  insert into public.customers(company_id,customer_code,name,sector,city,country) values
    (_company,'C-001','Gulf Aerostructures','Aerospace','Riyadh','Saudi Arabia'),
    (_company,'C-002','Emirates HVAC Systems','Construction','Dubai','UAE'),
    (_company,'C-003','Red Sea Process Co','Oil & Gas','Jeddah','Saudi Arabia'),
    (_company,'C-004','Qatar Motion Tech','Industrial','Doha','Qatar'),
    (_company,'C-005','Nordic Flow AB','Utilities','Stockholm','Sweden'),
    (_company,'C-006','Rhein Maschinenbau','Industrial','Cologne','Germany'),
    (_company,'C-007','Lone Star Mobility','Automotive','Houston','USA'),
    (_company,'C-008','Nile Aftermarket','Distribution','Cairo','Egypt');
  insert into public.invoice_lines(company_id,invoice_no,invoice_date,customer_id,product_id,city,country,quantity,unit_price)
  select _company, 'INV-' || to_char(pe.start_date,'YYMM') || '-' || substr(c.customer_code,3),
    (pe.start_date + (abs(hashtext(c.id::text || pe.idx::text)) % 27))::timestamptz,
    c.id, p.id, c.city, c.country,
    10 + abs(hashtext(c.id::text || p.id::text || pe.idx::text)) % 40,
    round(pp.selling_price * (0.95 + (abs(hashtext(p.id::text || c.id::text)) % 11) / 100.0), 2)
  from public.customers c cross join public.products p
  join public.periods pe on pe.company_id=_company and pe.kind='historic'
  join public.product_prices pp on pp.product_id=p.id and pp.period_id=pe.id and pp.scenario_id is null
  where c.company_id=_company and p.company_id=_company
    and (abs(hashtext(c.customer_code || p.sku)) % 3 = 0 or abs(hashtext(p.sku || c.customer_code)) % 4 = 0);
  update public.products p set max_potential_units = round(coalesce((select sum(quantity) from public.invoice_lines i where i.product_id = p.id), 120) / 12.0 * 1.4)
    where p.company_id = _company;

  -- last year's financials (monthly)
  insert into public.prior_financials(company_id, period_id, line, amount)
  select _company, pe.id, l.line, round(l.amt, 2) from public.periods pe
  cross join lateral (
    select coalesce(sum(il.quantity * il.unit_price),0) rev, coalesce(sum(il.quantity * pmc.material_cost),0) dc
    from public.invoice_lines il
    left join public.product_material_cost pmc on pmc.product_id=il.product_id and pmc.period_id=pe.id and pmc.scenario_id is null
    where il.company_id=_company and il.invoice_date >= pe.start_date and il.invoice_date < (pe.start_date + interval '1 month')) a
  cross join lateral (values ('revenue',a.rev),('direct_cost',a.dc),('conversion_cost',a.rev*0.18),('sales_marketing',a.rev*0.07),
    ('general_admin',a.rev*0.06),('ppe',a.rev*7),('other_assets',a.rev*1.2)) l(line,amt)
  where pe.company_id=_company and pe.kind='historic';

  update public.scenarios set is_locked = true where id = s_actual;
end $$;
revoke execute on function public.seed_company_data(uuid,uuid) from public, anon, authenticated;
grant execute on function public.seed_company_data(uuid,uuid) to service_role;

-- ===== Start fresh: wipe and reseed every company =====
alter table public.scenarios disable trigger guard;
alter table public.drivers disable trigger guard;
alter table public.drivers disable trigger version;
alter table public.products disable trigger audit;
alter table public.materials disable trigger audit;
alter table public.product_materials disable trigger audit;
alter table public.resources disable trigger audit;
alter table public.product_resource_times disable trigger audit;
alter table public.scenarios disable trigger audit;
alter table public.drivers disable trigger audit;

delete from public.invoice_lines;
delete from public.customers;
delete from public.financial_lines;
delete from public.velocity_results;
delete from public.driver_versions;
delete from public.drivers;
update public.scenarios set base_scenario_id = null;
delete from public.scenarios;
delete from public.product_resource_times;
delete from public.resources;
delete from public.product_materials;
delete from public.materials;
delete from public.products;

do $$ declare c record; begin
  for c in select co.id, (select ur.user_id from public.user_roles ur where ur.company_id = co.id and ur.role = 'admin' order by ur.created_at limit 1) as uid
           from public.companies co loop
    perform public.seed_company_data(c.id, c.uid);
  end loop;
end $$;

alter table public.scenarios enable trigger guard;
alter table public.drivers enable trigger guard;
alter table public.drivers enable trigger version;
alter table public.products enable trigger audit;
alter table public.materials enable trigger audit;
alter table public.product_materials enable trigger audit;
alter table public.resources enable trigger audit;
alter table public.product_resource_times enable trigger audit;
alter table public.scenarios enable trigger audit;
alter table public.drivers enable trigger audit;