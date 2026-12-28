// Movimientos que avisan los bancos por correo. Puro, sin IA y sin importar nada: la función `correo` usa una copia
// idéntica (supabase/functions/correo/bancos.js). Si cambia aquí, se copia allá.
//   leerMov(correo)      → lo que pasó, o null
//   pendientes(D, filas) → lo que falta por anotar: junta los correos de un mismo pago y quita lo ya anotado
//   guardarComo(p, op)   → el registro que se guarda. Nada se anota sin que Juan lo toque.

const sin = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pega = (s) => sin(s).replace(/[^a-z0-9]/g, '');
const H = 36e5, DIA = 24 * H, BOG = 5 * H; // Colombia: UTC-5 todo el año
const local = (t) => new Date(t - BOG).toISOString();
const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DIA;
const plata = (n) => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.');

/** "$13,990.00", "418.194,22", "9,990" → pesos. Solo son centavos si al final quedan exactamente dos cifras. */
function pesos(t) {
  let n = String(t || '').replace(/[.,]+$/, ''), c = 0;
  const m = n.match(/[.,](\d\d)$/);
  if (m) { c = Number(m[1]) / 100; n = n.slice(0, -3); }
  return Math.round(Number(n.replace(/\D/g, '') || 0) + c);
}
const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };
function fechaDe(t) {
  let m = t.match(/(\d{4})[-/](\d\d)[-/](\d\d)/), f;
  if (m) f = [m[1], m[2], m[3]];
  else if ((m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/))) f = [m[3], m[2], m[1]];
  else if ((m = sin(t).match(/(\d{1,2})[ /](?:de )?([a-z]{3})[a-z]*\.?[ /](?:de )?(\d{4})/)) && MES[m[2]]) f = [m[3], MES[m[2]], m[1]];
  else return null;
  const s = f.map((x) => String(x).padStart(2, '0')).join('-');
  return Number.isNaN(Date.parse(s)) ? null : s;
}

const V = '\\$? ?([\\d.,]*\\d)';
const re = (s) => new RegExp(s.replaceAll('{v}', V), 'i');
const mismo = (a, b) => { const x = pega(a), y = pega(b); return Math.min(x.length, y.length) >= 8 && (x.startsWith(y) || y.startsWith(x)); };

// [remitente, asunto, fuente, forma, nombres de lo que saca, desde dónde se busca la fecha, ¿trae hora confiable?]
const FORMAS = [
  ['noreply@rappicard.co', /resumen de transacci/, 'rappi', re('Monto {v} .*?Método de pago (\\d{4}).*? Comercio (.+?) Fecha de la transacción (.+)'), ['valor', 'u4', 'lugar', 'cuando'], true],
  ['noreply@rappicard.co', /comprobante de pago/, 'rappi-pago', re('Fecha y hora (.+?) Método de pago (.+?) Monto {v}'), ['cuando', 'medio', 'valor']],
  ['notificacionesbreb@bbva.com', /^tu envio .*exitoso/, 'bbva-envio', re('Fecha y hora (.+?) Valor enviado {v} Persona que recibe (.+?) Entidad que recibe (.+?) (?:Tipo de|Cuenta|$)'), ['cuando', 'valor', 'persona', 'entidad'], true, /correctamente ([^,]+?) ?, tu env/i],
  ['notificacionesbreb@bbva.com', /^recibiste dinero/, 'bbva-recibe', re('Fecha y hora (.+?) Valor recibido {v} Persona que envía (.+?)(?: (?:Tipo de|Entidad|Cuenta) |$)'), ['cuando', 'valor', 'persona'], true, /disponible ([^,]+?) ?, ya est/i],
  ['bbva@bbvanet.com.co', /^compra exitosa/, 'bbva', re('Tarjeta terminada en: (\\d{4}) Fecha de la operación: (\\S+) Establecimiento: (.+?) Valor: {v}(?: Hora: (\\d\\d:\\d\\d))?'), ['u4', 'cuando', 'lugar', 'valor', 'hora']],
  ['bbva@bbvanet.com.co', /retiro de efectivo/, 'bbva-retiro', re('el día (.+?) realizaste un retiro con la Tarjeta terminada en (\\d{4}) por un valor de {v}'), ['cuando', 'u4', 'valor'], true],
  ['bbva@bbvanet.com.co', /pago de tarjetas? credito/, 'bbva-tc', re('pago de Tarjeta de Crédito No\\. \\D*?(\\d{4}) realizado el día (.+?) horas.*? por un valor de {v}'), ['u4', 'cuando', 'valor'], true],
  ['bbva@bbvanet.com.co', /pagos pse/, 'bbva-pse', re('Fecha de la operación: (\\S+) Establecimiento: (.+?) Valor: {v}'), ['cuando', 'lugar', 'valor']],
  ['notificaciones@nequi.com.co', /recibiste plata/, 'nequi-recibe', re('Recibiste {v} de (.+?) el (\\d.+?), desde el banco ([^.]+)'), ['valor', 'persona', 'cuando', 'entidad'], false, /Hola,? ([^!]+)!/i],
  ['somos@nequi.com.co', /comprobante de pago/, 'nequi-pago', re('tu pago en (.+?) Pagaste con Nequi.*? Estado: Exitoso.*? Valor: {v}(?: Fecha del pago: (\\S+))?'), ['lugar', 'valor', 'cuando']],
  ['serviciopse@achcolombia.com.co', /transaccion aprobada/, 'pse', re('Valor: {v} Empresa: (.+?) Descripción: (.*?) ?Fecha de la transacción: (\\S+)'), ['valor', 'lugar', 'desc', 'cuando']],
  ['banco_davivienda@davivienda.com', /^davivienda$/, 'davi', re('Tarjeta Crédito terminada en (\\d{4}): Fecha: (\\S+) .*?Valor Transacción: {v} Clase de Movimiento: Compra ?\\. Respuesta: Aprobado\\(a\\) Lugar de Transacción: (.+?)(?: Atentamente|$)'), ['u4', 'cuando', 'valor', 'lugar']],
  ['banco_davivienda@davivienda.com', /^davivienda$/, 'davi-anula', re('Tarjeta Crédito terminada en (\\d{4}): Fecha: (\\S+) .*?Valor Transacción: {v} Clase de Movimiento: Anulaci[oó]n .*?Lugar de Transacción: (.+?)(?: Atentamente|$)'), ['u4', 'cuando', 'valor', 'lugar']],
  ['pagosenlinea@davivienda.com', /^pago exitoso/, 'davi-pago', re('Concepto: (.+?) Valor total: {v} .*?transacción: (\\S+)'), ['desc', 'valor', 'cuando']],
  ['no-reply@wompi.co', /transaccion aprobada/, 'wompi', re('COP {v} .*? Comercio ((?:(?!comercio).)+?) Fecha y Hora (.+?) Método de pago (\\S+)'), ['valor', 'lugar', 'cuando', 'entidad'], true],
  // casi siempre llega cortado por un enlace largo; la compra también la avisa el banco de la tarjeta
  ['info@mercadopago.com.co', /^pago aprobado/, 'mp', re('Le compraste a (.+?) Tu pago.*? Pagaste {v} (.+?) (\\d{4}) (\\d+) cuotas?'), ['lugar', 'valor', 'entidad', 'u4', 'cuotas']],
];
const NO = /rechazad|no fue posible|negad|fallid|declinad/;
const remitente = (de) => { const s = String(de || '').toLowerCase(); return (s.match(/<([^<>]*)>\s*$/)?.[1] ?? s).trim(); };
// los asteriscos y las rayas son del formato del correo; en "MERPAGO*TIENDA" son del nombre
const limpio = (t) => String(t || '').replace(/(?<!\w)\*|\*(?!\w)|[|#]|-{3,}/g, ' ').replace(/\s+/g, ' ').trim();

export function leerMov({ de, asunto, texto, fecha } = {}) {
  const quien = remitente(de), a = sin(asunto).replace(/^[^a-z]+/, '').trim();
  if (!quien || NO.test(a)) return null;
  const t = limpio(texto), llego = local(Date.parse(fecha) || Date.now());
  for (const [dir, que, fuente, forma, nombres, conHora, saludo] of FORMAS) {
    if (dir !== quien || !que.test(a)) continue;
    const r = t.match(forma);
    if (!r) continue;
    const x = Object.fromEntries(nombres.map((n, i) => [n, r[i + 1]?.trim()]).filter((p) => p[1]));
    const { cuando = '', valor, hora, cuotas, ...m } = x, dia = fechaDe(cuando), v = pesos(valor);
    if (!(v > 0)) return null;
    const h = hora || (conHora && cuando.match(/ (\d\d:\d\d)/)?.[1]);
    return {
      fuente, valor: v, ...m, fecha: dia && dias(dia, llego.slice(0, 10)) < 10 ? dia : llego.slice(0, 10), hora: h || llego.slice(11, 16),
      ...(cuotas ? { cuotas: Number(cuotas) } : {}), ...(m.persona ? { propio: mismo(t.match(saludo)?.[1], m.persona) } : {}),
    };
  }
  return null;
}
/** Parece un movimiento de un banco conocido pero no se pudo leer: se marca para saber qué forma falta aprender. */
export const sinLeer = (c) => { const q = remitente(c.de), a = sin(c.asunto); return FORMAS.some((f) => f[0] === q && f[2] !== 'mp') && !NO.test(a) && /transacci|compra|pago|envi|recibiste|retiro|avance|davivienda/.test(a) && !leerMov(c); };

// ---------- nombres y categorías ----------
export const nombreBonito = (s) => String(s || '').replace(/^(?:merpago|mercado ?pago|payu|dlo|bold|wompi|ebanx)\s*\*\s*/i, '').replace(/[*_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
  .replace(/[\p{L}\d]+/gu, (w) => (/\d/.test(w) || !/[aeiouáéíóú]/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).slice(0, 48);
const GIROS = [
  ['gasolina', /\b(?:eds|terpel|texaco|primax|biomax|esso|mobil|petrobras)\b|gasolin|estacion de serv/], ['mercado', /\b(?:ara|d1|exito|jumbo|olimpica|carulla|isimo|surtimax|makro|koba)\b|supermerc/],
  ['comida', /restaur|burger|hamburg|mcdonald|\bkfc\b|frisby|domino|subway|crepes|panader|\bcafe|juan valdez|tostao|\brappi\b|ifood|pizza|pollo|asader|comida/], ['transporte', /\buber|\bdidi\b|cabify|transmilenio|parquea|parking|peaje/],
  ['suscripciones', /netflix|spotify|google|apple|anthropic|claude|openai|disney|\bhbo|crunchyroll|youtube|microsoft|elevenlabs/], ['juegos', /steam|playstation|xbox|nintendo|riot|epic games/],
  ['celular', /\bclaro\b|comcel|movistar|\btigo\b|\bwom\b|\betb\b/], ['salud', /drogue|farma|cruz verde|clinica|odonto|smart ?fit|bodytech|\beps\b/], ['hogar', /\benel\b|codensa|vanti|acueducto|homecenter/],
  ['moto', /\bmoto|repuest|llanta|bajaj|auteco/], ['tecnologia', /alkosto|ktronix|comput|electron/], ['universidad', /universi|papeler|librer/], ['salidas', /\bcine|\bbar\b|discotec/],
];
const COMUNES = /^(?:bogota|colombia|compra|compras|tienda|tiendas|pago|banco|envio|para|parque|sas|mercado)$/;
const palabras = (t) => sin(t).split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !/^\d+$/.test(p) && !COMUNES.test(p));
/** La que Juan le puso antes a ese sitio; si no, por el nombre; si no, otros. */
function categoriaDe(D, lugar) {
  const ps = palabras(lugar), antes = (D.movimientos || []).findLast((m) => m.tipo === 'gasto' && m.nota && m.categoria && m.categoria !== 'otros' && palabras(m.nota).some((p) => ps.includes(p)));
  return antes?.categoria || GIROS.find((g) => g[1].test(sin(lugar)))?.[0] || 'otros';
}

// ---------- de cuál tarjeta ----------
const GENERICAS = new Set(['banco', 'tarjeta', 'credito', 'card', 'visa', 'mastercard', 'colombia', 'de', 'la', 'oro', 'platinum', 'clasica']);
const usa = (D, t) => [...D.movimientos, ...D.pagosTarjeta, ...D.fijos].some((m) => m.tarjetaId === t.id);
function tarjetaDe(D, texto) {
  const s = sin(texto);
  return D.tarjetas.find((t) => sin(`${t.nombre} ${t.banco || ''}`).split(/[^a-z0-9]+/).some((p) => p && !GENERICAS.has(p)
    && (p === 'bogota' ? /banco.{0,4}bogota/ : new RegExp(`\\b${p.replace(/card$/, '')}${p.startsWith('rappi') ? '' : '\\b'}`)).test(s))) || null;
}

// ---------- juntar los correos de un mismo pago ----------
const JUNTAS = {}; // 'a|b' → horas que pueden pasar entre los dos avisos
const juntar = (xs, ys, h) => xs.split(' ').forEach((a) => ys.split(' ').forEach((b) => { if (a !== b) JUNTAS[`${a}|${b}`] = JUNTAS[`${b}|${a}`] = h; }));
juntar('bbva-envio', 'nequi-recibe', 2);
juntar('bbva-pse', 'pse', 3);
juntar('bbva-pse pse', 'davi-pago rappi-pago', 24); // el banco que recibe a veces avisa horas después
juntar('mp wompi', 'rappi bbva davi pse bbva-pse nequi-pago', 6);

function grupos(ops) {
  const pares = [];
  for (let i = 0; i < ops.length; i++) for (let j = i + 1; j < ops.length; j++) {
    const a = ops[i], b = ops[j], d = Math.abs(a.t - b.t);
    if (Math.abs(a.valor - b.valor) > 1 || !(d <= (JUNTAS[`${a.fuente}|${b.fuente}`] || -1) * H)) continue;
    if (a.persona && b.persona && !a.propio && !b.propio) continue; // mandarle a Ana y que Ana mande lo mismo son dos cosas
    pares.push([d, a, b]);
  }
  const de = new Map(ops.map((o) => [o, [o]]));
  for (const [, a, b] of pares.sort((x, y) => x[0] - y[0])) {
    const A = de.get(a), B = de.get(b);
    if (A === B || !A.every((x) => B.every((y) => JUNTAS[`${x.fuente}|${y.fuente}`]))) continue;
    A.push(...B); B.forEach((x) => de.set(x, A));
  }
  return [...new Set(de.values())];
}

// ---------- de los correos a lo que se propone ----------
const NOMBRE = { bbva: 'Cuenta BBVA', nequi: 'Nequi', efectivo: 'Efectivo' };
const AMBOS = ['bbva', 'nequi'].map((id) => ({ id, nombre: NOMBRE[id] }));
const saldo = (d) => (Number(d.monto) || 0) - (d.abonos || []).reduce((a, x) => a + (Number(x.monto) || 0), 0);

function proponer(D, g, plasticos) {
  const de = (...fs) => g.find((o) => fs.includes(o.fuente)), base = g[0];
  const p = { k: base.id, ids: g.map((o) => o.id), t: base.t, valor: base.valor, fecha: base.fecha, hora: base.hora };
  const desde = (b) => ({ metodo: b === 'efectivo' ? 'efectivo' : 'cuenta', bolsillo: b, con: NOMBRE[b] });
  const con = (t) => ({ metodo: 'tarjeta', tarjetaId: t.id, con: t.nombre });
  const persona = (o, tipo, clase, b) => {
    const nombres = sin(o.persona).split(/[^a-z]+/), d = (D.deudas || []).find((x) => x.tipo === tipo && saldo(x) + 1 >= p.valor && sin(x.persona).split(/[^a-z]+/).some((w) => w.length > 2 && nombres.includes(w)));
    const n = nombreBonito(o.persona);
    return d ? { ...p, clase: 'abono', deudaId: d.id, sub: tipo, titulo: `${tipo === 'meDeben' ? 'Te pagó' : 'Le pagaste a'} ${d.persona}`, ...desde(b) }
      : { ...p, clase, titulo: clase === 'ingreso' ? `De ${n}` : `Envío a ${n}`, categoria: clase === 'ingreso' ? 'otros_ingresos' : 'otros', ...desde(b) };
  };
  const traslado = (a, b) => ({ ...p, clase: 'traslado', desde: a, hacia: b, titulo: b === 'efectivo' ? 'Retiro del cajero' : `De ${NOMBRE[a]} a ${NOMBRE[b]}`, con: NOMBRE[a] });

  const envio = de('bbva-envio'), nequi = de('nequi-recibe'), recibe = de('bbva-recibe'), propio = g.some((o) => o.propio);
  if (envio) return propio && (nequi || /nequi/i.test(envio.entidad)) ? traslado('bbva', 'nequi') : persona(envio, 'yoDebo', 'gasto', 'bbva');
  if (nequi) return propio && /bbva/i.test(nequi.entidad) ? traslado('bbva', 'nequi') : persona(nequi, 'meDeben', 'ingreso', 'nequi');
  if (recibe) return propio ? traslado('nequi', 'bbva') : persona(recibe, 'meDeben', 'ingreso', 'bbva');

  const bbva = D.tarjetas.find((t) => /bbva/.test(sin(`${t.nombre} ${t.banco || ''}`))) || null;
  const retiro = de('bbva-retiro');
  if (retiro) return { ...traslado('bbva', 'efectivo'), plastico: [`bbva-${retiro.u4}`, 'cuenta'] };
  const anula = de('davi-anula');
  if (anula) { const t = tarjetaDe(D, 'davivienda'); return t && { ...p, clase: 'anula', lugar: anula.lugar, ...con(t) }; }

  // de dónde salió
  const nq = de('nequi-pago') || g.some((o) => o.fuente === 'wompi' && /nequi/i.test(o.entidad || ''));
  const sale = de('bbva-pse', 'bbva-tc') ? desde('bbva') : nq ? desde('nequi') : null;
  // ¿pago de una tarjeta suya?
  const tc = de('bbva-tc'), pago = de('rappi-pago', 'davi-pago'), pse = de('pse', 'bbva-pse');
  const suya = tc ? bbva : pago ? (pago.fuente === 'rappi-pago' || /tarjeta/i.test(pago.desc || '') ? tarjetaDe(D, pago.fuente === 'rappi-pago' ? 'rappi' : 'davivienda') : null)
    : pse ? tarjetaDe(D, g.filter((o) => /pse$/.test(o.fuente)).map((o) => `${o.lugar} ${o.desc || ''}`).join(' ')) : null;
  const falta = sale || { falta: 'bolsillo', opciones: AMBOS };
  if (suya && (tc || pago || usa(D, suya))) return { ...p, clase: 'pago', tarjetaId: suya.id, titulo: `Pago de la ${suya.nombre}`, con: suya.nombre, ...(sale ? { bolsillo: sale.bolsillo } : falta), ...(tc ? { plastico: [`bbva-${tc.u4}`, suya.id] } : {}) };

  // una compra o un pago cualquiera
  const lugar = (de('mp', 'wompi') || de('rappi', 'bbva', 'davi', 'nequi-pago') || pse || base).lugar || 'Pago';
  const r = { ...p, clase: 'gasto', titulo: nombreBonito(lugar), categoria: categoriaDe(D, lugar), cuotas: de('mp')?.cuotas || 1, lugar };
  const compra = de('rappi', 'bbva', 'davi');
  if (compra?.fuente === 'bbva') {
    const k = `bbva-${compra.u4}`, es = plasticos[k] || (bbva && String(bbva.ultimos || '') === compra.u4 ? bbva.id : null), t = D.tarjetas.find((x) => x.id === es);
    if (t) return { ...r, ...con(t) };
    if (es === 'cuenta' || !bbva) return { ...r, ...desde('bbva') };
    return { ...r, con: `la BBVA terminada en ${compra.u4}`, falta: 'plastico', plastico: [k], opciones: [{ id: bbva.id, nombre: 'Tarjeta de crédito' }, { id: 'cuenta', nombre: NOMBRE.bbva }] };
  }
  const t = compra ? tarjetaDe(D, compra.fuente === 'rappi' ? 'rappi' : 'davivienda') : sale ? null : tarjetaDe(D, de('mp', 'wompi')?.entidad || '');
  return { ...r, ...(t ? con(t) : falta) };
}

// ---------- lo que ya está anotado ----------
function anotados(D) {
  const xs = [], pon = (que, x, m = {}) => { if (!x.correo && Number(x.monto) > 0) xs.push({ que, monto: Number(x.monto), fecha: x.fecha, tarjetaId: x.tarjetaId, ...m }); };
  for (const m of D.movimientos) if (!m.ajuste && !m.previa) pon(m.tipo === 'ingreso' ? 'entra' : 'sale', m);
  for (const m of D.pagosTarjeta) if (!m.ajuste) pon('pago', m);
  for (const m of D.traslados || []) pon('traslado', m);
  for (const d of D.deudas || []) { const mio = d.tipo === 'meDeben'; if (d.afectaCaja) pon(mio ? 'sale' : 'entra', d); for (const a of d.abonos || []) pon(mio ? 'entra' : 'sale', a); }
  for (const d of D.desprendibles || []) pon('entra', { monto: d.neto, fecha: d.fechaPago });
  return xs;
}
const NATURAL = { gasto: ['sale'], ingreso: ['entra'], pago: ['pago'], traslado: ['traslado'] };
const naturales = (p) => (p.clase === 'abono' ? [p.sub === 'meDeben' ? 'entra' : 'sale'] : p.falta === 'bolsillo' || p.clase === 'pago' ? ['pago', 'sale'] : NATURAL[p.clase] || []);

/** Un gasto fijo (arriendo, luz, una suscripción) que es este mismo pago */
function fijoDe(D, p, usados) {
  const per = p.fecha.slice(0, 7), dia = Number(p.fecha.slice(8)), ps = palabras(`${p.titulo} ${p.lugar || ''}`);
  if (ps.includes('anthropic')) ps.push('claude');
  const cands = (D.fijos || []).filter((f) => f.activo && f.tipo === 'gasto' && !(f.desde > per) && !usados.has(`${f.id}|${per}`)).map((f) => {
    const dif = Math.abs(f.monto - p.valor) / (f.monto || 1), nombre = sin(f.nombre).split(/[^a-z0-9]+/).some((w) => w.length > 2 && !COMUNES.test(w) && (ps.includes(w) || new RegExp(`\\b${w}\\b`).test(sin(p.lugar))));
    const mio = f.metodo === 'tarjeta' ? p.tarjetaId === f.tarjetaId : p.metodo !== 'tarjeta';
    const d = Math.abs(dia - f.dia);
    return mio && (nombre ? dif <= (f.metodo === 'tarjeta' ? 0.15 : 0.5) : dif <= 0.03 && Math.min(d, 30 - d) <= 7) ? { f, dif } : null;
  }).filter(Boolean).sort((a, b) => a.dif - b.dif);
  return cands[0]?.f || null;
}

/** Cuándo se cuadró por última vez cada tarjeta y bolsillo: lo de antes ya está dentro de ese ajuste. */
function cuadres(D) {
  const c = {};
  for (const m of [...D.movimientos, ...D.pagosTarjeta]) {
    if (!m.ajuste) continue;
    const tarjeta = m.tarjetaId && (m.metodo === 'tarjeta' || !m.metodo), k = tarjeta ? m.tarjetaId : m.bolsillo || (m.metodo === 'efectivo' ? 'efectivo' : 'bbva');
    c[k] = Math.max(c[k] || 0, m.creado || m._m || Date.parse(m.fecha) + DIA + BOG);
  }
  return c;
}

export function pendientes(datos, filas, { ahora = Date.now() } = {}) {
  const D = { ...datos, tarjetas: datos.tarjetas || [], movimientos: datos.movimientos || [], pagosTarjeta: datos.pagosTarjeta || [], fijos: datos.fijos || [], ajustes: datos.ajustes || {} };
  const ops = (filas || []).filter((f) => f.dato?.mov).map((f) => ({ ...f.dato.mov, id: f.id, t: Date.parse(f.fecha) })).filter((o) => o.t > ahora - 20 * DIA).sort((a, b) => a.t - b.t);
  if (!ops.length) return [];
  const listos = new Set([...Object.keys(D.ajustes.movsVistos || {}), ...[...D.movimientos, ...D.pagosTarjeta, ...(D.traslados || []), ...(D.deudas || []), ...(D.deudas || []).flatMap((d) => d.abonos || [])].flatMap((x) => x.correo || [])]);
  const plasticos = { ...(D.ajustes.plasticos || {}) }, cu = cuadres(D);
  let ps = grupos(ops).filter((g) => !g.some((o) => listos.has(o.id))).map((g) => proponer(D, g, plasticos)).filter(Boolean);
  ps = ps.filter((p) => { // lo de antes de cuadrar
    const donde = p.falta ? p.opciones.map((o) => (o.id === 'cuenta' ? 'bbva' : o.id)) : [p.metodo === 'tarjeta' || p.clase === 'pago' ? p.tarjetaId : null, p.bolsillo, p.desde, p.hacia].filter(Boolean);
    const antes = (k) => p.t <= (cu[k] || 0);
    return !(p.falta ? donde.every(antes) : donde.some(antes));
  });
  // lo ya anotado: primero lo exacto, para que uno parecido no le quite el puesto al de verdad. Cada anotación tapa un solo pago
  const xs = anotados(D);
  for (const holgura of [() => 1, (v) => Math.max(300, v * 0.02)]) ps = ps.filter((p) => {
    const que = naturales(p), c = xs.filter((x) => !x.usada && que.includes(x.que) && Math.abs(x.monto - p.valor) <= holgura(p.valor) && dias(x.fecha, p.fecha) <= 2)
      .sort((a, b) => (b.tarjetaId === p.tarjetaId) - (a.tarjetaId === p.tarjetaId) || dias(a.fecha, p.fecha) - dias(b.fecha, p.fecha))[0];
    if (c) c.usada = true;
    return !c;
  });
  const usados = new Set();
  ps = ps.map((p) => {
    const f = p.clase === 'gasto' && fijoDe(D, p, usados);
    if (!f) return p;
    const per = p.fecha.slice(0, 7);
    usados.add(`${f.id}|${per}`);
    if (f.metodo === 'tarjeta' || (D.fijosHechos?.[per] || []).includes(f.id)) return null; // la app ya lo cuenta
    return { ...p, clase: 'fijo', fijoId: f.id, per, titulo: f.nombre, antes: f.monto, falta: undefined, opciones: undefined, ...(p.falta ? { con: '' } : {}) };
  }).filter(Boolean);
  // una anulación se lleva su compra; si ya estaba anotada, se ofrece quitarla
  const fuera = new Set();
  for (const a of ps.filter((p) => p.clase === 'anula')) {
    const c = ps.find((p) => p.clase === 'gasto' && !fuera.has(p) && p.tarjetaId === a.tarjetaId && p.valor === a.valor && p.t <= a.t);
    const m = !c && D.movimientos.findLast((x) => x.tipo === 'gasto' && x.tarjetaId === a.tarjetaId && Math.abs(x.monto - a.valor) <= 1 && x.fecha <= a.fecha && dias(x.fecha, a.fecha) <= 60);
    if (m) Object.assign(a, { movId: m.id, titulo: `Anularon: ${m.nota || nombreBonito(a.lugar)}` }); else { fuera.add(a); if (c) fuera.add(c); }
  }
  return ps.filter((p) => !fuera.has(p)).sort((a, b) => b.t - a.t);
}

/** Qué se guarda. `op`: lo que contestó si faltaba saber de dónde salió. */
export function guardarComo(p, op) {
  const base = { monto: p.valor, fecha: p.fecha, correo: p.ids };
  let m = p, plastico = p.plastico?.length === 2 ? p.plastico : undefined;
  if (p.falta === 'plastico') { m = { ...p, ...(op === 'cuenta' ? { metodo: 'cuenta', bolsillo: 'bbva' } : { metodo: 'tarjeta', tarjetaId: op }) }; plastico = [p.plastico[0], op]; }
  if (p.falta === 'bolsillo') m = { ...p, metodo: 'cuenta', bolsillo: op };
  const r = (que, x) => ({ que, x: { ...base, ...x }, ...(plastico ? { plastico } : {}) });
  if (p.clase === 'pago') return r('pago', { tarjetaId: p.tarjetaId, bolsillo: m.bolsillo });
  if (p.clase === 'traslado') return r('traslado', { desde: p.desde, hacia: p.hacia, nota: p.titulo });
  if (p.clase === 'abono') return r('abono', { deudaId: p.deudaId, bolsillo: p.bolsillo });
  if (p.clase === 'fijo') return r('fijo', { fijoId: p.fijoId, per: p.per });
  if (p.clase === 'anula') return r('anula', { movId: p.movId });
  const tj = m.metodo === 'tarjeta';
  return r('movimiento', { tipo: p.clase === 'ingreso' ? 'ingreso' : 'gasto', categoria: p.categoria, metodo: m.metodo, tarjetaId: tj ? m.tarjetaId : null, ...(tj ? {} : { bolsillo: m.bolsillo }), cuotas: tj ? p.cuotas || 1 : 1, nota: p.titulo, origen: 'correo' });
}

/** Una frase corta de cada cosa: "$30.000 en Terpel con la RappiCard" */
export function decir(p) {
  const v = plata(p.valor);
  if (p.clase === 'traslado') return p.hacia === 'efectivo' ? `Sacaste ${v} del cajero` : `Pasaste ${v} de ${NOMBRE[p.desde]} a ${NOMBRE[p.hacia]}`;
  if (p.clase === 'pago') return `Pagaste ${v} de la ${p.con}`;
  if (p.clase === 'ingreso') return `Te llegaron ${v}, ${p.titulo.replace(/^De/, 'de')}`;
  if (p.clase === 'abono') return `${p.titulo} ${v}`;
  if (p.clase === 'anula') return `${p.titulo}, ${v}`;
  if (p.clase === 'fijo') return `Pagaste ${p.titulo}: ${v}`;
  const con = p.con ? (p.metodo === 'tarjeta' ? ` con la ${p.con}` : p.falta ? ` con ${p.con}` : ` desde ${p.con}`) : '';
  return `${/^Envío a/.test(p.titulo) ? `${p.titulo}: ${v}` : `${v} en ${p.titulo}`}${con}`;
}
export function avisoMovs(ps) {
  if (!ps.length) return null;
  return { titulo: ps.length === 1 ? '¿Lo anoto?' : `¿Anoto estos ${ps.length} movimientos?`, texto: ps.slice(0, 3).map(decir).join(' · ') + (ps.length > 3 ? ` y ${ps.length - 3} más` : ''), url: '#movs' };
}
