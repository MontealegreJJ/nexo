// Cobros raros en los extractos: dos veces lo mismo, suscripciones que no están en los gastos fijos, y manejo o seguros que
// aparecen o suben. Puro: no guarda nada ni usa IA. Solo mira extractos de Juan (esMio) y nunca dice que algo ES un error: pregunta.
import { plata, fechaBonita, esc, sinTildes, sumarDias, diasEntre, hoy } from './util.js';
import { ic } from './icons.js';
import { bonito, esMio, tarjetaDe } from './quien.js';

const SUBE = 500;       // pesos: menos que esto no se avisa
const RECIENTE = 45;    // días: los extractos más viejos solo sirven para comparar
const CONOCIDAS = [
  ['Netflix', /netflix/], ['Spotify', /spotify/], ['Disney+', /disney/], ['HBO Max', /\bhbo|\bmax\.com|help\.max/], ['YouTube', /youtube/], ['Amazon Prime', /amazon\W*prime|prime\W*video/],
  ['Google', /google\W*(?:one|storage|cloud|workspace|play)/], ['Apple', /apple\.com|itunes|icloud/], ['Microsoft', /microsoft|\bxbox/], ['PlayStation', /playstation|\bpsn\b/], ['Crunchyroll', /crunchyroll/],
  ['ChatGPT', /openai|chatgpt/], ['Claude', /anthropic|claude\.ai/], ['Canva', /canva/], ['Adobe', /adobe/], ['Rappi Pro', /rappi\W*(?:pro|prime)\b/], ['Uber One', /uber\W*one/], ['Paramount+', /paramount/],
  ['Vix', /\bvix\b/], ['Deezer', /deezer/], ['Duolingo', /duolingo/], ['Discord', /discord/], ['Twitch', /twitch/], ['Meli+', /meli\W*(?:mas|\+)|mercado\W*libre\W*suscrip/], ['Smart Fit', /smart\W*fit/], ['Bodytech', /bodytech/],
];
// lo que se paga varias veces al día sin que sea un error
const NORMAL = /transmi|\bsitp\b|peaje|parquead|parking|\bmetro\b|recarga/;
/** "RAPPI*PRUEBA 123 BOGOTA CO" → "rappi prueba": para saber si es el mismo comercio */
export const comercio = (d) => sinTildes(bonito(d)).replace(/[^a-zñ ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ');
const suscripcion = (d) => CONOCIDAS.find(([, re]) => re.test(sinTildes(d)))?.[0] || null;
const palabra = (t) => sinTildes(t).split(/[^a-z0-9ñ]+/).find((p) => p.length > 2) || '';

/** Los extractos de Juan, por tarjeta o cuenta, del más viejo al más nuevo */
function grupos(D, filas) {
  const g = new Map();
  for (const f of filas || []) {
    const x = f.datos;
    if (f.estado !== 'leido' || !x?.movs?.length || x.otro || esMio(D, f) !== true) continue;
    const t = x.clase === 'cuenta' ? { id: `cuenta-${x.banco || 'ahorros'}`, nombre: 'tu cuenta de ahorros', cuenta: true } : tarjetaDe(D, f);
    if (!t) continue;
    if (!g.has(t.id)) g.set(t.id, { t, fs: [] });
    g.get(t.id).fs.push({ f, movs: x.movs, dia: String(f.fecha || x.corte || '').slice(0, 10) });
  }
  for (const v of g.values()) v.fs.sort((a, b) => a.dia.localeCompare(b.dia));
  return [...g.values()];
}
/** Una anulación se lleva un cobro igual: ese ya lo devolvieron */
function sinAnuladas(movs) {
  const r = movs.filter((m) => m.tipo !== 'anula' && !m.entra);
  for (const a of movs.filter((m) => m.tipo === 'anula')) { const i = r.findIndex((m) => m.tipo !== 'pago' && Math.abs(m.valor - a.valor) <= 1); if (i >= 0) r.splice(i, 1); }
  return r;
}

/** → [{ id, tipo, titulo, texto, valor, extracto }], lo más grande primero. `id` no cambia mientras sea el mismo cobro. */
export function cobrosRaros(D, filas, ahora = hoy()) {
  const vistos = D.ajustes?.cobrosVistos || {}, r = [];
  const fijo = (nombre) => { const p = palabra(nombre); return (D.fijos || []).find((x) => x.activo !== false && x.tipo !== 'ingreso' && p && sinTildes(`${x.nombre || ''} ${x.nota || ''}`).includes(p)); };
  for (const { t, fs } of grupos(D, filas)) {
    const de = t.cuenta ? t.nombre : `la ${t.nombre}`;
    const ms = fs.map((x) => ({ ...x, movs: sinAnuladas(x.movs) }));
    const nuevo = (x) => diasEntre(x.dia, ahora) <= RECIENTE;
    const pon = (x, o) => { if (nuevo(x) && !vistos[o.id] && !r.some((y) => y.id === o.id)) r.push({ ...o, tarjeta: t.nombre, extracto: x.f.id }); };

    // 1. dos veces lo mismo. Una compra a cuotas sale en todos los extractos con la misma fecha: es la misma, no otra.
    const compras = [], cuantas = new Map();
    for (const x of ms) {
      const aqui = new Map();
      for (const m of x.movs) {
        if (m.tipo !== 'compra' || m.valor < 5000 || NORMAL.test(sinTildes(m.desc))) continue;
        const k = `${m.fecha}|${m.valor}|${comercio(m.desc)}`, n = (aqui.get(k) || 0) + 1;
        aqui.set(k, n);
        if (n > (cuantas.get(k) || 0)) { cuantas.set(k, n); compras.push({ m, x, c: comercio(m.desc) }); }
      }
    }
    const usadas = new Set();
    compras.sort((a, b) => a.m.fecha.localeCompare(b.m.fecha));
    compras.forEach((a, i) => {
      if (usadas.has(a) || !a.c) return;
      const iguales = compras.slice(i + 1).filter((b) => b.c === a.c && b.m.valor === a.m.valor && diasEntre(a.m.fecha, b.m.fecha) <= 3);
      if (!iguales.length) return;
      iguales.forEach((b) => usadas.add(b));
      const n = iguales.length + 1, b = iguales.at(-1);
      // si Juan ya anotó las dos, sabe que fueron dos compras
      const anotadas = (D.movimientos || []).filter((m) => m.tipo === 'gasto' && Math.abs(Number(m.monto) - a.m.valor) <= 1 && diasEntre(sumarDias(a.m.fecha, -2), m.fecha) >= 0 && diasEntre(m.fecha, sumarDias(b.m.fecha, 2)) >= 0 && m.origen !== 'extracto').length;
      if (anotadas >= n) return;
      pon(b.x, { id: `doble|${t.id}|${a.m.fecha}|${a.m.valor}|${a.c}`, tipo: 'doble', valor: a.m.valor * (n - 1), titulo: `${bonito(a.m.desc)} te cobró ${n === 2 ? 'dos' : n} veces`,
        texto: `${plata(a.m.valor)} ${n === 2 ? 'y otra vez lo mismo' : 'cada vez'}, ${a.m.fecha === b.m.fecha ? `el ${fechaBonita(a.m.fecha)}` : `del ${fechaBonita(a.m.fecha)} al ${fechaBonita(b.m.fecha)}`}, en ${de}. ¿Fueron ${n} compras?` });
    });

    // 2. suscripciones: por el nombre, o porque el mismo comercio cobra casi igual cada mes
    const subs = new Map();
    for (const x of ms) for (const m of x.movs) {
      if (m.tipo !== 'compra' || m.cuotas > 1) continue;
      const s = suscripcion(m.desc), k = s || comercio(m.desc);
      if (!k) continue;
      if (!subs.has(k)) subs.set(k, { k, sabida: !!s, xs: [] });
      if (!subs.get(k).xs.some((y) => y.m.fecha === m.fecha && y.m.valor === m.valor)) subs.get(k).xs.push({ m, x });
    }
    for (const s of subs.values()) {
      s.xs.sort((a, b) => a.m.fecha.localeCompare(b.m.fecha));
      const u = s.xs.at(-1), antes = s.xs.findLast((y) => { const d = diasEntre(y.m.fecha, u.m.fecha); return d >= 26 && d <= 35 && Math.abs(y.m.valor - u.m.valor) <= u.m.valor * (s.sabida ? 0.5 : 0.02); });
      if (!s.sabida && !antes) continue;
      const nombre = s.sabida ? s.k : bonito(u.m.desc), f = fijo(s.k), era = antes ? antes.m.valor : f ? Number(f.monto) : null;
      if (s.sabida && era && u.m.valor - era >= SUBE) pon(u.x, { id: `subio|${t.id}|${s.k}|${u.m.valor}`, tipo: 'subio', valor: u.m.valor - era, titulo: `${nombre} subió ${plata(u.m.valor - era)}`, texto: `Pasó de ${plata(era)} a ${plata(u.m.valor)} en ${de}.` });
      else if (!f && !(vistos[`sus|${s.k}`])) pon(u.x, { id: `sus|${s.k}`, tipo: 'suscripcion', valor: u.m.valor, titulo: `${nombre}: ${plata(u.m.valor)} al mes`, texto: `${s.sabida ? 'Es una suscripción que' : 'Te cobra lo mismo cada mes y'} no tienes en tus gastos fijos. La cobró ${de} el ${fechaBonita(u.m.fecha)}. ¿La sigues usando?` });
    }

    // 3. lo que cobra el banco: manejo, seguros y mora
    const banco = [['manejo', 'cuota de manejo', (m) => m.tipo === 'manejo' || /cuota (?:de )?manejo/.test(sinTildes(m.desc))], ['seguro', 'seguro', (m) => /seguro|asistencia/.test(sinTildes(m.desc)) && m.tipo !== 'compra'], ['mora', 'mora', (m) => m.tipo === 'interes' && /\bmora\b/.test(sinTildes(m.desc))]];
    for (const [k, nombre, es] of banco) {
      const v = ms.map((x) => ({ x, v: x.movs.filter(es).reduce((a, m) => a + m.valor, 0) })), u = v.at(-1);
      if (!u.v) continue;
      const previo = v.slice(0, -1).findLast((y) => y.v)?.v, sabe = k === 'manejo' || k === 'seguro' ? Number(t.cuotaManejo) || 0 : 0; // en la tarjeta se anota manejo y seguros juntos
      const id = `${k}|${t.id}|${k === 'mora' ? u.x.dia : u.v}`;
      if (k === 'mora') pon(u.x, { id, tipo: k, valor: u.v, titulo: `Te cobraron mora: ${plata(u.v)}`, texto: `En ${de}. Quiere decir que un pago entró tarde o no alcanzó el mínimo.` });
      else if (previo ? u.v - previo >= SUBE : sabe && u.v - sabe >= SUBE) { const era = previo || sabe; pon(u.x, { id, tipo: 'subio', valor: u.v - era, titulo: `Subió ${k === 'manejo' ? 'la' : 'el'} ${nombre}: ${plata(u.v)}`, texto: `Antes ${previo ? 'te cobraban' : 'tenías anotado'} ${plata(era)} en ${de}.` }); }
      else if (!previo && !sabe) pon(u.x, { id, tipo: k, valor: u.v, titulo: `Te cobraron ${k === 'manejo' ? 'cuota de manejo' : 'un seguro'}: ${plata(u.v)}`, texto: `En ${de}, y no lo tienes anotado. ${k === 'manejo' ? 'A veces la quitan si llamas a pedirlo.' : 'Si no lo pediste, puedes llamar a cancelarlo.'}` });
    }
  }
  return r.sort((a, b) => (b.tipo === 'doble') - (a.tipo === 'doble') || b.valor - a.valor);
}

/** El aviso al celular por los que todavía no se han avisado; null = nada nuevo */
export function avisoCobros(xs, avisados = []) {
  const n = xs.filter((x) => !avisados.includes(x.id));
  if (!n.length) return null;
  return { titulo: n.length === 1 ? n[0].titulo : `Hay ${n.length} cobros para que mires`, texto: n.length === 1 ? n[0].texto : n.slice(0, 3).map((x) => x.titulo).join(' · '), url: '#cobros' };
}
const RE_COBROS = [/\bcobros? (?:muy |bien |como )?(?:rar[oa]s?|extran[oa]s?|repetid[oa]s?|dobles?|sospechos[oa]s?|indebid[oa]s?|desconocid[oa]s?|para (?:mirar|revisar))\b/, /\bcobros?\b.*\bpara (?:mirar|revisar)\b/, /\bcobros? que (?:yo )?no (?:re)?con(?:ozco|oces)/, /\bme (?:estan? cobrando|cobraron|han cobrado|cobro|cobran)\b.*\b(?:algo|rar[oa]|de mas|doble|dos veces|repetido)\b/, /\b(?:rar[oa]s?|extran[oa]s?)\b.*\b(?:extractos?|tarjetas?)\b/];
/** "¿me cobraron algo raro?". Con una cifra es otra cosa (un gasto). */
export function pideCobros(frase) { const n = sinTildes(frase); return !/\d|\bmil\b|\bpesos?\b/.test(n) && RE_COBROS.some((re) => re.test(n)); }
/**
 * Lo que Aria contesta, sin IA. { texto: lo que se muestra y se dice, guardar: lo que queda en la charla, n }
 * `guardar` nunca trae nada del extracto, porque la charla la leen después Claude y Gemini. afuera = va para Telegram: solo cuántos hay.
 */
export function decirCobros(D, filas, { ahora = hoy(), afuera = false } = {}) {
  const xs = cobrosRaros(D, filas, ahora), n = xs.length, leidos = (filas || []).filter((f) => f.estado === 'leido'), sin = leidos.filter((f) => !f.datos?.otro && esMio(D, f) === null).length;
  const cuantos = n === 1 ? 'un cobro' : `${n} cobros`, duda = sin ? ` Me falta que me digas si ${sin === 1 ? 'un extracto' : `${sin} extractos`} es tuyo: está en Correo.`.replace(/s es tuyo: está/, 's son tuyos: están') : '';
  const texto = !leidos.length ? 'Todavía no hay extractos leídos para revisar.' : !n ? 'No vi cobros repetidos, suscripciones nuevas ni cuotas que subieran en tus extractos recientes.'
    : afuera ? `Tienes ${cuantos} para mirar. Lo de tus extractos no lo mando por aquí: ábrelo en https://montealegrejj.github.io/nexo/#cobros`
      : n === 1 ? `Hay un cobro para que mires. ${xs[0].titulo}. ${xs[0].texto}` : `Hay ${n} cobros para que mires. ${xs.slice(0, 3).map((x) => x.titulo).join('. ')}.${n > 3 ? ` Y ${n - 3} más.` : ''} Los ves en Cobros para mirar.`;
  return { n, texto: texto + duda, guardar: n ? `Te mostré ${cuantos} para mirar.` : 'Revisé tus extractos y no vi cobros raros.' };
}
export function cardInicio(xs) {
  return xs.length ? `<a class="card enlace" href="#cobros"><div class="fila"><h3>${ic('alerta')} Cobros para mirar</h3><span class="tag amarillo">${xs.length}</span></div><p class="chico">${esc(xs[0].titulo)}${xs.length > 1 ? ` y ${xs.length - 1} más` : ''}.</p></a>` : '';
}
export function html(xs, hayExtractos) {
  return `<a class="volver" href="#correo">${ic('atras')} Correo</a><h1 class="titulo">Cobros para mirar</h1>
  ${xs.length ? '' : `<section class="card"><h3>${ic('estrella')} Nada raro</h3><p class="chico">${hayExtractos ? 'No vi cobros repetidos, suscripciones nuevas ni cuotas que subieran.' : 'Todavía no hay extractos leídos para revisar.'}</p></section>`}
  ${xs.map((x) => `<section class="card"><h3>${esc(x.titulo)}</h3><p class="chico">${esc(x.texto)}</p><div class="botones"><button class="btn chico primario" data-cobro="bien" data-id="${esc(x.id)}">${x.tipo === 'doble' ? 'Sí, está bien' : 'Ya lo sabía'}</button><button class="btn chico" data-cobro="reclamar" data-id="${esc(x.id)}">${x.tipo === 'suscripcion' ? 'Recordarme cancelarla' : 'Recordarme reclamar'}</button></div>
    <p class="chico"><a href="#extracto/${encodeURIComponent(x.extracto).replace(/%3A/g, ':')}">Ver el extracto</a></p></section>`).join('')}
  <p class="muted chico centro">Comparo tus extractos entre ellos y con tus gastos fijos. Con cada mes que llegue, comparo mejor.</p>`;
}
/** Qué queda en el recordatorio si toca "Recordarme…" */
export const pendiente = (x) => (x.tipo === 'suscripcion' ? `Cancelar ${x.titulo.split(':')[0]} si ya no la usas` : `Llamar al banco (${x.tarjeta}): ${x.titulo}`);
