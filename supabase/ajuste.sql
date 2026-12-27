-- Cambia un ajuste de la app desde el servidor (lo usa "reloj": sugerencias y lo que Juan pide olvidar).
-- Le pone la hora a _mk.ajustes para que gane cuando el celular junte los datos.
create or replace function public.nexo_ajuste(p_user uuid, p_clave text, p_valor jsonb)
returns void language sql security definer set search_path = public as $$
  update nexo_datos set datos = jsonb_set(jsonb_set(datos, '{ajustes}', coalesce(datos->'ajustes', '{}'::jsonb) || jsonb_build_object(p_clave, p_valor)),
      '{_mk}', coalesce(datos->'_mk', '{}'::jsonb) || jsonb_build_object('ajustes', (extract(epoch from now()) * 1000)::bigint)),
    actualizado = now()
   where user_id = p_user;
$$;
revoke execute on function public.nexo_ajuste(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.nexo_ajuste(uuid, text, jsonb) to service_role;
