-- (La tabla nexo_reportes, de los reportes de fallas, está en supabase/reportes.sql)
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

-- ---- Avisos al celular ----
-- Dispositivos que reciben avisos (uno por celular o PC)
create table if not exists public.nexo_push (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sub jsonb not null,
  dispositivo text,
  creado timestamptz not null default now()
);
alter table public.nexo_push enable row level security;
create policy "ver mis equipos" on public.nexo_push for select to authenticated using (auth.uid() = user_id);
create policy "agregar mis equipos" on public.nexo_push for insert to authenticated with check (auth.uid() = user_id);
create policy "cambiar mis equipos" on public.nexo_push for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "quitar mis equipos" on public.nexo_push for delete to authenticated using (auth.uid() = user_id);

-- Próximos avisos que calcula la app (el servidor solo los envía a su hora)
create table if not exists public.nexo_avisos (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  avisos jsonb not null default '[]'::jsonb,
  actualizado timestamptz not null default now()
);
alter table public.nexo_avisos enable row level security;
create policy "ver mis avisos" on public.nexo_avisos for select to authenticated using (auth.uid() = user_id);
create policy "crear mis avisos" on public.nexo_avisos for insert to authenticated with check (auth.uid() = user_id);
create policy "cambiar mis avisos" on public.nexo_avisos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Qué turnos ya se enviaron (para no mandar dos veces); solo lo usa el servidor
create table if not exists public.nexo_envios (
  clave text primary key,
  total int,
  creado timestamptz not null default now()
);
alter table public.nexo_envios enable row level security;
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Tareas programadas (hechas en el panel): nexo-avisos-manana '0 12 * * *' y nexo-avisos-noche '0 1 * * *'
-- llaman por POST a /functions/v1/avisos con {"turno": "manana"|"noche"} y la llave anónima en Authorization. Con timeout_milliseconds := 30000.

-- ---- Reloj automático (HC Webhook → función "salud") ----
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
-- (18 dic) nexo_avisos.resumen jsonb: resumen ya calculado por la app (plata, tarjetas, deudas) para Duet y otras herramientas.
alter table public.nexo_avisos add column if not exists resumen jsonb;
