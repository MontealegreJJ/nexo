// Aria · función "telegram": hablarle a Aria por Telegram, con texto o notas de voz.
// Solo es la puerta: cada mensaje se lo pasa a la función "reloj" (misma Aria, misma charla, mismos datos) y devuelve la respuesta.
//
// Seguridad (Verify JWT apagado, porque quien llama es Telegram):
//  - Telegram manda en cada aviso un secreto que solo él y esta función conocen; sin eso no se atiende.
//  - Cada chat tiene su propia llave, que se calcula aquí y nunca se guarda ni sale. Sirve solo cuando Juan la vincula escribiendo
//    en la app (Ajustes → Aria en el reloj, el widget y Telegram) el código de 6 números. Con un Telegram vinculado, a los demás se les dice que es privada.
//  - Solo chats privados: en grupos no contesta.
// Secretos: TELEGRAM_TOKEN (el que da @BotFather; lo pega Juan). Notas de voz: ELEVENLABS_API_KEY.
// Para conectarla: GET ?instalar=1 (le dice a Telegram a dónde avisar; se puede repetir sin problema).
import { createClient } from 'npm:@supabase/supabase-js@2';
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const URL_SB = Deno.env.get('SUPABASE_URL')!, SERVICIO = llaveServicio(), sb = createClient(URL_SB, SERVICIO);
const TOKEN = () => (Deno.env.get('TELEGRAM_TOKEN') || '').trim();
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function firma(t: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICIO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(t)));
}
const secreto = () => firma('telegram-aviso:' + TOKEN()), llaveDe = (chat: number) => firma('telegram-chat:' + chat);
const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

/** Llama a Telegram. Los errores nunca llevan la dirección, porque ahí va el token. */
async function tg(metodo: string, datos: Record<string, unknown>) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    if (!j.ok) console.error('telegram', metodo, j.error_code, String(j.description || '').slice(0, 150));
    return j;
  } catch (e) { console.error('telegram', metodo, (e as Error).name); return { ok: false }; }
}
async function reloj(llave: string, cuerpo: Record<string, unknown>) {
  const r = await fetch(`${URL_SB}/functions/v1/reloj`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-aria-reloj': llave }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(120000) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) } as { status: number; texto?: string; error?: string; codigo?: string; vinculado?: boolean; acciones?: { titulo?: string; detalle?: string }[] };
}

/** Nota de voz (ogg de Telegram) → texto, con ElevenLabs. '' = no se entendió; null = no se pudo oír. */
async function oir(archivo: string, user: string): Promise<string | null> {
  const clave = Deno.env.get('ELEVENLABS_API_KEY');
  if (!clave) return null;
  const a = await tg('getFile', { file_id: archivo });
  if (!a.ok) return null;
  try {
    const audio = await fetch(`https://api.telegram.org/file/bot${TOKEN()}/${a.result.file_path}`, { signal: AbortSignal.timeout(20000) });
    if (!audio.ok) return null;
    const { data } = await sb.from('nexo_datos').select('tarjetas:datos->tarjetas, deudas:datos->deudas').eq('user_id', user).maybeSingle();
    const palabras = ['Aria', 'Daviplata', 'Nequi', 'Picap', "Domino's", 'Rappi', 'DiDi', 'Mercado Libre', 'Kennedy', 'Discord', 'YouTube', 'PhoneBox',
      ...((data?.tarjetas || []) as { nombre?: string }[]).map((t) => t.nombre), ...((data?.deudas || []) as { persona?: string }[]).map((d) => d.persona)];
    const f = new FormData();
    for (const [k, v] of Object.entries({ model_id: 'scribe_v2', language_code: 'es', tag_audio_events: 'false', timestamps_granularity: 'word', temperature: '0' })) f.set(k, v);
    for (const p of new Set(palabras.map((x) => String(x || '').replace(/[<>{}[\]\\]/g, '').trim()).filter((x) => x.length > 1 && x.length <= 50 && x.split(/\s+/).length <= 5).slice(0, 80))) f.append('keyterms', p);
    f.set('file', new Blob([await audio.arrayBuffer()], { type: 'audio/ogg' }), 'nota.ogg');
    const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': clave }, body: f, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.error('Scribe', r.status, (await r.text()).slice(0, 200)); return null; }
    const j = await r.json() as { text?: string; words?: { type: string; logprob?: number }[] };
    const creditos = Number(r.headers.get('character-cost')) || 0;
    if (creditos) await sb.rpc('nexo_sumar', { p_clave: `vozc-${user}-${new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)}`, p_n: Math.round(creditos) });
    const ps = (j.words || []).filter((w) => w.type === 'word').map((w) => w.logprob ?? 0);
    return ps.length && ps.reduce((x, y) => x + y, 0) / ps.length < -0.5 ? '' : String(j.text || '').trim(); // muy dudoso: mejor preguntar que inventar
  } catch (e) { console.error('oír', (e as Error).name); return null; }
}

type Mensaje = { chat: { id: number; type: string }; from?: { is_bot?: boolean }; text?: string; voice?: { file_id: string; duration?: number }; audio?: { file_id: string; duration?: number } };
async function atender(m: Mensaje) {
  const chat = m.chat.id, di = (text: string) => tg('sendMessage', { chat_id: chat, text: text.slice(0, 4000), link_preview_options: { is_disabled: true } });
  const llave = await llaveDe(chat);
  const { data: fila } = await sb.from('nexo_relojes').select('id, user_id').eq('hash', await sha256(llave)).maybeSingle();
  if (!fila?.user_id) {
    const { data: ya } = await sb.from('nexo_relojes').select('id').eq('nombre', 'Telegram').not('user_id', 'is', null).limit(1);
    if (ya?.length) return di('Esta Aria es privada.');
    const c = await reloj(llave, { accion: 'pedir_codigo', nombre: 'Telegram' });
    return di(c.codigo ? `Hola, soy Aria. Para saber que eres tú, abre la app de Aria → Ajustes → "Aria en el reloj, el widget y Telegram" y escribe este código:\n\n${c.codigo}\n\nSirve por 10 minutos. Si se vence, escríbeme otra vez.` : c.error || 'No pude crear el código. Intenta en unos minutos.');
  }
  let texto = String(m.text || '').trim();
  const voz = m.voice || m.audio;
  if (/^\/start\b/.test(texto)) return di('Listo, ya estamos conectados. Escríbeme o mándame una nota de voz: "25 mil almuerzo nu", "¿qué tengo mañana?", "recuérdame llamar al banco a las 3".');
  if (!texto && !voz) return di('Por aquí entiendo texto y notas de voz. Las fotos, por ahora, en la app.');
  tg('sendChatAction', { chat_id: chat, action: 'typing' });
  const escribe = setInterval(() => tg('sendChatAction', { chat_id: chat, action: 'typing' }), 4500); // Telegram lo quita a los 5 segundos
  try {
    let oido = '';
    if (!texto) {
      if ((voz!.duration || 0) > 120) return await di('Esa nota es muy larga. Mándamela de menos de 2 minutos.');
      const t = await oir(voz!.file_id, fila.user_id);
      if (t === null) return await di('No pude oír la nota de voz. ¿Me lo escribes?');
      if (!t) return await di('No te oí bien. ¿Me lo repites?');
      texto = t; oido = `🎙 ${t}\n\n`; // para que vea qué se entendió
    }
    const r = await reloj(llave, { accion: 'hablar', soy: 'telegram', texto });
    const hechos = (r.acciones || []).filter((a) => a.titulo && a.detalle).map((a) => `✓ ${a.titulo}: ${a.detalle}`);
    await di(oido + [r.texto || r.error || 'No pude contestarte. Intenta otra vez.', hechos.join('\n')].filter(Boolean).join('\n\n'));
  } catch (e) { console.error('atender', (e as Error).name); await di('Me demoré demasiado y no pude terminar. Mira en la app si quedó, antes de repetirlo.'); }
  finally { clearInterval(escribe); }
}

Deno.serve(async (req) => {
  if (!TOKEN()) return json({ ok: false, falta: 'TELEGRAM_TOKEN' }, 503);
  if (req.method === 'GET') {
    if (!new URL(req.url).searchParams.has('instalar')) return json({ ok: true, servicio: 'Aria Telegram' });
    const yo = await tg('getMe', {});
    if (!yo.ok) return json({ ok: false, error: 'Telegram no acepta el token' }, 502);
    const w = await tg('setWebhook', { url: `${URL_SB}/functions/v1/telegram`, secret_token: await secreto(), allowed_updates: ['message'], max_connections: 5 });
    return json({ ok: w.ok === true, bot: yo.result.username });
  }
  if (req.headers.get('x-telegram-bot-api-secret-token') !== await secreto()) return json({ error: 'No autorizado' }, 401);
  const u = await req.json().catch(() => null) as { update_id?: number; message?: Mensaje } | null, m = u?.message;
  if (!m || m.chat?.type !== 'private' || m.from?.is_bot) return json({ ok: true });
  // si Telegram repite un aviso, no se anota dos veces
  const { data: n } = await sb.rpc('nexo_sumar', { p_clave: `tg-${u!.update_id}`, p_n: 1 });
  if (Number(n) > 1) return json({ ok: true });
  EdgeRuntime.waitUntil((async () => {
    await atender(m).catch((e) => console.error('telegram', (e as Error).name));
    await sb.from('nexo_envios').delete().like('clave', 'tg-%').lt('creado', new Date(Date.now() - 2 * 864e5).toISOString());
  })());
  return json({ ok: true }); // se contesta de una: si no, Telegram vuelve a mandar el mensaje
});
