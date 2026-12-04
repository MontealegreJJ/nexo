// Nómina: leer desprendibles (PDF), sueldo promedio, novedades y recordatorios.
// El PDF se lee en el propio celular con pdf.js; el archivo no sale del dispositivo.
import { iso, hoy, periodoDe, moverPeriodo, sum, sinTildes, fechaDia, diasEntre, sumarDias, aFecha } from './util.js';

// ---------- leer el PDF ----------
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
let lib = null;
async function cargarPdfjs() {
  if (!lib) {
    lib = await import(PDFJS + 'pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  }
  return lib;
}

// Devuelve el texto por renglones (agrupa los pedazos que están a la misma altura)
export async function lineasDePdf(buffer, pedirClave) {
  const pdf = await cargarPdfjs();
  let password;
  for (let intento = 0; intento < 4; intento++) {
    try {
      const doc = await pdf.getDocument({ data: new Uint8Array(buffer.slice(0)), password }).promise;
      const lineas = [];
      for (let p = 1; p <= Math.min(doc.numPages, 4); p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        const filas = [];
        for (const it of tc.items) {
          if (!it.str || !it.str.trim()) continue;
          const x = it.transform[4], y = it.transform[5];
          let f = filas.find((r) => Math.abs(r.y - y) < 3);
          if (!f) { f = { y, items: [] }; filas.push(f); }
          f.items.push({ x, s: it.str.trim() });
        }
        filas.sort((a, b) => b.y - a.y);
        for (const f of filas) lineas.push(f.items.sort((a, b) => a.x - b.x).map((i) => i.s).join('   '));
      }
      return lineas;
    } catch (e) {
      if (e?.name === 'PasswordException') {
        password = await pedirClave(intento > 0);
        if (password == null) throw new Error('Sin la clave no puedo abrir ese PDF');
        continue;
      }
      throw e;
    }
  }
  throw new Error('La clave no funcionó');
}

// ---------- entender el texto ----------
const RE_VAL = /\$?\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?![\d.,])|(?<![\d.,])\d{4,8}[.,]\d{2}(?![\d.,])/g;
export function valorDe(s) {
  let t = String(s).replace(/[$\s]/g, '');
  if (/[.,]\d{1,2}$/.test(t)) t = t.replace(/[.,]\d{1,2}$/, '');
  return Number(t.replace(/[.,]/g, '')) || 0;
}

const NETO = /\bneto\b|total a pagar|valor a pagar|total pagado|a consignar|pago neto|neto a pagar|valor neto/;
const TDEV = /total\s*(devengad|ingreso|pago|devengo|percepcion)|devengado total|total de devengos|suma devengad/;
const TDED = /total\s*(deduc|descuent|egreso|retencion)|deducciones total|suma deducc/;
const DED = /salud|\beps\b|pension|\bafp\b|solidaridad|retencion|retefuente|embargo|libranza|prestamo|descuento|aporte|cooperativ|fondo de empleados|sindicat|anticipo|seguro|multa|deduc|celular|uniforme|cuota|ahorro/;
const DEV = /basico|sueldo|salario|hora|extra|recargo|dominical|festiv|nocturn|auxilio|transporte|bonific|comision|propina|incapacidad|vacacion|prima|cesantia|devengad|domicilio|rodamiento|kilometr|viatico|ajuste|reintegro|licencia|turno|\bhed\b|\bhen\b|\brn\b/;

const MESES = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, set: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };

function fechasEn(texto) {
  const t = sinTildes(texto), out = [];
  const add = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2015) return;
    const f = iso(new Date(y, m - 1, d));
    if (diasEntre(f, hoy()) > -45) out.push(f);
  };
  for (const m of t.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) add(m[1], m[2], m[3]);
  for (const m of t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) add(m[3], m[2], m[1]);
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:de\s+)?([a-z]{3,10})\.?\s*(?:de\s+|del\s+)?(\d{4})\b/g)) if (MESES[m[2]]) add(m[3], MESES[m[2]], m[1]);
  for (const m of t.matchAll(/\b([a-z]{3,10})\.?\s+(\d{1,2}),?\s*(?:de\s+)?(\d{4})\b/g)) if (MESES[m[1]]) add(m[3], MESES[m[1]], m[2]);
  // "del 1 al 15 de noviembre de 2026"
  for (const m of t.matchAll(/\b(\d{1,2})\s+al\s+(\d{1,2})\s+de\s+([a-z]{3,10})\s+(?:de\s+)?(\d{4})\b/g)) if (MESES[m[3]]) { add(m[4], MESES[m[3]], m[1]); add(m[4], MESES[m[3]], m[2]); }
  return [...new Set(out)].sort();
}

export function analizarLineas(lineas) {
  const conceptos = [];
  let neto = 0, devTotal = 0, dedTotal = 0;
  for (const linea of lineas) {
    const ms = [...linea.matchAll(RE_VAL)];
    if (!ms.length) continue;
    let ultimo = '', fin = 0;
    const pares = [];
    for (const m of ms) {
      const txt = linea.slice(fin, m.index).replace(/\s+/g, ' ').trim();
      fin = m.index + m[0].length;
      const limpio = txt.replace(/^[\d\s.,:%-]+/, '').replace(/[\s\d.,:%$-]+$/, '').trim();
      if (/[a-zA-ZÁÉÍÓÚáéíóúñÑ]{2,}/.test(limpio)) { ultimo = limpio; pares.push({ nombre: limpio, valor: valorDe(m[0]) }); }
      else if (ultimo && pares.length) pares[pares.length - 1].valor = valorDe(m[0]); // misma fila, otra columna
    }
    for (const p of pares) {
      const s = sinTildes(p.nombre);
      if (!p.valor) continue;
      if (NETO.test(s)) neto = p.valor;
      else if (TDEV.test(s)) devTotal = p.valor;
      else if (TDED.test(s)) dedTotal = p.valor;
      else if (/\btotal\b|subtotal|\bnit\b|cedula|\bc\.?c\b|cuenta|\bbase\b|\bibc\b/.test(s)) continue;
      else if (DED.test(s)) conceptos.push({ ...p, tipo: 'ded' });
      else if (DEV.test(s)) conceptos.push({ ...p, tipo: 'dev' });
      else conceptos.push({ ...p, tipo: 'otro' });
    }
  }
  const fechas = fechasEn(lineas.join('\n'));
  const fechaPago = fechas.filter((f) => f <= sumarDias(hoy(), 10)).pop() || hoy();
  const previas = fechas.filter((f) => f < fechaPago && diasEntre(f, fechaPago) <= 35);
  const devengado = devTotal || sum(conceptos.filter((c) => c.tipo === 'dev'), (c) => c.valor);
  const deducciones = dedTotal || sum(conceptos.filter((c) => c.tipo === 'ded'), (c) => c.valor);
  const netoFinal = neto || Math.max(0, devengado - deducciones);
  const cuadra = neto && devengado && Math.abs(devengado - deducciones - neto) < 1000;
  return {
    fechaPago, desde: previas[0] || null, neto: netoFinal, devengado, deducciones, conceptos,
    leido: { neto: !!neto, devTotal: !!devTotal, dedTotal: !!dedTotal },
    confianza: cuadra ? 'alta' : neto ? 'media' : 'baja',
  };
}

// ---------- análisis ----------
const ESPERADOS = { mensual: 1, quincenal: 2, semanal: 4 };
export const ajustesNomina = (D) => ({ frecuencia: 'quincenal', dias: [15, 30], estimar: 'promedio3', ...(D.ajustes.nomina || {}) });

export function porMes(D) {
  const m = new Map();
  for (const d of D.desprendibles || []) {
    const p = periodoDe(d.fechaPago);
    const x = m.get(p) || { per: p, neto: 0, devengado: 0, deducciones: 0, n: 0, docs: [] };
    x.neto += d.neto || 0; x.devengado += d.devengado || 0; x.deducciones += d.deducciones || 0; x.n++; x.docs.push(d);
    m.set(p, x);
  }
  return m;
}

export function estadisticas(D) {
  const A = ajustesNomina(D);
  const actual = hoy().slice(0, 7);
  const meses = [...porMes(D).values()].sort((a, b) => a.per.localeCompare(b.per));
  for (const x of meses) x.completo = x.per < actual || x.n >= (ESPERADOS[A.frecuencia] || 99);
  const completos = meses.filter((x) => x.completo);
  const prom = (arr) => (arr.length ? sum(arr, (x) => x.neto) / arr.length : 0);
  const ult3 = completos.slice(-3), ult6 = completos.slice(-6);
  const promedio3 = prom(ult3), promedio6 = prom(ult6);
  const minimo3 = ult3.length ? Math.min(...ult3.map((x) => x.neto)) : 0;
  const minimo = completos.length ? Math.min(...completos.map((x) => x.neto)) : 0;
  const maximo = completos.length ? Math.max(...completos.map((x) => x.neto)) : 0;
  // si todavía no hay un mes completo, se proyecta con lo que hay
  let estimado = A.estimar === 'minimo3' ? minimo3 : promedio3;
  if (!estimado && meses.length) {
    const docs = D.desprendibles;
    estimado = (sum(docs, (d) => d.neto) / docs.length) * (ESPERADOS[A.frecuencia] || 1);
  }
  // de dónde sale el sueldo: promedio por pago, solo con los desprendibles que traen detalle (últimos 6)
  const conDetalle = (D.desprendibles || []).filter((d) => (d.conceptos || []).some((c) => c.tipo === 'dev' || c.tipo === 'ded'))
    .sort((a, b) => a.fechaPago.localeCompare(b.fechaPago)).slice(-6);
  const acum = new Map();
  for (const d of conDetalle) for (const c of d.conceptos || []) {
    if (c.tipo !== 'dev' && c.tipo !== 'ded') continue;
    const k = c.tipo + '|' + clave(c.nombre);
    const x = acum.get(k) || { nombre: c.nombre, tipo: c.tipo, total: 0 };
    x.total += c.valor; acum.set(k, x);
  }
  const conceptos = [...acum.values()].map((x) => ({ ...x, porPago: x.total / (conDetalle.length || 1) })).sort((a, b) => b.porPago - a.porPago);
  const variacion = completos.length >= 2 ? (completos.at(-1).neto - completos.at(-2).neto) / (completos.at(-2).neto || 1) : null;
  return { A, meses, completos, promedio3, promedio6, minimo3, minimo, maximo, estimado, conceptos, variacion };
}

const clave = (n) => sinTildes(n).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

// Sueldo de un mes para el cálculo de "te queda": lo recibido, o el estimado si aún falta
export function sueldoMes(D, per) {
  if (!(D.desprendibles || []).length) return null;
  const e = estadisticas(D);
  const recibido = porMes(D).get(per)?.neto || 0;
  const actual = hoy().slice(0, 7);
  const esperado = per < actual ? recibido : Math.max(recibido, e.estimado || 0);
  return { recibido, esperado, estimado: e.estimado };
}

// ¿Qué cambió en este desprendible frente a los anteriores?
export function novedades(D, d) {
  const out = [];
  const antes = (D.desprendibles || []).filter((x) => x.id !== d.id && x.fechaPago < d.fechaPago).sort((a, b) => b.fechaPago.localeCompare(a.fechaPago)).slice(0, 6);
  const f = (n) => '$' + Math.round(n).toLocaleString('es-CO');
  if (antes.length) {
    const prom = sum(antes, (x) => x.neto) / antes.length;
    const dif = prom ? (d.neto - prom) / prom : 0;
    if (Math.abs(dif) >= 0.15) out.push({ nivel: dif < 0 ? 'amarillo' : 'info', texto: `Este pago fue ${Math.round(Math.abs(dif) * 100)} % ${dif < 0 ? 'más bajo' : 'más alto'} que tus pagos anteriores (${f(d.neto)} contra ${f(prom)} en promedio).` });
    const vistos = new Map();
    for (const x of antes) for (const c of x.conceptos || []) {
      const k = c.tipo + '|' + clave(c.nombre);
      const v = vistos.get(k) || { n: 0, total: 0 }; v.n++; v.total += c.valor; vistos.set(k, v);
    }
    for (const c of d.conceptos || []) {
      if (c.tipo !== 'ded') continue;
      const v = vistos.get('ded|' + clave(c.nombre));
      if (!v) out.push({ nivel: 'amarillo', texto: `Descuento nuevo: "${c.nombre}" por ${f(c.valor)}. Si no sabes qué es, pregunta en nómina.` });
      else if (c.valor > (v.total / v.n) * 1.25 && c.valor - v.total / v.n > 5000) out.push({ nivel: 'amarillo', texto: `"${c.nombre}" subió a ${f(c.valor)} (antes ${f(v.total / v.n)} en promedio).` });
    }
    const ahora = new Set((d.conceptos || []).filter((c) => c.tipo === 'dev').map((c) => clave(c.nombre)));
    for (const [k, v] of vistos) {
      const [tipo, nombre] = k.split('|');
      if (tipo === 'dev' && v.n >= Math.min(3, antes.length) && !ahora.has(nombre) && /auxilio|transporte|basico|salario|sueldo/.test(nombre)) out.push({ nivel: 'amarillo', texto: `Esta vez no aparece "${nombre}", que antes siempre venía.` });
    }
  }
  // salud y pensión: en Colombia son 4 % cada una sobre lo salarial (sin auxilio de transporte)
  const dev = (d.conceptos || []).filter((c) => c.tipo === 'dev' && !/auxilio|transporte/.test(sinTildes(c.nombre)));
  const baseSal = sum(dev, (c) => c.valor);
  if (baseSal > 0) for (const [re, nom] of [[/salud|\beps\b/, 'Salud'], [/pension|\bafp\b/, 'Pensión']]) {
    const c = (d.conceptos || []).find((x) => x.tipo === 'ded' && re.test(sinTildes(x.nombre)));
    if (!c) continue;
    const esperado = baseSal * 0.04;
    if (Math.abs(c.valor - esperado) > Math.max(3000, esperado * 0.12)) out.push({ nivel: 'info', texto: `${nom}: te descontaron ${f(c.valor)}; el 4 % de lo salarial que aparece sería ≈ ${f(esperado)}. Puede haber una razón (base mínima, pagos no salariales), pero vale la pena revisarlo.` });
  }
  return out;
}

// Pagos que ya debieron llegar y todavía no tienen desprendible
export function pagosPendientes(D) {
  const A = ajustesNomina(D);
  if (!A.activo && !(D.desprendibles || []).length) return [];
  const h = hoy(), out = [];
  for (const k of [-1, 0]) {
    const [y, m] = moverPeriodo(h.slice(0, 7), k).split('-').map(Number);
    for (const dia of A.dias || []) {
      const f = iso(fechaDia(y, m, dia));
      const atras = diasEntre(f, h);
      if (atras < 0 || atras > 20) continue;
      const tiene = (D.desprendibles || []).some((d) => Math.abs(diasEntre(d.fechaPago, f)) <= 7);
      if (!tiene) out.push({ fecha: f, dias: atras });
    }
  }
  return out;
}

// ---------- recordatorio en el calendario del celular (y del reloj) ----------
function reglaDias(dias) { return [...new Set(dias.map((d) => (d >= 28 ? -1 : d)))].sort((a, b) => a - b).join(','); }
function proximoPago(dias) {
  const h = hoy();
  for (let k = 0; k < 2; k++) {
    const [y, m] = moverPeriodo(h.slice(0, 7), k).split('-').map(Number);
    const fs = dias.map((d) => iso(fechaDia(y, m, d))).filter((f) => f >= h).sort();
    if (fs.length) return fs[0];
  }
  return h;
}
export function enlaceGoogleCalendar(D, url) {
  const A = ajustesNomina(D);
  const f = proximoPago(A.dias).replace(/-/g, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: 'Subir desprendible a Nexo', ctz: 'America/Bogota',
    dates: `${f}T190000/${f}T191500`,
    details: `Abre Nexo → Nómina y sube el desprendible de este pago.\n${url}`,
    recur: `RRULE:FREQ=MONTHLY;BYMONTHDAY=${reglaDias(A.dias)}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
export function archivoIcs(D, url) {
  const A = ajustesNomina(D);
  const f = proximoPago(A.dias).replace(/-/g, '');
  const ahora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nexo//ES', 'BEGIN:VEVENT', `UID:nexo-nomina-${Date.now()}@nexo`, `DTSTAMP:${ahora}`,
    `DTSTART;TZID=America/Bogota:${f}T190000`, `DTEND;TZID=America/Bogota:${f}T191500`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${reglaDias(A.dias)}`,
    'SUMMARY:Subir desprendible a Nexo', `DESCRIPTION:Abre Nexo → Nómina y sube el desprendible de este pago. ${url}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Subir desprendible a Nexo', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
