
revoke execute on function public.current_company_id() from public, anon;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.can_write() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.bootstrap_user(text,text,text,boolean) from public, anon;
revoke execute on function public.log_event(text,text) from public, anon;
revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.guard_driver() from public, anon, authenticated;
revoke execute on function public.track_driver_version() from public, anon, authenticated;
revoke execute on function public.guard_last_admin() from public, anon, authenticated;
revoke execute on function public.guard_profile() from public, anon, authenticated;
grant execute on function public.can_write() to authenticated;
grant execute on function public.is_admin() to authenticated;
