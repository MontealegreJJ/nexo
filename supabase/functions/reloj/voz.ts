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
