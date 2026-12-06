-- Aria · reloj automático (HC Webhook → función "salud"). Pégalo una vez en Supabase → SQL Editor → Run.
-- Claves que da la app para que HC Webhook pueda mandar tus datos (una por persona)
create table if not exists public.nexo_salud_llaves (
  clave text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.nexo_salud_llaves enable row level security;
create policy "ver mis llaves" on public.nexo_salud_llaves for select to authenticated using (auth.uid() = user_id);
create policy "crear mis llaves" on public.nexo_salud_llaves for insert to authenticated with check (auth.uid() = user_id);
create policy "quitar mis llaves" on public.nexo_salud_llaves for delete to authenticated using (auth.uid() = user_id);

-- Lo que llega del reloj (solo el último mes); la app lo lee y guarda el resumen por día
create table if not exists public.nexo_salud (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  tipo text not null,
  t timestamptz not null,
  dato jsonb not null,
  recibido timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists nexo_salud_t on public.nexo_salud (user_id, t);
alter table public.nexo_salud enable row level security;
create policy "ver mi salud" on public.nexo_salud for select to authenticated using (auth.uid() = user_id);
