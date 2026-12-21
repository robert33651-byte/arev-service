-- 31q: кнопка «Выйти на всех устройствах» (только админ).
-- Удаляет все сессии входа, кроме той, из которой нажата кнопка, и закрывает кассу по PIN у всех.
-- Уже выданный токен доступа живёт до своего срока (обычно до часа); обновить его без сессии нельзя.
create or replace function public.admin_logout_all() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare me uuid; n int; k int;
begin
  if not public.is_admin() then return jsonb_build_object('error','FORBIDDEN'); end if;
  begin me := nullif(auth.jwt()->>'session_id','')::uuid; exception when others then me := null; end;
  delete from auth.sessions where me is null or id <> me;
  get diagnostics n = row_count;
  update public.staff set cash_unlock_until = null where cash_unlock_until is not null;
  get diagnostics k = row_count;
  return jsonb_build_object('ok', true, 'sessions', n, 'cash_locked', k, 'kept_own', me is not null);
end $$;
revoke all on function public.admin_logout_all() from public, anon;
grant execute on function public.admin_logout_all() to authenticated;
