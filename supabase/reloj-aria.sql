-- Aria en el reloj (Galaxy Watch): función "reloj" (Verify JWT apagado, se autentica con la llave del reloj)
-- Ya corrido en el proyecto el 18 dic 2026.

-- Relojes vinculados: el reloj crea su propia llave (solo se guarda su huella sha256) y muestra un
-- código de 6 números; Juan lo escribe en la app (con su sesión) y así queda vinculado a su cuenta.
create table if not exists public.nexo_relojes (
  id bigint generated always as identity primary key,
  hash text not null unique,
  codigo text,
  user_id uuid references auth.users (id) on delete cascade,
  nombre text not null default 'Galaxy Watch',
  creado timestamptz not null default now(),
  vinculado timestamptz,
  ultimo timestamptz
);
alter table public.nexo_relojes enable row level security;
create policy "ver mis relojes" on public.nexo_relojes for select to authenticated using (auth.uid() = user_id);
create policy "quitar mis relojes" on public.nexo_relojes for delete to authenticated using (auth.uid() = user_id);

-- La app vincula con el código que muestra el reloj (válido 10 minutos, una sola vez)
create or replace function public.vincular_reloj(p_codigo text)
returns text language plpgsql security definer set search_path = public as $$
declare v_nombre text;
begin
  if auth.uid() is null then raise exception 'Necesitas entrar con tu cuenta'; end if;
  update nexo_relojes set user_id = auth.uid(), vinculado = now(), codigo = null
   where codigo = trim(p_codigo) and user_id is null and creado > now() - interval '10 minutes'
   returning nombre into v_nombre;
  if v_nombre is null then raise exception 'Ese código no existe o ya venció: pide uno nuevo en el reloj'; end if;
  return v_nombre;
end $$;
revoke execute on function public.vincular_reloj(text) from public, anon;
grant execute on function public.vincular_reloj(text) to authenticated;

-- Conversación del reloj con Aria (una por día). La escribe la función "reloj"; la app la puede leer.
create table if not exists public.nexo_reloj_chat (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  mensajes jsonb not null default '[]'::jsonb,
  vista jsonb not null default '[]'::jsonb,
  actualizado timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.nexo_reloj_chat enable row level security;
create policy "ver mi chat del reloj" on public.nexo_reloj_chat for select to authenticated using (auth.uid() = user_id);

-- Agregar cosas a una lista de nexo_datos sin reescribir todo (solo la función "reloj", con la llave de servicio)
create or replace function public.nexo_agregar(p_user uuid, p_lista text, p_item jsonb)
returns void language sql security definer set search_path = public as $$
  update nexo_datos set datos = jsonb_set(datos, array[p_lista], coalesce(datos->p_lista, '[]'::jsonb) || jsonb_build_array(p_item)), actualizado = now()
   where user_id = p_user;
$$;
revoke execute on function public.nexo_agregar(uuid, text, jsonb) from public, anon, authenticated;

-- Agregar un aviso (recordatorio creado desde el reloj) a la lista que manda la función "avisos".
-- No toca "actualizado": esa fecha dice qué tan fresco es el resumen que sube la app.
create or replace function public.nexo_agregar_aviso(p_user uuid, p_aviso jsonb)
returns void language sql security definer set search_path = public as $$
  insert into nexo_avisos (user_id, avisos) values (p_user, jsonb_build_array(p_aviso))
  on conflict (user_id) do update set avisos = coalesce(nexo_avisos.avisos, '[]'::jsonb) || jsonb_build_array(p_aviso);
$$;
revoke execute on function public.nexo_agregar_aviso(uuid, jsonb) from public, anon, authenticated;

-- (18 dic, tarde) Cambiar o borrar desde el reloj, igual que la app
create or replace function public.nexo_reemplazar(p_user uuid, p_lista text, p_item jsonb)
returns void language sql security definer set search_path = public as $$
  update nexo_datos set datos = jsonb_set(datos, array[p_lista],
      coalesce((select jsonb_agg(case when e->>'id' = p_item->>'id' then p_item else e end) from jsonb_array_elements(datos->p_lista) e), '[]'::jsonb)),
    actualizado = now()
   where user_id = p_user;
$$;
revoke execute on function public.nexo_reemplazar(uuid, text, jsonb) from public, anon, authenticated;
create or replace function public.nexo_borrar(p_user uuid, p_id text)
returns void language sql security definer set search_path = public as $$
  update nexo_datos set datos = jsonb_set(datos, '{borrados}', coalesce(datos->'borrados', '{}'::jsonb) || jsonb_build_object(p_id, (extract(epoch from now()) * 1000)::bigint)),
    actualizado = now()
   where user_id = p_user;
$$;
revoke execute on function public.nexo_borrar(uuid, text) from public, anon, authenticated;
