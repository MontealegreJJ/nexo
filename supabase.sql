-- Nexo: una fila por persona con todos sus datos. Cada quien solo ve y cambia la suya.
create table if not exists public.nexo_datos (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

alter table public.nexo_datos enable row level security;

create policy "ver lo mio" on public.nexo_datos for select to authenticated using (auth.uid() = user_id);
create policy "crear lo mio" on public.nexo_datos for insert to authenticated with check (auth.uid() = user_id);
create policy "cambiar lo mio" on public.nexo_datos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Avisos al instante al otro dispositivo
alter publication supabase_realtime add table public.nexo_datos;
