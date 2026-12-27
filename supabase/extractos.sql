-- Aria · extractos (27 dic): el script de Gmail entrega el PDF (cerrado con su clave), el PC de Juan lo lee y el PDF se borra.
-- estado: 'nuevo' (falta leerlo) | 'leido' | 'clave' (falta la contraseña en el PC) | 'error' | 'sinpdf' (el correo solo traía un enlace)
create table if not exists public.nexo_extractos (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,              -- id del correo + número del adjunto
  correo_id text not null,
  de text, asunto text, fecha timestamptz, nombre text,
  pdf text,                      -- base64; se borra apenas se lee
  estado text not null default 'nuevo' check (estado in ('nuevo', 'leido', 'clave', 'error', 'sinpdf')),
  detalle text,
  datos jsonb,                   -- lo leído: totales, fechas y movimientos
  descartados jsonb not null default '[]',
  cerrado boolean not null default false,
  creado timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.nexo_extractos enable row level security;
create policy "ver mis extractos" on public.nexo_extractos for select to authenticated using (auth.uid() = user_id);
create policy "cambiar mis extractos" on public.nexo_extractos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "quitar mis extractos" on public.nexo_extractos for delete to authenticated using (auth.uid() = user_id);
