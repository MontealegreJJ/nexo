// Aria · función "correo": recibe lo nuevo de la bandeja de Gmail (lo manda el script de Google que Juan instala en su
// propia cuenta), lo clasifica (la IA del PC de Juan si está prendido; si no, Gemini) y le contesta al script qué hacer con cada correo:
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
// Primero la IA local del PC (nexo_ordenes, para = 'ia'; la atiende AriaWidget con Ollama): no gasta cupo. Si el PC está
// apagado, ocupado (un juego) o contesta mal, sigue Gemini gratis. Nunca Claude: Juan no quiere gastar los créditos de Claude en correos (27 dic). Cada intento tiene límite de tiempo y, si
// ningún modelo tiene cupo, los correos esperan a la próxima vuelta del script.
// Extractos en PDF: la respuesta trae "pedir" (correos de extracto de una cuenta de Juan cuyo PDF falta) y el script manda el
// PDF, cerrado con su clave, en {extracto}. Queda en nexo_extractos hasta que el PC lo lee y lo borra: aquí no se abre ni pasa
// por ninguna IA. El PC avisa con {extracto_leido} y de aquí sale el aviso al celular.
// Secretos: GEMINI_API_KEY, VAPID_PUBLIC y VAPID_PRIVATE (ya están). Opcional: GEMINI_MODELO, GEMINI_RESPALDO.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai';
import webpush from 'npm:web-push@3.6.7';
import { avisoMovs, leerMov, pendientes, sinLeer } from './bancos.js'; // copia idéntica de js/bancos.js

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
  // dos normales y dos Lite: cada modelo tiene su propio cupo gratis
  const otros = hallados.filter((n) => !fijo.includes(n)), lite = otros.filter((n) => n.endsWith('-lite'));
  modelos = [...new Set([MODELO, ...fijo, ...otros.filter((n) => !n.endsWith('-lite')).slice(0, 1), ...lite.slice(0, 2)])];
  return modelos;
}

const comoTexto = (correos: Correo[], cuenta: string, id = (c: Correo, _i: number) => c.id) => correos.map((c, i) => [
    `id: ${id(c, i)}`, `cuenta: ${cuenta}`, `de: ${c.de}`, `asunto: ${c.asunto}`,
    `pista de Gmail: ${c.promo ? 'promociones' : c.social ? 'redes sociales' : 'principal'}${c.conocido ? ' · Juan le ha escrito a este remitente' : ''}`,
    c.adjuntos?.length ? `adjuntos: ${c.adjuntos.slice(0, 5).join(', ')}` : '',
    `texto: ${String(c.texto || '').replace(/\s+/g, ' ').slice(0, 700)}`,
  ].filter(Boolean).join('\n')).join('\n---\n');
const leer = (t: string) => { const r = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)).r; if (!Array.isArray(r)) throw new Error('Respuesta sin lista'); return r as Clase[]; };

// ---------- la IA del PC ----------
const TANDA = 10, TOMAR_MS = 6000, PC_MS = 45000; // el script de Google no espera mucho más de un minuto
const cad = { type: 'string' };
const FORMATO = { type: 'object', required: ['r'], properties: { r: { type: 'array', items: { type: 'object', required: ['id', 'tipo', 'seguro', 'resumen', 'quien', 'total', 'minimo', 'limite'], properties: {
  id: cad, tipo: { type: 'string', enum: ['importante', 'extracto', 'factura', 'basura', 'normal'] }, seguro: { type: 'number' }, resumen: cad, quien: cad, total: cad, minimo: cad, limite: cad } } } } };
// el modelo local se enreda al convertir el punto de miles: que copie el valor y el número lo saca pesos()
const PROMPT_PC = PROMPT.replace('Montos en pesos como número (sin puntos).', 'Copia los montos EXACTAMENTE como están escritos ("$1.204.500"), sin convertirlos; si no hay, deja "".').replaceAll('null', '""');
const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Le pasa una tanda al PC. null = apagado, ocupado o contestó mal (sigue Gemini). La orden siempre se borra: lleva el texto de los correos. */
async function conPC(uid: string, correos: Correo[], cuenta: string, hasta: number): Promise<Clase[] | null> {
  const orden = { accion: 'ia', sistema: PROMPT_PC, texto: comoTexto(correos, cuenta, (_c, i) => `c${i}`), formato: FORMATO };
  const { data: o, error } = await sb.from('nexo_ordenes').insert({ user_id: uid, para: 'ia', orden }).select('id').single();
  if (error || !o) { console.warn('pc', error?.message); return null; }
  const t0 = Date.now();
  try {
    for (let tomada = false; Date.now() < (tomada ? hasta : Math.min(hasta, t0 + TOMAR_MS));) {
      await dormir(400);
      const { data: r } = await sb.from('nexo_ordenes').select('tomado, resultado').eq('id', o.id).maybeSingle();
      if (r?.resultado) {
        if (r.resultado.error) { console.log('pc no pudo:', String(r.resultado.error).slice(0, 80)); return null; }
        return leer(String(r.resultado.texto || '')).flatMap((k) => { const c = correos[Number(String(k.id).match(/^c(\d+)$/)?.[1] ?? -1)]; return c ? [{ ...k, id: c.id }] : []; });
      }
      tomada = !!r?.tomado;
    }
    return null;
  } catch (e) { console.warn('pc contestó mal', String(e).slice(0, 100)); return null; }
  finally { await sb.from('nexo_ordenes').delete().eq('id', o.id); }
}

/** El PC primero, por tandas; lo que falte, a Gemini. Solo falla si nadie clasificó nada. */
async function clasificar(uid: string, correos: Correo[], cuenta: string): Promise<Clase[]> {
  await sb.from('nexo_ordenes').delete().eq('user_id', uid).eq('para', 'ia').lt('creado', new Date(Date.now() - 600e3).toISOString());
  const t0 = Date.now(), hechas: Clase[] = [];
  for (let i = 0; i < correos.length && Date.now() - t0 < 30_000; i += TANDA) {
    const r = await conPC(uid, correos.slice(i, i + TANDA), cuenta, t0 + PC_MS);
    if (!r) break;
    hechas.push(...r);
  }
  const listos = new Set(hechas.map((k) => k.id)), faltan = correos.filter((c) => !listos.has(c.id));
  console.log(`correo: ${hechas.length} con el PC en ${Date.now() - t0} ms, ${faltan.length} para Gemini`);
  if (!faltan.length) return hechas;
  try { return [...hechas, ...(await conGemini(faltan, cuenta))]; }
  catch (e) { if (hechas.length) return hechas; throw e; } // los que falten vuelven en la próxima vuelta
}

async function conGemini(correos: Correo[], cuenta: string): Promise<Clase[]> {
  const ai = new GoogleGenAI({ apiKey: Deno.env.get('GEMINI_API_KEY')! });
  const texto = comoTexto(correos, cuenta);
  let ultimo: unknown;
  const empezo = Date.now();
  for (const m of await modelosGemini(ai)) {
    if (Date.now() - empezo > 90_000) break; // la función se corta a los 150 s
    try {
      const r = await conLimite(ai.models.generateContent({
        model: m,
        contents: [{ role: 'user', parts: [{ text: texto }] }],
        config: { systemInstruction: PROMPT, responseMimeType: 'application/json', maxOutputTokens: 8000, ...(/^gemini-3/.test(m) ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}) },
      } as Parameters<typeof ai.models.generateContent>[0]), 25_000);
      return leer(r.text || '');
    } catch (e) { ultimo = e; console.warn('gemini', m, String(e).slice(0, 120)); }
  }
  throw ultimo;
}

async function avisar(uid: string, titulo: string, texto: string, url = '#correo') {
  const pub = Deno.env.get('VAPID_PUBLIC'), priv = Deno.env.get('VAPID_PRIVATE');
  if (!pub || !priv) return;
  webpush.setVapidDetails('https://montealegrejj.github.io/nexo/', pub, priv);
  const { data: subs } = await sb.from('nexo_push').select('endpoint, sub').eq('user_id', uid);
  for (const s of subs || []) {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ id: 'correo-' + Date.now(), titulo, texto, url }), { TTL: 12 * 3600, urgency: 'normal' }); }
    catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from('nexo_push').delete().eq('endpoint', s.endpoint);
    }
  }
}

// "$1.204.500", "$ 98.000,00" o 1204500 → pesos
const num = (x: unknown) => {
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? Math.round(x) : null;
  const t = String(x ?? '').trim();
  return /-\s*\$?\s*\d/.test(t) ? null : Number(t.replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '')) || null;
};

// ---------- extractos en PDF ----------
type Extracto = { id?: string; n?: number; nombre?: string; datos?: string; nada?: boolean };
const MAX_PDF = 6_000_000; // letras en base64: unos 4,5 MB
/** Correos de extracto de esta cuenta que todavía no tienen su PDF (pocos por vuelta) */
async function porPedir(uid: string, dir: string, propia: boolean): Promise<string[]> {
  if (!propia) return [];
  const { data: cs } = await sb.from('nexo_correos').select('id').eq('user_id', uid).eq('cuenta', dir).eq('tipo', 'extracto');
  if (!cs?.length) return [];
  const { data: ya } = await sb.from('nexo_extractos').select('correo_id').eq('user_id', uid).in('correo_id', cs.map((c) => c.id));
  const listos = new Set((ya || []).map((r) => r.correo_id));
  return cs.map((c) => c.id as string).filter((id) => !listos.has(id)).slice(0, 4);
}
async function recibirExtracto(uid: string, dir: string, propia: boolean, x: Extracto): Promise<string | null> {
  const { data: c } = await sb.from('nexo_correos').select('id, de, asunto, fecha, tipo').eq('user_id', uid).eq('cuenta', dir).eq('id', String(x.id || '')).maybeSingle();
  if (!propia || !c || c.tipo !== 'extracto') return 'Ese correo no es un extracto de Juan';
  const pdf = x.nada ? null : String(x.datos || '');
  if (pdf !== null && (!/^JVBERi/.test(pdf) || pdf.length > MAX_PDF)) return 'Eso no es un PDF que se pueda leer'; // "%PDF-" en base64
  const id = `${c.id}:${Math.max(0, Math.min(9, Number(x.n) || 0))}`;
  const { data: ya } = await sb.from('nexo_extractos').select('id').eq('user_id', uid).eq('id', id).maybeSingle();
  if (ya) return null;
  const { error } = await sb.from('nexo_extractos').insert({ user_id: uid, id, correo_id: c.id, de: c.de, asunto: c.asunto, fecha: c.fecha, nombre: String(x.nombre || '').slice(0, 200), pdf, estado: pdf ? 'nuevo' : 'sinpdf' });
  return error?.message || null;
}
type Leido = { id?: string; titulo?: string; texto?: string; tarjeta?: string; faltan?: number; revisar?: number };
async function avisarLeido(uid: string, x: Leido): Promise<string | null> {
  const { data: f } = await sb.from('nexo_extractos').select('id').eq('user_id', uid).eq('id', String(x.id || '')).maybeSingle();
  if (!f) return 'No existe ese extracto';
  // desde la v80 el texto lo escribe la app (aviso() en extractos-vista.js); lo de abajo es para una app sin actualizar
  if (x.titulo && x.texto) { await avisar(uid, String(x.titulo).slice(0, 80), String(x.texto).slice(0, 200), `#extracto/${f.id}`); return null; }
  const n = Math.max(0, Math.round(Number(x.faltan) || 0));
  const t = String(x.tarjeta || '').slice(0, 40);
  if (!t) { await avisar(uid, 'Llegó un extracto', 'No sé de cuál tarjeta es. Toca para decirme.', `#extracto/${f.id}`); return null; }
  await avisar(uid, `Llegó el extracto de ${t}`, n ? `Te ${n === 1 ? 'falta 1 compra' : `faltan ${n} compras`} por anotar. Toca para revisar.` : Number(x.revisar) > 0 ? 'Hay algo que no cuadra con lo anotado. Toca para revisar.' : 'Todo cuadra con lo que tienes anotado.', `#extracto/${f.id}`);
  return null;
}

// ---------- correos de un rato ----------
// papelera: avisos de algo que ya pasó (3 días). soltar: pierde la estrella, no se borra (7 días). null: se queda.
type Fila = { id: string; de: string | null; asunto: string | null; resumen?: string | null; fecha: string | null; tipo: string; accion: string; dato: Record<string, unknown> | null };
const PASAJERO = /alerta de seguridad|(?:nuevo|new)\b.{0,20}(?:inicio de sesi[oó]n|acceso|login|sign.?in)|iniciaste (?:otra )?sesi[oó]n|clave de acceso|recuperaste correctamente|env[ií]o (?:con llave )?(?:fue )?exitoso|(?:compra|pedido|paquete)\b.{0,20}en camino/i;
const SE_QUEDA = /resultado|laboratorio|f[oó]rmula|orden m[eé]dica|historia cl[ií]nica|incapacidad|contrato|certificad|matr[ií]cula/i;
const PERSONA = /@(?:gmail|hotmail|outlook|live|yahoo|icloud)\./i, ESTUDIO = /@[\w.-]*\.edu\b/i;
const PAGA_YA = /mant[eé]n al d[ií]a el pago|p[aá]gala ahora|ingresa en minutos/i; // publicidad del banco que parece un cobro
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** La fecha de la que habla el correo ("15 de enero", "15/01/2027"), en milisegundos; 0 si no dice */
function diaDe(t: string, llego: number): number {
  let m = t.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = t.toLowerCase().match(new RegExp(`\\b(\\d{1,2}) de (${MESES.join('|')})(?: de(?:l)? (20\\d\\d))?`));
  if (!m) return 0;
  const y = new Date(llego).getUTCFullYear(), f = (a: number) => Date.UTC(a, MESES.indexOf(m![2]), +m![1]);
  return m[3] ? f(+m[3]) : f(y) < llego - 60 * 864e5 ? f(y + 1) : f(y);
}
function vence(c: Fila, ahora: number): 'papelera' | 'soltar' | null {
  const t = Date.parse(c.fecha || ''), de = c.de || '', asunto = c.asunto || '', todo = `${asunto} ${c.resumen || ''}`;
  if (!t || c.dato?.vencio || !['importante', 'nada'].includes(c.accion) || !['importante', 'normal'].includes(c.tipo)) return null;
  if (ESTUDIO.test(de) || PERSONA.test(de) || SE_QUEDA.test(todo)) return null;
  if (PASAJERO.test(asunto)) return ahora - t > 3 * 864e5 ? 'papelera' : null;
  return c.accion === 'importante' && ahora - Math.max(t, diaDe(todo, t)) > 7 * 864e5 ? 'soltar' : null;
}
async function porVencer(uid: string, dir: string, modo: string) {
  if (modo === 'avisar') return [];
  const { data } = await sb.from('nexo_correos').select('id, de, asunto, resumen, fecha, tipo, accion, dato').eq('user_id', uid).eq('cuenta', dir).in('accion', ['importante', 'nada']);
  const ahora = Date.now();
  return ((data || []) as Fila[]).map((c) => ({ id: c.id, accion: vence(c, ahora) })).filter((x) => x.accion && (modo === 'botar' || x.accion === 'soltar')).slice(0, 40);
}
/** Lo que el script ya hizo: 'papelera' queda en Botados y se puede recuperar */
async function yaVencidos(uid: string, dir: string, xs: { id?: string; accion?: string }[]) {
  const { data } = await sb.from('nexo_correos').select('id, dato').eq('user_id', uid).eq('cuenta', dir).in('id', xs.slice(0, 60).map((x) => String(x.id || '')));
  for (const c of data || []) await sb.from('nexo_correos').update({ accion: xs.find((x) => x.id === c.id)?.accion === 'papelera' ? 'papelera' : 'nada', leido: true, dato: { ...(c.dato || {}), vencio: true } }).eq('user_id', uid).eq('id', c.id);
}

// ---------- facturas de servicios ----------
// El adjunto de una factura electrónica es un ZIP con un XML (formato de la DIAN): se lee con código, sin IA.
type Linea = { n: string; v: number };
type Factura = { id?: string; de?: string; asunto?: string; fecha?: string; xml?: string; nada?: boolean };
const EMPRESAS: [RegExp, string][] = [[/\bclaro\b|comcel|@[\w.-]*claro\.com/i, 'Claro'], [/movistar|telef[oó]nica|colombia telecomunicaciones/i, 'Movistar'], [/\btigo\b|colombia m[oó]vil|@[\w.-]*tigo\.com/i, 'Tigo'], [/\betb\b|empresa de telecomunicaciones de bogot/i, 'ETB']];
const empresaDe = (c: { de?: string | null; asunto?: string | null }) => EMPRESAS.find(([re]) => re.test(`${c.de || ''} ${c.asunto || ''}`))?.[1] || null;
const servicioDe = (asunto: string) => { const p = asunto.split(';'); return p.length > 5 ? p.at(-1)!.trim().toUpperCase().slice(0, 40) : /hogar|internet|fibra/i.test(asunto) ? 'HOGAR' : /m[oó]vil/i.test(asunto) ? 'MOVIL' : ''; };
const dominio = (de: string) => de.toLowerCase().match(/@([\w.-]+)/)?.[1] || '';
function leerXml(x: string): { total: number | null; limite: string | null; lineas: Linea[] } {
  const suelta = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const t = /<(?:\w+:)?LegalMonetaryTotal/.test(x) ? x : suelta(x);
  const val = (s: string, tag: string) => s.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>\\s*(?:<!\\[CDATA\\[)?([^<\\]]+)`))?.[1].trim() ?? null;
  const plata = (s: string | null) => (s && Number.isFinite(Number(s)) ? Math.round(Number(s)) : null);
  const tot = t.match(/<(?:\w+:)?LegalMonetaryTotal[\s\S]*?<\/(?:\w+:)?LegalMonetaryTotal>/)?.[0] || '', lim = val(t, 'PaymentDueDate') || val(t, 'DueDate');
  const lineas = [...t.matchAll(/<(?:\w+:)?InvoiceLine[\s>][\s\S]*?<\/(?:\w+:)?InvoiceLine>/g)].slice(0, 40).map((m) => ({ n: suelta(val(m[0], 'Description') || '').replace(/\s+/g, ' ').slice(0, 80), v: plata(val(m[0], 'LineExtensionAmount')) || 0 })).filter((l) => l.n);
  return { total: plata(val(tot, 'PayableAmount')), limite: /^\d{4}-\d\d-\d\d$/.test(lim || '') ? lim : null, lineas };
}
const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CO').replace(/,/g, '.');
const igualN = (n: string) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(new RegExp(MESES.join('|'), 'g'), '').replace(/\b(?:del?|al)\b|[\d/.-]+/g, '').replace(/\s+/g, ' ').trim();
/** Qué cambió frente a la factura anterior; { nota, cambio } */
function cambios(antes: { total: number | null; lineas: Linea[] | null } | null, f: { total: number | null; lineas: Linea[] }): { nota: string | null; cambio: boolean } {
  if (!antes || antes.total == null || f.total == null) return { nota: null, cambio: false };
  const dif = f.total - Number(antes.total), partes: string[] = [];
  if (Math.abs(dif) >= 500) partes.push(`${dif > 0 ? 'subió' : 'bajó'} ${pesos(Math.abs(dif))} (de ${pesos(Number(antes.total))} a ${pesos(f.total)})`);
  const a = antes.lineas || [];
  if (a.length && f.lineas.length) {
    const falta = (xs: Linea[], ys: Linea[]) => xs.filter((x) => x.v && !ys.some((y) => igualN(y.n) === igualN(x.n)));
    const mas = falta(f.lineas, a), menos = falta(a, f.lineas);
    if (mas.length) partes.push(`ahora cobran ${mas.slice(0, 3).map((l) => `“${l.n}” ${pesos(l.v)}`).join(', ')}`);
    if (menos.length && partes.length) partes.push(`ya no sale ${menos.slice(0, 2).map((l) => `“${l.n}”`).join(', ')}`);
  }
  return partes.length ? { nota: `La factura ${partes.join('; ')}.`.slice(0, 300), cambio: true } : { nota: 'Igual a la anterior.', cambio: false };
}
async function guardarFactura(uid: string, dir: string, quien: string, f: { id: string; de: string; asunto: string; fecha: string }, d: { total: number | null; limite: string | null; lineas: Linea[] }): Promise<string | null> {
  const { data: ya } = await sb.from('nexo_facturas').select('id').eq('user_id', uid).eq('id', f.id).maybeSingle();
  if (ya) return null;
  const empresa = empresaDe(f)!, servicio = servicioDe(f.asunto), t = Date.parse(f.fecha);
  const { data: todas } = await sb.from('nexo_facturas').select('fecha, total, lineas').eq('user_id', uid).eq('cuenta', dir).eq('empresa', empresa).eq('servicio', servicio);
  const antes = (todas || []).filter((x) => t - Date.parse(x.fecha) > 15 * 864e5).sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))[0] || null;
  const c = cambios(antes, d);
  const { error } = await sb.from('nexo_facturas').insert({ user_id: uid, id: f.id, cuenta: dir, empresa, servicio, fecha: f.fecha, total: d.total, limite: d.limite, lineas: d.lineas, nota: c.nota });
  if (error) return error.message;
  if (c.cambio && Date.now() - t < 10 * 864e5) await avisar(uid, `Cambió la factura de ${empresa}${quien}`, c.nota!); // las viejas solo sirven para comparar
  return null;
}
async function recibirFactura(uid: string, dir: string, x: Factura): Promise<string | null> {
  const id = String(x.id || ''), { data: c } = await sb.from('nexo_correos').select('id, de, asunto, fecha, tipo, dato').eq('user_id', uid).eq('cuenta', dir).eq('id', id).maybeSingle();
  const f = { id, de: String(c?.de || x.de || '').slice(0, 200), asunto: String(c?.asunto || x.asunto || '').slice(0, 300), fecha: String(c?.fecha || x.fecha || '') };
  if (!id || !empresaDe(f) || !Date.parse(f.fecha)) return 'Eso no es una factura de servicios';
  const d = x.xml ? leerXml(String(x.xml).slice(0, 3_000_000)) : { total: null, limite: null, lineas: [] };
  if (!c && d.total == null) return 'No encontré el total';
  return guardarFactura(uid, dir, '', f, { total: d.total ?? (Number(c?.dato?.total) || null), limite: d.limite ?? ((c?.dato?.limite as string) || null), lineas: d.lineas });
}
/** Facturas de servicios que faltan por leer. En cuentas de otra persona solo se compara el valor que dice el correo. */
async function porFacturar(uid: string, dir: string, propia: boolean, nombre: string) {
  const { data: cs } = await sb.from('nexo_correos').select('id, de, asunto, fecha, dato').eq('user_id', uid).eq('cuenta', dir).eq('tipo', 'factura');
  const suyas = (cs || []).filter((c) => empresaDe(c));
  if (!suyas.length) return {};
  const { data: ya } = await sb.from('nexo_facturas').select('id').eq('user_id', uid).in('id', suyas.map((c) => c.id));
  const listas = new Set((ya || []).map((r) => r.id)), faltan = suyas.filter((c) => !listas.has(c.id));
  if (propia) return { facturas: faltan.map((c) => c.id as string).slice(0, 4), historial: [...new Set(suyas.map((c) => dominio(c.de || '')).filter(Boolean))] };
  for (const c of faltan) await guardarFactura(uid, dir, ` (${nombre})`, c, { total: Number(c.dato?.total) || null, limite: c.dato?.limite || null, lineas: [] });
  return {};
}

/** Lo que avisó el banco y no está anotado: un solo aviso por tanda. No guarda nada, eso lo hace Juan con un toque. */
async function avisarMovs(uid: string, ids: Set<string>) {
  const [{ data: d }, { data: fs }] = await Promise.all([
    sb.from('nexo_datos').select('datos').eq('user_id', uid).maybeSingle(),
    sb.from('nexo_correos').select('id, fecha, dato').eq('user_id', uid).not('dato->mov', 'is', null).gt('fecha', new Date(Date.now() - 20 * 864e5).toISOString()),
  ]);
  if (!d?.datos) return;
  // si un correo de ese mismo pago ya había llegado, ya se avisó
  const a = avisoMovs(pendientes(d.datos, fs || []).filter((p: { ids: string[]; t: number }) => p.ids.every((i) => ids.has(i)) && Date.now() - p.t < 36 * 3600e3));
  if (a) await avisar(uid, a.titulo, a.texto, a.url);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') return json({ ok: true, que: 'Aria · correo' });
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405);

  const clave = (req.headers.get('x-aria-clave') || '').trim();
  if (clave.length < 20) return json({ error: 'Falta la clave de Aria (ARIA_CLAVE en el script)' }, 401);
  const { data: ll } = await sb.from('nexo_correo_llaves').select('user_id, modo').eq('clave', clave).maybeSingle();
  if (!ll) return json({ error: 'Esa clave no es de Aria: cópiala otra vez desde la app (Correo → Configurar)' }, 401);
  const uid = ll.user_id as string;

  let p: { correos?: Correo[]; cuenta?: string; extracto?: Extracto; extracto_leido?: Leido; v?: number; vencidos?: { id?: string; accion?: string }[]; factura?: Factura; aviso?: { titulo?: string; texto?: string; url?: string } };
  try { p = await req.json(); } catch { return json({ error: 'JSON mal formado' }, 400); }
  if (p.aviso) { // del programa del PC: un desprendible nuevo
    await avisar(uid, String(p.aviso.titulo || 'Aria').slice(0, 80), String(p.aviso.texto || '').slice(0, 300), /^#[\w/-]+$/.test(String(p.aviso.url || '')) ? p.aviso.url : '#inicio');
    return json({ ok: true });
  }
  if (p.extracto_leido) { const error = await avisarLeido(uid, p.extracto_leido); return error ? json({ error }, 400) : json({ ok: true }); }
  const correos = (Array.isArray(p.correos) ? p.correos : []).filter((c) => c && c.id).slice(0, 60);
  const ahoraIso = new Date().toISOString();
  const version = Math.max(1, Math.min(99, Number(p.v) || 1)); // la del script de esa cuenta: la app dice cuáles faltan por actualizar
  await sb.from('nexo_correo_llaves').update({ ultimo: ahoraIso }).eq('clave', clave);

  // la cuenta de Gmail que manda (la crea la primera vez)
  const dir = String(p.cuenta || 'principal').trim().toLowerCase().slice(0, 200);
  let { data: cu } = await sb.from('nexo_correo_cuentas').select('cuenta, nombre, modo, propia').eq('user_id', uid).eq('cuenta', dir).maybeSingle();
  if (!cu) {
    const { count } = await sb.from('nexo_correo_cuentas').select('cuenta', { count: 'exact', head: true }).eq('user_id', uid);
    cu = { cuenta: dir, nombre: count ? dir.split('@')[0] : 'Personal', modo: count ? 'avisar' : (ll.modo as string) || 'botar', propia: true };
    await sb.from('nexo_correo_cuentas').upsert({ user_id: uid, ...cu, ultimo: ahoraIso, version });
  } else await sb.from('nexo_correo_cuentas').update({ ultimo: ahoraIso, version }).eq('user_id', uid).eq('cuenta', dir);
  const modo = cu.modo as string, nombre = (cu.nombre as string) || dir, propia = cu.propia !== false;

  if (p.extracto) { const error = await recibirExtracto(uid, dir, propia, p.extracto); return error ? json({ error }, 400) : json({ ok: true }); }

  if (p.factura) { const error = await recibirFactura(uid, dir, p.factura); return error ? json({ error }, 400) : json({ ok: true }); }
  if (Array.isArray(p.vencidos)) { await yaVencidos(uid, dir, p.vencidos); return json({ ok: true }); }
  const extra = async () => ({ pedir: await porPedir(uid, dir, propia), ...((p.v || 1) >= 2 ? { vencer: propia ? await porVencer(uid, dir, modo) : [], ...(await porFacturar(uid, dir, propia, nombre)) } : {}) });

  // lo que se pidió recuperar desde la app (el script lo saca de la papelera)
  const { data: rec } = await sb.from('nexo_correos').select('id').eq('user_id', uid).eq('accion', 'recuperar');
  const recuperar = (rec || []).map((r) => r.id as string);
  if (recuperar.length) await sb.from('nexo_correos').update({ accion: 'recuperado' }).eq('user_id', uid).in('id', recuperar);

  if (!correos.length) return json({ acciones: [], recuperar, modo, cuenta: nombre, ...(await extra()) });

  // los que ya se revisaron antes (por si el script los manda otra vez)
  const { data: ya } = await sb.from('nexo_correos').select('id, accion, tipo').eq('user_id', uid).in('id', correos.map((c) => c.id));
  const vistos = new Map((ya || []).map((r) => [r.id as string, r]));
  const nuevos = correos.filter((c) => !vistos.has(c.id));

  let clases: Clase[] = [];
  if (nuevos.length) {
    try { clases = await clasificar(uid, nuevos, `${nombre}${propia ? ' (de Juan)' : ' (NO es de Juan)'}`); }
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
    let tipo = ['importante', 'extracto', 'factura', 'basura', 'normal'].includes(k.tipo) ? k.tipo : 'normal';
    // la IA del PC confunde los recibos de pago con extractos (27 dic): si el correo no lo dice, no es
    const dice = `${c.asunto} ${c.texto || ''}`;
    if (tipo === 'extracto' && !/extracto|estado de (tu |su )?cuenta|statement/i.test(dice)) tipo = /recibo|receipt|comprobante|pagaste|recibimos tu pago/i.test(dice) ? 'normal' : 'factura';
    if (tipo === 'importante' && PAGA_YA.test(dice)) tipo = 'normal';
    const pdf = (c.adjuntos || []).some((a) => /\.pdf$/i.test(a));
    const protegido = !!c.conocido || pdf || PROTEGIDO.test(`${c.asunto} ${String(c.texto || '').slice(0, 400)}`);
    let accion = 'nada';
    if (tipo === 'importante' || tipo === 'extracto' || tipo === 'factura') accion = 'importante';
    else if (tipo === 'basura' && !protegido && (k.seguro ?? 0) >= 0.8 && modo !== 'avisar') accion = modo === 'botar' ? 'papelera' : 'marcar';
    const dato = tipo === 'extracto' || tipo === 'factura' ? { total: num(k.total), minimo: num(k.minimo), limite: /^\d{4}-\d{2}-\d{2}$/.test(String(k.limite)) ? k.limite : null, quien: k.quien || null } : { quien: k.quien || null };
    const mov = propia ? leerMov(c) : null;
    filas.push({ user_id: uid, id: c.id, cuenta: dir, de: String(c.de || '').slice(0, 200), asunto: String(c.asunto || '').slice(0, 300), fecha: c.fecha || null, tipo, resumen: String(k.resumen || '').slice(0, 300), dato: { ...dato, ...(mov ? { mov } : propia && sinLeer(c) ? { sinLeer: true } : {}) }, accion, leido: accion !== 'importante' });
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
  const conMov = new Set(filas.filter((f) => 'mov' in f.dato).map((f) => f.id));
  if (conMov.size) await avisarMovs(uid, conMov).catch((e) => console.error('movimientos', String(e).slice(0, 200)));
  await sb.from('nexo_correos').delete().eq('user_id', uid).lt('recibido', new Date(ahora - 35 * 864e5).toISOString());
  await sb.from('nexo_extractos').delete().eq('user_id', uid).lt('creado', new Date(ahora - 120 * 864e5).toISOString());
  return json({ acciones, recuperar, modo, cuenta: nombre, revisados: filas.length, ...(await extra()) });
});
