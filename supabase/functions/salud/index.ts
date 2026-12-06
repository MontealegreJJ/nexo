// Aria · función "salud": recibe lo que manda la app HC Webhook (Health Connect, en el celular) y lo guarda
// para que la app lo traiga sola. No usa sesión: HC Webhook manda el encabezado x-aria-clave con la clave
// que Aria te da en Salud → "Reloj automático". Por eso esta función va con "Verify JWT" apagado.
// Guarda: sueño (con etapas), pulso y oxígeno (promedios cada 10 min), pulso en reposo y pasos. Borra lo de más de 30 días.
import { createClient } from 'npm:@supabase/supabase-js@2';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-aria-clave',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type R = Record<string, unknown>;
const lista = (x: unknown): R[] => (Array.isArray(x) ? (x as R[]) : []);
const ms = (s: unknown) => (typeof s === 'number' ? (s < 1e12 ? s * 1000 : s) : Date.parse(String(s ?? '')));
const num = (x: unknown) => (x == null || x === '' ? NaN : Number(x));
const TRAMO = 10 * 60e3;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') return json({ ok: true, que: 'Aria · salud' });
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405);

  const clave = (req.headers.get('x-aria-clave') || new URL(req.url).searchParams.get('k') || '').trim();
  if (clave.length < 20) return json({ error: 'Falta la clave de Aria (encabezado x-aria-clave)' }, 401);
  const { data: ll } = await sb.from('nexo_salud_llaves').select('user_id').eq('clave', clave).maybeSingle();
  if (!ll) return json({ error: 'Esa clave no es de Aria (créala otra vez en Salud → Reloj automático)' }, 401);
  const uid = ll.user_id as string;

  let p: R;
  try { p = await req.json(); } catch { return json({ error: 'JSON mal formado' }, 400); }

  const filas = new Map<string, R>();
  const ahora = new Date().toISOString();
  const poner = (id: string, tipo: string, t: number, dato: R) => {
    if (Number.isFinite(t)) filas.set(id, { user_id: uid, id, tipo, t: new Date(t).toISOString(), dato, recibido: ahora });
  };

  // pulso y oxígeno: promedio, mínimo y máximo cada 10 minutos (llegan uno por minuto)
  for (const [tipo, src, campo] of [['pulso', p.heart_rate, 'bpm'], ['oxigeno', p.oxygen_saturation, 'percentage']] as const) {
    const g = new Map<number, { s: number; n: number; min: number; max: number }>();
    for (const r of lista(src)) {
      const t = ms(r.time ?? r.start_time), v = num(r.avg ?? r[campo]);
      if (!Number.isFinite(t) || !Number.isFinite(v) || v <= 0) continue;
      const b = Math.floor(t / TRAMO) * TRAMO;
      const x = g.get(b) || { s: 0, n: 0, min: Infinity, max: -Infinity };
      const mn = num(r.min), mx = num(r.max);
      x.s += v; x.n++;
      x.min = Math.min(x.min, Number.isFinite(mn) && mn > 0 ? mn : v);
      x.max = Math.max(x.max, Number.isFinite(mx) ? mx : v);
      g.set(b, x);
    }
    for (const [b, x] of g) poner(`${tipo}-${b}`, tipo, b, { avg: Math.round((x.s / x.n) * 10) / 10, min: x.min, max: x.max });
  }
  for (const r of lista(p.resting_heart_rate)) { const t = ms(r.time); poner(`reposo-${t}`, 'reposo', t, { bpm: num(r.bpm) }); }
  for (const r of lista(p.steps)) {
    const a = ms(r.start_time), b = ms(r.end_time);
    const id = (r.metadata as R | undefined)?.id;
    poner(`pasos-${id || `${a}-${b}`}`, 'pasos', a, { n: num(r.count), a, b });
  }
  for (const r of lista(p.sleep)) {
    const fin = ms(r.session_end_time ?? r.end_time);
    const etapas = lista(r.stages).map((s) => ({ e: String(s.stage ?? ''), a: ms(s.start_time), b: ms(s.end_time) })).filter((s) => Number.isFinite(s.a) && Number.isFinite(s.b));
    const ini = Number.isFinite(ms(r.session_start_time ?? r.start_time)) ? ms(r.session_start_time ?? r.start_time)
      : etapas.length ? Math.min(...etapas.map((s) => s.a)) : fin - num(r.duration_seconds) * 1000;
    if (!Number.isFinite(fin) || !Number.isFinite(ini) || fin <= ini) continue;
    poner(`sueno-${fin}`, 'sueno', ini, { a: ini, b: fin, etapas });
  }

  const todas = [...filas.values()];
  for (let i = 0; i < todas.length; i += 500) {
    const { error } = await sb.from('nexo_salud').upsert(todas.slice(i, i + 500));
    if (error) return json({ error: 'No pude guardar: ' + error.message }, 500);
  }
  // limpieza: solo se guarda el último mes (la app ya tiene el resumen por día)
  await sb.from('nexo_salud').delete().eq('user_id', uid).lt('t', new Date(Date.now() - 30 * 864e5).toISOString());
  return json({ ok: true, guardados: todas.length });
});
