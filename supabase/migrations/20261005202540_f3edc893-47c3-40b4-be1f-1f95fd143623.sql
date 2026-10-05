create or replace function public.guard_scenario() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.is_locked then raise exception 'Scenario is locked'; end if;
    return old;
  end if;
  if old.is_locked is distinct from new.is_locked then
    if auth.uid() is not null and not public.is_admin() and old.created_by is distinct from auth.uid() then
      raise exception 'Only admins or the scenario owner can lock or unlock';
    end if;
    return new;
  end if;
  if old.is_locked then raise exception 'Scenario is locked'; end if;
  return new;
end $$;