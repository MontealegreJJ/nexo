-- Aria · correo (script de Gmail → función "correo"). Pégalo una vez en Supabase → SQL Editor → Run.
-- Clave que da la app para que el script de Gmail pueda hablar con Aria (una por persona).
-- modo: 'botar' (manda la basura a la papelera) o 'ensayo' (solo la marca con la etiqueta Aria/Basura).
create table if not exists public.nexo_correo_llaves (
  clave text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  modo text not null default 'botar' check (modo in ('botar', 'ensayo')),
  ultimo timestamptz,
  creado timestamptz not null default now()
);
alter table public.nexo_correo_llaves enable row level security;
create policy "ver mis llaves de correo" on public.nexo_correo_llaves for select to authenticated using (auth.uid() = user_id);
create policy "crear mis llaves de correo" on public.nexo_correo_llaves for insert to authenticated with check (auth.uid() = user_id);
create policy "cambiar mis llaves de correo" on public.nexo_correo_llaves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "quitar mis llaves de correo" on public.nexo_correo_llaves for delete to authenticated using (auth.uid() = user_id);

-- Lo que Aria vio en el correo (solo el último mes): remitente, asunto, un resumen corto y qué hizo.
-- accion: 'importante' | 'papelera' | 'marcar' | 'nada' | 'recuperar' (pedido desde la app) | 'recuperado'
create table if not exists public.nexo_correos (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  de text,
  asunto text,
  fecha timestamptz,
  tipo text,
  resumen text,
  dato jsonb,
  accion text,
  leido boolean not null default false,
  recibido timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists nexo_correos_fecha on public.nexo_correos (user_id, fecha desc);
alter table public.nexo_correos enable row level security;
create policy "ver mis correos" on public.nexo_correos for select to authenticated using (auth.uid() = user_id);
create policy "marcar mis correos" on public.nexo_correos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Varias cuentas (6 dic): cada Gmail donde se instala el script es una cuenta, con su nombre y su modo.
-- modo: 'botar' (basura a la papelera), 'ensayo' (solo la marca), 'avisar' (solo avisa lo importante, no toca nada más).
-- propia: si es de Juan (sus extractos se comparan con sus tarjetas); la de su mamá va en false.
create table if not exists public.nexo_correo_cuentas (
  user_id uuid not null references auth.users (id) on delete cascade,
  cuenta text not null,
  nombre text,
  modo text not null default 'avisar' check (modo in ('botar', 'ensayo', 'avisar')),
  propia boolean not null default true,
  ultimo timestamptz,
  creado timestamptz not null default now(),
  primary key (user_id, cuenta)
);
alter table public.nexo_correo_cuentas enable row level security;
create policy "ver mis cuentas de correo" on public.nexo_correo_cuentas for select to authenticated using (auth.uid() = user_id);
create policy "cambiar mis cuentas de correo" on public.nexo_correo_cuentas for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "quitar mis cuentas de correo" on public.nexo_correo_cuentas for delete to authenticated using (auth.uid() = user_id);
alter table public.nexo_correos add column if not exists cuenta text;
