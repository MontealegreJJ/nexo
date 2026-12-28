// Una sola charla con Aria en todos los aparatos (puro: lo usan la app y la función "reloj", va en texto.js).
// Cada cosa dicha: { id, t, ap, tu, de: 'yo' | 'aria' | 'accion', texto }. Cada lado conserva su conversación con la IA
// y recuerda en `vistos` qué partes de la charla ya leyó; lo que no, se le cuenta con novedades().
// `solo` = no sale del aparato (direcciones de clientes, turnos que fallaron); `nube` = ya está en la nube.
export const APARATOS = { app: 'la app', pc: 'el PC', reloj: 'el reloj', celular: 'la burbuja', casa: 'el Moto', telegram: 'Telegram' };
const TOPE = 150;

/** Le pone id, hora (siempre creciente, aunque el reloj del aparato esté atrasado), aparato y turno a algo recién dicho. */
export function sellar(vista, it, { ap, tu, corte = 0, ahora = Date.now() }) {
  const t = vista.reduce((a, x) => Math.max(a, (x.t || 0) + 1), Math.max(ahora, corte + 1));
  const id = t.toString(36) + Math.random().toString(36).slice(2, 7);
  return Object.assign(it, { id, t, ap, tu: tu || id });
}
/** Lo que sigue a la vista después de la última "conversación nueva". */
export const vivos = (vista, corte = 0) => (corte ? (vista || []).filter((x) => (x.t || 0) > corte) : vista || []);
/** Lo que falta por subir, en texto (lo de Deshacer se queda en el aparato). */
export const paraSubir = (vista) => vista.filter((x) => x.id && !x.nube && !x.solo && ['yo', 'aria', 'accion'].includes(x.de))
  .map((x) => ({ id: x.id, t: x.t, ap: x.ap, tu: x.tu, de: x.de, texto: String(x.accion ? `${x.accion.titulo}: ${x.accion.detalle || ''}` : x.texto || '').slice(0, 2000), ...(x.por ? { por: x.por } : {}) }));

export function juntar(local, remota, corte = 0) {
  const m = new Map(local.map((x) => [x.id || x, x]));
  for (const r of remota || []) {
    if (!r?.id) continue;
    if (m.has(r.id)) m.get(r.id).nube = 1; else m.set(r.id, { ...r, nube: 1 });
  }
  return vivos([...m.values()], corte).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-TOPE);
}

const hora = (t) => { const d = new Date(t - 5 * 3600e3), h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
const corto = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
/** Lo ya contestado que esta conversación con la IA no ha leído: { texto para el contexto, ids que quedan leídos }. */
export function novedades(vista, vistos, max = 6) {
  const ya = new Set(vistos), turnos = new Map();
  for (const x of vista) {
    if (!x.id || x.solo || x.de === 'error' || ya.has(x.id)) continue;
    const k = x.tu || x.id;
    turnos.set(k, [...(turnos.get(k) || []), x]);
  }
  const listos = [...turnos.values()].filter((t) => t.some((x) => x.de !== 'yo'));
  if (!listos.length) return { texto: '', ids: [] };
  const lineas = listos.slice(-max).map((t) => {
    const de = (d) => t.filter((x) => x.de === d);
    const hizo = de('accion').map((x) => (x.accion ? `${x.accion.titulo}: ${x.accion.detalle || ''}` : x.texto)).join('; ');
    return `- (${APARATOS[t[0].ap] || 'otro aparato'}, ${hora(t[0].t)}) Juan: "${corto(de('yo').map((x) => x.texto).join(' '), 200)}" → tú: "${corto(de('aria').map((x) => x.texto).join(' '), 300)}"${hizo ? ` [hecho: ${corto(hizo, 160)}]` : ''}`;
  });
  return { ids: listos.flat().map((x) => x.id), texto: `Lo último que hablaste con Juan por otro lado (ya está contestado y hecho: no lo repitas ni lo vuelvas a anotar; úsalo solo para entender de qué habla):\n${lineas.join('\n')}` };
}
