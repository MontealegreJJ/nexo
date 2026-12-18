// Nexo · función "avisos": manda al celular los avisos que la app dejó calculados en nexo_avisos.
// La llaman dos tareas programadas: 7 a. m. (turno "manana") y 8 p. m. (turno "noche"), hora de Colombia.
// Con { prueba: true } y la sesión del usuario, le manda un aviso de prueba solo a él.
// Secretos: VAPID_PUBLIC y VAPID_PRIVATE (las llaves de los avisos). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

// la llave de servicio: la clásica, o la primera de las nuevas llaves secretas
function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Aviso = { id?: string; fecha?: string; turno?: string; titulo: string; texto: string; url?: string };

async function enviar(userId: string, lista: Aviso[]) {
  webpush.setVapidDetails('https://montealegrejj.github.io/nexo/', Deno.env.get('VAPID_PUBLIC')!, Deno.env.get('VAPID_PRIVATE')!);
  const { data: subs } = await sb.from('nexo_push').select('endpoint, sub').eq('user_id', userId);
  // varios avisos en el mismo turno: uno solo con todo, para no llenar la pantalla
  const mensajes = lista.length > 2
    ? [{ id: 'resumen', titulo: `Aria: ${lista.length} cosas para hoy`, texto: lista.map((a) => `${a.titulo}: ${a.texto}`).join('\n'), url: '#inicio' }]
    : lista;
  let n = 0;
  for (const s of subs || []) {
    for (const a of mensajes) {
      try {
        await webpush.sendNotification(s.sub, JSON.stringify(a), { TTL: 6 * 3600, urgency: 'normal' });
        n++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from('nexo_push').delete().eq('endpoint', s.endpoint);
        else console.error('push', code, String(e));
      }
    }
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const body = await req.json().catch(() => ({}));
  const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); // Colombia: UTC−5

  if (body.prueba) {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data } = await sb.auth.getUser(jwt);
    if (!data?.user) return json({ error: 'Necesitas entrar con tu cuenta' }, 401);
    const n = await enviar(data.user.id, [{ id: 'prueba', titulo: 'Aria', texto: '¡Listo! Así te van a llegar los avisos.', url: '#ajustes' }]);
    return json({ enviados: n });
  }

  // recordatorios a una hora exacta: la tarea programada llama cada 5 minutos con { turno: "hora" }
  if (body.turno === 'hora') {
    const ahora = new Date(Date.now() - 5 * 3600e3);
    const min = ahora.getUTCHours() * 60 + ahora.getUTCMinutes();
    const aMin = (s: string) => { const [h, m] = String(s || '').split(':').map(Number); return h * 60 + (m || 0); };
    const { data: filas } = await sb.from('nexo_avisos').select('user_id, avisos');
    let total = 0;
    for (const f of filas || []) {
      const toca = (f.avisos || []).filter((a: Aviso & { hora?: string }) => a.turno === 'hora' && a.fecha === hoy && a.hora && aMin(a.hora) <= min && aMin(a.hora) > min - 60);
      for (const a of toca) {
        const { error: yaFue } = await sb.from('nexo_envios').insert({ clave: `${hoy}-hora-${a.id}` });
        if (yaFue) continue;
        total += await enviar(f.user_id, [a]);
      }
    }
    // reportes de fallas que Claude ya revisó: se avisa una sola vez
    const { data: reps } = await sb.from('nexo_reportes').select('id, user_id, estado, respuesta').in('estado', ['arreglado', 'no_se_pudo', 'necesita_juan']).eq('avisado', false).limit(20);
    for (const r of reps || []) {
      const titulo = r.estado === 'arreglado' ? 'Aria: ya quedó arreglado' : r.estado === 'necesita_juan' ? 'Aria: necesito algo de ti' : 'Aria: no pude arreglarlo';
      const texto = String(r.respuesta || 'Revisé lo que me reportaste.').slice(0, 220);
      const { data: marcado } = await sb.from('nexo_reportes').update({ avisado: true }).eq('id', r.id).eq('avisado', false).select('id');
      if (!marcado?.length) continue; // otra vuelta ya lo avisó
      total += await enviar(r.user_id, [{ id: `reporte-${r.id}`, titulo, texto, url: '#reportes' }]);
    }
    return json({ turno: 'hora', hoy, total });
  }

  const turno = body.turno === 'noche' ? 'noche' : 'manana';
  const clave = `${hoy}-${turno}`;
  const { error: yaFue } = await sb.from('nexo_envios').insert({ clave });
  if (yaFue) return json({ ya: true, clave }); // ese turno ya se mandó hoy

  const { data: filas } = await sb.from('nexo_avisos').select('user_id, avisos');
  let total = 0;
  for (const f of filas || []) {
    const lista: Aviso[] = (f.avisos || []).filter((a: Aviso) => a.fecha === hoy && a.turno === turno);
    if (turno === 'noche') {
      const { data: d } = await sb.from('nexo_datos').select('datos').eq('user_id', f.user_id).maybeSingle();
      const anoto = (d?.datos?.movimientos || []).some((m: { fecha?: string; previa?: boolean }) => m.fecha === hoy && !m.previa);
      if (!anoto) lista.push({ id: 'noche-' + hoy, titulo: '¿Anotaste lo de hoy?', texto: 'Toca para anotar lo que gastaste o recibiste hoy.', url: '#nuevo' });
    }
    if (lista.length) total += await enviar(f.user_id, lista);
  }
  await sb.from('nexo_envios').update({ total }).eq('clave', clave);
  return json({ turno, hoy, total });
});
