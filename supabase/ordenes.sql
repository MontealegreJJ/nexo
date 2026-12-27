-- Órdenes entre los aparatos de Juan ("abre YouTube en el PC" dicho desde el reloj). Cada aparato toma las suyas,
-- las hace y deja el resultado. Solo sirven 2 minutos: una orden vieja no se ejecuta después.
create table if not exists public.nexo_ordenes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  para text not null check (para in ('pc', 'celular', 'casa', 'ia')),
  orden jsonb not null,
  creado timestamptz not null default now(),
  tomado timestamptz,
  resultado jsonb
);
create index if not exists nexo_ordenes_cola on public.nexo_ordenes (user_id, para, creado) where tomado is null;
alter table public.nexo_ordenes enable row level security;
create policy "ver mis ordenes" on public.nexo_ordenes for select to authenticated using (auth.uid() = user_id);
create policy "crear mis ordenes" on public.nexo_ordenes for insert to authenticated with check (auth.uid() = user_id);
create policy "responder mis ordenes" on public.nexo_ordenes for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Toma la orden más vieja que siga vigente, una sola vez aunque pregunten dos a la vez (la usa la función "reloj")
create or replace function public.nexo_tomar_orden(p_user uuid, p_para text)
returns table (id bigint, orden jsonb) language sql security definer set search_path = public as $$
  update nexo_ordenes o set tomado = now()
   where o.id = (select x.id from nexo_ordenes x where x.user_id = p_user and x.para = p_para and x.tomado is null
                  and x.creado > now() - interval '2 minutes' order by x.creado limit 1 for update skip locked)
  returning o.id, o.orden;
$$;
revoke execute on function public.nexo_tomar_orden(uuid, text) from public, anon, authenticated;
grant execute on function public.nexo_tomar_orden(uuid, text) to service_role;

-- El PC se entera al instante
alter publication supabase_realtime add table public.nexo_ordenes;

-- 27 dic: 'ia' = encargos para la IA local del PC (pc/Ia.cs), en su propia fila. La función "correo" los borra al terminar.
alter table public.nexo_ordenes drop constraint if exists nexo_ordenes_para_check;
alter table public.nexo_ordenes add constraint nexo_ordenes_para_check check (para in ('pc', 'celular', 'casa', 'ia'));
