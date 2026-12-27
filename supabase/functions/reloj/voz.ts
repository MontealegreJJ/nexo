import { U } from './texto.js';

// La voz natural de Aria (ElevenLabs) para el reloj, la burbuja y el PhoneBox: la misma que Juan escogió en la app.
// El aparato pide { accion: 'voz', texto, parte }: lo largo va en dos partes, para que suene la primera mientras llega la otra.
// Responde mp3; en el encabezado x-resto va lo que falta por decir (vacío si ya es todo). Si algo falla responde JSON con error y el aparato habla con la voz de Android.
const API = 'https://api.elevenlabs.io/v1';
const TOPE_DIA = 300; // audios por día, compartido con la función "voz"
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
// deno-lint-ignore no-explicit-any
type Sb = any;
type AjAria = { motorVoz?: string; vozEleven?: string } | null | undefined;

/** El id de la voz que usan los aparatos, o null si Juan prefiere la del celular. */
export function vozDe(aria: AjAria): string | null {
  if (aria?.motorVoz !== 'eleven' || !Deno.env.get('ELEVENLABS_API_KEY')) return null;
  return aria.vozEleven || Deno.env.get('ELEVENLABS_VOZ') || null;
}
// ---- oír (copia: va igual en voz/index.ts) ----
// Pasa la voz a texto con Scribe, de ElevenLabs: contesta en 0,2 a 0,4 s (Gemini gratis tardaba de 4 a 5) y cuesta como 1 crédito.
// Con ruido o silencio devuelve vacío. Si no está seguro de lo que oyó (se probó con voz tapada por ruido), también: con esto se anota plata.
const SEGURO = -0.5; // promedio de seguridad por palabra: lo bien oído da entre 0 y -0,16; lo inventado, menos de -0,9
export async function oir(b64: string, palabras: string[], pedir: typeof fetch = fetch): Promise<{ texto: string; creditos: number }> {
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

export async function darVoz(sb: Sb, user: string, dia: string, aria: AjAria, crudo: string, parte: number, cors: Record<string, string>, pedir: typeof fetch = fetch): Promise<Response> {
  const mal = (error: string, status: number, mas = {}) => new Response(JSON.stringify({ error, ...mas }), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  const voz = vozDe(aria);
  if (!voz) return mal('La voz natural está apagada en Ajustes', 409);
  const partes = U.partirVoz(U.paraDecir(crudo).slice(0, 1500)) as string[], texto = partes[parte];
  if (!texto) return mal('Sin texto', 400);
  const clave = Deno.env.get('ELEVENLABS_API_KEY')!, cabeza = { 'xi-api-key': clave };
  const { data: n } = await sb.rpc('nexo_sumar', { p_clave: `voz-${user}-${dia}`, p_n: 1 });
  if (Number(n) > TOPE_DIA) return mal(`Llegaste al tope de ${TOPE_DIA} audios por hoy`, 429);
  const r = await pedir(`${API}/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_64`, {
    method: 'POST', headers: { ...cabeza, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text: texto, model_id: Deno.env.get('ELEVENLABS_MODELO') || 'eleven_flash_v2_5', ...(parte ? { previous_text: partes[parte - 1].slice(-300) } : {}), ...(partes[parte + 1] ? { next_text: partes[parte + 1].slice(0, 300) } : {}) }),
  });
  if (!r.ok) {
    const t = (await r.text()).slice(0, 300);
    console.log('voz aparato', r.status, t);
    return mal('ElevenLabs no pudo hacer el audio', r.status === 429 ? 429 : 502, { sinCreditos: /quota|credits/i.test(t) });
  }
  const creditos = Number(r.headers.get('character-cost')) || 0;
  console.log('voz aparato letras', texto.length, 'créditos', creditos || '?');
  // lo gastado se anota después de contestar, para no hacer esperar
  EdgeRuntime.waitUntil((async () => {
    await sb.rpc('nexo_sumar', { p_clave: `vozc-${user}-${dia}`, p_n: Math.round(creditos) });
    const s = await pedir(`${API}/user/subscription`, { headers: cabeza });
    const j = s.ok ? await s.json() : null;
    if (j?.character_limit) await sb.from('nexo_envios').upsert([{ clave: `vozu-${user}`, total: j.character_count }, { clave: `vozl-${user}`, total: j.character_limit }, { clave: `vozr-${user}`, total: j.next_character_count_reset_unix }]);
  })().catch((e) => console.error('voz aparato', e)));
  return new Response(await r.arrayBuffer(), { headers: { ...cors, 'Content-Type': 'audio/mpeg', 'x-resto': encodeURIComponent(partes.slice(parte + 1).join(' ')) } });
}
