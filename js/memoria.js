// Aria aprende de Juan: lo que le dice y le pide (Gemini, una vez al día) y lo que hace (costumbres, sin IA).
// Todo aquí es puro: no guarda nada ni llama a la nube.
import { hoy as hoyF, sumarDias, sinTildes, sum } from './util.js';
import { resumenSueno } from './salud.js';
import { categoria } from './store.js';

export const TOPE_AUTO = 10000; // Juan pidió 10.000; a la IA no va todo: ver recientes y alCaso

export const normal = (t) => sinTildes(t).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();

// plata y datos de bancos: nada de eso va a lo aprendido
const NUMS = '(?:un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|quinientos|mil)';
const PLATA = new RegExp(`\\$|\\d[\\d.,]{3,}|\\d+\\s*(?:k|mil|lucas?|palos?|millon(?:es)?)\\b|\\b${NUMS}\\s+(?:mil|lucas?|palos?|millon(?:es)?)\\b|\\b(?:clave|contrasena|pin|cuenta (?:numero|no\\.?)|terminada en|cvv)\\b`);
export const tienePlata = (t) => PLATA.test(sinTildes(t));

const palabras = (t) => normal(t).split(' ').filter((w) => w.length >= 3);
export function parecido(a, b) {
  if (normal(a) === normal(b)) return true;
  let [x, y] = [palabras(a), palabras(b)];
  if (x.length > y.length) [x, y] = [y, x];
  if (!x.length) return false;
  const en = new Set(y);
  return x.filter((w) => en.has(w)).length / x.length >= 0.8 && x.length / y.length >= 0.6;
}

// ---------- qué recuerdos ve la IA (con miles no caben todos en cada mensaje) ----------
const VACIAS = new Set('que como cual cuando donde para pero porque esta este esto estas estos tengo tiene tienes hace hago hacer hola aria bien mucho poco todo toda todos todas algo nada vida ahora hoy ayer manana dime puedes quiero sobre entre desde hasta tambien solo cosa cosas favor gracias'.split(' '));
const claves = (t) => new Set(normal(t).split(' ').filter((w) => w.length >= 4 && !VACIAS.has(w)));

/** Lo aprendido más nuevo (va siempre en el system). */
export const recientes = (memoria, n = 60) => (memoria || []).filter((m) => m.origen === 'auto').sort((a, b) => (b.creado || 0) - (a.creado || 0)).slice(0, n);

/** Lo aprendido que tiene que ver con lo que Juan acaba de decir (va en el contexto de ese mensaje). */
export function alCaso(memoria, texto, excluir = new Set(), max = 20) {
  const q = claves(texto);
  if (!q.size) return [];
  return (memoria || [])
    .filter((m) => m.origen === 'auto' && !excluir.has(m.id))
    .map((m) => { let n = 0; for (const w of claves(m.texto)) if (q.has(w)) n++; return { m, n }; })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || (b.m.creado || 0) - (a.m.creado || 0))
    .slice(0, max)
    .map((x) => x.m);
}

/** El arreglo de frases que devolvió Gemini (aunque venga con ```json o texto alrededor). */
export function leerLista(texto) {
  const m = String(texto || '').match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const l = JSON.parse(m[0]);
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string').map((x) => x.trim()).filter((x) => x.length >= 4 && x.length <= 160) : [];
  } catch { return []; }
}

/** Qué agregar y qué quitar de la memoria con lo nuevo que aprendió. Lo de Juan (sin origen 'auto') nunca se quita. */
export function fusionar(memoria, nuevos, olvidados = [], ahora = Date.now(), tope = TOPE_AUTO) {
  const agregar = [];
  const ya = [...(memoria || []).map((m) => m.texto), ...olvidados];
  for (const t of nuevos || []) {
    if (tienePlata(t)) continue;
    if ([...ya, ...agregar.map((a) => a.texto)].some((x) => parecido(x, t))) continue;
    agregar.push({ texto: t, origen: 'auto', creado: ahora });
  }
  const autos = (memoria || []).filter((m) => m.origen === 'auto').sort((a, b) => (a.creado || 0) - (b.creado || 0));
  const sobran = Math.max(0, autos.length + agregar.length - tope);
  return { agregar, quitar: autos.slice(0, sobran).map((m) => m.id) };
}

/** La charla para que Gemini aprenda: primero la del reloj y la burbuja, luego la de la app; recorta lo más viejo. */
export function charla(vistaApp = [], vistaReloj = [], max = 6000) {
  const lineas = [...(vistaReloj || []), ...(vistaApp || [])]
    .filter((x) => (x.de === 'yo' || x.de === 'aria') && x.texto && !x.solo) // `solo` no sale del aparato, y esto lo lee Gemini
    .map((x) => `${x.de === 'yo' ? 'Juan' : 'Aria'}: ${String(x.texto).replace(/\s+/g, ' ').trim()}`);
  const deJuan = lineas.filter((l) => l.startsWith('Juan:')).length;
  let texto = lineas.join('\n');
  if (texto.length > max) { texto = texto.slice(texto.length - max); const k = texto.indexOf('\n'); if (k >= 0 && k < texto.length - 1) texto = texto.slice(k + 1); }
  return { texto, deJuan };
}

// ---------- costumbres: lo que hace, sacado de sus datos ----------
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const diaDe = (f) => new Date(f + 'T12:00').getDay();
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
function hora(min) {
  const m = ((Math.round(min / 15) * 15) % 1440 + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}
const franja = (min) => (min < 300 ? 'en la madrugada' : min < 720 ? 'en la mañana' : min < 1080 ? 'en la tarde' : 'en la noche');

/** Frases cortas de lo que suele hacer (máx. 6, sin montos). Con pocos datos no dice nada. */
export function costumbres(D, hoy = hoyF()) {
  const out = [];
  const desde = sumarDias(hoy, -56);
  const gastos = (D.movimientos || []).filter((m) => m.tipo === 'gasto' && !m.ajuste && !m.previa && m.fecha >= desde && m.fecha <= hoy);
  if (gastos.length >= 15) {
    const porDia = Array(7).fill(0);
    for (const g of gastos) porDia[diaDe(g.fecha)] += Number(g.monto) || 0;
    const total = sum(porDia), max = Math.max(...porDia), d = porDia.indexOf(max);
    if (total && max / total >= 0.25) out.push(`Los ${DIAS[d]} es cuando más gasta (${Math.round((max / total) * 100)} % de lo que gasta en la semana).`);
    const porCat = {};
    for (const g of gastos) porCat[g.categoria] = (porCat[g.categoria] || 0) + (Number(g.monto) || 0);
    const top = Object.entries(porCat).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => categoria(c).nombre.toLowerCase());
    if (top.length) out.push(`En lo que más se le va la plata: ${top.join(' y ')}.`);
  }
  const comidas = gastos.filter((g) => g.categoria === 'comida' && g.creado).map((g) => { const t = new Date(g.creado); return t.getHours() * 60 + t.getMinutes(); });
  if (comidas.length >= 8) {
    const fr = {};
    for (const m of comidas) fr[franja(m)] = (fr[franja(m)] || 0) + 1;
    const [cual, n] = Object.entries(fr).sort((a, b) => b[1] - a[1])[0];
    if (n / comidas.length >= 0.5) out.push(`Casi siempre anota la comida ${cual}${cual === 'en la noche' ? ' (muchas veces al salir del turno)' : ''}.`);
  }
  const s = resumenSueno(D, hoy, 14);
  if (!s.vacio && s.ns.length >= 5 && s.acuesta.mediana != null) out.push(`Suele acostarse a eso de las ${hora(s.acuesta.mediana)} y levantarse a las ${hora(s.despierta.mediana)}.`);
  const turnos = (D.turnos || []).filter((t) => t.fecha >= desde && t.fecha <= hoy);
  if (turnos.length >= 6) {
    const porDia = Array(7).fill(0);
    for (const t of turnos) porDia[diaDe(t.fecha)]++;
    const semanas = 8;
    const fijos = porDia.map((n, i) => [i, n]).filter(([, n]) => n / semanas >= 0.6).map(([i]) => DIAS[i]);
    if (fijos.length) out.push(`Casi siempre trabaja en Domino's los ${fijos.join(', ')}.`);
    const ini = mediana(turnos.map((t) => { const [h, m] = String(t.ini || '').split(':').map(Number); return h * 60 + (m || 0); }).filter((x) => !Number.isNaN(x)));
    if (ini != null) out.push(`Sus turnos suelen empezar a las ${hora(ini)}.`);
  }
  return out.filter((x) => !tienePlata(x)).slice(0, 6);
}
