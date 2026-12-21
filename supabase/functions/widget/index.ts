// Aria · función "widget": datos para el widget de la pantalla de inicio del celular (app Android en /celular).
// Solo lee: no escribe nada en nexo_datos ni en nexo_avisos. Lo que muestra lo calcula la app al sincronizar
// (nexo_avisos.resumen, las mismas cifras de la app) y aquí solo se le suman los turnos de Domino's.
//
// Seguridad: Verify JWT apagado. Igual que la función "reloj": el aparato trae su propia llave en el
// encabezado x-aria-reloj, aquí solo se guarda su huella sha256 en nexo_relojes, y queda ligada a la cuenta
// cuando Juan escribe en la app (Ajustes → Aria en el reloj y el widget) el código de 6 números.
//
// Acciones (POST JSON): { accion: 'pedir_codigo', nombre } · { accion: 'resumen' }.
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

type Turno = { id?: string; fecha?: string; ini?: string; fin?: string; tipo?: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: true, servicio: 'Aria widget' });
  let body: { accion?: string; nombre?: string };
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
