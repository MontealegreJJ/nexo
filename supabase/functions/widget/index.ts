// Aria · función "widget": datos para el widget de la pantalla de inicio del celular (app Android en /celular).
// No escribe nada en nexo_datos ni en nexo_avisos (solo cómo está cada aparato, en nexo_aparatos). Lo que muestra lo calcula la app al sincronizar
// (nexo_avisos.resumen, las mismas cifras de la app) y aquí solo se le suman los turnos de Domino's.
//
// Seguridad: Verify JWT apagado. Igual que la función "reloj": el aparato trae su propia llave en el
// encabezado x-aria-reloj, aquí solo se guarda su huella sha256 en nexo_relojes, y queda ligada a la cuenta
// cuando Juan escribe en la app (Ajustes → Aria en el reloj y el widget) el código de 6 números.
//
// Acciones (POST JSON): { accion: 'pedir_codigo', nombre } · { accion: 'resumen' }
//   · { accion: 'estado', aparato, bateria, cargando, lat, lon, hace, apagado } (cada aparato cuenta cómo está; supabase/aparatos.sql)
//   · { accion: 'camara', id, respuesta } (el Moto contesta para mostrar las cámaras).
import { createClient } from 'npm:@supabase/supabase-js@2';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-aria-reloj' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); // hora de Colombia (UTC−5)
const sumarDias = (f: string, n: number) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function sha256(t: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

type Estado = { aparato?: string; bateria?: number; cargando?: boolean; lat?: number; lon?: number; hace?: number; apagado?: boolean };

/** La calle y el barrio de un punto (OpenStreetMap, lo mismo que usa js/ubicacion.js). '' si no contesta. */
async function lugarDe(lat: number, lon: number): Promise<string> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=17&addressdetails=1&accept-language=es`, { headers: { 'User-Agent': 'app-personal/1.0' }, signal: AbortSignal.timeout(5000) });
    const a = (await r.json()).address || {}, via = a.road || a.pedestrian || a.footway || '', barrio = a.neighbourhood || a.suburb || a.quarter || a.city_district || a.town || '';
    return [via, barrio].filter((x, i, xs) => x && xs.indexOf(x) === i).join(', ').slice(0, 120);
  } catch { return ''; }
}
async function guardarEstado(user: string, b: Estado) {
  if (!['casa', 'celular', 'reloj'].includes(b.aparato || '')) return json({ error: 'Aparato desconocido' }, 400);
  const ahora = Date.now(), fila: Record<string, unknown> = { user_id: user, aparato: b.aparato, apagado: b.apagado === true, visto: new Date(ahora).toISOString() };
  if (Number.isFinite(b.bateria)) { fila.bateria = Math.min(100, Math.max(0, Math.round(b.bateria!))); fila.cargando = b.cargando === true; }
  if (Number.isFinite(b.lat) && Number.isFinite(b.lon) && Math.abs(b.lat!) <= 90 && Math.abs(b.lon!) <= 180) {
    const { data: v } = await sb.from('nexo_aparatos').select('lat, lon, lugar, lugar_t').eq('user_id', user).eq('aparato', b.aparato).maybeSingle();
    const t = ahora - Math.max(0, Number(b.hace) || 0) * 1000;
    if (!v?.lugar_t || t >= Date.parse(v.lugar_t)) {
      const quieto = v?.lat != null && v.lugar && Math.hypot(v.lat - b.lat!, v.lon - b.lon!) < 0.0009; // unos 100 metros
      Object.assign(fila, { lat: b.lat, lon: b.lon, lugar_t: new Date(t).toISOString(), lugar: quieto ? v.lugar : await lugarDe(b.lat!, b.lon!) });
    }
  }
  const { error } = await sb.from('nexo_aparatos').upsert(fila);
  if (error) console.error('estado', error.message);
  return error ? json({ error: 'No pude guardar el estado' }, 500) : json({ ok: true });
}

// La app pidió ver las cámaras (js/camara.js): el Moto deja aquí su mitad del saludo. El video no pasa por la nube.
async function saludoCamara(user: string, b: { id?: number; respuesta?: string }) {
  const bien = typeof b.respuesta === 'string' && b.respuesta.length > 0 && b.respuesta.length < 20000;
  const { error } = await sb.from('nexo_ordenes').update({ resultado: bien ? { respuesta: b.respuesta } : { error: 'El Moto no pudo abrir la cámara.' } })
    .eq('id', Number(b.id) || 0).eq('user_id', user).eq('para', 'casa').eq('orden->>tipo', 'camara').is('resultado', null);
  return error ? json({ error: 'No pude guardar la respuesta' }, 500) : json({ ok: true });
}

type Turno = { id?: string; fecha?: string; ini?: string; fin?: string; tipo?: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: true, servicio: 'Aria widget' });
  let body: { accion?: string; nombre?: string; id?: number; respuesta?: string } & Estado;
  try { body = await req.json(); } catch { return json({ error: 'Petición mal formada' }, 400); }
  const llave = req.headers.get('x-aria-reloj') || '';
  if (llave.length < 32 || llave.length > 200) return json({ error: 'Falta la llave del aparato' }, 401);
  const hash = await sha256(llave);
  const { data: aparato } = await sb.from('nexo_relojes').select('id, user_id, nombre').eq('hash', hash).maybeSingle();

  // 1) vincular: el widget pide un código de 6 números y lo muestra; Juan lo escribe en la app
  if (body.accion === 'pedir_codigo') {
    if (aparato?.user_id) return json({ vinculado: true, nombre: aparato.nombre });
    await sb.from('nexo_relojes').delete().is('user_id', null).lt('creado', new Date(Date.now() - 864e5).toISOString());
    const { count } = await sb.from('nexo_relojes').select('id', { count: 'exact', head: true }).is('user_id', null).gt('creado', new Date(Date.now() - 600e3).toISOString());
    if ((count || 0) > 30) return json({ error: 'Demasiados intentos, espera unos minutos' }, 429);
    const nombre = String(body.nombre || 'Widget del celular').slice(0, 40);
    for (let i = 0; i < 5; i++) {
      const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
      const fila = { hash, codigo, nombre, creado: new Date().toISOString() };
      const { error } = aparato ? await sb.from('nexo_relojes').update(fila).eq('id', aparato.id) : await sb.from('nexo_relojes').insert(fila);
      if (!error) return json({ vinculado: false, codigo, vence: 600 });
    }
    return json({ error: 'No pude crear el código, intenta otra vez' }, 500);
  }
  if (!aparato?.user_id) return json({ vinculado: false, error: 'Este widget no está vinculado' }, 401);
  if (body.accion === 'estado') return guardarEstado(aparato.user_id, body);
  if (body.accion === 'camara') return saludoCamara(aparato.user_id, body);
  if (body.accion !== 'resumen') return json({ error: 'Acción desconocida' }, 400);

  const user = aparato.user_id as string;
  sb.from('nexo_relojes').update({ ultimo: new Date().toISOString() }).eq('id', aparato.id).then(() => {});
  const [{ data: av }, { data: fila }] = await Promise.all([
    sb.from('nexo_avisos').select('resumen, actualizado').eq('user_id', user).maybeSingle(),
    sb.from('nexo_datos').select('turnos:datos->turnos, borrados:datos->borrados').eq('user_id', user).maybeSingle(),
  ]);
  const borrados = (fila?.borrados || {}) as Record<string, unknown>;
  const desde = sumarDias(hoy(), -1), hasta = sumarDias(hoy(), 7); // desde ayer: un turno de ayer puede terminar hoy
  const turnos = ((fila?.turnos || []) as Turno[])
    .filter((t) => t && t.fecha && !(t.id && t.id in borrados) && t.fecha >= desde && t.fecha <= hasta)
    .map((t) => ({ fecha: t.fecha, ini: t.ini || '', fin: t.fin || '', tipo: t.tipo || '' }))
    .sort((a, b) => (a.fecha + a.ini).localeCompare(b.fecha + b.ini));
  return json({ vinculado: true, actualizado: av?.actualizado || null, resumen: av?.resumen || null, turnos });
});
