-- Una sola charla en todos los aparatos (diseño en docs/superpowers/specs/2026-12-27-una-sola-charla-design.md)
-- nexo_reloj_chat pasa a ser la charla del día de todos: la app también agrega lo suyo.
alter table public.nexo_reloj_chat add column if not exists vistos jsonb not null default '[]'::jsonb; -- lo que la IA del servidor ya leyó
alter table public.nexo_reloj_chat add column if not exists corte bigint not null default 0;           -- "conversación nueva": lo de antes no se muestra

-- Junta dos listas sin repetir id, en orden de hora, y deja las últimas 150
create or replace function public.nexo_charla_unir(a jsonb, b jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(e order by t, o), '[]'::jsonb) from (
    select e, o, coalesce((e->>'t')::bigint, 0) as t from (
      select distinct on (coalesce(e->>'id', 's' || o)) e, o
        from jsonb_array_elements(coalesce(a, '[]'::jsonb) || coalesce(b, '[]'::jsonb)) with ordinality x(e, o)
       order by coalesce(e->>'id', 's' || o), o) u
    order by 3 desc, o desc limit 150) z;
$$;
revoke execute on function public.nexo_charla_unir(jsonb, jsonb) from public, anon, authenticated;

-- La función "reloj": agrega lo que se dijo y, si contestó la IA, guarda su conversación
-- (salvo que mientras tanto hayan empezado una conversación nueva)
create or replace function public.nexo_charla_guardar(p_user uuid, p_dia date, p_items jsonb, p_mensajes jsonb default null, p_vistos jsonb default null, p_corte bigint default 0)
returns void language sql security definer set search_path = public as $$
  insert into nexo_reloj_chat as c (user_id, dia, vista, mensajes, vistos, corte)
  values (p_user, p_dia, nexo_charla_unir('[]', p_items), coalesce(p_mensajes, '[]'), coalesce(p_vistos, '[]'), p_corte)
  on conflict (user_id, dia) do update set
    vista = nexo_charla_unir(c.vista, p_items),
    mensajes = case when p_mensajes is null or c.corte <> p_corte then c.mensajes else p_mensajes end,
    vistos = case when p_mensajes is null or c.corte <> p_corte then c.vistos else coalesce(p_vistos, '[]') end,
    actualizado = now();
$$;
revoke execute on function public.nexo_charla_guardar(uuid, date, jsonb, jsonb, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.nexo_charla_guardar(uuid, date, jsonb, jsonb, jsonb, bigint) to service_role;

-- La app (con la sesión de Juan): sube lo suyo y recibe todo. Sin nada que subir, solo lee.
create or replace function public.nexo_charla(p_dia date, p_items jsonb default '[]', p_corte bigint default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; yo uuid := auth.uid();
begin
  if yo is null then raise exception 'Necesitas entrar con tu cuenta'; end if;
  if abs(p_dia - (now() at time zone 'America/Bogota')::date) > 1 then raise exception 'Día fuera de rango'; end if;
  if jsonb_typeof(p_items) <> 'array' or length(p_items::text) > 400000 then raise exception 'Charla muy grande'; end if;
  if jsonb_array_length(p_items) > 0 or p_corte > coalesce((select corte from nexo_reloj_chat where user_id = yo and dia = p_dia), 0) then
    insert into nexo_reloj_chat as c (user_id, dia, vista, corte) values (yo, p_dia, nexo_charla_unir('[]', p_items), p_corte)
    on conflict (user_id, dia) do update set
      vista = nexo_charla_unir(c.vista, p_items),
      mensajes = case when p_corte > c.corte then '[]' else c.mensajes end,
      vistos = case when p_corte > c.corte then '[]' else c.vistos end,
      corte = greatest(c.corte, p_corte), actualizado = now();
  end if;
  select jsonb_build_object('vista', vista, 'corte', corte) into r from nexo_reloj_chat where user_id = yo and dia = p_dia;
  return coalesce(r, jsonb_build_object('vista', '[]'::jsonb, 'corte', 0));
end $$;
revoke execute on function public.nexo_charla(date, jsonb, bigint) from public, anon;
grant execute on function public.nexo_charla(date, jsonb, bigint) to authenticated;

-- Para que la app se entere al instante de lo que se habló en otro aparato (RLS: cada quien solo ve lo suyo)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'nexo_reloj_chat') then
    alter publication supabase_realtime add table public.nexo_reloj_chat;
  end if;
end $$;
