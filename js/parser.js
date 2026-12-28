// Entiende una línea escrita a la carrera y la convierte en un movimiento.
// Ejemplos: "25k almuerzo nu", "picap 80 mil", "mercado 120.000 visa 3 cuotas",
// "le presté 50k a Andrés", "Andrés me pagó 20k", "le debo 30 mil a Laura", "ayer gasolina 15k"
import { sinTildes, hoy, sumarDias } from './util.js';
import { saldoDeuda } from './finanzas.js';

const PALABRAS = {
  comida: ['almuerzo', 'desayuno', 'comida', 'cena', 'onces', 'restaurante', 'corrientazo', 'empanada', 'empanadas', 'hamburguesa', 'pizza', 'pollo', 'arepa', 'cafe', 'tinto', 'mecato', 'snack', 'domicilio', 'rappi', 'ifood', 'frisby', 'kfc', 'perro', 'salchipapa', 'helado', 'jugo', 'gaseosa', 'pan', 'panaderia', 'almorce', 'comi'],
  mercado: ['mercado', 'supermercado', 'd1', 'ara', 'exito', 'jumbo', 'olimpica', 'carulla', 'tienda', 'isimo', 'surtimax', 'mercadear'],
  transporte: ['bus', 'buseta', 'transmilenio', 'tm', 'sitp', 'taxi', 'uber', 'didi', 'indriver', 'pasaje', 'pasajes', 'transporte', 'metro', 'cabify', 'peaje', 'parqueadero', 'parqueo'],
  gasolina: ['gasolina', 'tanqueo', 'tanquee', 'tanquear', 'combustible', 'acpm'],
  moto: ['moto', 'aceite', 'llanta', 'mantenimiento', 'repuesto', 'repuestos', 'soat', 'tecnomecanica', 'taller', 'cadena', 'casco', 'lavada'],
  universidad: ['universidad', 'matricula', 'semestre', 'fotocopias', 'copias', 'libro', 'libros', 'cuaderno', 'impresion', 'impresiones', 'materiales', 'u'],
  salidas: ['salida', 'rumba', 'cerveza', 'cervezas', 'pola', 'polas', 'trago', 'bar', 'discoteca', 'cine', 'concierto', 'fiesta', 'parche'],
  juegos: ['juego', 'juegos', 'steam', 'playstation', 'psn', 'xbox', 'nintendo', 'skin', 'skins', 'robux', 'pavos', 'gamepass'],
  suscripciones: ['netflix', 'spotify', 'youtube', 'disney', 'prime', 'hbo', 'suscripcion', 'chatgpt', 'claude', 'icloud', 'crunchyroll'],
  hogar: ['arriendo', 'luz', 'agua', 'gas', 'servicios', 'aseo', 'administracion', 'hogar'],
  celular: ['celular', 'recarga', 'datos', 'minutos', 'claro', 'movistar', 'tigo', 'wom'],
  salud: ['drogueria', 'medicamento', 'medicamentos', 'medico', 'cita', 'eps', 'gimnasio', 'gym', 'odontologo', 'farmacia', 'pastillas'],
  ropa: ['ropa', 'zapatos', 'tenis', 'camisa', 'camiseta', 'pantalon', 'chaqueta', 'buzo', 'gorra', 'medias'],
  tecnologia: ['computador', 'pc', 'mouse', 'teclado', 'audifonos', 'cargador', 'cable', 'arduino', 'componentes', 'electronica', 'memoria', 'disco'],
  regalos: ['regalo', 'regalos', 'detalle', 'cumpleanos', 'cumple'],
  // ingresos
  picap: ['picap', 'carreras', 'carrera', 'domicilios'],
  sueldo: ['sueldo', 'salario', 'quincena', 'nomina'],
  otros_ingresos: ['ingreso', 'gane', 'propina', 'venta', 'vendi', 'recibi', 'cobre', 'bono'],
};
const INGRESOS = new Set(['picap', 'sueldo', 'otros_ingresos']);
const EFECTIVO = ['efectivo', 'cash', 'billete', 'plata'];
const GENERICAS_TJ = new Set(['banco', 'tarjeta', 'credito', 'colombia', 'card', 'visa', 'mastercard', 'oro', 'platinum', 'clasica']);
const CUENTA = ['nequi', 'daviplata', 'debito', 'transferencia', 'cuenta', 'pse', 'bre-b', 'breb', 'llave'];

const RE_MONTO = /(?<![\w.,])(\d+(?:[.,]\d+)*)\s*(k|mil|lucas?|luca|m|mill?on(?:es)?|palos?)?(?![\w])/gi;

export function leerMonto(txt) {
  let mejor = null;
  for (const m of String(txt).matchAll(RE_MONTO)) {
    const v = convertir(m[1], m[2]);
    if (v && (!mejor || v > mejor.valor)) mejor = { valor: v, texto: m[0] };
  }
  return mejor;
}

function convertir(num, suf) {
  suf = sinTildes(suf || '');
  let n;
  if (/^\d{1,3}([.,]\d{3})+$/.test(num) && !suf) n = Number(num.replace(/[.,]/g, ''));
  else n = Number(num.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (!isFinite(n)) return 0;
  if (/^(k|mil|lucas?|luca)$/.test(suf)) n *= 1e3;
  else if (/^(m|mill?on(es)?|palos?)$/.test(suf)) n *= 1e6;
  return Math.round(n);
}

const capital = (s) => s.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// "veinticinco mil" → "25000", "un millón quinientos mil" → "1500000" (para lo dictado por voz)
const NUM = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
export function numerosEnPalabras(texto) {
  const esNum = (x) => x in NUM || x === 'mil' || /^mill?on(es)?$/.test(x);
  // el dictado pone puntos y comas pegados ("a las doce."): se separan para reconocer el número
  const ws = String(texto).split(/\s+/).flatMap((x) => { const m = x.match(/^(.+?)([.,;:!?]+)$/); return m && esNum(sinTildes(m[1])) ? [m[1], m[2]] : [x]; });
  if (ws.length > 1 && /^[.,;:!?]+$/.test(ws[ws.length - 1])) ws.pop();
  const out = [];
  for (let i = 0; i < ws.length; i++) {
    const w = sinTildes(ws[i]);
    if (!esNum(w)) { out.push(ws[i]); continue; }
    // "25 mil" ya lo entiende el lector de montos
    if (!(w in NUM) && /\d$/.test(out[out.length - 1] || '')) { out.push(ws[i]); continue; }
    let total = 0, cur = 0, j = i, palabras = 0, grande = false;
    for (; j < ws.length; j++) {
      const x = sinTildes(ws[j]);
      if (x === 'y' && palabras && j + 1 < ws.length && sinTildes(ws[j + 1]) in NUM) continue;
      if (x in NUM) { cur += NUM[x]; palabras++; if (NUM[x] >= 10) grande = true; }
      else if (x === 'mil') { cur = (cur || 1) * 1000; total += cur; cur = 0; palabras++; grande = true; }
      else if (/^mill?on(es)?$/.test(x)) { total = (total + cur || 1) * 1e6; cur = 0; palabras++; grande = true; }
      else break;
    }
    // "un almuerzo" o "una gaseosa" no son plata
    if (!grande && palabras === 1 && /^(un|una|uno)$/.test(w)) { out.push(ws[i]); continue; }
    out.push(String(total + cur));
    i = j - 1;
  }
  // "2 millones 904 mil", "1 millón 200 mil", "2 millones 904.209", "un millón y medio" (antes quedaban en 2 y 1 millón)
  return out.join(' ')
    .replace(/(\d+(?:[.,]\d{1,2})?)\s+(?:millones|millon|millón|palos?)(?:\s+y\s+medio\b|\s+(?:y\s+)?(\d{1,3}(?:\.\d{3})?)(\s+mil\b)?)?/gi, (todo, a, b, mil) => {
      const base = Math.round(Number(a.replace(',', '.')) * 1e6);
      if (/y\s+medio$/i.test(todo)) return String(base + 500000);
      if (!b) return String(base);
      if (mil) return String(base + Number(b) * 1000);
      if (b.includes('.')) return String(base + Number(b.replace('.', '')));
      return `${base} ${b}`; // "2 millones 3 cuotas": el 3 no es parte del valor
    })
    .replace(/\b(\d+000000)\s+y\s+medio\b/g, (t, a) => String(Number(a) + 500000));
}

export function interpretar(texto, D) {
  const original = numerosEnPalabras(String(texto || '').trim()).replace(/\$\s?/g, '');
  const r = { tipo: 'gasto', monto: 0, categoria: null, metodo: null, bolsillo: null, tarjetaId: null, cuotas: 1, persona: null, deudaId: null, fecha: hoy(), nota: '' };
  if (!original) return r;
  let t = ' ' + sinTildes(original) + ' ';
  const quitar = (frag) => { t = t.replace(frag, ' '); };

  // fecha
  if (/\b(anteayer|antier|antes de ayer)\b/.test(t)) { r.fecha = sumarDias(hoy(), -2); quitar(/\b(anteayer|antier|antes de ayer)\b/); }
  else if (/\bayer\b/.test(t)) { r.fecha = sumarDias(hoy(), -1); quitar(/\bayer\b/); }
  quitar(/\bhoy\b/);

  // cuotas
  const mc = t.match(/\b(?:a\s+)?(\d{1,2})\s*cuotas?\b/) || t.match(/\bx\s?(\d{1,2})\b/);
  if (mc) { r.cuotas = Math.max(1, Number(mc[1])); quitar(mc[0]); }

  // la Cuenta BBVA (bolsillo) no es la tarjeta BBVA: "de la cuenta BBVA", "débito BBVA", "transferí desde BBVA"
  const reCtaBbva = /\b(?:(?:de |desde |por |con |en )?(?:la |mi )?(?:cuenta|debito|ahorros?|transferencia|transferi)\s+(?:de |del |desde )?(?:la |el )?bbva|bbva\s+(?:cuenta|debito|ahorros?))\b/;
  if (reCtaBbva.test(t)) { r.metodo = 'cuenta'; r.bolsillo = 'bbva'; quitar(reCtaBbva); }
  // tarjeta: por alias, nombre o banco
  let mejorT = null;
  const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const tj of r.metodo ? [] : D.tarjetas) {
    const claves = [tj.nombre, ...(String(tj.alias || '').split(','))].map((x) => sinTildes(x).trim()).filter((x) => x.length >= 2);
    for (const c of claves) {
      const re = new RegExp(`(^|\\s)${escRe(c)}(?=\\s)`);
      if (re.test(t) && (!mejorT || c.length > mejorT.c.length)) mejorT = { tj, c, re };
    }
    // la palabra que distingue la tarjeta ("bogota" de "Banco de Bogotá"), si va después de "con", "la", "tarjeta", "banco"…
    const palabras = new Set([tj.nombre, tj.banco].flatMap((x) => sinTildes(x).split(/\s+/)).filter((w) => w.length >= 4 && !GENERICAS_TJ.has(w)));
    for (const w of palabras) {
      const re = new RegExp(`(^|\\s)(?:(?:con|la|el|tarjeta|tc|de|del|banco)\\s+)+${escRe(w)}(?=\\s)`);
      if (re.test(t) && !mejorT) mejorT = { tj, c: w, re };
    }
  }
  if (r.metodo) { /* ya era la cuenta BBVA */ }
  else if (mejorT) { r.metodo = 'tarjeta'; r.tarjetaId = mejorT.tj.id; quitar(mejorT.re); quitar(/\b(con la|con)\s+(tarjeta\s+)?(?=\s)/); }
  else if (/\b(tarjeta|credito|tc)\b/.test(t)) { r.metodo = 'tarjeta'; if (D.tarjetas.length === 1) r.tarjetaId = D.tarjetas[0].id; quitar(/\b(con la |con )?(tarjeta|credito|tc)\b/); }
  if (!r.metodo) {
    for (const w of EFECTIVO) if (new RegExp(`\\b${w}\\b`).test(t)) { r.metodo = 'efectivo'; quitar(new RegExp(`\\b(en |con )?${w}\\b`)); break; }
  }
  if (!r.metodo) {
    for (const w of CUENTA) if (new RegExp(`\\b${w}\\b`).test(t)) { r.metodo = 'cuenta'; if (w === 'nequi') r.bolsillo = 'nequi'; quitar(new RegExp(`\\b(por |con |de |desde )?${w}\\b`)); break; }
  }

  // monto
  const mm = leerMonto(t);
  if (mm) { r.monto = mm.valor; quitar(mm.texto); }

  // deudas
  const personas = [...new Set(D.deudas.map((d) => d.persona))];
  const buscarPersona = (frag) => {
    const f = sinTildes(frag).trim();
    if (!f) return null;
    const ex = personas.find((p) => sinTildes(p) === f) || personas.find((p) => sinTildes(p).split(' ')[0] === f.split(' ')[0]);
    return ex || capital(frag.trim());
  };
  const deudaDe = (persona, tipo) => D.deudas.filter((d) => d.tipo === tipo && sinTildes(d.persona) === sinTildes(persona) && saldoDeuda(d) > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))[0];

  const NOMBRE = '([a-zñ]+(?:\\s[a-zñ]+)?)';
  const reglas = [
    // abonos que me hacen
    { re: new RegExp(`\\b${NOMBRE}\\s+me\\s+(pago|abono|devolvio|consigno|giro)\\b`), tipo: 'abono', sub: 'meDeben' },
    { re: new RegExp(`\\b(abono|pago)\\s+de\\s+${NOMBRE}\\b`), tipo: 'abono', sub: 'meDeben', g: 2 },
    // abonos que yo hago
    { re: new RegExp(`\\ble\\s+(pague|abone|devolvi)\\s+(?:a\\s+)?${NOMBRE}\\b`), tipo: 'abono', sub: 'yoDebo', g: 2 },
    { re: new RegExp(`\\ble\\s+(pague|abone|devolvi)\\s+.*?\\ba\\s+${NOMBRE}\\b`), tipo: 'abono', sub: 'yoDebo', g: 2 },
    // préstamos
    { re: new RegExp(`\\b(?:le\\s+)?preste\\b.*?\\ba\\s+${NOMBRE}\\b`), tipo: 'prestamo', sub: 'meDeben' },
    { re: new RegExp(`\\b${NOMBRE}\\s+me\\s+debe\\b`), tipo: 'prestamo', sub: 'meDeben' },
    { re: new RegExp(`\\ble\\s+debo\\b.*?\\ba\\s+${NOMBRE}\\b`), tipo: 'prestamo', sub: 'yoDebo' },
    { re: new RegExp(`\\b${NOMBRE}\\s+me\\s+presto\\b`), tipo: 'prestamo', sub: 'yoDebo' },
    { re: new RegExp(`\\bme\\s+presto\\s+${NOMBRE}\\b`), tipo: 'prestamo', sub: 'yoDebo' },
  ];
  const PARAR = new Set(['le', 'me', 'a', 'de', 'por', 'el', 'la', 'que', 'y', 'en', 'mi', 'mis', 'tu']);
  // "mi madre", "mi mamá" → Mamá; "mi papá" → Papá
  const FAMILIA = { madre: 'Mamá', mama: 'Mamá', mami: 'Mamá', cucha: 'Mamá', padre: 'Papá', papa: 'Papá', papi: 'Papá', cucho: 'Papá' };
  for (const rg of reglas) {
    const m = t.match(rg.re);
    if (!m) continue;
    let nombre = m[rg.g || 1].split(' ').filter((w) => !PARAR.has(w) && !/^\d/.test(w)).join(' ');
    if (!nombre) continue;
    // si la segunda palabra es un concepto común, quedarse con la primera
    const partes = nombre.split(' ');
    if (partes.length > 1 && !personas.some((p) => sinTildes(p) === nombre)) nombre = partes[0];
    // recuperar mayúsculas/tildes del texto original
    const enOriginal = original.match(new RegExp(`\\b(${nombre.split('').map((c) => `[${c}${c.toUpperCase()}${({ a: 'áÁ', e: 'éÉ', i: 'íÍ', o: 'óÓ', u: 'úÚ', n: 'ñÑ' })[c] || ''}]`).join('')})\\b`, 'u'));
    r.persona = buscarPersona(FAMILIA[nombre] || (enOriginal ? enOriginal[1] : nombre));
    r.tipo = rg.tipo; r.sub = rg.sub;
    if (rg.tipo === 'abono') { const d = deudaDe(r.persona, rg.sub); r.deudaId = d ? d.id : null; }
    quitar(m[0]);
    break;
  }

  // categoría
  if (r.tipo === 'gasto' || r.tipo === 'ingreso') {
    let encontrada = null;
    for (const [cat, ws] of Object.entries(PALABRAS)) {
      for (const w of ws) if (new RegExp(`(^|\\s)${w}(?=\\s)`).test(t)) { encontrada = cat; break; }
      if (encontrada) break;
    }
    if (/\b(me pagaron|gane|ingreso|recibi|cobre)\b/.test(t)) r.tipo = 'ingreso';
    if (encontrada && INGRESOS.has(encontrada)) {
      // "gasolina picap" es gasto de gasolina, no ingreso
      const gastoTambien = Object.entries(PALABRAS).some(([c, ws]) => !INGRESOS.has(c) && ws.some((w) => w !== 'u' && new RegExp(`(^|\\s)${w}(?=\\s)`).test(t)));
      if (!gastoTambien || r.tipo === 'ingreso') { r.tipo = 'ingreso'; r.categoria = encontrada; }
      else {
        for (const [cat, ws] of Object.entries(PALABRAS)) if (!INGRESOS.has(cat) && ws.some((w) => w !== 'u' && new RegExp(`(^|\\s)${w}(?=\\s)`).test(t))) { r.categoria = cat; break; }
      }
    } else r.categoria = encontrada;
    if (r.tipo === 'ingreso' && (!r.categoria || !INGRESOS.has(r.categoria))) r.categoria = 'otros_ingresos';
  }

  // nota: lo que quedó del texto original sin monto/fecha/cuotas
  r.nota = notaLimpia(original, r, mejorT);
  return r;
}

function notaLimpia(original, r, mejorT) {
  let n = ' ' + original + ' ';
  n = n.replace(RE_MONTO, (m, num, suf) => (convertir(num, suf) === r.monto ? ' ' : m));
  n = n.replace(/\b(a\s+)?\d{1,2}\s*cuotas?\b/gi, ' ').replace(/\b(anteayer|antier|ayer|hoy)\b/gi, ' ');
  if (mejorT) {
    // la clave viene sin tildes: se busca igual con o sin ellas ("bogota" = "Bogotá"), con lo que va antes ("con la tarjeta de…")
    const TIL = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' };
    const k = [...mejorT.c].map((ch) => TIL[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
    n = n.replace(new RegExp(`(^|\\s)(?:(?:con|la|el|tarjeta|tc|de|del|banco)\\s+)*${k}(?=\\s)`, 'i'), ' ');
  }
  n = n.replace(/\b(en|con)\s+(efectivo|nequi|daviplata|tarjeta)\b/gi, ' ');
  if (r.metodo === 'efectivo' || r.metodo === 'cuenta') {
    const ws = r.metodo === 'efectivo' ? EFECTIVO : CUENTA;
    n = n.split(' ').filter((w) => !ws.includes(sinTildes(w))).join(' ');
  }
  n = n.replace(/\s+/g, ' ').trim().replace(/^(de|en|por|con|pesos)\s+/i, '').replace(/\s+(de|en|por|con|pesos)$/i, '');
  if (r.tipo === 'prestamo' || r.tipo === 'abono') return '';
  return n.charAt(0).toUpperCase() + n.slice(1);
}
