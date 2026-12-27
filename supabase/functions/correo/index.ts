// Aria · función "correo": recibe lo nuevo de la bandeja de Gmail (lo manda el script de Google que Juan instala en su
// propia cuenta), lo clasifica con Gemini y le contesta al script qué hacer con cada correo:
//   importante → estrella + etiqueta Aria/Importante, y aviso al celular
//   extracto o factura → igual que importante, y Aria guarda total, mínimo y fecha límite
//   basura (promociones, boletines, publicidad) → a la papelera (Gmail la guarda 30 días; se recupera desde Aria)
//   lo demás → nada
// Nunca va a la papelera: correo de alguien a quien Juan le ha escrito, con PDF adjunto, de plata, citas, estudio o
// seguridad, ni nada de lo que la IA no esté segura. Si Gemini falla, no se toca nada y el script lo reintenta.
// Varias cuentas: el script se instala en cada Gmail (personal, profesional, universidad, la de la mamá) con la misma
// clave y manda su dirección en "cuenta". Cada cuenta tiene nombre, modo (botar | ensayo | avisar) y si es de Juan.
// La primera cuenta toma el modo de la clave; las siguientes empiezan en "avisar" (no tocan nada hasta que Juan diga).
// No usa sesión: el script manda el encabezado x-aria-clave. Por eso va con "Verify JWT" apagado.
// Gemini gratis se queda sin cupo o se cuelga: cada intento tiene límite de tiempo y, si ninguno sirve, clasifica Claude Haiku
// (centavos al mes; se suma al gasto que muestra la app).
// Secretos: GEMINI_API_KEY, ANTHROPIC_API_KEY (respaldo), VAPID_PUBLIC y VAPID_PRIVATE (ya están). Opcional: GEMINI_MODELO, GEMINI_RESPALDO.
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk';
import { GoogleGenAI } from 'npm:@google/genai';
import webpush from 'npm:web-push@3.6.7';

function llaveServicio() {
  const clasica = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (clasica) return clasica;
  try { const j = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return Object.values(j)[0] as string; } catch { return ''; }
}
const sb = createClient(Deno.env.get('SUPABASE_URL')!, llaveServicio());
const MODELO = Deno.env.get('GEMINI_MODELO') || 'gemini-3.8-flash';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-aria-clave',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Correo = { id: string; de: string; asunto: string; fecha: string; texto: string; adjuntos?: string[]; conocido?: boolean; promo?: boolean; social?: boolean };
type Clase = { id: string; tipo: string; seguro?: number; resumen?: string; quien?: string; total?: number | null; minimo?: number | null; limite?: string | null };

// Lo que nunca se bota, diga lo que diga la IA
const PROTEGIDO = /factura|extracto|estado de cuenta|comprobante|recibo|pagaste|pago (recibido|exitoso|aprobado|realizado|pendiente)|cobro|transferencia|consignaci|desprendible|n[oó]mina|colilla|cita|entrevista|matr[ií]cula|universidad|parcial|nota[s]? final|contrase[nñ]a|c[oó]digo de (verificaci|seguridad|acceso|confirmaci)|verificaci|inicio de sesi|alerta de seguridad|acceso nuevo|domino|turno|horario|dian|impuesto|multa|embargo|demanda|citaci/i;

const PROMPT = `Eres Aria, la asistente de Juan (Bogotá, Colombia; trabaja en domicilios de Domino's, estudia ingeniería y tiene varias tarjetas de crédito: Banco de Bogotá, BBVA, Codensa, Daviplata/Davivienda, Nu y RappiCard).
Te paso correos nuevos de sus bandejas de Gmail (remitente, asunto, inicio del texto). Algunos pueden venir de una cuenta que no es de Juan (por ejemplo la de su mamá): ahí "importante" es lo que esa persona debe ver, y no los relaciones con las tarjetas de Juan.
Clasifica CADA uno:
- "importante": algo que Juan debe ver o hacer PRONTO, escrito para él: mensajes de personas reales, profesores y trámites de la universidad, su trabajo, citas, entrevistas o respuestas de empresas a las que él aplicó, cobros reales, pedidos que piden algo (devolver, recoger, confirmar), problemas con sus cuentas, y alertas de seguridad que avisan de algo que tal vez NO hizo él (inicio de sesión desconocido, "¿fuiste tú?", cambio de contraseña que no pidió).
  NO son importantes (son "normal"): confirmaciones de lo que él mismo acaba de hacer ("Recuperaste tu cuenta", "Cambiaste tu contraseña", "Se agregó tu número", inicio de sesión en un dispositivo suyo), recibos, envíos en camino sin nada que hacer.
  NO son importantes (son "basura"): alertas de empleo automáticas y "ofertas para ti" (LinkedIn, Computrabajo, Indeed, elempleo: "a strong match", "empleos que te pueden interesar"), webinars, cursos, newsletters de la universidad para todos.
  Sé exigente: en una semana normal casi nada es importante. Si dudas entre importante y normal, es normal.
- "extracto": extracto o estado de cuenta de una tarjeta de crédito. Saca total a pagar, pago mínimo y fecha límite si se ven.
- "factura": factura o cuenta de cobro de un servicio (internet, celular, luz, agua, gas, suscripción). Saca total y fecha límite si se ven.
- "basura": publicidad, promociones, ofertas, boletines, "novedades", encuestas, redes sociales, notificaciones automáticas que no piden nada.
- "normal": lo demás: comprobantes de compras y pagos que él mismo hizo ("Pagaste…", "Tu compra…", "Recibimos tu pago"), envíos ya entregados, avisos informativos, códigos de verificación viejos.
Un comprobante de pago o compra es "importante" solo si parece raro: un cargo que no reconoce, repetido, rechazado, o una compra internacional o grande que no parece suya.
Reglas: si dudas entre basura y otra cosa, NO es basura. Promociones de bancos o tiendas son basura; un cobro, un pago o un movimiento real NO.
"seguro" va de 0 a 1 (qué tan segura estás). "resumen": una frase corta en español de Colombia, en segunda persona ("Te llegó…", "Nu te recuerda…"). "quien": nombre corto del remitente (persona, banco o empresa).
Montos en pesos como número (sin puntos). Fecha como AAAA-MM-DD.
Responde SOLO JSON: {"r":[{"id":"…","tipo":"importante|extracto|factura|basura|normal","seguro":0.9,"resumen":"…","quien":"…","total":null,"minimo":null,"limite":null}]}`;

const conLimite = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`Se demoró más de ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t));
};
let modelos: string[] | null = null;
async function modelosGemini(ai: GoogleGenAI) {
  if (modelos) return modelos;
  const fijo = (Deno.env.get('GEMINI_RESPALDO') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hallados: string[] = [];
  try {
    for await (const m of (await ai.models.list()) as AsyncIterable<{ name?: string }>) {
      const n = (m.name || '').replace(/^models\//, '');
      if (/^gemini-[\d.]+-flash(-lite)?$/.test(n) && n !== MODELO) hallados.push(n);
    }
  } catch { /* sin lista, solo los fijos */ }
  hallados.sort((a, b) => (parseFloat(b.split('-')[1]) || 0) - (parseFloat(a.split('-')[1]) || 0));
  modelos = [MODELO, ...fijo, ...hallados.filter((n) => !fijo.includes(n))].slice(0, 4);
  return modelos;
}

async function clasificar(correos: Correo[], cuenta: string, cobrar: (u: Anthropic.Usage) => PromiseLike<unknown>): Promise<Clase[]> {
  const ai = new GoogleGenAI({ apiKey: Deno.env.get('GEMINI_API_KEY')! });
  const texto = correos.map((c) => [
    `id: ${c.id}`, `cuenta: ${cuenta}`, `de: ${c.de}`, `asunto: ${c.asunto}`,
    `pista de Gmail: ${c.promo ? 'promociones' : c.social ? 'redes sociales' : 'principal'}${c.conocido ? ' · Juan le ha escrito a este remitente' : ''}`,
    c.adjuntos?.length ? `adjuntos: ${c.adjuntos.slice(0, 5).join(', ')}` : '',
    `texto: ${String(c.texto || '').replace(/\s+/g, ' ').slice(0, 700)}`,
  ].filter(Boolean).join('\n')).join('\n---\n');
  const leer = (t: string) => { const r = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)).r; if (!Array.isArray(r)) throw new Error('Respuesta sin lista'); return r as Clase[]; };
  let ultimo: unknown;
  const empezo = Date.now();
  for (const m of await modelosGemini(ai)) {
    if (Date.now() - empezo > 45_000) break; // la función se corta a los 150 s: hay que dejarle tiempo a Claude
    try {
      const r = await conLimite(ai.models.generateContent({
        model: m,
        contents: [{ role: 'user', parts: [{ text: texto }] }],
        config: { systemInstruction: PROMPT, responseMimeType: 'application/json', maxOutputTokens: 8000, ...(/^gemini-3/.test(m) ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}) },
      } as Parameters<typeof ai.models.generateContent>[0]), 25_000);
      return leer(r.text || '');
    } catch (e) { ultimo = e; console.warn('gemini', m, String(e).slice(0, 120)); }
  }
  if (!Deno.env.get('ANTHROPIC_API_KEY')) throw ultimo;
  const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY'), timeout: 60_000, maxRetries: 0 });
  const r = await claude.messages.create({
    model: 'claude-haiku-5-5', max_tokens: 12000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
    system: PROMPT, messages: [{ role: 'user', content: texto }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  await cobrar(r.usage);
  console.log('correo con Claude:', correos.length, 'correos');
  return leer(r.content.map((b) => (b.type === 'text' ? b.text : '')).join(''));
}

async function avisar(uid: string, titulo: string, texto: string) {
  const pub = Deno.env.get('VAPID_PUBLIC'), priv = Deno.env.get('VAPID_PRIVATE');
  if (!pub || !priv) return;
  webpush.setVapidDetails('https://montealegrejj.github.io/nexo/', pub, priv);
  const { data: subs } = await sb.from('nexo_push').select('endpoint, sub').eq('user_id', uid);
  for (const s of subs || []) {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ id: 'correo-' + Date.now(), titulo, texto, url: '#correo' }), { TTL: 12 * 3600, urgency: 'normal' }); }
    catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from('nexo_push').delete().eq('endpoint', s.endpoint);
    }
  }
}

const num = (x: unknown) => { const n = Number(String(x ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') return json({ ok: true, que: 'Aria · correo' });
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405);

  const clave = (req.headers.get('x-aria-clave') || '').trim();
  if (clave.length < 20) return json({ error: 'Falta la clave de Aria (ARIA_CLAVE en el script)' }, 401);
  const { data: ll } = await sb.from('nexo_correo_llaves').select('user_id, modo').eq('clave', clave).maybeSingle();
  if (!ll) return json({ error: 'Esa clave no es de Aria: cópiala otra vez desde la app (Correo → Configurar)' }, 401);
  const uid = ll.user_id as string;

  let p: { correos?: Correo[]; cuenta?: string };
  try { p = await req.json(); } catch { return json({ error: 'JSON mal formado' }, 400); }
  const correos = (Array.isArray(p.correos) ? p.correos : []).filter((c) => c && c.id).slice(0, 60);
  const ahoraIso = new Date().toISOString();
  await sb.from('nexo_correo_llaves').update({ ultimo: ahoraIso }).eq('clave', clave);

  // la cuenta de Gmail que manda (la crea la primera vez)
  const dir = String(p.cuenta || 'principal').trim().toLowerCase().slice(0, 200);
  let { data: cu } = await sb.from('nexo_correo_cuentas').select('cuenta, nombre, modo, propia').eq('user_id', uid).eq('cuenta', dir).maybeSingle();
  if (!cu) {
    const { count } = await sb.from('nexo_correo_cuentas').select('cuenta', { count: 'exact', head: true }).eq('user_id', uid);
    cu = { cuenta: dir, nombre: count ? dir.split('@')[0] : 'Personal', modo: count ? 'avisar' : (ll.modo as string) || 'botar', propia: true };
    await sb.from('nexo_correo_cuentas').upsert({ user_id: uid, ...cu, ultimo: ahoraIso });
  } else await sb.from('nexo_correo_cuentas').update({ ultimo: ahoraIso }).eq('user_id', uid).eq('cuenta', dir);
  const modo = cu.modo as string, nombre = (cu.nombre as string) || dir, propia = cu.propia !== false;

  // lo que se pidió recuperar desde la app (el script lo saca de la papelera)
  const { data: rec } = await sb.from('nexo_correos').select('id').eq('user_id', uid).eq('accion', 'recuperar');
  const recuperar = (rec || []).map((r) => r.id as string);
  if (recuperar.length) await sb.from('nexo_correos').update({ accion: 'recuperado' }).eq('user_id', uid).in('id', recuperar);

  if (!correos.length) return json({ acciones: [], recuperar, modo, cuenta: nombre });

  // los que ya se revisaron antes (por si el script los manda otra vez)
  const { data: ya } = await sb.from('nexo_correos').select('id, accion, tipo').eq('user_id', uid).in('id', correos.map((c) => c.id));
  const vistos = new Map((ya || []).map((r) => [r.id as string, r]));
  const nuevos = correos.filter((c) => !vistos.has(c.id));

  let clases: Clase[] = [];
  if (nuevos.length) {
    try { clases = await clasificar(nuevos, `${nombre}${propia ? ' (de Juan)' : ' (NO es de Juan)'}`, async (u) => {
      // millonésimas de dólar de Haiku: 0,1 por token que entra y 0,5 por token que sale
      const { error } = await sb.rpc('nexo_sumar', { p_clave: `gasto-${uid}-${new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7)}`, p_n: Math.round(u.input_tokens * 0.1 + u.output_tokens * 0.5) });
      if (error) console.error('gasto', error.message);
    }); }
    catch (e) { console.error('correo sin clasificar', String(e).slice(0, 300)); return json({ reintentar: true, error: 'La IA no respondió; se intenta en la próxima vuelta', recuperar, modo }, 200); }
  }
  const porId = new Map(clases.map((c) => [String(c.id), c]));
  const ahora = Date.now();
  const filas = [], acciones: { id: string; accion: string; tipo: string }[] = [], avisos: string[] = [];
  for (const c of correos) {
    const v = vistos.get(c.id);
    if (v) { acciones.push({ id: c.id, accion: v.accion === 'recuperado' ? 'nada' : v.accion, tipo: v.tipo }); continue; }
    const k = porId.get(c.id);
    if (!k) continue; // la IA no lo devolvió: se queda sin etiqueta y vuelve en la próxima vuelta
    const tipo = ['importante', 'extracto', 'factura', 'basura', 'normal'].includes(k.tipo) ? k.tipo : 'normal';
    const pdf = (c.adjuntos || []).some((a) => /\.pdf$/i.test(a));
    const protegido = !!c.conocido || pdf || PROTEGIDO.test(`${c.asunto} ${String(c.texto || '').slice(0, 400)}`);
    let accion = 'nada';
    if (tipo === 'importante' || tipo === 'extracto' || tipo === 'factura') accion = 'importante';
    else if (tipo === 'basura' && !protegido && (k.seguro ?? 0) >= 0.8 && modo !== 'avisar') accion = modo === 'botar' ? 'papelera' : 'marcar';
    const dato = tipo === 'extracto' || tipo === 'factura' ? { total: num(k.total), minimo: num(k.minimo), limite: /^\d{4}-\d{2}-\d{2}$/.test(String(k.limite)) ? k.limite : null, quien: k.quien || null } : { quien: k.quien || null };
    filas.push({ user_id: uid, id: c.id, cuenta: dir, de: String(c.de || '').slice(0, 200), asunto: String(c.asunto || '').slice(0, 300), fecha: c.fecha || null, tipo, resumen: String(k.resumen || '').slice(0, 300), dato, accion, leido: accion !== 'importante' });
    acciones.push({ id: c.id, accion, tipo });
    // aviso solo de lo reciente (la primera vuelta revisa una semana y no debe llenar el celular)
    if (accion === 'importante' && ahora - Date.parse(c.fecha || '') < 36 * 3600e3) avisos.push(`${propia ? '' : nombre + ': '}${k.resumen || `${k.quien || c.de}: ${c.asunto}`}`);
  }
  if (filas.length) {
    const { error } = await sb.from('nexo_correos').upsert(filas);
    if (error) return json({ reintentar: true, error: error.message, recuperar, modo }, 200);
  }
  const de = propia ? '' : ` de ${nombre}`;
  if (avisos.length) await avisar(uid, avisos.length === 1 ? `Aria · correo importante${de}` : `Aria · ${avisos.length} correos importantes${de}`,avisos.slice(0, 4).join('\n'));
  await sb.from('nexo_correos').delete().eq('user_id', uid).lt('recibido', new Date(ahora - 35 * 864e5).toISOString());
  return json({ acciones, recuperar, modo, cuenta: nombre, revisados: filas.length });
});
