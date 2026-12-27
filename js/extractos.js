// Extractos de tarjeta: del texto del PDF a una lista de movimientos, y de ahí a lo que Juan no ha anotado.
// Banco de Bogotá y BBVA los lee el código (tablas conocidas). Los demás, la IA del PC: solo copia, y aquí se
// comprueba que cada valor y cada fecha estén tal cual en el PDF. Puro: no guarda ni pinta nada.
import { hoy, iso, sinTildes, diasEntre, sumarDias } from './util.js';
import { cargosTarjeta } from './finanzas.js';
import { CATEGORIAS_GASTO } from './store.js';
import { interpretar } from './parser.js';

// ---------- plata y fechas como las escribe cada banco ----------
/** "$1.204.500", "45,300", "9,120.50", "150.000-" → número; null si no hay */
export function valor(t) {
  const s = String(t ?? '').replace(/[\s$]|cop/gi, '');
  const m = s.match(/^([-+]?)((?:\d[\d.,]*)|[.,]\d+)(-?)$/);
  if (!m) return null;
  let n = m[2].replace(/[.,]$/, ''), dec = '';
  const d = n.match(/[.,](\d{1,2})$/); // solo son centavos si quedan una o dos cifras
  if (d) { dec = d[1]; n = n.slice(0, -d[0].length); }
  const v = Number(`${n.replace(/\D/g, '') || 0}.${dec || 0}`);
  return m[1] === '-' || m[3] ? -v : v;
}
const MES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
const arma = (y, m, d) => { y = Number(y); m = Number(m); d = Number(d); if (y < 100) y += 2000; const f = new Date(y, m - 1, d); return y > 2015 && y < 2060 && f.getMonth() === m - 1 && f.getDate() === d ? iso(f) : null; };
/** Fecha en cualquier formato → 'AAAA-MM-DD'. Si no trae año, la última que no pase de `ref` (+5 días). */
export function leerFecha(t, ref = hoy()) {
  const s = sinTildes(t).trim();
  let m;
  if ((m = s.match(/^(20\d\d)[-/]?(\d\d)[-/]?(\d\d)$/)) && arma(m[1], m[2], m[3])) return arma(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d\d?)[-/. ]?(\d\d?)[-/. ]?(20\d\d|\d\d)$/))) return arma(m[3], m[2], m[1]);
  let d, mes, y;
  if ((m = s.match(/^(\d\d?)(?:\s+de|[-/.])?\s*([a-z]{3})[a-z]*\.?(?:(?:\s+del?|[-/.,])?\s*(20\d\d|\d\d))?$/))) [, d, mes, y] = m;
  else if ((m = s.match(/^([a-z]{3})[a-z]*\.?\s*(\d\d?)(?:,?\s*(20\d\d))?$/))) [, mes, d, y] = m;
  else if ((m = s.match(/^(\d\d?)[-/](\d\d?)$/))) { d = m[1]; mes = null; y = null; }
  else return null;
  const n = mes ? MES[mes] : Number(m[2]);
  if (!n) return null;
  if (y) return arma(y, n, d);
  const a = Number(ref.slice(0, 4)), tope = sumarDias(ref, 5), f = arma(a, n, d);
  return f && f <= tope ? f : arma(a - 1, n, d);
}

// ---------- qué es cada renglón ----------
const tipoDe = (desc, v) => {
  const s = sinTildes(desc);
  if (/^(?:anulacion|reverso|reversion|devolucion|reintegro|contracargo|nota credito)\b/.test(s)) return 'anula'; // el banco devolvió una compra
  if (/^(?:pago|abono)\b|gracias por (?:tu|su) pago/.test(s)) return 'pago';
  if (v < 0) return 'anula';
  if (/cuota\s+(?:de\s+)?manejo|\bmanejo tarjeta/.test(s)) return 'manejo';
  if (/\binteres(?:es)?\b|\bmora\b/.test(s)) return 'interes';
  if (/seguro|comision|4\s?x\s?1000|\bgmf\b|gravamen|^iva\b/.test(s)) return 'cargo';
  return /^avance/.test(s) ? 'avance' : 'compra';
};
const mov = (fecha, desc, v, cuota = 1, cuotas = 1, tasa = null) => ({ ...(Number(cuotas) > 1 && tasa === 0 ? { sinInteres: true } : {}), fecha, desc: desc.replace(/\s+/g, ' ').trim(), valor: Math.abs(v), tipo: tipoDe(desc, v), cuota: Number(cuota) || 1, cuotas: Number(cuotas) || 1 });
const junta = (l) => l.replace(/\s+/g, ' ').trim();

// ---------- tablas conocidas ----------
const RE_BOG = /^\d{5,12} (.+?) (\d\d\/\d\d\/\d{4}) (\d\d\/\d\d\/\d{4}) (\d{1,2}) (-?[\d,.]+) ([\d.]+) /;
function bogota(ls) {
  const r = { banco: 'bogota', movs: [], total: null, minimo: null, corte: null, limite: null, dudas: 0 };
  for (const l of ls) {
    const m = l.match(RE_BOG);
    if (m) { r.movs.push(mov(leerFecha(m[2]), m[1], valor(m[5]), 1, m[4], Number(m[6]))); continue; }
    const fs = l.match(/\d\d\/\d\d\/\d{4}/g);
    if (fs?.length === 2 && !r.limite) [r.corte, r.limite] = fs.map((f) => leerFecha(f));
    r.total ??= valor(sinTildes(l).match(/= ?pago total (-?[\d,.]+)/)?.[1]);
    r.minimo ??= valor(sinTildes(l).match(/= ?pago minimo (-?[\d,.]+)/)?.[1]);
  }
  return r;
}
const RE_BBVA = /^(\d{8}) \d{4,8} (.+?) (?:([\d.]*\d) (\d\d) DE (\d\d) (-?[\d,.]+) .*|- ?([\d,.]+))$/;
function bbva(ls) {
  const r = { banco: 'bbva', movs: [], total: null, minimo: null, corte: null, limite: null, dudas: 0, raros: [] }, fs = [];
  for (const l of ls) {
    const m = l.match(RE_BBVA);
    if (m) { r.movs.push(m[7] ? mov(leerFecha(m[1]), m[2], -valor(m[7])) : mov(leerFecha(m[1]), m[2], valor(m[6]), m[4], m[5], Number(m[3]))); continue; }
    if (/^\d{8} \d{4,8} \S/.test(l)) { r.dudas++; r.raros.push(l); } // en dólares, por ejemplo
    else if (/^\d\d-\d\d-\d{4}$/.test(l)) fs.push(leerFecha(l));
  }
  const o = fs.filter(Boolean).sort();
  if (o.length) { r.limite = o.at(-1); if (o.length > 1) r.corte = o[0]; }
  return r;
}

// ---------- los demás bancos: la IA del PC ----------
const cad = { type: 'string' }, obj = (p) => ({ type: 'object', properties: p, required: Object.keys(p) });
const FORMATO = obj({ pago_total: cad, pago_minimo: cad, fecha_limite: cad, fecha_corte: cad, movimientos: { type: 'array', items: obj({ fecha: cad, descripcion: cad, cuota: cad, valor: cad }) } });
const SISTEMA = `Lees una parte de un extracto de tarjeta de crédito colombiano, sacada de un PDF. Copia los datos EXACTAMENTE como están escritos: no conviertas números ni fechas y no inventes nada. Lo que no esté, déjalo "".
- movimientos: cada compra, avance, pago, seguro o cobro de la tabla, en orden y sin saltarte ninguno. No son movimientos los totales, los saldos, el cupo ni las tasas.
- valor: el valor completo de la compra (no la cuota del mes ni el saldo pendiente), con su signo si es negativo.
- cuota: como aparezca, por ejemplo "2/6" o "1 de 3".
- pago_total y pago_minimo: la plata que hay que pagar este mes. fecha_limite: hasta cuándo se paga. fecha_corte: la de facturación.`;
const POR_PARTE = 30;
const RE_FECHA = /\b(?:20\d\d[-/]\d\d[-/]\d\d|\d\d?[-/]\d\d?(?:[-/](?:20)?\d\d)?|20\d{6}|\d\d?(?: de |[-/ ])[a-z]{3,10}\.?(?:(?: del? |[-/ ])20\d\d)?|[a-z]{3} \d\d?,? 20\d\d)\b/;
const pegado = (t) => sinTildes(t).replace(/[\s$]/g, '');
async function conIA(ls, pensar) {
  const r = { banco: null, movs: [], total: null, minimo: null, corte: null, limite: null, dudas: 0, raros: [] }, crudos = [];
  const utiles = ls.filter((l) => /\d|extracto/i.test(l)), todo = pegado(utiles.join(' '));
  const esta = (t) => { const p = pegado(t || ''); return p.length > 1 && todo.includes(p); };
  for (let i = 0; i < utiles.length; i += POR_PARTE) {
    const x = await pensar({ sistema: SISTEMA, texto: utiles.slice(i, i + POR_PARTE).join('\n'), formato: FORMATO });
    if (!x || x.error) { const e = new Error(x?.error || 'La IA del PC no contestó'); e.espera = true; throw e; }
    let j;
    try { j = JSON.parse(x.texto); } catch { throw new Error('La IA del PC contestó algo que no se entiende'); }
    crudos.push(...(j.movimientos || []));
    if (esta(j.pago_total)) r.total ??= valor(j.pago_total);
    if (esta(j.pago_minimo)) r.minimo ??= valor(j.pago_minimo);
    if (esta(j.fecha_limite)) r.limite ??= leerFecha(j.fecha_limite, sumarDias(hoy(), 45));
    if (esta(j.fecha_corte)) r.corte ??= leerFecha(j.fecha_corte);
  }
  const ref = r.corte || r.limite || hoy();
  const libres = utiles.map((l) => ({ l, p: pegado(l), f: leerFecha(sinTildes(l).match(RE_FECHA)?.[0] || '', ref) }));
  for (const c of crudos) {
    const v = valor(c.valor), pv = pegado(c.valor || ''), pd = pegado(c.descripcion || '').slice(0, 14);
    // el renglón del PDF de donde salió: su fecha manda sobre la que copió la IA
    const i = libres.findIndex((x) => x.f && pv && pd.length > 2 && x.p.includes(pv) && x.p.includes(pd));
    const f = i >= 0 ? libres.splice(i, 1)[0].f : esta(c.fecha) && esta(c.valor) ? leerFecha(c.fecha, ref) : null;
    if (!v || !f) { r.dudas++; r.raros.push(junta(`${c.fecha} ${c.descripcion} ${c.valor}`)); continue; }
    const q = String(c.cuota || '').match(/(\d+)\s*(?:\/|de)\s*(\d+)/i);
    r.movs.push(mov(f, c.descripcion || '', v, q?.[1], q?.[2]));
  }
  // renglones que empiezan con fecha y traen plata, pero la IA no devolvió
  const sobran = libres.filter((x) => x.f && sinTildes(x.l).search(RE_FECHA) === 0 && /\d[.,]\d{3}\b/.test(x.l) && !r.movs.some((m) => x.p.includes(pegado(m.desc).slice(0, 14)))).map((x) => x.l);
  if (sobran.length) r.raros = sobran; // el renglón completo del PDF dice más que lo que copió la IA
  r.dudas = Math.max(r.dudas, sobran.length);
  r.raros = r.raros.slice(0, 12).map((l) => l.slice(0, 160));
  return r;
}

/** Renglones del PDF → { banco, movs, total, minimo, corte, limite, dudas }. `pensar(orden)` = la IA del PC.
 *  Si la IA no está disponible, el error lleva `espera: true` (se intenta después). */
export async function leer(lineas, pensar = null) {
  const ls = lineas.map(junta).filter(Boolean);
  if (ls.some((l) => RE_BOG.test(l))) return bogota(ls);
  if (ls.some((l) => RE_BBVA.test(l))) return bbva(ls);
  if (!pensar) { const e = new Error('Este banco lo lee la IA del PC'); e.espera = true; throw e; }
  return conIA(ls, pensar);
}

// ---------- el camino completo de un PDF (corre en el PC) ----------
const esTarjeta = (ls) => ls.map(junta).some((l) => RE_BOG.test(l) || RE_BBVA.test(l)) || /pago minimo|cupo (?:total|disponible|de credito|utilizado)/.test(sinTildes(ls.map(junta).join(' ')));
/** Una fila de nexo_extractos → lo que se guarda en ella, o null si hay que esperar (IA apagada, sin internet).
 *  lineas = lineasDePdf de nomina.js; claves = las que Juan guardó en este PC (nunca salen en el resultado). */
export async function procesar(f, { lineas, claves = [], pensar = null }) {
  const cs = [...claves], fallo = (detalle) => ({ estado: 'error', detalle, pdf: null });
  let ls;
  try {
    ls = await lineas(Uint8Array.from(atob(f.pdf), (c) => c.charCodeAt(0)).buffer, async () => cs.shift() ?? null, { paginas: 12, intentos: claves.length + 1 });
  } catch (e) {
    if (/clave/i.test(e.message || '')) return { estado: 'clave', detalle: claves.length ? 'Ninguna de las contraseñas guardadas lo abrió' : 'Falta la contraseña' };
    return e.name === 'InvalidPDFException' ? fallo('El PDF llegó dañado') : null;
  }
  if (ls.length < 5) return fallo('El PDF es una imagen: no trae texto para leer');
  if (!esTarjeta(ls)) return { estado: 'leido', detalle: null, pdf: null, datos: { otro: true, movs: [] } }; // ahorros, préstamos…
  try {
    const datos = await leer(ls, pensar);
    return datos.movs.length || datos.total != null ? { estado: 'leido', detalle: null, pdf: null, datos } : fallo('No encontré los movimientos');
  } catch (e) { return e.espera ? null : fallo(e.message); }
}

// ---------- comparar con lo que está anotado ----------
export const llave = (m) => `${m.fecha}|${m.valor}|${sinTildes(m.desc).slice(0, 40)}`;
/** Las deudas de cuando empezó la app ya entraron como saldo: lo de ese día para atrás no se ofrece. */
const arranque = (D) => D.movimientos.reduce((a, m) => (m.creado && (!a || m.creado < a) ? m.creado : a), 0);

export function comparar(D, t, x, descartados = []) {
  const r = { cuadran: 0, antes: 0, intereses: 0, faltan: [], parecidas: [], otras: [], pagos: [], anuladas: [] };
  const ini = arranque(D) ? iso(new Date(arranque(D))) : '', fuera = new Set(descartados), usados = new Set();
  const app = cargosTarjeta(D, t).filter((c) => c.k === 1).map((c) => ({ id: c.mov?.id || `${c.fijo.id}|${c.fechaCompra}`, fecha: c.fechaCompra, monto: Number((c.mov || c.fijo).monto), mov: c.mov, nombre: c.nombre }));
  const sinTarjeta = D.movimientos.filter((m) => m.tipo === 'gasto' && !m.previa && !m.ajuste && !(m.metodo === 'tarjeta' && m.tarjetaId === t.id)).map((m) => ({ id: m.id, fecha: m.fecha, monto: Number(m.monto), mov: m }));
  const pagos = D.pagosTarjeta.filter((p) => p.tarjetaId === t.id).map((p) => ({ id: p.id, fecha: p.fecha, monto: Number(p.monto) }));
  const buscar = (lista, m, dias, dif) => {
    const c = lista.filter((a) => !usados.has(a.id) && Math.abs(a.monto - m.valor) <= dif && Math.abs(diasEntre(a.fecha, m.fecha)) <= dias)
      .sort((a, b) => Math.abs(a.monto - m.valor) - Math.abs(b.monto - m.valor) || Math.abs(diasEntre(a.fecha, m.fecha)) - Math.abs(diasEntre(b.fecha, m.fecha)))[0];
    if (c) usados.add(c.id);
    return c;
  };
  let quedan = [];
  const anula = [];
  for (const m of x.movs) {
    if (m.fecha <= ini) r.antes++;
    else if (m.tipo === 'anula') anula.push(m);
    else if (m.tipo === 'interes') r.intereses += m.valor; // la app los calcula
    else if (m.tipo === 'manejo' && Number(t.cuotaManejo)) r.cuadran++;
    else if (m.tipo === 'pago') { if (buscar(pagos, m, 6, 1)) r.cuadran++; else if (!fuera.has(llave(m))) r.pagos.push(m); }
    else quedan.push(m);
  }
  // una anulación se lleva su compra: la del mismo extracto, o la que ya estaba anotada
  for (const a of anula) {
    const i = quedan.findIndex((m) => m.valor === a.valor && m.fecha <= sumarDias(a.fecha, 3));
    const c = app.filter((x) => x.mov && !usados.has(x.id) && Math.abs(x.monto - a.valor) <= 1 && x.fecha <= sumarDias(a.fecha, 3) && diasEntre(x.fecha, a.fecha) <= 90).at(-1);
    if (i >= 0) quedan.splice(i, 1);
    if (c && !fuera.has(llave(a))) { usados.add(c.id); r.anuladas.push({ ...a, mov: c.mov }); }
  }
  // primero todas las exactas, para que una parecida no le quite el puesto a la de verdad
  quedan = quedan.filter((m) => (buscar(app, m, 5, 1) ? (r.cuadran++, false) : !fuera.has(llave(m))));
  for (const m of quedan) {
    const p = buscar(app, m, 3, Math.max(500, m.valor * 0.03));
    if (p?.mov) { r.parecidas.push({ ...m, mov: p.mov }); continue; }
    if (p) { r.cuadran++; continue; } // un fijo que subió un poco
    const o = buscar(sinTarjeta, m, 2, 1);
    if (o) r.otras.push({ ...m, mov: o.mov }); else r.faltan.push(m);
  }
  return r;
}

const palabras = (t) => sinTildes(t).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 3 && !/^\d+$|^(?:bogota|colombia|compra|tienda|pago)$/.test(p));
/** La categoría que Juan le puso antes a algo parecido; si no, por las palabras; si no, otros. */
function categoriaDe(D, desc) {
  const ps = palabras(desc);
  const antes = D.movimientos.findLast((m) => m.tipo === 'gasto' && m.nota && m.categoria && m.categoria !== 'otros' && palabras(m.nota).some((p) => ps.includes(p)));
  const c = antes?.categoria || interpretar(ps.join(' '), D).categoria;
  return CATEGORIAS_GASTO.some((x) => x.id === c) ? c : 'otros';
}
/** Un renglón del extracto → el movimiento que se guarda. Un avance es deuda de la tarjeta, no un gasto del mes. */
export const paraAnotar = (D, t, m) => ({
  tipo: 'gasto', monto: Math.round(m.valor), fecha: m.fecha, categoria: categoriaDe(D, m.desc), metodo: 'tarjeta', tarjetaId: t.id, cuotas: m.cuotas, nota: bonito(m.desc), origen: 'extracto',
  ...(m.sinInteres ? { sinInteres: true } : {}), ...(m.tipo === 'avance' ? { previa: true } : {}),
});

/** De cuál tarjeta es el correo, por la dirección del banco. null = no se sabe. */
const DOMINIOS = [[/bancodebogota/, 'bogota'], [/bbva/, 'bbva'], [/@(?:[\w.-]+\.)?nu\.com/, 'nu'], [/rappi/, 'rappi'], [/davivienda|daviplata/, 'davivienda'], [/codensa|enel|scotiabank|colpatria/, 'codensa']];
export function deQuien(D, { de = '' }, banco = null) {
  const k = banco || DOMINIOS.find(([re]) => re.test(String(de).toLowerCase()))?.[1];
  if (!k) return null;
  const es = new RegExp(`(?:^|[^a-z])${k}`);
  return D.tarjetas.find((t) => es.test(sinTildes(`${t.nombre},${t.banco},${t.alias || ''}`))) || null;
}
/** "RAPPI*PRUEBA   BOGOTA CO" → "Rappi Prueba" */
export const bonito = (d) => junta(String(d).replace(/[*_]+/g, ' ').replace(/\s+(?:bogota|medellin|cali)?(?:\s+d\.?c\.?)?\s*(?:\bcol?\b)?\s*$/i, '')).toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).slice(0, 60);
