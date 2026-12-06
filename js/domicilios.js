// Modo domicilios (Domino's): de una foto de la pantalla con las comandas saca las direcciones,
// el número de la orden y el celular de cada cliente; ubica cada dirección en la cuadrícula de
// Bogotá (calles y carreras, sin internet) y arma la ruta de la más cerca a la más lejos.
// Lo de los clientes se queda SOLO en este celular (no va a la nube).
import { uid, sinTildes, hoy, sum } from './util.js';
import { numerosEnPalabras } from './parser.js';

const KEY = 'nexo.domicilios.v1';
const vacio = () => ({ tienda: '', salidas: [], clientes: {}, actual: null });
export function cargar() {
  try { return { ...vacio(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return vacio(); }
}
export function guardar(d) { localStorage.setItem(KEY, JSON.stringify(d)); }

// ---------- direcciones de Bogotá ----------
// "Calle 38 Sur # 72F-15", "Cra 78 No. 40-20 sur", "Dg 42 bis A sur 78-11", "Tv 78 G # 41 B - 30"
const VIA_CALLE = 'calle|cll|cle|clle|cl|cal|diagonal|diag|dg|av(?:enida)?\\.?\\s*calle|ac';
const VIA_CARRERA = 'carrera|carrea|cra|crr|kra|kr|cr|k|transversal|transv|trans|tv|tr|av(?:enida)?\\.?\\s*carrera|ak';
const NUM = '(\\d{1,3})(?!\\d)\\s*((?:[a-h](?![a-z]))?)\\s*(bis)?\\s*((?:[a-h](?![a-z]))?)';
const RE_DIR = new RegExp(`\\b(${VIA_CALLE}|${VIA_CARRERA})\\b\\.?\\s*${NUM}\\s*(sur|este)?\\s*(?:#|n[o°º]\\.?|num(?:ero)?\\.?|n\\.)?\\s*${NUM}\\s*(?:sur|este)?\\s*(?:-|–|—|\\s|(?<=[a-h]))\\s*(\\d{1,2}(?=\\d{3,})|\\d{1,3}(?!\\d))\\s*(sur|este)?`, 'i');
const RE_VIA = new RegExp(`\\b(${VIA_CALLE}|${VIA_CARRERA})\\b\\.?\\s*\\d`, 'i');
const letra = (l) => (l ? (l.toLowerCase().charCodeAt(0) - 96) * 0.15 : 0);
const valor = (n, l1, bis, l2) => Number(n) + letra(l1) + (bis ? 0.08 : 0) + letra(l2) * 0.5;

// Domino's escribe sin "#": "CARRERA 114A 151D -09", "CALLE 145A 143 12 00 #CASA" (lo que va después del "#" es el apto o la casa).
// El lector lee el "#" como £, €, + o *, y pegado al número como un 4: "DG 146 4136A 59" → "DG 146 # 136A 59".
const VIA_NUM = `\\b(?:${VIA_CALLE}|${VIA_CARRERA})\\b\\.?\\s*\\d{1,3}(?!\\d)\\s*(?:[a-h](?![a-z]))?\\s*(?:bis)?\\s*(?:[a-h](?![a-z]))?\\s*(?:sur|este)?`;
const RE_NUMERAL = new RegExp(`(${VIA_NUM})\\s*[£€+*#]\\s*(?=\\d)`, 'gi');
const RE_CUATRO = new RegExp(`(${VIA_NUM})\\s+4(\\d{2,3}(?:[a-h](?![a-z]))?)(?=\\s)`, 'gi');
export function limpiarDir(s) {
  return String(s || '')
    .replace(/(\d)\s*[oO](?=\d)/g, '$10').replace(/(?<=\d)[lI](?=\d)/g, '1') // el lector confunde 0/O y 1/l
    .replace(/\b([12]\d{2})8\b(?=\s+\d)/g, '$1B') // "1318 41": la B leída como 8 (no hay calles de 4 cifras)
    .replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim()
    .replace(RE_NUMERAL, '$1 # ').replace(RE_CUATRO, '$1 # $2').replace(/\s+/g, ' ');
}

// Devuelve {x, y} en "cuadras" (x = carrera, y = calle; sur y este negativos) o null
export function ubicar(dir) {
  const t = sinTildes(limpiarDir(dir));
  const m = t.match(RE_DIR);
  if (!m) return null;
  const via = m[1];
  const esCalle = new RegExp(`^(?:${VIA_CALLE})$`, 'i').test(via.replace(/\s+/g, ' '));
  const principal = valor(m[2], m[3], m[4], m[5]);
  const cruce = valor(m[7], m[8], m[9], m[10]);
  const placa = Number(m[11]) / 100;
  const resto = t.slice(m.index);
  const sur = /\bsur\b/.test(resto.slice(0, m[0].length + 6));
  const este = /\beste\b/.test(resto.slice(0, m[0].length + 6));
  if (esCalle) return { x: (cruce + placa) * (este ? -1 : 1), y: principal * (sur ? -1 : 1), texto: m[0] };
  return { x: principal * (este ? -1 : 1), y: (cruce + placa) * (sur ? -1 : 1), texto: m[0] };
}
// "CARRERA 114A 151D -09" o "kr 114 a 151 d 9" → "Carrera 114A # 151D-09" (así la encuentran Maps y Waze)
const NOMBRE_VIA = [[/^(calle|cll|cle|clle|cl|cal)$/, 'Calle'], [/^(diagonal|diag|dg)$/, 'Diagonal'], [/^(av(enida)?\.?\s*calle|ac)$/, 'Avenida Calle'],
  [/^(carrera|carrea|cra|crr|kra|kr|cr|k)$/, 'Carrera'], [/^(transversal|transv|trans|tv|tr)$/, 'Transversal'], [/^(av(enida)?\.?\s*carrera|ak)$/, 'Avenida Carrera']];
export function dirBonita(dir, { conResto = true } = {}) {
  const l = limpiarDir(dir), t = sinTildes(l);
  const m = t.match(RE_DIR);
  if (!m) return l;
  const via = NOMBRE_VIA.find(([re]) => re.test(m[1].replace(/\s+/g, ' ')))?.[1] || m[1];
  const n = (a, b, c, d) => `${a}${(b || '').toUpperCase()}${c ? ' Bis' : ''}${d ? ' ' + d.toUpperCase() : ''}`;
  const zona = (x) => (x ? ' ' + x[0].toUpperCase() + x.slice(1) : '');
  const despues = t.slice(m.index + m[0].length);
  // sur o este que no va pegado a la vía ("Cra 80 # 42 Sur - 11", "… 11 sur") va al final
  const fin = m[6] ? null : (/\b(sur|este)\b/.exec(m[0].slice(m[1].length)) || /^\s*(sur|este)\b/.exec(despues))?.[1];
  const resto = conResto ? l.slice(m.index + m[0].length).replace(/^\s*(sur|este)\b/i, '').trim() : '';
  return `${via} ${n(m[2], m[3], m[4], m[5])}${zona(m[6])} # ${n(m[7], m[8], m[9], m[10])}-${m[11].padStart(2, '0')}${zona(fin)}${resto ? ' ' + resto : ''}`;
}
export const distancia = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity);
export const km = (cuadras) => cuadras * 0.1;

// ---------- leer la pantalla de comandas ----------
// teléfonos: "3164985452", "(316) 498-54-52", "316 498 5452", "+57 316…", fijos "601 234 5678"
const RE_TEL = /(?:\+?\s?57[\s.-]*)?\(?\s*(?:3\d{2}|60\d)\s*\)?(?:[\s.-]*\d){7}(?!\d)/g;
const RE_ORDEN = /(?:orden|pedido|order|comanda|ticket|#|n[°º]|no\.)\s*:?\s*(\d{2,7})\b|\bD(\d{3,6})\b|^\W{0,3}(\d{5,7})\b(?![.,:]\d)/i;
const RE_DETALLE = /\b(torre|tor|to|apto|apt|ap|int|interior|casa|cs|conj|conjunto|bloque|blq|bl|piso|barrio|br|edificio|ed|local|manzana|mz|porteria|etapa|unidad|lote)\b/i;
const RE_NOMBRE = /(?:cliente|nombre|nom)\s*:?\s*([a-zñáéíóú .]{3,40})/i;

export function telDe(s) {
  const t = String(s || '').replace(/(?<=\d)[oO]|[oO](?=\d)/g, '0');
  for (const m of t.matchAll(RE_TEL)) {
    let d = m[0].replace(/\D/g, '');
    if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
    if (d.length === 10 && /^(3|60)/.test(d)) return d;
  }
  return '';
}
const quitarTel = (s) => String(s || '').replace(RE_TEL, (m) => (telDe(m) ? ' ' : m));

// lineas: textos del lector. Devuelve [{num, dir, detalle, tel, nombre}]
export function extraerPedidos(lineas) {
  const out = [];
  let cur = null;
  const nuevo = () => { cur = { id: uid(), num: '', dir: '', detalle: '', tel: '', nombre: '' }; out.push(cur); };
  for (const crudo of lineas) {
    const l = limpiarDir(crudo);
    if (!l) continue;
    const t = sinTildes(l);
    const mDir = t.match(RE_DIR);
    const tel = telDe(l);
    let num = '';
    // en una dirección el "#" es de la placa, no el número de la orden; en la lista de Domino's la orden va antes: "466665 CALLE 145A…"
    const mo = RE_VIA.test(t)
      ? l.match(/(?:orden|pedido|order|comanda|ticket)\s*:?\s*(\d{2,7})\b/i) || (mDir ? l.slice(0, t.search(RE_VIA)).match(/\bD?(\d{3,7})\b/) : null)
      : l.match(RE_ORDEN);
    const vo = mo ? mo[1] || mo[2] || (tel ? mo[3] : '') : ''; // "485927 (323) 964-53-14"; sin teléfono puede ser un precio mal leído
    if (vo && !(tel && tel.includes(vo))) num = vo;
    const mn = l.match(RE_NOMBRE);
    if (num && cur && (cur.num || (cur.dir && cur.tel))) nuevo();
    if (mDir && cur && cur.dir) nuevo();
    if (!cur && (num || mDir || tel)) nuevo();
    if (!cur) continue;
    if (num && !cur.num) cur.num = num;
    if (mDir) {
      cur.dir = dirBonita(l.slice(mDir.index), { conResto: false });
      const resto = quitarTel(l.slice(mDir.index + mDir[0].length)).replace(/\$\s?[\d.,]+.*$/, '').replace(/\bDIDI\b.*$/i, '').replace(/^\s*0{2}\b/, '').replace(/^[\s,.;:#-]+/, '').replace(/\s+/g, ' ').trim();
      if (resto && (RE_DETALLE.test(sinTildes(resto)) || /#/.test(l.slice(mDir.index + mDir[0].length)))) cur.detalle = resto;
    } else if (cur.dir && !cur.detalle && RE_DETALLE.test(t) && !tel) cur.detalle = l;
    if (tel) { if (cur.tel && cur.tel !== tel && cur.dir) { nuevo(); cur.tel = tel; } else cur.tel ||= tel; }
    if (mn && !cur.nombre) cur.nombre = mn[1].trim();
  }
  return out.filter((p) => p.dir || p.tel);
}

// ---------- por voz o escrito: "carrera 114 a 151 de 09 apto 301 y calle 145 a número 143 guion 12" ----------
const LETRA_VOZ = { a: 'A', be: 'B', b: 'B', ce: 'C', c: 'C', de: 'D', d: 'D', e: 'E', efe: 'F', f: 'F', ge: 'G', g: 'G', hache: 'H', h: 'H' };
export function normalizarVoz(s) {
  let t = numerosEnPalabras(String(s || '').normalize('NFC').replace(/[.,;](?=\s|$)/g, ' $& ')).replace(/\s+([.,;])/g, '$1');
  t = t.replace(/\bn[uú]mero\b|\bnro\.?(?=\s)/gi, '#').replace(/\b(?:gui[oó]n|menos|raya)\b/gi, '-')
    .replace(/(\d[a-h]?)\s+con\s+(?=\d)/gi, '$1 # ')
    .replace(/\bbis\b/gi, 'bis');
  // letras dichas después de un número: "114 a" → 114A, "151 de" → 151D, "107 be" → 107B
  for (let k = 0; k < 2; k++) t = t.replace(/(\d)\s*(?:letra\s+)?\b(a|be|b|ce|c|de|d|e|efe|f|ge|g|hache|h)\b(?=\s*(?:bis\b|sur\b|este\b|#|-|\d|$|[,;.]|y\b|apto|apartamento|casa|torre|piso|interior|tel))/gi, (m, n, l) => n + LETRA_VOZ[l.toLowerCase()]);
  return t.replace(/\bapartamento\b/gi, 'apto').replace(/\s+/g, ' ').trim();
}
const RE_VIA_G = new RegExp(`\\b(?:${VIA_CALLE}|${VIA_CARRERA})\\b\\.?\\s*\\d`, 'gi');
export function pedidosDeTexto(texto) {
  const t = normalizarVoz(texto);
  const inicios = [...sinTildes(t).matchAll(RE_VIA_G)].map((m) => m.index);
  const out = [];
  inicios.forEach((ini, i) => {
    const seg = t.slice(ini, inicios[i + 1] ?? t.length);
    const l = limpiarDir(seg), s = sinTildes(l);
    const m = s.match(RE_DIR);
    if (!m || m.index > 0) return;
    const dir = dirBonita(l, { conResto: false });
    const tel = telDe(seg);
    let detalle = quitarTel(l.slice(m[0].length)).replace(/(?:\bn[uú]mero de )?(?:\btel[eé]fono|\bcelular|\bcel|\btel)(?![a-zñáéíóú])\.?/gi, ' ')
      .replace(/^[\s,.;:#-]+/, '').replace(/(?:^|[\s,.;:-]+)(?:y|luego|despu[eé]s|otra|la otra|y la otra|y luego|y despu[eé]s)?[\s,.;:-]*$/i, '').replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 4; k++) detalle = detalle.replace(/(?:^|[\s,.;:-]+)(?:y|e|la|el|las|los|a|al|para|por|luego|despu[eé]s|otra|tambi[eé]n|de|en)[\s,.;:-]*$/i, '').trim();
    out.push({ id: uid(), num: '', dir, detalle, tel, nombre: '' });
  });
  return out;
}

// ---------- la ruta ----------
// Como la pidió Juan: de la más cerca a la más lejos de la tienda. Las que no se pudieron ubicar van al final.
export function ordenarRuta(tienda, pedidos) {
  const ub = pedidos.filter((p) => p.pos), sin = pedidos.filter((p) => !p.pos);
  const origen = tienda || { x: 0, y: 0 };
  return [...ub.sort((a, b) => distancia(origen, a.pos) - distancia(origen, b.pos)), ...sin];
}
// La más corta en total (con hasta 7 pedidos se prueban todas las combinaciones); por si se necesita
export function rutaMasCorta(tienda, pedidos) {
  const ub = pedidos.filter((p) => p.pos), sin = pedidos.filter((p) => !p.pos);
  const origen = tienda || { x: 0, y: 0 };
  let mejor = ub;
  if (ub.length <= 7) {
    let corta = Infinity;
    const permutar = (resto, camino, largo, desde) => {
      if (largo >= corta) return;
      if (!resto.length) { corta = largo; mejor = camino; return; }
      for (let i = 0; i < resto.length; i++) {
        const p = resto[i];
        permutar([...resto.slice(0, i), ...resto.slice(i + 1)], [...camino, p], largo + distancia(desde, p.pos), p.pos);
      }
    };
    permutar(ub, [], 0, origen);
  } else { // muchos: el más cercano cada vez
    const resto = [...ub]; mejor = []; let desde = origen;
    while (resto.length) { resto.sort((a, b) => distancia(desde, a.pos) - distancia(desde, b.pos)); const p = resto.shift(); mejor.push(p); desde = p.pos; }
  }
  return [...mejor, ...sin];
}

export const enlaceWaze = (dir) => `https://waze.com/ul?q=${encodeURIComponent(`${dirBonita(dir, { conResto: false })}, Bogotá, Colombia`)}&navigate=yes`;
export function enlaceMapsRuta(tienda, pedidos) {
  const lugar = (p) => `${dirBonita(p.dir, { conResto: false })}, Bogotá, Colombia`;
  const ps = pedidos.filter((p) => p.dir);
  if (!ps.length) return '';
  const destino = ps[ps.length - 1];
  const paradas = ps.slice(0, -1).map(lugar).join('|');
  return `https://www.google.com/maps/dir/?api=1${tienda ? `&origin=${encodeURIComponent(`${dirBonita(tienda, { conResto: false })}, Bogotá, Colombia`)}` : ''}&destination=${encodeURIComponent(lugar(destino))}${paradas ? `&waypoints=${encodeURIComponent(paradas)}` : ''}&travelmode=driving`;
}

// ---------- clientes: cuánto tardan en bajar y notas ----------
export const claveDir = (dir) => sinTildes(limpiarDir(dir)).replace(/\b(calle|cll|cle|clle|cl|cal)\b/g, 'cl').replace(/\b(carrera|cra|crr|kra|kr|cr)\b/g, 'kr')
  .replace(/\b(diagonal|diag|dg)\b/g, 'dg').replace(/\b(transversal|transv|trans|tv|tr)\b/g, 'tv').replace(/[^a-z0-9]/g, '');
export function cliente(d, p) {
  const c = d.clientes;
  return (p.tel && c['t' + p.tel]) || (p.dir && c['d' + claveDir(p.dir)]) || null;
}
export function esperaTipica(d, p) {
  const c = cliente(d, p);
  const xs = c?.esperas || [];
  if (!xs.length) return null;
  const orden = [...xs].sort((a, b) => a - b);
  return { min: orden[Math.floor(orden.length / 2)], veces: xs.length };
}
export function anotarCliente(d, p, cambios) {
  const base = cliente(d, p) || { dir: p.dir, tel: p.tel, nombre: p.nombre || '', notas: '', dificil: false, esperas: [], pedidos: 0 };
  const c = { ...base, ...cambios, dir: p.dir || base.dir, tel: p.tel || base.tel, nombre: p.nombre || base.nombre };
  if (p.tel) d.clientes['t' + p.tel] = c;
  if (p.dir) d.clientes['d' + claveDir(p.dir)] = c;
  return c;
}

// ---------- una salida (de 1 a 5 pedidos) ----------
// origen: dónde está Juan según el GPS (si es reciente); si no, la tienda
export function nuevaSalida(d, pedidos, origen = null) {
  const tiendaPos = origen || ubicar(d.tienda);
  const conPos = pedidos.map((p) => ({ ...p, pos: ubicar(p.dir) }));
  const ruta = ordenarRuta(tiendaPos, conPos);
  d.actual = { id: uid(), fecha: hoy(), creada: Date.now(), inicio: null, fin: null, desdeGps: !!origen, origen: origen || null, pedidos: ruta.map((p) => ({ ...p, llegada: null, entregado: null })) };
  guardar(d);
  return d.actual;
}
export function terminarSalida(d) {
  const s = d.actual;
  if (!s) return;
  s.fin = Date.now();
  for (const p of s.pedidos) {
    if (!p.entregado) continue;
    const espera = p.llegada ? Math.max(0, Math.round((p.entregado - p.llegada) / 60000)) : null;
    p.espera = espera;
    const c = cliente(d, p);
    anotarCliente(d, p, { pedidos: (c?.pedidos || 0) + 1, esperas: espera == null ? c?.esperas || [] : [...(c?.esperas || []), espera].slice(-10) });
  }
  if (s.pedidos.some((p) => p.entregado)) d.salidas = [s, ...d.salidas].slice(0, 400);
  d.actual = null;
  guardar(d);
}

// ---------- estadísticas ----------
export function estadisticas(d, desde) {
  const ss = d.salidas.filter((s) => s.fecha >= desde && s.inicio);
  const peds = ss.flatMap((s) => s.pedidos.filter((p) => p.entregado).map((p) => ({ ...p, salida: s })));
  const esperas = peds.map((p) => p.espera).filter((x) => x != null);
  const minSalida = ss.map((s) => ((s.fin || s.inicio) - s.inicio) / 60000).filter((x) => x > 0);
  const porDia = {};
  for (const s of ss) porDia[s.fecha] = (porDia[s.fecha] || 0) + s.pedidos.filter((p) => p.entregado).length;
  // zonas: cuadros de 10 calles × 10 carreras
  const zonas = {};
  for (const p of peds) {
    if (!p.pos) continue;
    const cy = Math.floor(Math.abs(p.pos.y) / 10) * 10, cx = Math.floor(Math.abs(p.pos.x) / 10) * 10;
    const k = `Calles ${cy}–${cy + 10}${p.pos.y < 0 ? ' Sur' : ''} · Kr ${cx}–${cx + 10}`;
    const z = (zonas[k] ||= { nombre: k, pedidos: 0, espera: 0 });
    z.pedidos++; z.espera += p.espera || 0;
  }
  const unicos = new Map(Object.values(d.clientes).map((c) => [`${c.tel || ''}|${claveDir(c.dir || '')}`, c]));
  const lentos = [...unicos.values()].filter((c) => c.esperas?.length)
    .map((c) => ({ ...c, mediana: [...c.esperas].sort((a, b) => a - b)[Math.floor(c.esperas.length / 2)] }))
    .filter((c) => c.mediana >= 4).sort((a, b) => b.mediana - a.mediana).slice(0, 5);
  return {
    salidas: ss.length, pedidos: peds.length,
    esperaProm: esperas.length ? sum(esperas) / esperas.length : 0, esperaTotal: sum(esperas),
    minPorPedido: peds.length ? sum(minSalida) / peds.length : 0,
    porDia, zonas: Object.values(zonas).sort((a, b) => b.pedidos - a.pedidos).slice(0, 5), lentos,
  };
}
