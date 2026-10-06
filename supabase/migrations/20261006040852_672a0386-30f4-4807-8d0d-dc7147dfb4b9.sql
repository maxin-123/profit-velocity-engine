create or replace function public.seed_company_data(_company uuid, _user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_cnc uuid; v_assy uuid; s_actual uuid; s_budget uuid; s_fc uuid; s_sim uuid;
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
  insert into public.resources(company_id,name,is_constraint,capacity_hours) values (_company,'CNC Line 2',true,400) returning id into v_cnc;
  insert into public.resources(company_id,name,is_constraint,capacity_hours) values (_company,'Final Assembly',false,620) returning id into v_assy;
  insert into public.product_resource_times(company_id,product_id,resource_id,minutes_per_unit)
  select _company, p.id, r.rid, case when r.rid = v_cnc then q.cm else q.am end from (values
    ('TX-900',8,10),('HV-220',22,25),('PL-55',6,5),('SR-07',5,3),('CG-31',18,8),
    ('AX-14',14,20),('MD-3',12,12),('FL-80',16,18),('BR-12',9,4)) q(sku,cm,am)
  join public.products p on p.sku=q.sku and p.company_id=_company
  cross join (select v_cnc as rid union all select v_assy) r;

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
revoke execute on function public.seed_company_data(uuid,uuid) from public, anon, authenticated;
grant execute on function public.seed_company_data(uuid,uuid) to service_role;