// Sueño y signos vitales del reloj (Galaxy Watch → Samsung Health).
// Samsung Health deja descargar todos tus datos (Ajustes → Descargar datos personales): salen
// archivos CSV (a veces en un .zip). Aquí se leen y se guarda un resumen por noche y por día.
import { iso, sumarDias, hoy, sum } from './util.js';

// ---------- leer un .zip sin librerías (el navegador ya trae el descompresor) ----------
async function inflar(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const r = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(r).arrayBuffer());
}
async function leerZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = [];
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('El .zip está dañado');
  let p = v.getUint32(e + 16, true);
  const n = v.getUint16(e + 10, true);
  const dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + lx + lc;
    if (!/\.csv$/i.test(nombre) || !interesa(nombre)) continue;
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const datos = u8.subarray(ini, ini + tam);
    const crudo = metodo === 8 ? await inflar(datos) : datos;
    out.push({ nombre, texto: dec.decode(crudo) });
  }
  return out;
}

const TIPOS = [
  ['etapas', /sleep_stage/i],
  ['sueno', /shealth\.sleep(_combined)?\.|health\.sleep\.\d|\.sleep\.csv|sleep_combined/i],
  ['pulso', /heart_rate/i],
  ['estres', /stress/i],
  ['oxigeno', /oxygen_saturation|spo2/i],
  ['pasos', /pedometer_day_summary|step_daily_trend/i],
];
const tipoDe = (nombre) => TIPOS.find(([, re]) => re.test(nombre))?.[0] || null;
const interesa = (nombre) => !!tipoDe(nombre.split('/').pop());

// ---------- CSV de Samsung Health: 1.ª línea = qué es; 2.ª = columnas ----------
function filas(texto) {
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/);
  if (lineas.length < 3) return [];
  const partir = (l) => { const r = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { r.push(c); c = ''; } else c += ch; } r.push(c); return r; };
  const cab = partir(lineas[1]).map((x) => x.trim());
  return lineas.slice(2).filter((l) => l.trim()).map((l) => { const v = partir(l); const o = {}; cab.forEach((k, i) => { o[k] = v[i]; }); return o; });
}
function campo(o, ...nombres) {
  for (const n of nombres) {
    for (const k of Object.keys(o)) if ((k === n || k.endsWith('.' + n)) && o[k] !== undefined && o[k] !== '') return o[k];
  }
  return undefined;
}
// "2026-12-04 10:12:00.000" está en UTC; time_offset dice la zona ("UTC-0500")
function fechaHora(s) {
  if (!s) return null;
  const t = Date.parse(String(s).trim().replace(' ', 'T') + (/[zZ+]/.test(s) ? '' : 'Z'));
  return Number.isFinite(t) ? new Date(t) : null;
}
const minDelDia = (d) => d.getHours() * 60 + d.getMinutes();
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// archivos: File[] (CSV o .zip). Devuelve {noches, vitales, leidos}
export async function leerArchivos(archivos) {
  const csvs = [];
  for (const f of archivos) {
    if (/\.zip$/i.test(f.name)) csvs.push(...await leerZip(await f.arrayBuffer()));
    else if (/\.csv$/i.test(f.name) && interesa(f.name)) csvs.push({ nombre: f.name, texto: await f.text() });
  }
  const por = {};
  for (const c of csvs) { const t = tipoDe(c.nombre.split('/').pop()); if (t) (por[t] ||= []).push(...filas(c.texto)); }

  // noches: la fecha es el día en que te despiertas
  const sesiones = (por.sueno || []).map((o) => {
    const a = fechaHora(campo(o, 'start_time')), b = fechaHora(campo(o, 'end_time'));
    if (!a || !b || b <= a) return null;
    return { id: campo(o, 'datauuid'), a, b, score: Number(campo(o, 'sleep_score')) || null, efic: Number(campo(o, 'efficiency')) || null };
  }).filter(Boolean);
  const etapas = (por.etapas || []).map((o) => ({ sid: campo(o, 'sleep_id'), a: fechaHora(campo(o, 'start_time')), b: fechaHora(campo(o, 'end_time')), e: Number(campo(o, 'stage')) })).filter((x) => x.a && x.b);
  const noches = {};
  for (const s of sesiones) {
    const min = (s.b - s.a) / 60000;
    const siesta = min < 180 && s.a.getHours() >= 10 && s.a.getHours() < 19;
    const f = iso(s.b);
    const n = (noches[f] ||= { id: 'noche-' + f, fecha: f, a: s.a, b: s.b, min: 0, siestaMin: 0, score: null, efic: null, profundo: 0, rem: 0, ligero: 0, despierto: 0 });
    if (siesta) { n.siestaMin += Math.round(min); continue; }
    if (s.a < n.a) n.a = s.a; if (s.b > n.b) n.b = s.b;
    n.min += Math.round(min);
    if (s.score) n.score = Math.max(n.score || 0, s.score);
    if (s.efic) n.efic = s.efic;
    for (const x of etapas) {
      if (x.sid ? x.sid !== s.id : x.a < s.a || x.b > s.b) continue;
      const m = (x.b - x.a) / 60000;
      if (x.e === 40001) n.despierto += m; else if (x.e === 40002) n.ligero += m; else if (x.e === 40003) n.profundo += m; else if (x.e === 40004) n.rem += m;
    }
  }
  const listaNoches = Object.values(noches).filter((n) => n.min >= 60).map((n) => ({
    id: n.id, fecha: n.fecha, ini: hhmm(n.a), fin: hhmm(n.b), min: n.min, siestaMin: n.siestaMin || 0, score: n.score, efic: n.efic,
    profundo: Math.round(n.profundo), rem: Math.round(n.rem), ligero: Math.round(n.ligero), despierto: Math.round(n.despierto),
  }));

  // signos vitales por día
  const dias = {};
  const dia = (d) => (dias[iso(d)] ||= { fc: [], fcMin: Infinity, fcMax: 0, estres: [], spo2: [], pasos: 0 });
  for (const o of por.pulso || []) {
    const d = fechaHora(campo(o, 'start_time')); const v = Number(campo(o, 'heart_rate'));
    if (!d || !(v > 25 && v < 230)) continue;
    const x = dia(d); x.fc.push(v);
    const mn = Number(campo(o, 'min')) || v, mx = Number(campo(o, 'max')) || v;
    if (mn > 25) x.fcMin = Math.min(x.fcMin, mn); x.fcMax = Math.max(x.fcMax, mx);
  }
  for (const o of por.estres || []) { const d = fechaHora(campo(o, 'start_time')); const v = Number(campo(o, 'score')); if (d && v >= 0 && v <= 100) dia(d).estres.push(v); }
  for (const o of por.oxigeno || []) { const d = fechaHora(campo(o, 'start_time')); const v = Number(campo(o, 'spo2')); if (d && v > 60 && v <= 100) dia(d).spo2.push(v); }
  for (const o of por.pasos || []) {
    const raw = campo(o, 'day_time', 'create_time', 'start_time');
    const d = /^\d{10,}$/.test(String(raw)) ? new Date(Number(raw)) : fechaHora(raw);
    const v = Number(campo(o, 'step_count', 'count'));
    if (d && v >= 0) { const x = dia(d); x.pasos = Math.max(x.pasos, v); }
  }
  const prom = (xs) => (xs.length ? Math.round((sum(xs) / xs.length) * 10) / 10 : null);
  const vitales = Object.entries(dias).map(([f, x]) => ({
    id: 'vital-' + f, fecha: f, fc: prom(x.fc), fcMin: Number.isFinite(x.fcMin) ? x.fcMin : null, fcMax: x.fcMax || null,
    estres: prom(x.estres), spo2: prom(x.spo2), spo2Min: x.spo2.length ? Math.min(...x.spo2) : null, pasos: x.pasos || null,
  })).filter((v) => v.fc || v.estres || v.spo2 || v.pasos);

  const desde = sumarDias(hoy(), -120);
  return {
    noches: listaNoches.filter((n) => n.fecha >= desde).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    vitales: vitales.filter((v) => v.fecha >= desde).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    leidos: csvs.length,
  };
}

// ---------- lo que se ve en la app ----------
const minDe = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
// hora de despertar/acostarse como minutos alrededor de la medianoche (para promediar 23:50 y 00:10 bien)
const alrededor = (s) => { const m = minDe(s); return m >= 720 ? m - 1440 : m; };
function desviacion(xs) { if (xs.length < 2) return 0; const p = sum(xs) / xs.length; return Math.sqrt(sum(xs, (x) => (x - p) ** 2) / xs.length); }
const mediana = (xs) => { const o = [...xs].sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : null; };

export function resumenSueno(D, hasta = hoy(), dias = 7) {
  const desde = sumarDias(hasta, -(dias - 1));
  const ns = (D.noches || []).filter((n) => n.fecha >= desde && n.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const meta = (D.ajustes?.tiempo?.sueno || 7.5) * 60;
  if (!ns.length) return { ns, meta, vacio: true };
  const desp = ns.map((n) => minDe(n.fin)), acost = ns.map((n) => alrededor(n.ini));
  const vs = (D.vitales || []).filter((v) => v.fecha >= desde && v.fecha <= hasta);
  const promV = (k) => { const xs = vs.map((v) => v[k]).filter((x) => x != null); return xs.length ? sum(xs) / xs.length : null; };
  return {
    ns, meta, vacio: false,
    prom: sum(ns, (n) => n.min) / ns.length,
    cortas: ns.filter((n) => n.min < meta - 30).length,
    deuda: Math.max(0, sum(ns, (n) => meta - n.min)),
    score: (() => { const xs = ns.map((n) => n.score).filter(Boolean); return xs.length ? sum(xs) / xs.length : null; })(),
    despierta: { mediana: mediana(desp), varia: desviacion(desp) },
    acuesta: { mediana: mediana(acost), varia: desviacion(acost) },
    profundoPct: (() => { const t = sum(ns, (n) => n.profundo + n.rem + n.ligero); return t ? sum(ns, (n) => n.profundo) / t : null; })(),
    remPct: (() => { const t = sum(ns, (n) => n.profundo + n.rem + n.ligero); return t ? sum(ns, (n) => n.rem) / t : null; })(),
    fcMin: promV('fcMin'), estres: promV('estres'), spo2: promV('spo2'), pasos: promV('pasos'),
  };
}
export const ultimaNoche = (D) => [...(D.noches || [])].sort((a, b) => b.fecha.localeCompare(a.fecha))[0] || null;
export const ultimoDato = (D) => [...(D.noches || []), ...(D.vitales || [])].map((x) => x.fecha).sort().pop() || null;
export { minDe };

// ---------- datos que llegan solos (HC Webhook → Supabase) ----------
// filas: [{tipo, t, dato}] de la tabla nexo_salud. Devuelve {noches, vitales} solo con los días desde "desde".
const ETAPA = (e) => {
  const s = String(e).toLowerCase(), n = Number(e);
  if (/deep|profund/.test(s) || n === 5) return 'profundo';
  if (/rem/.test(s) || n === 6) return 'rem';
  if (/light|ligero/.test(s) || n === 4) return 'ligero';
  if (/awake|out_of_bed|despiert/.test(s) || n === 1 || n === 3 || n === 7) return 'despierto';
  return null;
};
export function desdeWebhook(filas, desde) {
  const noches = {}, dias = {};
  const dia = (d) => (dias[iso(d)] ||= { fs: 0, fn: 0, fcMin: Infinity, fcMax: 0, os: 0, on: 0, oMin: Infinity, pasos: 0, hayPasos: false, reposo: [] });
  const sesiones = filas.filter((f) => f.tipo === 'sueno').map((f) => ({ a: new Date(f.dato.a), b: new Date(f.dato.b), etapas: f.dato.etapas || [] })).sort((x, y) => x.a - y.a);
  for (const s of sesiones) {
    const enCama = (s.b - s.a) / 60000;
    if (enCama < 15) continue;
    // Samsung Health cuenta como "sueño" solo el tiempo dormido (ligero + profundo + REM), sin los ratos despierto.
    // Antes aquí se contaba todo el rato en cama: el 6 dic salían 6 h 26 min y en Samsung 6 h 01 min.
    let despierto = 0;
    for (const x of s.etapas) if (ETAPA(x.e) === 'despierto') despierto += (x.b - x.a) / 60000;
    const min = s.etapas.length ? Math.max(0, enCama - despierto) : enCama;
    const siesta = enCama < 180 && s.a.getHours() >= 10 && s.a.getHours() < 19;
    const f = iso(s.b);
    const n = (noches[f] ||= { fecha: f, a: s.a, b: s.b, min: 0, enCama: 0, siestaMin: 0, profundo: 0, rem: 0, ligero: 0, despierto: 0 });
    if (siesta) { n.siestaMin += Math.round(min); continue; }
    if (!n.enCama) { n.a = s.a; n.b = s.b; }
    if (s.a < n.a) n.a = s.a; if (s.b > n.b) n.b = s.b;
    n.min += min; n.enCama += enCama;
    for (const x of s.etapas) { const k = ETAPA(x.e); if (k) n[k] += (x.b - x.a) / 60000; }
  }
  for (const f of filas) {
    const d = new Date(f.t), x = f.dato || {};
    if (f.tipo === 'pulso' && x.avg > 25) { const y = dia(d); y.fs += x.avg; y.fn++; if (x.min > 25) y.fcMin = Math.min(y.fcMin, x.min); y.fcMax = Math.max(y.fcMax, x.max || x.avg); }
    else if (f.tipo === 'oxigeno' && x.avg > 60) { const y = dia(d); y.os += x.avg; y.on++; y.oMin = Math.min(y.oMin, x.min > 60 ? x.min : x.avg); }
    else if (f.tipo === 'pasos' && x.n >= 0) { const y = dia(d); y.pasos += x.n; y.hayPasos = true; }
    else if (f.tipo === 'reposo' && x.bpm > 25) dia(d).reposo.push(x.bpm);
  }
  const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    noches: Object.values(noches).filter((n) => n.fecha >= desde && n.min >= 60).map((n) => limpio({
      id: 'noche-' + n.fecha, fecha: n.fecha, ini: hhmm(n.a), fin: hhmm(n.b), min: Math.round(n.min), enCama: Math.round(n.enCama), siestaMin: n.siestaMin || 0,
      profundo: Math.round(n.profundo), rem: Math.round(n.rem), ligero: Math.round(n.ligero), despierto: Math.round(n.despierto), auto: true,
    })),
    vitales: Object.entries(dias).filter(([f]) => f >= desde).map(([f, y]) => limpio({
      id: 'vital-' + f, fecha: f,
      fc: y.fn ? r1(y.fs / y.fn) : null, fcMin: Number.isFinite(y.fcMin) ? Math.round(y.fcMin) : null, fcMax: y.fcMax ? Math.round(y.fcMax) : null,
      fcReposo: y.reposo.length ? Math.round(sum(y.reposo) / y.reposo.length) : null,
      spo2: y.on ? r1(y.os / y.on) : null, spo2Min: Number.isFinite(y.oMin) ? Math.round(y.oMin) : null,
      pasos: y.hayPasos ? Math.round(y.pasos) : null,
    })).filter((v) => v.fc || v.spo2 || v.pasos),
  };
}
