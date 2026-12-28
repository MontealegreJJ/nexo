// Vacaciones o universidad: Aria cambia sola según las clases que hay en la agenda (sin fechas fijas).
import { sumarDias, diasEntre } from './util.js';
import { lunesDe, ajustesTiempo } from './tiempo.js';

export const METAS_MODO = { vacaciones: { picap: 10, ejercicio: 4, estudio: 6, proyecto: 3, juego: 14 }, universidad: { picap: 0, ejercicio: 3, estudio: 12, proyecto: 2, juego: 6 } };
/** Las metas de un modo: las que tenía Juan la última vez que estuvo en él o, si no, las sugeridas. */
export const metasDe = (D, modo) => ({ ...METAS_MODO[modo], ...(D.ajustes?.tiempo?.metasModo?.[modo] || {}) });

const primera = (l) => l.map((e) => e.fecha).sort()[0];
function semestre(D, h) {
  const clases = (D.eventos || []).filter((e) => e.clase && e.fecha);
  const ya = clases.filter((e) => e.fecha <= h && (!e.hasta || e.hasta >= h));
  return { inicio: primera(ya), proximo: ya.length ? null : primera(clases.filter((e) => e.fecha > h)), fin: ya.length ? null : clases.filter((e) => e.hasta && e.hasta < h).map((e) => e.hasta).sort().pop() };
}

/** Qué hay que cambiar hoy: { ajustes, a? } (a = el modo al que pasó) o null. Cada semestre se hace una sola vez: si Juan lo devuelve a mano, se respeta. */
export function cambioDeModo(D, h) {
  const t = D.ajustes?.tiempo || {}, A = ajustesTiempo(D), { inicio, proximo, fin } = semestre(D, h);
  const pasar = (a, clave) => (t.autoModo === clave ? null : A.modo === a ? { ajustes: { tiempo: { ...t, autoModo: clave } } }
    : { a, ajustes: { tiempo: { ...t, modo: a, metas: metasDe(D, a), metasModo: { ...(t.metasModo || {}), [A.modo]: A.metas }, autoModo: clave } } });
  if (inicio) return pasar('universidad', `u-${inicio}`);
  if (fin && A.modo === 'universidad' && t.autoModo?.startsWith('u-')) return pasar('vacaciones', `v-${fin}`);
  // la semana antes, la primera de clases ya se planea con las metas de la universidad
  const l = proximo && lunesDe(proximo);
  if (l && A.modo !== 'universidad' && diasEntre(h, l) <= 7 && !D.ajustes?.metasSemana?.[l]) return { ajustes: { metasSemana: { ...(D.ajustes?.metasSemana || {}), [l]: metasDe(D, 'universidad') } } };
  return null;
}

/** La noche antes de empezar clases. */
export function avisosModo(D, h) {
  const { proximo } = semestre(D, h);
  if (!proximo || ajustesTiempo(D).modo === 'universidad' || diasEntre(h, proximo) > 10) return [];
  const m = metasDe(D, 'universidad');
  return [{ id: `modo-${proximo}`, fecha: sumarDias(proximo, -1), turno: 'noche', titulo: 'Mañana empiezas clases', texto: `Ya puse tu semana en modo universidad: ${m.estudio} horas de estudio, ejercicio ${m.ejercicio} veces y ${m.picap ? `${m.picap} horas de Picap` : 'sin Picap'}. Si quieres otra cosa, se cambia en Semana.`, url: '#semana' }];
}
