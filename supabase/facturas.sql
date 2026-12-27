-- Aria · facturas de servicios (27 dic): una fila por factura para comparar cada mes con el anterior.
-- Las llena la función correo; la app solo las mira.
create table if not exists public.nexo_facturas (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,              -- id del correo
  cuenta text, empresa text not null, servicio text not null default '',
  fecha timestamptz not null, total numeric, limite date,
  lineas jsonb,                  -- [{n, v}] lo que cobran; null = falta leer el adjunto
  nota text,                     -- qué cambió frente a la anterior
  primary key (user_id, id)
);
alter table public.nexo_facturas enable row level security;
create policy "ver mis facturas" on public.nexo_facturas for select to authenticated using (auth.uid() = user_id);
-- qué versión del script de Gmail tiene cada cuenta
alter table public.nexo_correo_cuentas add column if not exists version int not null default 1;
