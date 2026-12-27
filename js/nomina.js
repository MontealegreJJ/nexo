// Nómina: leer desprendibles (PDF), sueldo promedio, novedades y recordatorios.
// El PDF se lee en el propio celular con pdf.js; el archivo no sale del dispositivo.
import { iso, hoy, periodoDe, moverPeriodo, sum, sinTildes, fechaDia, diasEntre, sumarDias, aFecha } from './util.js';
import { novedadHoras, revisar } from './horas.js';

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
// `paginas`: hasta cuántas; `intentos`: cuántas claves se prueban
export async function lineasDePdf(buffer, pedirClave, { paginas = 4, intentos = 4 } = {}) {
  const pdf = await cargarPdfjs();
  let password;
  for (let intento = 0; intento < intentos; intento++) {
    try {
      const doc = await pdf.getDocument({ data: new Uint8Array(buffer.slice(0)), password }).promise;
      const lineas = [];
      for (let p = 1; p <= Math.min(doc.numPages, paginas); p++) {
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

// ---------- leer fotos y capturas de pantalla (OCR en el propio celular) ----------
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
let ocr = null, ocrTm = null;
async function lector() {
  clearTimeout(ocrTm);
  if (!ocr) ocr = (async () => {
    const m = await import(TESS);
    const T = m.default || m;
    const w = await T.createWorker('spa');
    await w.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
    return w;
  })().catch((e) => { ocr = null; throw e; });
  return ocr;
}
export const lectorListo = () => !!ocr;
function soltarLector() {
  clearTimeout(ocrTm);
  ocrTm = setTimeout(async () => { const p = ocr; ocr = null; (await p)?.terminate(); }, 120000);
}

// Agranda la imagen, la pasa a grises y borra las líneas de la tabla, que confunden al lector
async function prepararImagen(file, escala = 3, { borrarLineas = true, largoV = 0 } = {}) {
  const img = await createImageBitmap(file);
  const s = Math.min(escala, (1400 * escala) / img.width, Math.sqrt(12e6 / (img.width * img.height)));
  const W = Math.round(img.width * s), H = Math.round(img.height * s);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H), p = d.data;
  const g = new Float32Array(W * H);
  let suma = 0;
  for (let i = 0; i < W * H; i++) { g[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11; suma += g[i]; }
  if (suma / (W * H) < 110) for (let i = 0; i < W * H; i++) g[i] = 255 - g[i]; // pantalla oscura con letras claras
  const borrar = new Uint8Array(W * H);
  if (borrarLineas) for (let y = 0; y < H; y++) {
    let run = 0;
    for (let x = 0; x <= W; x++) {
      if (x < W && g[y * W + x] < 165) run++;
      else { if (run > W * 0.12) for (let k = x - run; k < x; k++) borrar[y * W + k] = 1; run = 0; }
    }
  }
  if (borrarLineas) for (let x = 0; x < W; x++) {
    let run = 0;
    for (let y = 0; y <= H; y++) {
      if (y < H && g[y * W + x] < 165) run++;
      else { if (run > Math.max(14 * s, H * largoV)) for (let k = y - run; k < y; k++) borrar[k * W + x] = 1; run = 0; }
    }
  }
  for (let i = 0; i < W * H; i++) {
    const v = borrar[i] ? 255 : Math.max(0, Math.min(255, ((g[i] - 60) * 255) / 165));
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255;
  }
  cx.putImageData(d, 0, 0);
  return cv;
}

// "$ 437 727.0C|" → 437727 (el lector a veces confunde los centavos ",00" con letras)
function montoOcr(s) {
  let t = s.replace(/[|[\](){}!]/g, ' ').trim();
  t = t.replace(/[.,\s]\s?[0OoCcDQ€]{2}\W*$/, '').replace(/[.,]\s?[0-9OoCcDQ€]{1,2}\W*$/, '').replace(/\s+[cCoO0][oOlI1cC0]{0,2}\W*$/, '');
  const dig = t.replace(/\D/g, '');
  return dig.length >= 3 && dig.length <= 9 ? Number(dig) : 0;
}

// Devuelve renglones de texto. Si encuentra la tabla (Devengado / Deducido), arma cada fila
// como "101 I - SUELDO BÁSICO   15   $ 437727" según la columna en la que cae cada valor.
export async function lineasDeImagen(file, escala = 3) {
  const w = await lector();
  try {
    const { data } = await w.recognize(await prepararImagen(file, escala));
    const lineas = (data.lines || []).map((l) => ({
      texto: l.text.replace(/\s+/g, ' ').trim(),
      words: (l.words || []).map((x) => ({ t: x.text, x0: x.bbox.x0, x1: x.bbox.x1 })),
    })).filter((l) => l.texto);
    const iCab = lineas.findIndex((l) => l.words.some((x) => /veng/i.test(x.t)));
    if (iCab < 0) return lineas.map((l) => l.texto);
    const cab = lineas[iCab];
    const centro = (re) => { const x = cab.words.find((y) => re.test(y.t)); return x ? (x.x0 + x.x1) / 2 : null; };
    const iDev = cab.words.findIndex((y) => /veng/i.test(y.t));
    const dev = centro(/veng/i);
    const wDed = cab.words.slice(iDev + 1).find((y) => y.t.length >= 5);
    const ded = wDed ? (wDed.x0 + wDed.x1) / 2 : null;
    if (!ded) return lineas.map((l) => l.texto);
    const saldo = centro(/^sal/i) ?? Infinity;
    const cant = centro(/^can/i) ?? dev - (ded - dev) * 0.75;
    const corte = cant - (dev - cant) / 2;
    const out = lineas.slice(0, iCab + 1).map((l) => l.texto);
    for (const l of lineas.slice(iCab + 1)) {
      const c = { desc: [], cant: [], dev: [], ded: [] };
      for (const x of l.words) {
        if (x.x1 > saldo + 20) continue;
        const k = x.x1 > ded ? 'ded' : x.x1 > dev ? 'dev' : /\d/.test(x.t) && x.x1 > corte ? 'cant' : 'desc';
        c[k].push(x.t);
      }
      const vDev = montoOcr(c.dev.join(' ')), vDed = montoOcr(c.ded.join(' '));
      const desc = c.desc.join(' ').trim();
      if (!vDev && !vDed) { out.push(l.texto); continue; }
      if (/tal|neto|pagar/i.test(desc) || (vDev && vDed)) { out.push(`${/neto|pagar/i.test(desc) ? desc : 'TOTALES'}   ${vDev ? '$ ' + vDev : ''}   ${vDed ? '−$ ' + vDed : ''}`); continue; }
      if (!/[a-z]{3}/i.test(desc)) { out.push(vDev ? '$ ' + vDev : '−$ ' + vDed); continue; }
      const m = desc.match(/^\W*(\d{2,3})/);
      const nombre = desc.slice(m ? m[0].length : 0).replace(/^[\s|/\\\][!.:;,'"`IEl1€£]*[-–—.:]\s*/, '').trim();
      const ct = c.cant.join('').replace(/[^\d.,]/g, '');
      out.push(`${m ? m[1] : '000'} ${vDed ? 'E' : 'I'} - ${nombre}   ${ct ? ct + '   ' : ''}${vDed ? '−$ ' + vDed : '$ ' + vDev}`);
    }
    return out;
  } finally { soltarLector(); }
}

// Renglones con cada palabra y su posición (para tablas: el horario de Domino's)
export async function palabrasDeImagen(fuente, escala = 2, { borrarLineas = true, largoV = 0 } = {}) {
  const w = await lector();
  try {
    const { data } = await w.recognize(await prepararImagen(fuente, escala, { borrarLineas, largoV }));
    return (data.lines || []).map((l) => ({
      texto: l.text.replace(/\s+/g, ' ').trim(),
      words: (l.words || []).map((x) => ({ t: x.text, x0: x.bbox.x0, x1: x.bbox.x1, y0: x.bbox.y0, y1: x.bbox.y1 })),
    })).filter((l) => l.texto);
  } finally { soltarLector(); }
}
// Solo el texto, renglón por renglón (pantallas, comandas)
export async function textoDeImagen(fuente, escala = 2) {
  return (await palabrasDeImagen(fuente, escala, { borrarLineas: false })).map((l) => l.texto);
}

// ---------- números escritos en letras ("UN MILLÓN CUARENTA Y DOS MIL…") ----------
const PAL = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13,
  catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40,
  cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400,
  quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000, millon: 1e6, millones: 1e6,
};
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function palabrasANumero(texto) {
  let total = 0, actual = 0, alguno = false;
  for (const tok of sinTildes(texto).replace(/[^a-z ]/g, ' ').split(/\s+/)) {
    if (!tok || tok === 'y') continue;
    if (/^(pesos?|mcte|m\/?cte|moneda)$/.test(tok)) break;
    let v = PAL[tok];
    if (v === undefined && tok.length >= 2) {
      const tope = tok.length <= 3 ? 1 : 2;
      let mejor = null, dm = 9;
      for (const k in PAL) { const dd = distancia(tok, k); if (dd < dm) { dm = dd; mejor = k; } }
      if (dm <= tope) v = PAL[mejor];
    }
    if (v === undefined) continue;
    alguno = true;
    if (v === 1e6) { total += (actual || 1) * 1e6; actual = 0; }
    else if (v === 1000) { total += (actual || 1) * 1000; actual = 0; }
    else actual += v;
  }
  return alguno ? total + actual : 0;
}

// ---------- formato Kactus (Digital Ware): "101 I - SUELDO BÁSICO   15   $ 437.727,00" ----------
const RE_KACTUS = /^\W*(\d{2,4})?[\s|/\\[\]!.:;,'"`]{0,4}(?:([IE1l|])\s*)?[-–—]\s*(.+)$/;
const RE_PLATA = /(−)?\s?\$\s?(\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)/g;
const MAYUS = new Set(['eps', 'dp', 'cxc', 'aj', 'dto', 'sas']);
export function bonito(n) {
  const t = String(n).replace(/\s+/g, ' ').trim();
  if (t !== t.toUpperCase()) return t;
  const b = t.toLowerCase().replace(/[a-záéíóúñ]+/g, (w) => (MAYUS.has(sinTildes(w)) ? w.toUpperCase() : w));
  return b.charAt(0).toUpperCase() + b.slice(1);
}
const esKactus = (lineas) => lineas.filter((l) => RE_KACTUS.test(l) && /\$/.test(l)).length >= 2;
const cerca = (a, b) => a && b && Math.abs(a - b) <= 2;

function analizarKactus(lineas) {
  const conceptos = [];
  let tDev = 0, tDed = 0, nNum = 0, nPal = 0;
  lineas.forEach((linea, i) => {
    const montos = [...linea.matchAll(RE_PLATA)].map((m) => ({ v: valorDe(m[2]), ded: !!m[1] }));
    if (/\w?eto\s*a\s*pa?gar|a\s*pagar\s*:/i.test(linea)) {
      nPal = palabrasANumero(linea.replace(/^.*?pagar\s*:?/i, ''));
      nNum = montos[0]?.v || 0;
      for (let k = i + 1; !nNum && k < Math.min(lineas.length, i + 4); k++) {
        const m = [...lineas[k].matchAll(RE_PLATA)];
        if (m.length === 1 && !/[a-z]{3}/i.test(lineas[k])) nNum = valorDe(m[0][2]);
      }
      return;
    }
    if (/tales\b/i.test(linea) && !RE_KACTUS.test(linea)) {
      const a = montos.filter((m) => !m.ded), b = montos.filter((m) => m.ded);
      if (b.length) { tDev = a[0]?.v || 0; tDed = b[0].v; } else { tDev = montos[0]?.v || 0; tDed = montos[1]?.v || 0; }
      return;
    }
    const m = linea.match(RE_KACTUS);
    if (!m || !montos.length) return;
    let resto = m[3].split(/−?\s?\$/)[0];
    let cant = null;
    const mc = resto.match(/\s{2,}(\d+(?:[.,]\d+)?)\s*$/);
    if (mc) { cant = Number(mc[1].replace(',', '.')); resto = resto.slice(0, mc.index); }
    const valor = montos[0].v;
    if (!valor) return;
    const tipo = montos[0].ded || m[2] === 'E' ? 'ded' : m[2] ? 'dev' : DED.test(sinTildes(resto)) ? 'ded' : 'dev';
    conceptos.push({ nombre: bonito(resto.replace(/\s+[¿?]\s*$/, '')), valor, tipo, ...(m[1] && m[1] !== '000' ? { codigo: m[1] } : {}), ...(cant ? { cant } : {}) });
  });
  return cuadrar({ conceptos, tDev, tDed, nNum, nPal });
}

// Un dígito mal leído (6↔5, 0↔5…): si cambiando UN solo dígito de UN solo concepto el grupo
// suma exactamente lo que debe, se corrige. Si hay más de una opción, no se toca.
function corregirDigito(conceptos, tipo, objetivo) {
  const grupo = conceptos.filter((c) => c.tipo === tipo);
  const dif = objetivo - sum(grupo, (c) => c.valor);
  if (!dif) return true;
  const ops = grupo.filter((c) => {
    const a = String(c.valor), b = String(c.valor + dif);
    return a.length === b.length && [...a].filter((x, i) => x !== b[i]).length === 1;
  });
  if (ops.length !== 1) return false;
  ops[0].valor += dif; ops[0].corregido = true;
  return true;
}

function cuadrar({ conceptos, tDev, tDed, nNum, nPal }) {
  const igual = (a, b) => a > 0 && a === b;
  const suma = (t) => sum(conceptos.filter((c) => c.tipo === t), (c) => c.valor);
  let sDev = suma('dev'), sDed = suma('ded');
  // el neto: el que más coincida entre las letras, el número, los totales y la suma de conceptos
  const cands = [nPal, nPal, nNum, tDev && tDed ? tDev - tDed : 0, sDev ? sDev - sDed : 0].filter((x) => x > 0);
  let neto = 0, votos = 0;
  for (const c of cands) { const v = cands.filter((x) => x === c).length; if (v > votos) { votos = v; neto = c; } }
  if (neto) {
    // primero los descuentos (pocos y limpios), luego los ingresos = neto + descuentos
    if (!igual(sDed, tDed) && tDed && corregirDigito(conceptos, 'ded', tDed)) sDed = suma('ded');
    if (sDev !== neto + sDed && corregirDigito(conceptos, 'dev', neto + sDed)) sDev = suma('dev');
    if (sDev !== neto + sDed && tDev && corregirDigito(conceptos, 'dev', tDev) && corregirDigito(conceptos, 'ded', tDev - neto)) { sDev = suma('dev'); sDed = suma('ded'); }
  }
  let devengado = tDev || sDev, deducciones = tDed || sDed;
  for (const [a, b] of [[sDev, sDed], [tDev, tDed], [tDev, sDed], [sDev, tDed]]) if (a && neto && a - b === neto) { devengado = a; deducciones = b; break; }
  if (neto && devengado - deducciones !== neto) {
    if (deducciones && sDed === deducciones) devengado = neto + deducciones;
    else if (devengado && sDev === devengado) deducciones = devengado - neto;
  }
  const cuadraTotal = neto > 0 && devengado - deducciones === neto;
  const cuadraTodo = cuadraTotal && sDev === devengado && sDed === deducciones && (!nPal || nPal === neto);
  return {
    neto, devengado, deducciones, conceptos, formato: 'kactus',
    crudo: { tDev, tDed, nNum, nPal },
    leido: { neto: !!neto, devTotal: !!devengado, dedTotal: !!deducciones },
    confianza: cuadraTodo ? 'alta' : cuadraTotal ? 'totales' : neto ? 'media' : 'baja',
    descuadre: cuadraTotal && !cuadraTodo ? Math.abs(sDev - sDed - neto) : 0,
  };
}

// Lee una imagen varias veces a distintos tamaños y se queda con lo que más se repite
const moda = (arr) => {
  const m = new Map();
  for (const x of arr) if (x) m.set(x, (m.get(x) || 0) + 1);
  let mejor = 0, n = 0;
  for (const [x, k] of m) if (k > n) { n = k; mejor = x; }
  return mejor;
};
export async function leerImagen(file, alAvance) {
  const escalas = [2.5, 3, 4, 2, 3.5];
  const pasadas = [];
  for (const e of escalas) {
    alAvance?.(pasadas.length + 1, escalas.length);
    const d = analizarLineas(await lineasDeImagen(file, e));
    if (d.formato !== 'kactus') { if (!pasadas.length) return d; continue; }
    if (d.confianza === 'alta') return d;
    pasadas.push(d);
  }
  if (!pasadas.length) return analizarLineas([]);
  const n = moda(pasadas.map((p) => p.conceptos.length));
  const ps = pasadas.filter((p) => p.conceptos.length === n);
  const conceptos = [];
  for (let i = 0; i < n; i++) {
    const cs = ps.map((p) => p.conceptos[i]);
    const valor = moda(cs.map((c) => c.valor));
    const tipo = moda(cs.map((c) => c.tipo));
    const base = cs.find((c) => c.valor === valor && c.tipo === tipo) || cs[0];
    const codigo = moda(cs.map((c) => c.codigo));
    conceptos.push({ ...base, valor, tipo, ...(codigo ? { codigo } : {}) });
  }
  const r = (k) => moda(pasadas.map((p) => p.crudo[k]));
  return { fechaPago: pasadas[0].fechaPago, desde: pasadas[0].desde, ...cuadrar({ conceptos, tDev: r('tDev'), tDed: r('tDed'), nNum: r('nNum'), nPal: r('nPal') }) };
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
  const fechas = fechasEn(lineas.join('\n'));
  const fechaPago = fechas.filter((f) => f <= sumarDias(hoy(), 10)).pop() || null;
  const previas = fechaPago ? fechas.filter((f) => f < fechaPago && diasEntre(f, fechaPago) <= 35) : [];
  if (esKactus(lineas)) return { fechaPago, desde: previas[0] || null, ...analizarKactus(lineas) };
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
    const k = c.tipo + '|' + (c.codigo || clave(c.nombre));
    const x = acum.get(k) || { nombre: c.nombre, tipo: c.tipo, total: 0 };
    x.total += c.valor; acum.set(k, x);
  }
  const conceptos = [...acum.values()].map((x) => ({ ...x, porPago: x.total / (conDetalle.length || 1) })).sort((a, b) => b.porPago - a.porPago);
  const variacion = completos.length >= 2 ? (completos.at(-1).neto - completos.at(-2).neto) / (completos.at(-2).neto || 1) : null;
  // rodamiento / kilometraje: plata para la moto que viene dentro del pago
  const rodMes = (x) => sum(x.docs.flatMap((d) => d.conceptos || []).filter((c) => c.tipo === 'dev' && RODAMIENTO.test(sinTildes(c.nombre))), (c) => c.valor);
  const rodamiento3 = ult3.length ? sum(ult3, rodMes) / ult3.length : 0;
  return { A, meses, completos, promedio3, promedio6, minimo3, minimo, maximo, estimado, conceptos, variacion, rodamiento3 };
}

const RODAMIENTO = /rodamiento|kilometr|\brodam/;
const NO_SALARIAL = /auxilio|transporte|rodamiento|kilometr|viatico|no salarial/;
const clave = (n) => sinTildes(n).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
function parecido(a, b) {
  const bi = (s) => { const t = clave(s).replace(/ /g, ''), o = []; for (let i = 0; i < t.length - 1; i++) o.push(t.slice(i, i + 2)); return o; };
  const x = bi(a), y = bi(b);
  if (!x.length || !y.length) return 0;
  let n = 0; const r = [...y];
  for (const g of x) { const i = r.indexOf(g); if (i >= 0) { n++; r.splice(i, 1); } }
  return (2 * n) / (x.length + y.length);
}
const mismo = (a, b) => a.tipo === b.tipo && ((a.codigo && a.codigo === b.codigo) || clave(a.nombre) === clave(b.nombre) || parecido(a.nombre, b.nombre) >= 0.78);

// Con lo leído de una foto: usa los nombres y códigos ya guardados (corrige letras mal leídas)
export function normalizarConceptos(D, conceptos) {
  const vistos = (D.desprendibles || []).flatMap((d) => d.conceptos || []);
  return conceptos.map((c) => {
    const igual = vistos.find((v) => v.tipo === c.tipo && v.codigo && v.codigo === c.codigo && parecido(v.nombre, c.nombre) >= 0.4)
      || vistos.find((v) => v.tipo === c.tipo && parecido(v.nombre, c.nombre) >= 0.6);
    return igual ? { ...c, nombre: igual.nombre, ...(igual.codigo ? { codigo: igual.codigo } : {}) } : c;
  });
}

// Fecha sugerida cuando el desprendible no la trae: el pago siguiente al último guardado
export function siguientePago(D) {
  const A = ajustesNomina(D);
  const dias = (A.dias || [15, 30]).length ? A.dias : [15, 30];
  const ult = (D.desprendibles || []).map((d) => d.fechaPago).sort().pop();
  const h = hoy();
  const fechas = [];
  for (let k = -2; k <= 1; k++) {
    const [y, m] = moverPeriodo((ult || h).slice(0, 7), k).split('-').map(Number);
    for (const dia of dias) fechas.push(iso(fechaDia(y, m, dia)));
  }
  fechas.sort();
  if (ult) return fechas.find((f) => diasEntre(ult, f) >= 4) || h;
  return fechas.filter((f) => f <= h).pop() || h;
}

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
  const out = [], hs = novedadHoras(D, d);
  if (hs) out.push(hs);
  const A = ajustesNomina(D);
  const antes = (D.desprendibles || []).filter((x) => x.id !== d.id && x.fechaPago < d.fechaPago).sort((a, b) => b.fechaPago.localeCompare(a.fechaPago)).slice(0, 6);
  const f = (n) => '$' + Math.round(n).toLocaleString('es-CO');
  if (antes.length) {
    // se compara con la mediana de los pagos del mismo tipo (en quincenal, primera con primera y segunda con segunda)
    const mitad = (x) => (Number(x.fechaPago.slice(8)) <= 15 ? 1 : 2);
    let base = antes;
    if (A.frecuencia === 'quincenal') { const mismas = antes.filter((x) => mitad(x) === mitad(d)); if (mismas.length >= 2) base = mismas; }
    const ord = base.map((x) => x.neto).sort((a, b) => a - b);
    const med = ord.length % 2 ? ord[(ord.length - 1) / 2] : (ord[ord.length / 2 - 1] + ord[ord.length / 2]) / 2;
    const dif = med ? (d.neto - med) / med : 0;
    if (Math.abs(dif) >= 0.15) out.push({ nivel: dif < 0 ? 'amarillo' : 'info', texto: `Este pago fue ${Math.round(Math.abs(dif) * 100)} % ${dif < 0 ? 'más bajo' : 'más alto'} de lo normal (${f(d.neto)}; lo usual en ${base === antes ? 'tus pagos' : 'esta quincena'} es ${f(med)}).` });
    const vistos = antes.flatMap((x) => x.conceptos || []);
    for (const c of d.conceptos || []) {
      if (c.tipo !== 'ded') continue;
      const prev = vistos.filter((v) => mismo(v, c));
      const pm = prev.length ? sum(prev, (v) => v.valor) / prev.length : 0;
      if (!prev.length) out.push({ nivel: 'amarillo', texto: `Descuento nuevo: "${c.nombre}" por ${f(c.valor)}. Si no sabes qué es, pregunta en nómina.` });
      else if (c.valor > pm * 1.25 && c.valor - pm > 5000 && !/salud|eps|pension|afp/.test(sinTildes(c.nombre))) out.push({ nivel: 'amarillo', texto: `"${c.nombre}" subió a ${f(c.valor)} (antes ${f(pm)} en promedio).` });
    }
    const ahora = (d.conceptos || []).filter((c) => c.tipo === 'dev');
    const fijos = [];
    for (const v of vistos) if (v.tipo === 'dev' && /auxilio|transporte|basico|salario|sueldo/.test(sinTildes(v.nombre)) && !fijos.some((x) => mismo(x, v))) fijos.push(v);
    for (const v of fijos) if (antes.filter((x) => (x.conceptos || []).some((c) => mismo(c, v))).length >= Math.min(3, antes.length) && !ahora.some((c) => mismo(c, v))) out.push({ nivel: 'amarillo', texto: `Esta vez no aparece "${v.nombre}", que antes siempre venía.` });
  }
  // salud y pensión: 4 % cada una sobre lo salarial del MES (sin auxilio de transporte ni rodamiento).
  // Se revisa por mes porque muchas empresas ajustan en la segunda quincena lo de la primera.
  const per = periodoDe(d.fechaPago);
  const delMes = (D.desprendibles || []).filter((x) => periodoDe(x.fechaPago) === per && (x.conceptos || []).length);
  const ultimoDelMes = delMes.every((x) => x.fechaPago <= d.fechaPago);
  if (delMes.length >= (ESPERADOS[A.frecuencia] || 1) && ultimoDelMes) {
    const cs = delMes.flatMap((x) => x.conceptos || []);
    const baseSal = sum(cs.filter((c) => c.tipo === 'dev' && !NO_SALARIAL.test(sinTildes(c.nombre))), (c) => c.valor)
      - sum(cs.filter((c) => c.tipo === 'ded' && /incapac/.test(sinTildes(c.nombre))), (c) => c.valor);
    if (baseSal > 0) for (const [re, nom] of [[/salud|\beps\b/, 'Salud'], [/pension|\bafp\b/, 'Pensión']]) {
      const cobrado = sum(cs.filter((x) => x.tipo === 'ded' && re.test(sinTildes(x.nombre))), (x) => x.valor);
      if (!cobrado) continue;
      const esperado = baseSal * 0.04;
      if (Math.abs(cobrado - esperado) > Math.max(3000, esperado * 0.06)) out.push({ nivel: 'info', texto: `${nom} del mes: te descontaron ${f(cobrado)}; el 4 % de lo salarial (sin auxilio de transporte ni rodamiento) daría ≈ ${f(esperado)}. Puede haber una razón, pero vale la pena preguntar.` });
    }
  }
  return out;
}

// Pagos que ya debieron llegar y todavía no tienen desprendible
// ---------- desprendibles que Juan descarga en el PC ----------
const ES_NOMINA = /comprobante (?:de )?(?:pago (?:de )?)?n[oó]mina|desprendible de (?:pago|n[oó]mina)/i;
/** El texto de la página del comprobante → renglones como los del PDF */
export const renglones = (t) => String(t).split('\n').map((l) => l.replace(/\u00a0/g, ' ').replace(/\s*\t[\s\t]*/g, '   ').trim()).filter(Boolean);
/** Un PDF de Descargas ya leído: null si no es un desprendible o ya está; { reg } para guardarlo; { dudoso } si no cuadra. */
export function deDescarga(D, lineas) {
  if (!lineas.length || !(esKactus(lineas) || ES_NOMINA.test(lineas.join('\n')))) return null;
  const x = analizarLineas(lineas);
  const ya = x.fechaPago && (D.desprendibles || []).find((d) => Math.abs(diasEntre(d.fechaPago, x.fechaPago)) <= 3);
  if (ya && (ya.conceptos || []).length) return null;
  if (!x.fechaPago || !x.neto || !['alta', 'totales'].includes(x.confianza)) return { dudoso: true };
  return { reg: { ...(ya || {}), fechaPago: ya?.fechaPago || x.fechaPago, desde: x.desde || null, neto: x.neto, devengado: x.devengado, deducciones: x.deducciones, conceptos: normalizarConceptos(D, x.conceptos), manual: false, revisado: false } };
}
export function avisoDesprendible(D, d) {
  const n = novedades(D, d).filter((x) => x.nivel === 'amarillo'), dia = `${Number(d.fechaPago.slice(8))}/${Number(d.fechaPago.slice(5, 7))}`;
  return n.length ? { titulo: `Revisa tu pago del ${dia}`, texto: n.slice(0, 2).map((x) => x.texto).join(' ') + (n.length > 2 ? ` Y ${n.length - 2} más.` : '') }
    : { titulo: `Ya leí tu desprendible del ${dia}`, texto: `Te llegaron $${Math.round(d.neto).toLocaleString('es-CO')} y todo se ve normal.${revisar(D, d).estado === 'bien' ? ' Las horas nocturnas y dominicales están completas.' : ''}` };
}
/** Recordatorios para bajar el desprendible: el día de pago y, si sigue faltando, tres días después. */
export function avisosNomina(D, dias = 35) {
  const A = ajustesNomina(D), h = hoy(), out = [];
  if (!A.activo && !(D.desprendibles || []).length) return out;
  for (const k of [-1, 0, 1]) {
    const [y, m] = moverPeriodo(h.slice(0, 7), k).split('-').map(Number);
    for (const dia of A.dias || []) {
      const f = iso(fechaDia(y, m, dia)), f3 = sumarDias(f, 3);
      if ((D.desprendibles || []).some((d) => Math.abs(diasEntre(d.fechaPago, f)) <= 7)) continue;
      const add = (fecha, id, titulo, texto) => { if (fecha >= h && diasEntre(h, fecha) <= dias) out.push({ id, fecha, turno: 'noche', titulo, texto, url: '#nomina' }); };
      add(f, `nomina-${f}`, 'Hoy es día de pago', 'Descarga el desprendible en el PC y yo lo leo solo.');
      add(f3, `nomina-falta-${f}`, 'Falta el desprendible', `No he visto el del pago del ${dia}. Descárgalo en el PC y te digo si trae algo raro.`);
    }
  }
  return out;
}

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
    action: 'TEMPLATE', text: 'Subir desprendible a Aria', ctz: 'America/Bogota',
    dates: `${f}T190000/${f}T191500`,
    details: `Abre Aria → Nómina y sube el desprendible de este pago.\n${url}`,
    recur: `RRULE:FREQ=MONTHLY;BYMONTHDAY=${reglaDias(A.dias)}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
export function archivoIcs(D, url) {
  const A = ajustesNomina(D);
  const f = proximoPago(A.dias).replace(/-/g, '');
  const ahora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aria//ES', 'BEGIN:VEVENT', `UID:nexo-nomina-${Date.now()}@nexo`, `DTSTAMP:${ahora}`,
    `DTSTART;TZID=America/Bogota:${f}T190000`, `DTEND;TZID=America/Bogota:${f}T191500`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${reglaDias(A.dias)}`,
    'SUMMARY:Subir desprendible a Aria', `DESCRIPTION:Abre Aria → Nómina y sube el desprendible de este pago. ${url}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Subir desprendible a Aria', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
