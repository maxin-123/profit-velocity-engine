
create type public.app_role as enum ('admin','analyst','viewer');
create type public.version_type as enum ('Actual','Budget','Forecast','Simulation');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'USD',
  fiscal_year_start int not null default 1,
  number_format text not null default 'en-US',
  industry text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  full_name text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.profiles(company_id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id)
);
create index on public.user_roles(company_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email text not null,
  role public.app_role not null default 'viewer',
  token text not null unique default encode(gen_random_bytes(16),'hex'),
  accepted_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.invites(company_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sku text not null,
  name text not null,
  category text,
  price numeric not null default 0,
  freight_per_unit numeric not null default 0,
  commission_per_unit numeric not null default 0,
  variable_labor numeric not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, sku)
);
create index on public.products(company_id);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  code text not null,
  name text not null,
  unit text not null default 'kg',
  unit_cost numeric not null default 0,
  currency text not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);
create index on public.materials(company_id);

create table public.product_materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  qty_per_unit numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, material_id)
);
create index on public.product_materials(company_id);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  is_constraint boolean not null default false,
  capacity_hours numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.resources(company_id);

create table public.product_resource_times (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  minutes_per_unit numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, resource_id)
);
create index on public.product_resource_times(company_id);

create table public.scenarios (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  version_type public.version_type not null default 'Simulation',
  base_scenario_id uuid references public.scenarios(id) on delete set null,
  status text not null default 'draft',
  is_locked boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.scenarios(company_id);

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  scenario_id uuid not null references public.scenarios(id) on delete cascade,
  category text not null,
  key text not null,
  entity_id uuid,
  value numeric not null default 0,
  unit text not null default '%',
  period int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.drivers(scenario_id);
create index on public.drivers(company_id);

create table public.driver_versions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  scenario_id uuid not null references public.scenarios(id) on delete cascade,
  old_value numeric,
  new_value numeric,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index on public.driver_versions(driver_id);
create index on public.driver_versions(company_id);

create table public.velocity_results (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  scenario_id uuid not null references public.scenarios(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  throughput numeric, contribution_margin numeric, profit_velocity numeric, score numeric,
  computed_at timestamptz not null default now(),
  unique (scenario_id, product_id)
);
create index on public.velocity_results(company_id);

create table public.financial_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  scenario_id uuid not null references public.scenarios(id) on delete cascade,
  statement text not null,
  line_item text not null,
  period int not null,
  amount numeric not null default 0,
  computed_at timestamptz not null default now(),
  unique (scenario_id, statement, line_item, period)
);
create index on public.financial_lines(company_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid,
  entity text not null,
  entity_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs(company_id, created_at desc);
create index on public.audit_logs(entity_id);

-- grants
grant select, insert, update, delete on public.companies, public.profiles, public.user_roles, public.invites,
  public.products, public.materials, public.product_materials, public.resources, public.product_resource_times,
  public.scenarios, public.drivers, public.driver_versions, public.velocity_results, public.financial_lines to authenticated;
grant select on public.audit_logs to authenticated;
grant all on public.companies, public.profiles, public.user_roles, public.invites,
  public.products, public.materials, public.product_materials, public.resources, public.product_resource_times,
  public.scenarios, public.drivers, public.driver_versions, public.velocity_results, public.financial_lines, public.audit_logs to service_role;

-- helper functions
create or replace function public.current_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role = _role and p.is_active)
$$;

create or replace function public.can_write() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'analyst')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(),'admin')
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

create or replace function public.fill_company_id() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.company_id is null then new.company_id := public.current_company_id(); end if;
  return new;
end $$;

create or replace function public.request_ip() returns text
language plpgsql stable set search_path = public as $$
declare h json;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then return null; end;
  if h is null then return null; end if;
  return coalesce(split_part(h->>'x-forwarded-for', ',', 1), h->>'cf-connecting-ip');
end $$;

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare act text; cid uuid; eid uuid; b jsonb; a jsonb;
begin
  if tg_op = 'DELETE' then b := to_jsonb(old); a := null; cid := old.company_id; eid := old.id; act := 'delete';
  elsif tg_op = 'INSERT' then b := null; a := to_jsonb(new); cid := new.company_id; eid := new.id; act := 'create';
  else b := to_jsonb(old); a := to_jsonb(new); cid := new.company_id; eid := new.id; act := 'update';
    if tg_table_name = 'scenarios' and old.is_locked is distinct from new.is_locked then
      act := case when new.is_locked then 'lock' else 'unlock' end;
    elsif tg_table_name = 'user_roles' and (b->>'role') is distinct from (a->>'role') then
      act := 'role_change';
    end if;
  end if;
  if exists (select 1 from public.companies where id = cid) then
    insert into public.audit_logs(company_id,user_id,entity,entity_id,action,before,after,ip)
    values (cid, auth.uid(), tg_table_name, eid, act, b, a, public.request_ip());
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.log_event(_action text, _entity text default 'session') returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_company_id();
begin
  if cid is null then return; end if;
  insert into public.audit_logs(company_id,user_id,entity,entity_id,action,ip)
  values (cid, auth.uid(), _entity, auth.uid(), _action, public.request_ip());
end $$;

-- scenario lock rules
create or replace function public.guard_scenario() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.is_locked then raise exception 'Scenario is locked'; end if;
    return old;
  end if;
  if old.is_locked is distinct from new.is_locked then
    if not public.is_admin() and old.created_by is distinct from auth.uid() then
      raise exception 'Only admins or the scenario owner can lock or unlock';
    end if;
    return new;
  end if;
  if old.is_locked then raise exception 'Scenario is locked'; end if;
  return new;
end $$;

create or replace function public.guard_driver() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid uuid := coalesce(new.scenario_id, old.scenario_id);
begin
  if exists (select 1 from public.scenarios where id = sid and is_locked) then
    raise exception 'Scenario is locked';
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.track_driver_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.value is distinct from new.value then
    insert into public.driver_versions(company_id,driver_id,scenario_id,old_value,new_value,changed_by)
    values (new.company_id,new.id,new.scenario_id,old.value,new.value,auth.uid());
  end if;
  return new;
end $$;

-- last admin protection
create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    if (select count(*) from public.user_roles r join public.profiles p on p.id=r.user_id
        where r.company_id = old.company_id and r.role='admin' and p.is_active) <= 1 then
      raise exception 'A company must keep at least one active Admin';
    end if;
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is distinct from old.company_id then raise exception 'Company cannot be changed'; end if;
  if new.is_active is distinct from old.is_active then
    if not public.is_admin() then raise exception 'Only admins can change user status'; end if;
    if not new.is_active and exists (select 1 from public.user_roles where user_id = old.id and role='admin')
      and (select count(*) from public.user_roles r join public.profiles p on p.id=r.user_id
           where r.company_id=old.company_id and r.role='admin' and p.is_active) <= 1 then
      raise exception 'A company must keep at least one active Admin';
    end if;
  end if;
  return new;
end $$;

-- attach triggers
do $$
declare t text;
begin
  foreach t in array array['products','materials','product_materials','resources','product_resource_times','scenarios','drivers','invites','velocity_results','financial_lines','driver_versions'] loop
    execute format('create trigger fill_company before insert on public.%I for each row execute function public.fill_company_id()', t);
  end loop;
  foreach t in array array['companies','profiles','products','materials','product_materials','resources','product_resource_times','scenarios','drivers'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
  foreach t in array array['companies','profiles','user_roles','invites','products','materials','product_materials','resources','product_resource_times','scenarios','drivers'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;

create trigger guard before update or delete on public.scenarios for each row execute function public.guard_scenario();
create trigger guard before insert or update or delete on public.drivers for each row execute function public.guard_driver();
create trigger version after update on public.drivers for each row execute function public.track_driver_version();
create trigger guard before update or delete on public.user_roles for each row execute function public.guard_last_admin();
create trigger guard before update on public.profiles for each row execute function public.guard_profile();

-- RLS
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.invites enable row level security;
alter table public.audit_logs enable row level security;

create policy "company read" on public.companies for select to authenticated using (id = public.current_company_id());
create policy "admin update company" on public.companies for update to authenticated using (id = public.current_company_id() and public.is_admin()) with check (id = public.current_company_id());

create policy "read company profiles" on public.profiles for select to authenticated using (company_id = public.current_company_id() or id = auth.uid());
create policy "update own or admin" on public.profiles for update to authenticated
  using (company_id = public.current_company_id() and (id = auth.uid() or public.is_admin()))
  with check (company_id = public.current_company_id());

create policy "read roles" on public.user_roles for select to authenticated using (company_id = public.current_company_id() or user_id = auth.uid());
create policy "admin manage roles" on public.user_roles for all to authenticated
  using (company_id = public.current_company_id() and public.is_admin())
  with check (company_id = public.current_company_id() and public.is_admin());

create policy "admin invites" on public.invites for all to authenticated
  using (company_id = public.current_company_id() and public.is_admin())
  with check (company_id = public.current_company_id() and public.is_admin());

create policy "admin audit read" on public.audit_logs for select to authenticated
  using (company_id = public.current_company_id() and public.is_admin());

do $$
declare t text;
begin
  foreach t in array array['products','materials','product_materials','resources','product_resource_times','scenarios','drivers','velocity_results','financial_lines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read" on public.%I for select to authenticated using (company_id = public.current_company_id())', t);
    execute format('create policy "write insert" on public.%I for insert to authenticated with check (company_id = public.current_company_id() and public.can_write())', t);
    execute format('create policy "write update" on public.%I for update to authenticated using (company_id = public.current_company_id() and public.can_write()) with check (company_id = public.current_company_id())', t);
  end loop;
  foreach t in array array['products','materials','product_materials','resources','product_resource_times','scenarios','drivers'] loop
    execute format('create policy "admin delete" on public.%I for delete to authenticated using (company_id = public.current_company_id() and public.is_admin())', t);
  end loop;
  foreach t in array array['velocity_results','financial_lines'] loop
    execute format('create policy "writer delete" on public.%I for delete to authenticated using (company_id = public.current_company_id() and public.can_write())', t);
  end loop;
end $$;
alter table public.driver_versions enable row level security;
create policy "read" on public.driver_versions for select to authenticated using (company_id = public.current_company_id());

-- scenario drivers seeding helper
create or replace function public.seed_scenario_drivers(_company uuid, _scenario uuid, _volume numeric, _price_pct numeric, _mix_shift boolean, _overhead numeric)
returns void language plpgsql security definer set search_path = public as $$
declare season numeric[] := array[0.92,0.95,1.02,1.0,1.05,1.08,0.96,0.94,1.04,1.06,1.03,0.95];
  m int; r record;
begin
  for r in select id, sku from public.products where company_id=_company loop
    insert into public.drivers(company_id,scenario_id,category,key,entity_id,value,unit) values
      (_company,_scenario,'price',r.sku,r.id,_price_pct,'%'),
      (_company,_scenario,'mix',r.sku,r.id,
        case r.sku
          when 'TX-900' then case when _mix_shift then 18 else 12 end
          when 'HV-220' then case when _mix_shift then 12 else 8 end
          when 'PL-55' then 18 when 'SR-07' then case when _mix_shift then 13 else 15 end
          when 'CG-31' then case when _mix_shift then 3 else 10 end
          when 'AX-14' then 9 when 'MD-3' then 10
          when 'FL-80' then case when _mix_shift then 11 else 8 end
          when 'BR-12' then case when _mix_shift then 6 else 10 end else 0 end,'%');
  end loop;
  for r in select id, code, currency from public.materials where company_id=_company loop
    insert into public.drivers(company_id,scenario_id,category,key,entity_id,value,unit) values
      (_company,_scenario,'material_cost',r.code,r.id,0,'%'),
      (_company,_scenario,'inflation',r.code,r.id,3,'%/yr');
  end loop;
  insert into public.drivers(company_id,scenario_id,category,key,value,unit) values
    (_company,_scenario,'fx','USD',1,'rate'),(_company,_scenario,'fx','EUR',1.08,'rate'),(_company,_scenario,'fx','CNY',0.14,'rate');
  for m in 1..12 loop
    insert into public.drivers(company_id,scenario_id,category,key,value,unit,period) values
      (_company,_scenario,'volume','total_volume',round(_volume*season[m]),'units',m),
      (_company,_scenario,'overhead','operating_expense',_overhead,'currency',m);
  end loop;
end $$;

create or replace function public.seed_company_data(_company uuid, _user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cnc uuid; assy uuid; s_actual uuid; s_budget uuid; s_fc uuid; s_sim uuid;
begin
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
  select _company, p.id, r.rid, case when r.rid = cnc then q.cnc else q.assy end from (values
    ('TX-900',8,10),('HV-220',22,25),('PL-55',6,5),('SR-07',5,3),('CG-31',18,8),
    ('AX-14',14,20),('MD-3',12,12),('FL-80',16,18),('BR-12',9,4)) q(sku,cnc,assy)
  join public.products p on p.sku=q.sku and p.company_id=_company
  cross join (select cnc as rid union all select assy) r;

  insert into public.scenarios(company_id,name,version_type,status,is_locked,created_by,description)
    values (_company,'FY26 Actual','Actual','approved',false,_user,'Actuals baseline') returning id into s_actual;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'FY26 Budget','Budget',s_actual,'approved',_user,'Board-approved budget') returning id into s_budget;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'Q3 Rolling Forecast','Forecast',s_actual,'draft',_user,'Latest rolling forecast') returning id into s_fc;
  insert into public.scenarios(company_id,name,version_type,base_scenario_id,status,created_by,description)
    values (_company,'Mix Shift to High PV','Simulation',s_actual,'draft',_user,'Prioritise products with highest throughput per CNC hour') returning id into s_sim;

  perform public.seed_scenario_drivers(_company,s_actual,2000,0,false,280000);
  perform public.seed_scenario_drivers(_company,s_budget,2300,3,false,290000);
  perform public.seed_scenario_drivers(_company,s_fc,2150,2,false,285000);
  perform public.seed_scenario_drivers(_company,s_sim,2150,2,true,285000);
  update public.scenarios set is_locked = true where id = s_actual;
end $$;

-- first-login bootstrap: create company or accept invite
create or replace function public.bootstrap_user(_company_name text default null, _full_name text default null, _invite_token text default null, _with_demo boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; inv record; em text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select company_id into cid from public.profiles where id = uid;
  if cid is not null then return cid; end if;
  select email into em from auth.users where id = uid;
  if _invite_token is not null and length(_invite_token) > 0 then
    select * into inv from public.invites where token = _invite_token and accepted_at is null;
    if inv is null then raise exception 'Invite not found or already used'; end if;
    if lower(inv.email) <> lower(em) then raise exception 'Invite was issued to a different email'; end if;
    insert into public.profiles(id,company_id,full_name,email) values (uid, inv.company_id, _full_name, em);
    insert into public.user_roles(user_id,company_id,role) values (uid, inv.company_id, inv.role);
    update public.invites set accepted_at = now() where id = inv.id;
    return inv.company_id;
  end if;
  insert into public.companies(name) values (coalesce(nullif(_company_name,''),'My Company')) returning id into cid;
  insert into public.profiles(id,company_id,full_name,email) values (uid, cid, _full_name, em);
  insert into public.user_roles(user_id,company_id,role) values (uid, cid, 'admin');
  if _with_demo then perform public.seed_company_data(cid, uid); end if;
  return cid;
end $$;

revoke execute on function public.seed_company_data(uuid,uuid) from public, anon, authenticated;
revoke execute on function public.seed_scenario_drivers(uuid,uuid,numeric,numeric,boolean,numeric) from public, anon, authenticated;
grant execute on function public.bootstrap_user(text,text,text,boolean) to authenticated;
grant execute on function public.log_event(text,text) to authenticated;
grant execute on function public.current_company_id() to authenticated;
grant execute on function public.has_role(uuid,public.app_role) to authenticated;
