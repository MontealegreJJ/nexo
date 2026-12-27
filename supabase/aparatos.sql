-- Cómo está cada aparato de Juan: carga, si está cargando, dónde y cuándo dio señales por última vez.
-- Una fila por aparato que se reescribe: no queda historial de lugares. La escriben la función "widget" (celular, PhoneBox y reloj) y el programa del PC.
create table if not exists public.nexo_aparatos (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  aparato text not null check (aparato in ('pc', 'casa', 'celular', 'reloj')),
  bateria smallint check (bateria between 0 and 100),
  cargando boolean,
  lat double precision,
  lon double precision,
  lugar text,
  lugar_t timestamptz,
  apagado boolean not null default false,
  visto timestamptz not null default now(),
  primary key (user_id, aparato)
);
alter table public.nexo_aparatos enable row level security;
create policy "ver mis aparatos" on public.nexo_aparatos for select to authenticated using (auth.uid() = user_id);
create policy "crear mis aparatos" on public.nexo_aparatos for insert to authenticated with check (auth.uid() = user_id);
create policy "cambiar mis aparatos" on public.nexo_aparatos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "quitar mis aparatos" on public.nexo_aparatos for delete to authenticated using (auth.uid() = user_id);
