// Aria · función "aria": el puente entre la app y la IA (Claude o Gemini).
// La app manda siempre la conversación en un solo formato (system + herramientas + mensajes, al estilo de Claude);
// aquí se pone la clave, se traduce si el cerebro es Gemini y se devuelve la respuesta en ese mismo formato.
// Las herramientas las ejecuta la app (así todo se guarda y sincroniza como siempre).
// Secretos: ANTHROPIC_API_KEY y/o GEMINI_API_KEY. Opcionales: ARIA_MODELO (Claude) y GEMINI_MODELO.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { GoogleGenAI } from 'npm:@google/genai';
import { createClient } from 'npm:@supabase/supabase-js@2';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());
const MODELO = Deno.env.get('ARIA_MODELO') || 'claude-opus-5-5';
const MODELO_GEMINI = Deno.env.get('GEMINI_MODELO') || 'gemini-3.8-flash';
const TOPE_DIA = 300; // llamadas por día, para que un error no se coma los créditos

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Bloque = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; is_error?: boolean };
type Msg = { role: 'user' | 'assistant'; content: string | Bloque[]; _gemini?: { role: string; parts: unknown[] } };
type Herr = { name: string; description: string; input_schema: { properties?: Record<string, unknown> } };

// ---------- Claude ----------
async function conClaude(system: string, tools: Herr[], messages: Msg[]) {
  const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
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
      system,
      tools: tools as unknown as Anthropic.Beta.BetaToolUnion[],
      messages: messages.map((m) => ({ role: m.role, content: m.content })) as Anthropic.Beta.BetaMessageParam[],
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
}

// ---------- Gemini: traduce del formato de Claude y de vuelta ----------
const sinId = (id?: string) => !id || id.startsWith('gx_');
async function conGemini(system: string, tools: Herr[], messages: Msg[]) {
  const ai = new GoogleGenAI({ apiKey: Deno.env.get('GEMINI_API_KEY')! });
  const nombres: Record<string, string> = {};
  const contents = messages.map((m) => {
    // la respuesta de Gemini se guarda tal cual (con sus firmas de razonamiento) y se devuelve igual
    if (m.role === 'assistant' && m._gemini?.parts) {
      for (const b of (m.content as Bloque[]) || []) if (b.type === 'tool_use' && b.id) nombres[b.id] = b.name!;
      return m._gemini;
    }
    const bloques: Bloque[] = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content;
    const parts: unknown[] = [];
    for (const b of bloques) {
      if (b.type === 'text' && b.text) parts.push({ text: b.text });
      else if (b.type === 'tool_use') { nombres[b.id!] = b.name!; parts.push({ functionCall: { ...(sinId(b.id) ? {} : { id: b.id }), name: b.name, args: b.input || {} } }); }
      else if (b.type === 'tool_result') {
        const texto = typeof b.content === 'string' ? b.content : JSON.stringify(b.content);
        parts.push({ functionResponse: { ...(sinId(b.tool_use_id) ? {} : { id: b.tool_use_id }), name: nombres[b.tool_use_id!] || 'herramienta', response: b.is_error ? { error: texto } : { resultado: texto } } });
      }
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
  const declaraciones = tools.map((t) => ({
    name: t.name, description: t.description,
    ...(t.input_schema?.properties && Object.keys(t.input_schema.properties).length ? { parametersJsonSchema: t.input_schema } : {}),
  }));
  try {
    const r = await ai.models.generateContent({
      model: MODELO_GEMINI,
      contents,
      config: { systemInstruction: system, tools: [{ functionDeclarations: declaraciones }], maxOutputTokens: 8000 },
    } as Parameters<typeof ai.models.generateContent>[0]);
    const cand = r.candidates?.[0];
    const parts = (cand?.content?.parts || []) as { text?: string; thought?: boolean; functionCall?: { id?: string; name: string; args?: unknown } }[];
    const content: Bloque[] = [];
    for (const p of parts) {
      if (p.functionCall) content.push({ type: 'tool_use', id: p.functionCall.id || 'gx_' + crypto.randomUUID().slice(0, 8), name: p.functionCall.name, input: p.functionCall.args || {} });
      else if (p.text && !p.thought) content.push({ type: 'text', text: p.text });
    }
    const fin = String(cand?.finishReason || '');
    const stop_reason = content.some((b) => b.type === 'tool_use') ? 'tool_use'
      : fin === 'MAX_TOKENS' ? 'max_tokens'
      : /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(fin) || (!cand && r.promptFeedback?.blockReason) ? 'refusal' : 'end_turn';
    const u = r.usageMetadata || {};
    return json({
      content, stop_reason, model: MODELO_GEMINI,
      usage: { input_tokens: u.promptTokenCount || 0, cache_read_input_tokens: u.cachedContentTokenCount || 0, output_tokens: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) },
      _gemini: cand?.content ? { role: 'model', parts: cand.content.parts || [] } : null,
    });
  } catch (e) {
    const msg = String((e as Error)?.message || e);
    const st = (e as { status?: number }).status;
    if (st === 429 || /RESOURCE_EXHAUSTED|429/.test(msg)) return json({ error: 'Gemini llegó a su límite gratis por ahora: intenta en un rato o usa el modo básico' }, 429);
    if (/API key|API_KEY_INVALID|PERMISSION_DENIED|401|403/.test(msg)) return json({ error: 'La clave de Gemini no sirve: revísala en los secretos' }, 502);
    return json({ error: 'Error de Gemini: ' + msg.slice(0, 400) }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  // solo con tu sesión
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return json({ error: 'Necesitas entrar con tu cuenta' }, 401);

  const crudo = await req.text();
  if (crudo.length > 600_000) return json({ error: 'La conversación de hoy está muy larga: empieza una nueva' }, 413);
  let body: { proveedor?: string; system?: string; tools?: Herr[]; messages?: Msg[] };
  try { body = JSON.parse(crudo); } catch { return json({ error: 'Petición mal formada' }, 400); }
  if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: 'Sin mensajes' }, 400);
  const gemini = body.proveedor === 'gemini';
  if (gemini && !Deno.env.get('GEMINI_API_KEY')) return json({ error: 'Falta la clave de Gemini (GEMINI_API_KEY) en los secretos de Supabase' }, 500);
  if (!gemini && !Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Falta la clave de Claude (ANTHROPIC_API_KEY) en los secretos de Supabase' }, 500);

  // tope diario (hora de Colombia)
  const dia = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  const clave = `aria-${u.user.id}-${dia}`;
  const { data: uso } = await sb.from('nexo_envios').select('total').eq('clave', clave).maybeSingle();
  const n = (uso?.total || 0) + 1;
  if (n > TOPE_DIA) return json({ error: `Llegaste al tope de ${TOPE_DIA} mensajes por hoy` }, 429);
  await sb.from('nexo_envios').upsert({ clave, total: n });

  return gemini ? conGemini(body.system || '', body.tools || [], body.messages) : conClaude(body.system || '', body.tools || [], body.messages);
});
