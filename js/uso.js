// Cuánto queda de Claude (dólares) y de ElevenLabs (créditos), y cuándo avisar.
// Lo de adentro de "copia" va igual en supabase/functions/avisos/index.ts, que manda las alertas al celular.
import { esc } from './util.js';

// ---- copia ----
// x: { gastado, recarga, sinSaldo, usados, limite, hoy } (dólares, dólares, sí o no, y créditos del mes, del plan y de hoy)
export function estadoUso(x) {
  const nivel = (p) => (p <= 0 ? 'rojo' : p <= 0.2 ? 'amarillo' : '');
  const num = (n) => typeof n === 'number' && isFinite(n);
  const r = { claude: null, voz: null, hoy: null };
  if (num(x.gastado) && x.recarga > 0) {
    const queda = x.sinSaldo ? 0 : Math.max(0, x.recarga - x.gastado), p = queda / x.recarga;
    r.claude = { queda, p, nivel: nivel(p) };
  }
  if (num(x.usados) && x.limite > 0) {
    const queda = Math.max(0, x.limite - x.usados), p = queda / x.limite;
    r.voz = { queda, p, nivel: nivel(p) };
    const cuota = Math.round(x.limite / 30), va = x.hoy || 0; // el plan es por mes: lo de un día es la treintava parte
    r.hoy = { va, cuota, nivel: va >= cuota * 0.8 ? 'amarillo' : '' };
  }
  return r;
}
export function alertasUso(x) {
  const e = estadoUso(x), n = (v) => Math.round(v).toLocaleString('es-CO'), us = (v) => 'US$' + v.toFixed(2).replace('.', ',');
  const paso = (p) => (p <= 0 ? 0 : p <= 0.05 ? 5 : p <= 0.2 ? 20 : null), res = [];
  const c = e.claude && paso(e.claude.p), v = e.voz && paso(e.voz.p);
  if (e.claude && c !== null) res.push({ id: `claude${c}`, titulo: c ? 'Te queda poco saldo de Claude' : 'Se acabó el saldo de Claude', texto: c ? `Quedan ${us(e.claude.queda)} de ${us(x.recarga)}.` : 'Aria sigue con Gemini, que es gratis, hasta que recargues.' });
  if (e.voz && v !== null) res.push({ id: `voz${v}`, titulo: v ? 'Te quedan pocos créditos de voz' : 'Se acabaron los créditos de voz', texto: v ? `Quedan ${n(e.voz.queda)} de ${n(x.limite)} de este mes.` : 'Aria sigue con la voz del celular hasta que se renueven.' });
  else if (e.hoy && e.hoy.va >= e.hoy.cuota) res.push({ id: 'hoy', titulo: 'Ya usaste la voz de hoy', texto: `Van ${n(e.hoy.va)} créditos y lo ideal son ${n(e.hoy.cuota)} al día. Aria sigue hablando, pero a este ritmo el mes no alcanza.` });
  return res;
}
// ---- fin de la copia ----

/** De lo que contestan las funciones "aria" y "voz" a lo que piden las de arriba. */
export function datosUso(saldo, recarga) {
  const ia = saldo?.ia || {}, vz = saldo?.voz || {};
  return { gastado: ia.claude ? (ia.gasto?.total || 0) / 1e6 : null, recarga: Number(recarga) || 5, sinSaldo: !!ia.sinSaldo, usados: vz.usados, limite: vz.limite, hoy: vz.hoy };
}
const mil = (n) => Math.round(n).toLocaleString('es-CO');
export const dolar = (n) => 'US$' + (Number(n) || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Lo que cabe en el indicador: [{ n, t, nivel }] */
export function partesUso(x) {
  const e = estadoUso(x);
  return [e.claude && { n: 'Claude', t: dolar(e.claude.queda), nivel: e.claude.nivel }, e.voz && { n: 'Voz', t: mil(e.voz.queda), nivel: e.voz.nivel }, e.hoy && { n: 'Voz hoy', t: `${mil(e.hoy.va)}/${mil(e.hoy.cuota)}`, nivel: e.hoy.nivel }].filter(Boolean);
}
export const htmlUso = (x) => partesUso(x).map((p) => `<span class="${p.nivel}">${esc(p.n)} <b>${esc(p.t)}</b></span>`).join('');
