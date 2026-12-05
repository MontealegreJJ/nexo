// Nexo · función "aria": el puente entre la app y Claude.
// La app manda la conversación (system + herramientas + mensajes); aquí se pone la clave, el modelo y los límites,
// y se devuelve la respuesta tal cual. Las herramientas las ejecuta la app (así todo se guarda y sincroniza como siempre).
// Secretos: ANTHROPIC_API_KEY (obligatorio) y ARIA_MODELO (opcional; por defecto claude-opus-5-5).
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());
const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
const MODELO = Deno.env.get('ARIA_MODELO') || 'claude-opus-5-5';
const TOPE_DIA = 300; // llamadas por día, para que un error no se coma los créditos

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Falta la clave de Claude (ANTHROPIC_API_KEY) en los secretos de Supabase' }, 500);

  // solo con tu sesión
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return json({ error: 'Necesitas entrar con tu cuenta' }, 401);

  const crudo = await req.text();
  if (crudo.length > 600_000) return json({ error: 'La conversación de hoy está muy larga: empieza una nueva' }, 413);
  let body: { system?: unknown; tools?: unknown; messages?: unknown };
  try { body = JSON.parse(crudo); } catch { return json({ error: 'Petición mal formada' }, 400); }
  if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: 'Sin mensajes' }, 400);

  // tope diario (hora de Colombia)
  const dia = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  const clave = `aria-${u.user.id}-${dia}`;
  const { data: uso } = await sb.from('nexo_envios').select('total').eq('clave', clave).maybeSingle();
  const n = (uso?.total || 0) + 1;
  if (n > TOPE_DIA) return json({ error: `Llegaste al tope de ${TOPE_DIA} mensajes por hoy` }, 429);
  await sb.from('nexo_envios').upsert({ clave, total: n });

  const conFallback = !MODELO.startsWith('claude-haiku');
  try {
    const r = await claude.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: [...(conFallback ? ['server-side-fallback-2026-07-01'] : []), 'thinking-binding-controls-2026-08-01'],
      ...(conFallback ? { fallbacks: 'default' } : {}),
      // si algo del historial no cuadra, se descarta ese razonamiento en vez de fallar
      thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
      output_config: { effort: 'low' },
      cache_control: { type: 'ephemeral' },
      system: body.system as string,
      tools: (body.tools || []) as Anthropic.Beta.BetaToolUnion[],
      messages: body.messages as Anthropic.Beta.BetaMessageParam[],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    return json({ content: r.content, stop_reason: r.stop_reason, stop_details: r.stop_details ?? null, usage: r.usage, model: r.model });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'La clave de Claude no sirve: revísala en los secretos' }, 502);
    if (e instanceof Anthropic.PermissionDeniedError) return json({ error: 'La cuenta de Claude no tiene permiso (¿sin créditos?)' }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Claude está ocupado, intenta en un momento' }, 429);
    if (e instanceof Anthropic.BadRequestError) return json({ error: 'Claude rechazó la petición: ' + e.message }, 400);
    if (e instanceof Anthropic.APIError) return json({ error: `Error de Claude (${e.status}): ${e.message}` }, 502);
    return json({ error: 'No pude hablar con Claude: ' + String(e) }, 502);
  }
});
