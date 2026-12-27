// Aria · función "voz": convierte el texto de Aria en audio con ElevenLabs.
// La clave queda aquí en la nube (nunca en la app). Si se acaban los créditos, la app vuelve a la voz del celular.
// Recibe { texto, voz? } y devuelve el audio (mp3), o { listar: true } y devuelve las voces de la cuenta,
// o { uso: true } y devuelve los caracteres usados y el límite del mes.
// Secretos: ELEVENLABS_API_KEY. Opcionales: ELEVENLABS_VOZ (id de la voz por defecto) y ELEVENLABS_MODELO.
// Sin ELEVENLABS_MODELO usa Flash v2.5: por la API gasta la mitad de créditos y contesta más rápido.
import { createClient } from 'npm:@supabase/supabase-js@2';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());
const API = 'https://api.elevenlabs.io/v1';
const TOPE_DIA = 300; // audios por día, para que un error no se coma los créditos
const MAX_TEXTO = 1500;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// lo que puede terminar después de contestar, para no hacer esperar a Juan
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const luego = (p: PromiseLike<unknown>) => EdgeRuntime.waitUntil(Promise.resolve(p).catch((e) => console.error('luego', e)));

type Voz = { voice_id: string; name: string; category?: string; labels?: Record<string, string> };
let vozPorDefecto = '';

async function voces(clave: string): Promise<Voz[]> {
  const r = await fetch(`${API}/voices`, { headers: { 'xi-api-key': clave } });
  if (!r.ok) throw await errorDe(r);
  return ((await r.json()).voices || []) as Voz[];
}

// una voz femenina por defecto (las clonadas o hechas por ti primero)
async function elegirPorDefecto(clave: string) {
  if (vozPorDefecto) return vozPorDefecto;
  const vs = await voces(clave);
  const fem = (v: Voz) => /female|femenin|mujer/i.test(Object.values(v.labels || {}).join(' '));
  const propia = (v: Voz) => v.category === 'cloned' || v.category === 'generated' || v.category === 'professional';
  const orden = [...vs].sort((a, b) => (Number(propia(b)) - Number(propia(a))) || (Number(fem(b)) - Number(fem(a))));
  vozPorDefecto = orden[0]?.voice_id || '';
  return vozPorDefecto;
}

const hoyCo = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); // hora de Colombia
// Lo usado este mes según ElevenLabs. Queda anotado para que la función "avisos" sepa cuándo alertar.
async function cuenta(clave: string, user: string) {
  const r = await fetch(`${API}/user/subscription`, { headers: { 'xi-api-key': clave } });
  if (!r.ok) throw await errorDe(r);
  const j = await r.json();
  const x = { usados: j.character_count ?? null, limite: j.character_limit ?? null, renueva: j.next_character_count_reset_unix ?? null, plan: j.tier || '' };
  if (x.limite) await sb.from('nexo_envios').upsert([{ clave: `vozu-${user}`, total: x.usados }, { clave: `vozl-${user}`, total: x.limite }, { clave: `vozr-${user}`, total: x.renueva }]);
  return x;
}

async function errorDe(r: Response) {
  let d: { detail?: { status?: string; message?: string } | string } = {};
  try { d = await r.json(); } catch { /* sin cuerpo */ }
  const det = typeof d.detail === 'object' ? d.detail : { message: String(d.detail || '') };
  const st = det?.status || '';
  const msg = det?.message || '';
  if (st === 'quota_exceeded' || /quota|credits/i.test(msg)) {
    console.log('sin créditos:', st, msg.slice(0, 300)); // el motivo exacto, para poder revisarlo en los registros
    // "You have 120 credits remaining, while 350 credits are required": no es que esté en cero, es que no cabe
    const num = (re: RegExp) => { const m = msg.match(re); return m ? Number(m[1].replace(/[.,]/g, '')) : null; };
    const quedan = num(/([\d.,]*\d)\s+credits?\s+(?:remaining|left)/i), necesita = num(/([\d.,]*\d)\s+credits?\s+(?:are|is)\s+required/i);
    const deLaClave = /api[ _-]?key/i.test(msg);
    const cifras = quedan !== null ? ` Quedan ${quedan} créditos${necesita !== null ? ` y este audio necesita ${necesita}` : ''}.` : '';
    const error = deLaClave ? `Tu clave de ElevenLabs llegó a su propio tope de créditos (el de la clave, no el de la cuenta).${cifras} Se sube en elevenlabs.io → API Keys.`
      : quedan ? `Este audio no cabe en lo que queda de ElevenLabs.${cifras}` : 'ElevenLabs dice que no hay créditos suficientes para este audio.';
    return { status: 402, cuerpo: { error, sinCreditos: true, quedan, necesita, deLaClave } };
  }
  if (r.status === 401) return { status: 502, cuerpo: { error: 'La clave de ElevenLabs no sirve o no tiene permiso: revísala en los secretos' } };
  if (r.status === 429) return { status: 429, cuerpo: { error: 'ElevenLabs está ocupado, intenta en un momento' } };
  return { status: 502, cuerpo: { error: `Error de ElevenLabs (${r.status}): ${msg.slice(0, 300)}` } };
}

// ---- oír (copia: va igual en reloj/voz.ts) ----
// Pasa la voz a texto con Scribe, de ElevenLabs: contesta en 0,2 a 0,4 s (Gemini gratis tardaba de 4 a 5) y cuesta como 1 crédito.
// Con ruido o silencio devuelve vacío. Si no está seguro de lo que oyó (se probó con voz tapada por ruido), también: con esto se anota plata.
const SEGURO = -0.5; // promedio de seguridad por palabra: lo bien oído da entre 0 y -0,16; lo inventado, menos de -0,9
async function oir(b64: string, palabras: string[], pedir: typeof fetch = fetch): Promise<{ texto: string; creditos: number }> {
  const wav = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
  const f = new FormData();
  for (const [k, v] of Object.entries({ model_id: 'scribe_v2', language_code: 'es', tag_audio_events: 'false', timestamps_granularity: 'word', temperature: '0', file_format: 'pcm_s16le_16' })) f.set(k, v);
  // nombres que tiene que saber escribir (límites de la API: 50 letras, 5 palabras y sin signos)
  for (const p of new Set(palabras.map((x) => String(x).replace(/[<>{}[\]\\]/g, '').trim()).filter((x) => x.length > 1 && x.length <= 50 && x.split(/\s+/).length <= 5).slice(0, 80))) f.append('keyterms', p);
  f.set('file', new Blob([wav.slice(44)]), 'voz.pcm'); // sin el encabezado del WAV: 16 kHz, un canal
  const r = await pedir(`${API}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': Deno.env.get('ELEVENLABS_API_KEY')! }, body: f, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Scribe ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json() as { text?: string; words?: { type: string; logprob?: number }[] };
  const ps = (j.words || []).filter((w) => w.type === 'word').map((w) => w.logprob ?? 0), media = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
  const creditos = Number(r.headers.get('character-cost')) || 0;
  if (media < SEGURO) { console.log('oído dudoso', media.toFixed(2), ps.length); return { texto: '', creditos }; }
  return { texto: String(j.text || '').trim(), creditos };
}
// ---- fin de la copia ----

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  // solo con tu sesión
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return json({ error: 'Necesitas entrar con tu cuenta' }, 401);

  const clave = Deno.env.get('ELEVENLABS_API_KEY');
  if (!clave) return json({ error: 'Falta la clave de ElevenLabs (ELEVENLABS_API_KEY) en los secretos de Supabase' }, 500);

  let body: { listar?: boolean; uso?: boolean; texto?: string; voz?: string; antes?: string; despues?: string; oir?: string; palabras?: string[] };
  try { body = await req.json(); } catch { return json({ error: 'Petición mal formada' }, 400); }

  try {
    // cuántos caracteres quedan este mes (para el indicador de la app)
    if (body.uso) {
      const [x, { data: h }] = await Promise.all([cuenta(clave, u.user.id), sb.from('nexo_envios').select('total').eq('clave', `vozc-${u.user.id}-${hoyCo()}`).maybeSingle()]);
      return json({ ...x, hoy: h?.total || 0 });
    }
    // { oir: wav en base64, palabras: nombres propios } → { texto }
    if (body.oir) {
      if (body.oir.length > 3_000_000) return json({ error: 'El audio es muy largo' }, 413);
      const o = await oir(body.oir, Array.isArray(body.palabras) ? body.palabras : []);
      if (o.creditos) luego(sb.rpc('nexo_sumar', { p_clave: `vozc-${u.user.id}-${hoyCo()}`, p_n: Math.round(o.creditos) }));
      return json({ texto: o.texto });
    }
    if (body.listar) {
      const vs = await voces(clave);
      return json({ voces: vs.map((v) => ({ id: v.voice_id, nombre: v.name, tipo: v.category || '', rasgos: v.labels || {} })), porDefecto: await elegirPorDefecto(clave) });
    }

    const texto = String(body.texto || '').trim().slice(0, MAX_TEXTO);
    if (!texto) return json({ error: 'Sin texto' }, 400);

    // tope diario
    const { data: n } = await sb.rpc('nexo_sumar', { p_clave: `voz-${u.user.id}-${hoyCo()}`, p_n: 1 });
    if (Number(n) > TOPE_DIA) return json({ error: `Llegaste al tope de ${TOPE_DIA} audios por hoy` }, 429);

    const voz = body.voz || Deno.env.get('ELEVENLABS_VOZ') || await elegirPorDefecto(clave);
    if (!voz) return json({ error: 'La cuenta de ElevenLabs no tiene voces' }, 500);
    const modelo = Deno.env.get('ELEVENLABS_MODELO') || 'eleven_flash_v2_5';
    const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': clave, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      // antes y despues: lo que va pegado a este pedazo, para que la entonación siga derecho
      body: JSON.stringify({ text: texto, model_id: modelo, ...(body.antes ? { previous_text: String(body.antes).slice(-300) } : {}), ...(body.despues ? { next_text: String(body.despues).slice(0, 300) } : {}) }),
    });
    if (!r.ok) { const e = await errorDe(r); return json(e.cuerpo, e.status); }
    const creditos = Number(r.headers.get('character-cost')) || 0;
    console.log('voz', modelo, 'letras', texto.length, 'créditos', creditos || '?'); // sin el texto: es privado
    luego(sb.rpc('nexo_sumar', { p_clave: `vozc-${u.user.id}-${hoyCo()}`, p_n: Math.round(creditos) }).then(() => cuenta(clave, u.user.id)));
    // octet-stream para que la app lo reciba como archivo (blob) y no como texto
    return new Response(await r.arrayBuffer(), { headers: { ...cors, 'Content-Type': 'application/octet-stream' } });
  } catch (e) {
    const x = e as { status?: number; cuerpo?: unknown };
    if (x?.cuerpo) return json(x.cuerpo, x.status || 502);
    return json({ error: 'No pude hablar con ElevenLabs: ' + String(e).slice(0, 300) }, 502);
  }
});
