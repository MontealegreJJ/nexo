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

type Uso = { gastado: number; recarga: number; sinSaldo: boolean; usados: number; limite: number; hoy: number; renueva: number };
type Queda = { queda: number; p: number; nivel: string };
// Copia de js/uso.js (si cambia allá, cambia aquí)
// x: { gastado, recarga, sinSaldo, usados, limite, hoy, renueva } (dólares, dólares, sí o no; créditos del mes, del plan y de hoy; segundos)
function estadoUso(x: Uso) {
  const nivel = (p: number) => (p <= 0 ? 'rojo' : p <= 0.2 ? 'amarillo' : '');
  const num = (n: unknown): n is number => typeof n === 'number' && isFinite(n);
  const r: { claude: Queda | null; voz: Queda | null; hoy: { va: number; cuota: number; manana: number; nivel: string } | null } = { claude: null, voz: null, hoy: null };
  if (num(x.gastado) && x.recarga > 0) {
    const queda = x.sinSaldo ? 0 : Math.max(0, x.recarga - x.gastado), p = queda / x.recarga;
    r.claude = { queda, p, nivel: nivel(p) };
  }
  if (num(x.usados) && x.limite > 0) {
    const queda = Math.max(0, x.limite - x.usados), p = queda / x.limite;
    r.voz = { queda, p, nivel: nivel(p) };
    // lo de hoy: lo que quedaba al empezar el día, repartido entre los días que faltan para que se renueve (con hoy)
    const seg = Date.now() / 1000, empezo = Math.floor((seg - 18000) / 86400) * 86400 + 18000; // medianoche en Colombia
    const dias = x.renueva > seg ? Math.max(1, Math.ceil((x.renueva - empezo) / 86400)) : 30;
    const va = x.hoy || 0, cuota = Math.round((queda + va) / dias);
    r.hoy = { va, cuota, manana: dias > 1 ? Math.round(queda / (dias - 1)) : 0, nivel: va >= cuota * 0.8 ? 'amarillo' : '' };
  }
  return r;
}
function alertasUso(x: Uso): Aviso[] {
  const e = estadoUso(x), n = (v: number) => Math.round(v).toLocaleString('es-CO'), us = (v: number) => 'US$' + v.toFixed(2).replace('.', ',');
  const paso = (p: number) => (p <= 0 ? 0 : p <= 0.05 ? 5 : p <= 0.2 ? 20 : null), res: Aviso[] = [];
  const c = e.claude && paso(e.claude.p), v = e.voz && paso(e.voz.p);
  if (e.claude && c !== null) res.push({ id: `claude${c}`, titulo: c ? 'Te queda poco saldo de Claude' : 'Se acabó el saldo de Claude', texto: c ? `Quedan ${us(e.claude.queda)} de ${us(x.recarga)}.` : 'Aria sigue con Gemini, que es gratis, hasta que recargues.' });
  if (e.voz && v !== null) res.push({ id: `voz${v}`, titulo: v ? 'Te quedan pocos créditos de voz' : 'Se acabaron los créditos de voz', texto: v ? `Quedan ${n(e.voz.queda)} de ${n(x.limite)} de este mes.` : 'Aria sigue con la voz del celular hasta que se renueven.' });
  else if (e.hoy && e.hoy.va > 0 && e.hoy.va >= e.hoy.cuota) res.push({ id: 'hoy', titulo: 'Ya usaste la voz de hoy', texto: `Van ${n(e.hoy.va)} créditos y hoy te tocaban ${n(e.hoy.cuota)}. Aria sigue hablando${e.hoy.manana ? `; si paras aquí, desde mañana te tocan ${n(e.hoy.manana)} al día` : ''}.` });
  return res;
}

/** Alertas de Claude y ElevenLabs de una persona; cada una sale una sola vez por recarga, por mes de voz o por día. */
async function avisarUso(user: string, hoy: string) {
  const { data: filas } = await sb.from('nexo_envios').select('clave,total').or(`clave.like.gasto-${user}-%,clave.in.(vozu-${user},vozl-${user},vozr-${user},sinsaldo-${user},vozc-${user}-${hoy})`);
  const de = (k: string) => filas?.find((f) => f.clave.startsWith(k))?.total || 0;
  const gastos = (filas || []).filter((f) => f.clave.startsWith('gasto-'));
  if (!gastos.length && !de('vozl-') && !de('sinsaldo-')) return 0;
  const { data: d } = await sb.from('nexo_datos').select('recarga:datos->ajustes->aria->recarga').eq('user_id', user).maybeSingle();
  const recarga = Number((d as { recarga?: number } | null)?.recarga) || 5;
  const sinSaldo = Date.now() / 1000 - de('sinsaldo-') < 3600;
  // si el mes de voz ya se renovó y no ha hablado, lo anotado es viejo
  const vieja = de('vozr-') > 0 && de('vozr-') < Date.now() / 1000;
  const lista = alertasUso({ gastado: gastos.length || sinSaldo ? gastos.reduce((s, f) => s + (f.total || 0), 0) / 1e6 : NaN, recarga, sinSaldo, usados: vieja ? 0 : de('vozu-'), limite: de('vozl-'), hoy: de('vozc-'), renueva: de('vozr-') });
  let n = 0;
  for (const a of lista) {
    const vez = a.id === 'hoy' ? hoy : a.id!.startsWith('claude') ? recarga : `${de('vozr-')}-${de('vozl-')}`;
    const { error: yaFue } = await sb.from('nexo_envios').insert({ clave: `uso-${user}-${a.id}-${vez}` });
    if (!yaFue) n += await enviar(user, [{ ...a, id: `uso-${a.id}`, url: '#ajustes' }]);
  }
  return n;
}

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

  // el PC se despidió: si en 75 segundos no vuelve a dar señales, quedó apagado. Se le cuenta a Juan, porque el PC ya no puede.
  if (body.apagado) {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data } = await sb.auth.getUser(jwt);
    if (!data?.user) return json({ error: 'Necesitas entrar con tu cuenta' }, 401);
    const user = data.user.id, hora = new Date().toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
    const mirar = async () => {
      await new Promise((ok) => setTimeout(ok, 75000));
      const { data: pc } = await sb.from('nexo_aparatos').select('apagado').eq('user_id', user).eq('aparato', 'pc').maybeSingle();
      await enviar(user, [pc?.apagado
        ? { id: 'pc-apagado', titulo: 'El PC ya se apagó', texto: `Se apagó a las ${hora}.`, url: '#inicio' }
        : { id: 'pc-apagado', titulo: 'El PC sigue prendido', texto: 'Quizás un programa abierto no lo dejó cerrar, o lo volviste a prender.', url: '#inicio' }]);
    };
    // @ts-ignore: EdgeRuntime solo existe en Supabase
    EdgeRuntime.waitUntil(mirar().catch((e) => console.error('apagado', e)));
    return json({ ok: true });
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
    for (const f of filas || []) total += await avisarUso(f.user_id, hoy).catch((e) => { console.error('uso', e); return 0; });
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
