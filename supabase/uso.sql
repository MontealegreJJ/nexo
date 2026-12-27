-- Suma a un contador de nexo_envios de una sola vez (dos audios al tiempo no se pisan). La usan "aria", "reloj" y "voz"
-- para llevar lo gastado: gasto-USUARIO-MES (millonésimas de dólar en Claude) y vozc-USUARIO-DÍA (créditos de voz).
create or replace function public.nexo_sumar(p_clave text, p_n int)
returns int language sql security definer set search_path = public as $$
  insert into nexo_envios (clave, total) values (p_clave, p_n)
  on conflict (clave) do update set total = coalesce(nexo_envios.total, 0) + excluded.total
  returning total;
$$;
revoke execute on function public.nexo_sumar(text, int) from public, anon, authenticated;
grant execute on function public.nexo_sumar(text, int) to service_role;
