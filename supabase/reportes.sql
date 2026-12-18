-- Reportes de fallas: Juan le dice a Aria "esto está fallando", la app guarda el reporte aquí
-- y Claude (una tarea programada) lo lee, arregla el código, publica y pone el estado y la respuesta.
-- La función "avisos" (turno "hora", cada 5 min) manda el aviso al celular cuando ya hay respuesta.
create table if not exists public.nexo_reportes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creado timestamptz not null default now(),
  texto text not null check (length(texto) between 3 and 2000),
  contexto jsonb not null default '{}'::jsonb,
  estado text not null default 'nuevo' check (estado in ('nuevo','revisando','arreglado','no_se_pudo','necesita_juan')),
  respuesta text,
  version text,
  resuelto timestamptz,
  visto boolean not null default false,
  avisado boolean not null default false
);
create index if not exists nexo_reportes_estado on public.nexo_reportes (estado, creado);
alter table public.nexo_reportes enable row level security;
create policy "ver mis reportes" on public.nexo_reportes for select to authenticated using (auth.uid() = user_id);
create policy "crear mis reportes" on public.nexo_reportes for insert to authenticated with check (auth.uid() = user_id and estado = 'nuevo' and respuesta is null and visto = false and avisado = false);
-- la app solo marca "visto"; el estado y la respuesta los pone Claude con la llave de servicio
create policy "marcar visto" on public.nexo_reportes for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke update on public.nexo_reportes from authenticated;
grant update (visto) on public.nexo_reportes to authenticated;
