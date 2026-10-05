create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare act text; cid uuid; eid uuid; b jsonb; a jsonb;
begin
  if tg_op = 'DELETE' then b := to_jsonb(old); a := null; act := 'delete';
  elsif tg_op = 'INSERT' then b := null; a := to_jsonb(new); act := 'create';
  else b := to_jsonb(old); a := to_jsonb(new); act := 'update';
    if tg_table_name = 'scenarios' and (b->>'is_locked') is distinct from (a->>'is_locked') then
      act := case when (a->>'is_locked')::boolean then 'lock' else 'unlock' end;
    elsif tg_table_name = 'user_roles' and (b->>'role') is distinct from (a->>'role') then
      act := 'role_change';
    end if;
  end if;
  eid := coalesce(a->>'id', b->>'id')::uuid;
  if tg_table_name = 'companies' then cid := eid;
  else cid := coalesce(a->>'company_id', b->>'company_id')::uuid; end if;
  if exists (select 1 from public.companies where id = cid) then
    insert into public.audit_logs(company_id,user_id,entity,entity_id,action,before,after,ip)
    values (cid, auth.uid(), tg_table_name, eid, act, b, a, public.request_ip());
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function public.audit_row() from public, anon, authenticated;