// De quién y de qué tarjeta es un extracto, y el nombre de un comercio escrito bonito. Aparte para que la función "reloj" lo use sin cargar todo lo demás.
import { sinTildes } from './util.js';

const DOMINIOS = [[/bancodebogota/, 'bogota'], [/bbva/, 'bbva'], [/@(?:[\w.-]+\.)?nu\.com/, 'nu'], [/rappi/, 'rappi'], [/davivienda|daviplata/, 'davivienda'], [/codensa|enel|scotiabank|colpatria/, 'codensa']];
export function deQuien(D, { de = '' }, banco = null) {
  const k = banco || DOMINIOS.find(([re]) => re.test(String(de).toLowerCase()))?.[1];
  if (!k) return null;
  const es = new RegExp(`(?:^|[^a-z])${k}`);
  return D.tarjetas.find((t) => es.test(sinTildes(`${t.nombre},${t.banco},${t.alias || ''}`))) || null;
}
/** "RAPPI*PRUEBA   BOGOTA CO" → "Rappi Prueba" */
export const bonito = (d) => (String(d).replace(/[*_]+/g, ' ').replace(/\s+(?:bogota|medellin|cali)?(?:\s+d\.?c\.?)?\s*(?:\bcol?\b)?\s*$/i, '')).replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).slice(0, 60);

export const tarjetaDe = (D, f) => D.tarjetas.find((t) => t.id === f.datos?.tarjetaId) || deQuien(D, f, f.datos?.banco);
const MESES = /\b(?:de )?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/g;
/** Con qué se recuerda la respuesta a "¿es tuyo?": banco + asunto sin fechas ni números + si decía el nombre */
export const claveDe = (f) => `${String(f.de || '').toLowerCase().match(/@([\w.-]+)/)?.[1] || ''}|${sinTildes(f.asunto).replace(MESES, '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim()}|${f.datos?.titular === false ? 'otro' : 'yo'}`;
/** true = de Juan, false = de otra persona, null = hay que preguntarle */
export function esMio(D, f) {
  const r = D.ajustes?.extractosDe?.[claveDe(f)];
  return r ? r === 'si' : f.datos?.titular === false ? null : true;
}
