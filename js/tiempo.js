// Fase 2: semana y tiempo. Reparte la semana alrededor de los turnos de trabajo.
// Todo se calcula en minutos contados desde el lunes 00:00 de la semana (así lo que pasa de medianoche no estorba).
import { aFecha, hoy, sumarDias, diasEntre, fechaBonita, sum } from './util.js';
import { avisosProximos } from './finanzas.js';
import { sugerencia } from './agenda.js';
import { avisosMoto } from './moto.js';
import { avisosNomina } from './nomina.js';
import { avisosHoras, festivo } from './horas.js';
import * as Ps from './pasos.js';

const DIA = 1440;
const dos = (n) => String(n).padStart(2, '0');

export const TIPOS = {
  sueno: { nombre: 'Dormir' },
  turno: { nombre: "Domino's" },
  traslado: { nombre: 'Ir y volver' },
  evento: { nombre: 'Evento' },
  comida: { nombre: 'Comer' },
  tarea: { nombre: 'Tarea' },
  picap: { nombre: 'Picap' },
  ejercicio: { nombre: 'Ejercicio' },
  estudio: { nombre: 'Estudio' },
  proyecto: { nombre: 'Proyecto' },
  juego: { nombre: 'Juegos y series' },
  libre: { nombre: 'Libre' },
};
// Lo que se reparte solo en los huecos (y se puede marcar como hecho)
export const FLEXIBLES = ['tarea', 'picap', 'ejercicio', 'estudio', 'proyecto', 'juego'];
export const METAS = [
  { k: 'picap', nombre: 'Picap', unidad: 'h' },
  { k: 'ejercicio', nombre: 'Ejercicio', unidad: 'veces' },
  { k: 'estudio', nombre: 'Estudio', unidad: 'h' },
  { k: 'proyecto', nombre: 'Proyecto', unidad: 'h' },
  { k: 'juego', nombre: 'Juegos y series', unidad: 'h' },
];
export const HORAS_DIFICULTAD = { 1: 2, 2: 5, 3: 10 };

export const AJUSTES_TIEMPO = {
  modo: 'vacaciones',
  sueno: 7.5,            // horas por noche
  dormir: '23:00',       // a qué hora dormir si no hay turno que lo impida
  relajar: 20,           // minutos entre llegar a la casa y dormir
  preparar: 30,          // levantarse y arrancar
  traslado: 30,          // ir o volver del trabajo
  trasladoU: 60,         // ir o volver de la universidad
  picapVentana: '06:00-10:00',
  ejercicioHora: 'manana', // 'manana' (después de Picap) o 'tarde'
  ejercicioMin: 60,
  metas: { picap: 10, ejercicio: 4, estudio: 6, proyecto: 3, juego: 14 },
};
export function ajustesTiempo(D, lunes = null) { // con lunes: también lo que se cambió solo para esa semana
  const a = D.ajustes?.tiempo || {};
  return { ...AJUSTES_TIEMPO, ...a, metas: { ...AJUSTES_TIEMPO.metas, ...(a.metas || {}), ...(D.ajustes?.metasSemana?.[lunes] || {}) } };
}

// ---- horas ----
// A qué hora se acuesta, en minutos desde la medianoche con que empieza el día. Nadie pone el mediodía para dormir:
// "12:00" es medianoche y "11:00" son las 11 p. m. (el reloj del celular deja a. m. y p. m. fáciles de confundir).
export function horaDormir(s) {
  const m = hm(s) ?? 23 * 60;
  return m < 6 * 60 ? m + DIA : m < 18 * 60 ? m + 12 * 60 : m;
}
export const hm = (s) => { if (s == null || s === '') return null; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const aHM = (min) => { const x = ((Math.round(min) % DIA) + DIA) % DIA; return `${dos(Math.floor(x / 60))}:${dos(x % 60)}`; };
export function hora12(min, sufijo = true) {
  const x = ((Math.round(min) % DIA) + DIA) % DIA, h = Math.floor(x / 60), m = x % 60;
  const t = m ? `${h % 12 || 12}:${dos(m)}` : `${h % 12 || 12}`;
  return sufijo ? `${t} ${h < 12 ? 'a. m.' : 'p. m.'}` : t;
}
// "7–10:30 p. m." o "11 a. m.–4 p. m."
export function rango(a, b) {
  const am = (v) => ((Math.round(v) % DIA) + DIA) % DIA < 720;
  return am(a) === am(b) ? `${hora12(a, false)}–${hora12(b)}` : `${hora12(a)}–${hora12(b)}`;
}
export function duracion(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h && m ? `${h} h ${m}` : h ? `${h} h` : `${m} min`;
}
export const horas = (min) => Math.round((min / 60) * 10) / 10;
export function lunesDe(f) { const d = aFecha(f); return sumarDias(f, -((d.getDay() + 6) % 7)); }
function ventanas(txt) {
  return String(txt || '').split(/[,;y]+/).map((p) => p.trim().split(/\s*[-–a]\s*/)).filter((p) => p.length === 2)
    .map(([a, b]) => [hm(a), hm(b)]).filter(([a, b]) => a != null && b != null && b > a);
}

// ¿Esta cita o clase toca ese día? Las clases (e.clase) no van en festivos.
export function tocaEse(e, f) {
  if (!e.semanal) return f === e.fecha;
  return f >= e.fecha && (!e.hasta || f <= e.hasta) && aFecha(f).getDay() === aFecha(e.fecha).getDay() && !e.saltos?.includes(f) && !(e.clase && festivo(f));
}

// ---- el planeador ----
// desde: primer día en el que se reparte (antes solo se muestra lo fijo y lo que hiciste)
export function planear(D, lunes, { desde = hoy() } = {}) {
  const A = ajustesTiempo(D, lunes);
  const fechas = [...Array(7)].map((_, i) => sumarDias(lunes, i));
  const idx = (f) => diasEntre(lunes, f);
  const iDesde = Math.max(0, idx(desde));
  const bloques = [];
  const poner = (x) => { bloques.push(x); return x; };
  const choca = (a, b, tipos) => bloques.some((x) => x.a < b && a < x.b && (!tipos || tipos.includes(x.tipo)));
  const diaDe = (x) => Math.floor(x.a / DIA);

  // 1. turnos (también el domingo anterior y el lunes siguiente, por el sueño)
  for (const t of D.turnos || []) {
    const i = idx(t.fecha);
    if (i < -1 || i > 7 || hm(t.ini) == null || hm(t.fin) == null) continue;
    const a = i * DIA + hm(t.ini);
    let b = i * DIA + hm(t.finReal || t.fin);
    if (b <= a) b += DIA;
    poner({ tipo: 'turno', a, b, titulo: t.tipo && t.tipo !== 'dominos' ? t.tipo : "Domino's", ref: t.id, fijo: true, extra: !!(t.finReal && t.finReal !== t.fin), finPlan: t.fin });
  }
  for (const x of bloques.filter((y) => y.tipo === 'turno')) {
    const tr = Number(A.traslado) || 0;
    if (!tr) continue;
    if (!choca(x.a - tr, x.a, ['turno'])) poner({ tipo: 'traslado', a: x.a - tr, b: x.a, titulo: 'Ir al trabajo', fijo: true });
    if (!choca(x.b, x.b + tr, ['turno'])) poner({ tipo: 'traslado', a: x.b, b: x.b + tr, titulo: 'Volver a la casa', fijo: true });
  }
  // 2. citas y clases
  for (const e of D.eventos || []) {
    if (hm(e.ini) == null || hm(e.fin) == null) continue;
    for (let i = -1; i <= 7; i++) {
      const f = sumarDias(lunes, i);
      if (!tocaEse(e, f)) continue;
      const a = i * DIA + hm(e.ini);
      let b = i * DIA + hm(e.fin);
      if (b <= a) b += DIA;
      poner({ tipo: 'evento', a, b, titulo: e.titulo || 'Evento', ref: e.id, fijo: true, clase: !!e.clase, lleva: e.lleva || '' });
    }
  }
  // el viaje a la universidad: antes de la primera clase del día y después de la última. Entre clases sigue allá.
  const campus = [], tu = Number(A.trasladoU) || 0;
  for (let i = -1; i <= 7; i++) {
    const cs = bloques.filter((x) => x.clase && diaDe(x) === i);
    if (!cs.length) continue;
    const a = Math.min(...cs.map((x) => x.a)), b = Math.max(...cs.map((x) => x.b));
    campus.push([a, b]);
    if (!tu) continue;
    if (!choca(a - tu, a)) poner({ tipo: 'traslado', a: a - tu, b: a, titulo: 'Ir a la universidad', fijo: true });
    if (!choca(b, b + tu)) poner({ tipo: 'traslado', a: b, b: b + tu, titulo: 'Volver de la universidad', fijo: true });
  }
  const EN_LA_U = ['estudio', 'tarea']; // lo único que se puede hacer entre dos clases
  // 3. lo que ya hiciste (y lo que te saltaste ese día)
  const saltos = new Set();
  for (const h of D.hechos || []) {
    const i = idx(h.fecha);
    if (i < -1 || i > 7) continue;
    if (h.salto) { saltos.add(`${i}|${h.tipo}|${h.tareaId || ''}`); continue; }
    poner({ tipo: h.tipo, a: i * DIA + h.a, b: i * DIA + h.b, titulo: h.titulo || TIPOS[h.tipo]?.nombre || h.tipo, tareaId: h.tareaId, hecho: h.id, fijo: true });
  }
  const saltado = (i, tipo, tareaId = '') => saltos.has(`${i}|${tipo}|${tareaId}`);

  // 4. sueño: depende de a qué hora sales y de a qué hora tienes que estar en pie
  const dur = A.sueno * 60;
  const ideal = horaDormir(A.dormir);
  const noches = {};
  for (let n = -1; n <= 6; n++) {
    const base = n * DIA;
    const otros = bloques.filter((x) => x.tipo !== 'sueno');
    const tarde = otros.filter((x) => x.b > base + 12 * 60 && x.a < base + DIA + 5 * 60);
    const ultimo = Math.max(base + 12 * 60, ...tarde.map((x) => x.b));
    let ini = Math.max(base + ideal, ultimo + A.relajar);
    const primero = Math.min(base + 2 * DIA, ...otros.filter((x) => x.a >= ini).map((x) => x.a));
    let fin = ini + dur;
    if (fin + A.preparar > primero) { fin = primero - A.preparar; ini = Math.max(ultimo + A.relajar, fin - dur); }
    if (fin - ini < 120) { fin = ini + 120; }
    const s = poner({ tipo: 'sueno', a: ini, b: fin, titulo: 'Dormir', fijo: true, corto: fin - ini < dur - 15 });
    noches[n] = s;
    if (A.preparar && !choca(fin, fin + A.preparar)) poner({ tipo: 'comida', a: fin, b: fin + A.preparar, titulo: 'Levantarte y arrancar', fijo: true });
  }
  // 5. comidas: almuerzo y algo antes del turno (donde quepan)
  const comida = (i, objetivo, d, titulo) => {
    for (const delta of [0, 30, -30, 60, -60, 90, -90, 120, -120]) {
      const a = i * DIA + objetivo + delta;
      if (!choca(a, a + d)) { poner({ tipo: 'comida', a, b: a + d, titulo, fijo: true }); return; }
    }
  };
  for (let i = 0; i < 7; i++) { comida(i, 12 * 60 + 30, 45, 'Almorzar'); comida(i, 18 * 60, 30, 'Comer algo'); }

  // ---- huecos y cómo se llenan ----
  const PEGADO = new Set(['sueno', 'comida', 'traslado']); // después de estos se puede seguir sin pausa
  const huecos = (i, desdeMin = 0, hastaMin = DIA) => {
    const lo = i * DIA + desdeMin, hi = i * DIA + hastaMin;
    const occ = bloques.filter((x) => x.b > lo - 10 && x.a < hi).sort((p, q) => p.a - q.a);
    const out = [];
    let t = lo;
    for (const x of occ) {
      if (x.a > t) out.push([t, x.a]);
      t = Math.max(t, x.b + (PEGADO.has(x.tipo) ? 0 : 10));
    }
    if (hi > t) out.push([t, hi]);
    return out;
  };
  const colocar = (i, d, vents, minimo, tipo, extra = {}) => {
    for (const [wa, wb] of vents) {
      for (const [ga, gb] of huecos(i, wa, wb)) {
        if (!EN_LA_U.includes(tipo) && campus.some(([ca, cb]) => ga < cb && gb > ca)) continue;
        const a = Math.ceil(ga / 5) * 5;
        if (gb - a >= minimo) return poner({ tipo, a, b: Math.min(gb, a + d), titulo: TIPOS[tipo].nombre, ...extra });
      }
    }
    return null;
  };
  const libreEn = (i, vents) => vents.reduce((s, [wa, wb]) => s + huecos(i, wa, wb).reduce((t, [a, b]) => t + Math.max(0, b - a), 0), 0);
  const dias = [];
  for (let i = iDesde; i < 7; i++) dias.push(i);
  const enSemana = (x) => x.a >= 0 && x.a < 7 * DIA;
  const minHechos = (tipo) => bloques.filter((x) => x.tipo === tipo && x.hecho && enSemana(x)).reduce((s, x) => s + x.b - x.a, 0);
  const vecesHechas = (tipo) => bloques.filter((x) => x.tipo === tipo && x.hecho && enSemana(x)).length;

  // 6. tareas: primero la que se entrega antes; se terminan el día anterior a la entrega
  const tareas = [];
  const pendientes = (D.tareas || []).filter((t) => !t.hecha && t.entrega).sort((a, b) => a.entrega.localeCompare(b.entrega));
  // una semana que todavía no empieza: lo que ya quedó planeado en las de antes no se vuelve a repartir
  const l0 = lunesDe(desde), previa = lunes > l0 && diasEntre(l0, lunes) <= 42 && pendientes.some((t) => t.entrega > lunes) ? planear(D, sumarDias(lunes, -7), { desde }) : null;
  const VT = [[10 * 60, 12 * 60 + 30], [13 * 60 + 30, 18 * 60], [8 * 60, 10 * 60], [19 * 60, 22 * 60 + 30]];
  for (const t of pendientes) {
    const pasos = Ps.pendientes(t, D.hechos), v = previa?.tareas.find((x) => x.tarea.id === t.id), antes = v ? v.antes + v.puesto : 0;
    const total = Math.round((pasos ? Ps.suma(t.pasos) : Number(t.horas) || HORAS_DIFICULTAD[t.dificultad || 2]) * 60);
    const hecho = (D.hechos || []).filter((h) => h.tareaId === t.id && !h.salto).reduce((s, h) => s + h.b - h.a, 0);
    const resta = Math.max(0, (pasos ? pasos.reduce((s, x) => s + x.min, 0) : total - hecho) - antes);
    const iEnt = idx(t.entrega);
    const urgente = t.entrega <= desde;
    const ultimoDia = urgente ? Math.min(6, iDesde) : Math.min(6, iEnt - 1);
    let cuota = resta;
    const iEmpieza = Math.max(iDesde, t.desde && !urgente ? idx(t.desde) : 0);
    if (iEmpieza > ultimoDia) cuota = 0;
    else if (iEnt > 7 && !urgente) {
      const diasTot = Math.max(1, diasEntre(fechas[iEmpieza], t.entrega));
      cuota = Math.min(resta, Math.ceil((resta * Math.min(1, (7 - iEmpieza) / diasTot)) / 30) * 30);
    }
    let puesto = 0;
    for (let pasada = 0; pasada < 3 && puesto < cuota; pasada++) {
      for (let i = iDesde; i <= ultimoDia && puesto < cuota; i++) {
        if (saltado(i, 'tarea', t.id) || (t.desde && fechas[i] < t.desde)) continue;
        if (pasada === 0 && bloques.some((x) => x.tareaId === t.id && diaDe(x) === i)) continue;
        const falta = cuota - puesto;
        const x = colocar(i, Math.min(120, falta), VT, Math.min(45, falta), 'tarea', { titulo: t.titulo, tareaId: t.id });
        if (x) puesto += x.b - x.a;
      }
    }
    if (pasos) Ps.rotular(bloques.filter((x) => x.tareaId === t.id && !x.hecho).sort((a, b) => a.a - b.a), pasos, antes);
    tareas.push({ tarea: t, total, hecho, antes, resta, cuota, puesto, falta: Math.max(0, cuota - puesto), urgente, semanas: iEnt > 7 });
  }

  // 7. metas de la semana
  const resumen = {};
  // si la semana ya empezó, solo cuenta la parte de los días que quedan (lo de días pasados no se amontona)
  const quedan = Math.max(0, 7 - iDesde) / 7;
  const meta = (k) => {
    const m = Math.max(0, Number(A.metas[k]) || 0);
    if (quedan >= 1) return m;
    const hecho = k === 'ejercicio' ? vecesHechas(k) : minHechos(k) / 60;
    return Math.min(m, hecho + (k === 'ejercicio' ? Math.ceil(m * quedan) : Math.ceil(m * quedan * 2) / 2));
  };
  const EJ = A.ejercicioHora === 'tarde' ? [[15 * 60, 18 * 60], [9 * 60, 12 * 60 + 30]] : [[9 * 60 + 30, 12 * 60 + 30], [15 * 60, 18 * 60]];
  const ventPicap = ventanas(A.picapVentana);
  const VE = [[13 * 60 + 30, 18 * 60], [8 * 60, 12 * 60 + 30], [19 * 60, 22 * 60 + 30]];
  const VP = [[14 * 60 + 30, 18 * 60], [19 * 60, 22 * 60 + 30], [9 * 60, 12 * 60 + 30]];
  const VJ = [[19 * 60, 23 * 60 + 30], [13 * 60 + 30, 18 * 60], [9 * 60, 12 * 60 + 30]];

  // ejercicio: sesiones en días distintos, mejor sin días seguidos
  {
    const k = 'ejercicio', durE = Number(A.ejercicioMin) || 60;
    let falta = meta(k) - vecesHechas(k);
    const tiene = (i) => bloques.some((x) => x.tipo === k && diaDe(x) === i);
    for (let pasada = 0; pasada < 2 && falta > 0; pasada++) {
      for (const i of dias) {
        if (falta <= 0) break;
        if (tiene(i) || saltado(i, k)) continue;
        if (pasada === 0 && (tiene(i - 1) || tiene(i + 1))) continue;
        if (colocar(i, durE, EJ, durE, k)) falta--;
      }
    }
    resumen[k] = { meta: meta(k), hecho: vecesHechas(k), plan: bloques.filter((x) => x.tipo === k && !x.hecho && enSemana(x)).length };
  }
  // Picap: en la ventana buena, primero los días en que cabe más
  {
    const k = 'picap';
    let falta = meta(k) * 60 - minHechos(k);
    const orden = [...dias].sort((p, q) => libreEn(q, ventPicap) - libreEn(p, ventPicap) || p - q);
    for (const i of orden) {
      if (falta <= 0) break;
      if (saltado(i, k) || bloques.some((x) => x.tipo === k && diaDe(x) === i)) continue;
      const x = colocar(i, falta, ventPicap, 60, k);
      if (x) falta -= x.b - x.a;
    }
  }
  // estudio, proyecto y juego: sesiones repartidas en los días
  const repartir = (k, sesion, vents, minimo) => {
    let falta = meta(k) * 60 - minHechos(k);
    for (let pasada = 0; pasada < 3 && falta > 0; pasada++) {
      for (const i of dias) {
        if (falta <= 0) break;
        if (saltado(i, k)) continue;
        if (pasada === 0 && bloques.some((x) => x.tipo === k && diaDe(x) === i)) continue;
        const x = colocar(i, Math.min(sesion, falta), typeof vents === 'function' ? vents(i) : vents, Math.min(minimo, falta), k);
        if (x) falta -= x.b - x.a;
      }
    }
  };
  repartir('estudio', 90, VE, 45);
  repartir('proyecto', 90, VP, 45);
  // juegos y series: siempre terminan 30 min antes de la hora de dormir de esa noche
  const hastaDormir = (i) => { const n = noches[i]; const tope = n ? n.a - i * DIA - 30 : 23 * 60; return VJ.map(([a, b]) => [a, Math.min(b, tope)]).filter(([a, b]) => b - a >= 30); };
  repartir('juego', 120, hastaDormir, 60);
  for (const k of ['picap', 'estudio', 'proyecto', 'juego']) {
    const hecho = minHechos(k);
    const plan = bloques.filter((x) => x.tipo === k && !x.hecho && enSemana(x)).reduce((s, x) => s + x.b - x.a, 0);
    resumen[k] = { meta: meta(k) * 60, hecho, plan };
  }
  for (const m of METAS) { const r = resumen[m.k]; r.falta = Math.max(0, r.meta - r.hecho - r.plan); }

  // ---- salida por día ----
  const salida = fechas.map((fecha, i) => {
    const lo = i * DIA, hi = lo + DIA;
    const libres = i >= iDesde ? huecos(i, 0, DIA).filter(([a, b]) => b - a >= 30).map(([a, b]) => ({ tipo: 'libre', a, b, titulo: 'Libre' })) : [];
    const lista = [...bloques, ...libres].filter((x) => x.b > lo && x.a < hi)
      .map((x) => ({ ...x, fecha, ia: Math.max(x.a, lo) - lo, ib: Math.min(x.b, hi) - lo, ra: x.a - lo, rb: x.b - lo, antes: x.a < lo, despues: x.b > hi }))
      .sort((p, q) => p.ia - q.ia || p.ib - q.ib);
    const noche = noches[i];
    return { fecha, i, bloques: lista, noche: noche ? { a: noche.a - lo, b: noche.b - lo, min: noche.b - noche.a, corto: noche.corto } : null, pasado: i < iDesde };
  });
  const cortas = salida.filter((d) => d.i >= iDesde - 1 && d.noche?.corto);
  const tareasFaltan = tareas.filter((t) => t.falta > 0);
  const metasFaltan = METAS.filter((m) => resumen[m.k].meta > 0 && resumen[m.k].falta > 0 && iDesde < 7);
  const libreMin = salida.filter((d) => !d.pasado).reduce((s, d) => s + d.bloques.filter((x) => x.tipo === 'libre').reduce((t, x) => t + x.ib - x.ia, 0), 0);
  const trabajo = bloques.filter((x) => x.tipo === 'turno' && enSemana(x)).reduce((s, x) => s + x.b - x.a, 0);
  return {
    lunes, fechas, dias: salida, resumen, tareas, A, iDesde,
    abasto: { ok: !cortas.length && !tareasFaltan.length && !metasFaltan.length, cortas, tareasFaltan, metasFaltan, libreMin, trabajo },
  };
}

// Lo que pasa ahora y lo que sigue hoy (para Inicio)
export function ahora(D) {
  const h = hoy();
  const P = planear(D, lunesDe(h));
  const d = P.dias.find((x) => x.fecha === h);
  const t = new Date().getHours() * 60 + new Date().getMinutes();
  const utiles = (d?.bloques || []).filter((x) => !['libre', 'comida', 'traslado'].includes(x.tipo) && !(x.tipo === 'sueno' && x.antes));
  const actual = utiles.find((x) => x.ia <= t && t < x.ib) || null;
  const todos = utiles.filter((x) => x.ia > t);
  const turno = todos.find((x) => x.tipo === 'turno');
  let siguientes = todos.slice(0, 3);
  if (turno && !siguientes.includes(turno)) siguientes = [...siguientes.slice(0, 2), turno];
  return { actual, siguientes, P, dia: d };
}

// ---- avisos: la noche antes, el plan de mañana; y las entregas ----
export function avisosTiempo(D, dias = 10) {
  const h = hoy(), out = [];
  const porFecha = {}, planes = new Map();
  for (let k = 0; k <= dias; k++) {
    const l = lunesDe(sumarDias(h, k));
    if (!planes.has(l)) { const P = planear(D, l, { desde: h }); planes.set(l, P); for (const d of P.dias) porFecha[d.fecha] = d; }
  }
  const add = (fecha, turno, id, titulo, texto, url = '#semana') => { if (fecha >= h) out.push({ id, fecha, turno, titulo, texto, url }); };
  // recordatorios a una hora exacta (el servidor revisa cada 5 minutos)
  for (const r of D.recordatorios || []) {
    if (r.hecho || !r.fecha || !r.hora) continue;
    if (r.fecha >= h) out.push({ id: `rec-${r.id}`, fecha: r.fecha, turno: 'hora', hora: r.hora, titulo: 'Aria te recuerda', texto: r.texto, url: '#aria' });
  }
  const tieneAlgo = (D.turnos || []).length || (D.tareas || []).length || (D.eventos || []).length;
  if (!tieneAlgo) return out;
  for (let k = 1; k <= dias; k++) {
    const f = sumarDias(h, k), d = porFecha[f], ant = porFecha[sumarDias(f, -1)];
    if (!d) continue;
    const de = (x) => !x.antes;
    const turnos = d.bloques.filter((x) => x.tipo === 'turno' && de(x));
    const cosas = d.bloques.filter((x) => de(x) && (FLEXIBLES.includes(x.tipo) || x.tipo === 'evento') && !x.hecho)
      .map((x) => `${x.tipo === 'tarea' || x.tipo === 'evento' ? x.titulo : TIPOS[x.tipo].nombre} ${rango(x.ia, x.ib)}`);
    const noche = ant?.noche;
    const dormir = noche ? ` Para dormir ${duracion(noche.min)}, acuéstate a las ${hora12(noche.a)}` : '';
    const conHorario = (D.turnos || []).some((t) => lunesDe(t.fecha) === lunesDe(f));
    const titulo = turnos.length ? `Mañana: Domino's ${turnos.map((x) => rango(x.ia, x.ib)).join(' y ')}` : conHorario ? 'Mañana no trabajas' : 'Mañana';
    const punto = (t) => (/\.$/.test(t) ? t : t + '.');
    let idea = '';
    if (k === 1) { try { const s = sugerencia(D, D.ajustes?.sugerenciasNo || []); if (s) idea = ` ${s.texto}`; } catch { /* el aviso sale igual */ } }
    const lleva = [...new Set(d.bloques.filter((x) => de(x) && x.lleva).map((x) => x.lleva))].join(' y ');
    const texto = (lleva ? `Lleva ${lleva}. ` : '') + (conHorario ? '' : "Aún no pones el horario de Domino's de esa semana. ") + (cosas.length ? punto(cosas.join(' · ')) : 'Nada más planeado.') + dormir + (idea && dormir ? '.' : '') + idea;
    if (turnos.length || cosas.length) add(sumarDias(f, -1), 'noche', `dia-${f}`, titulo, texto);
  }
  // la mañana del día: citas y clases que no son de todas las semanas
  for (let k = 0; k <= dias; k++) {
    const f = sumarDias(h, k), d = porFecha[f];
    for (const x of d?.bloques || []) {
      if (x.tipo !== 'evento' || x.antes) continue;
      const e = (D.eventos || []).find((y) => y.id === x.ref);
      if (e?.semanal) continue;
      add(f, 'manana', `evento-${x.ref}-${f}`, `Hoy: ${x.titulo}`, `A las ${hora12(x.ra)}${e?.nota ? '. ' + e.nota : ''}`);
    }
  }
  // lo que hay que llevar a clase: 15 minutos antes de salir (los avisos de la mañana salen a las 7 y ya estaría en clase)
  for (let k = 0; k <= dias; k++) {
    const f = sumarDias(h, k), xs = (porFecha[f]?.bloques || []).filter((x) => x.tipo === 'evento' && !x.antes), con = xs.filter((x) => x.lleva);
    if (!con.length) continue;
    const viaje = xs.some((x) => x.clase) ? ajustesTiempo(D).trasladoU : 0, m = Math.max(0, Math.min(...xs.map((x) => x.ra)) - viaje - 15);
    out.push({ id: `lleva-${f}`, fecha: f, turno: 'hora', hora: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
      titulo: `Hoy lleva ${[...new Set(con.map((x) => x.lleva))].join(' y ')}`, texto: con.map((x) => `${x.titulo} a las ${hora12(x.ra)}`).join(' · '), url: '#semana' });
  }
  for (const t of D.tareas || []) {
    if (t.hecha || !t.entrega) continue;
    add(sumarDias(t.entrega, -3), 'manana', `tarea-${t.id}-3`, `Entregas ${t.titulo} el ${fechaBonita(t.entrega, { dia: true })}`, Ps.tiene(t) ? `Vas en ${Ps.estado(t, D.hechos)}.` : 'Abre la semana para ver cuándo te toca trabajarle.');
    add(sumarDias(t.entrega, -1), 'manana', `tarea-${t.id}-1`, `Mañana entregas ${t.titulo}`, `${Ps.actual(t) ? `Vas en ${Ps.estado(t, D.hechos)}. ` : ''}Si ya la terminaste, márcala como entregada en Aria.`);
  }
  return out;
}
// El domingo en la noche: el resumen de la semana (y subir el horario nuevo)
function avisoDomingo() {
  const h = hoy(), d = aFecha(h).getDay();
  const domingo = sumarDias(h, (7 - d) % 7);
  return [{ id: `resumen-${domingo}`, fecha: domingo, turno: 'noche', titulo: 'Tu resumen de la semana', texto: 'Cómo te fue con la plata, el tiempo y el sueño, con consejos. Y sube el horario de Domino\'s que llegó hoy.', url: '#resumen' }];
}

// ---- leer el horario de Domino's de una foto ----
// lineas: [{texto, words:[{t,x0,x1}]}] del lector. Busca la fila "MENDOZA, JUAN" y lee un turno por día.
// Los turnos de Domino's son de tarde/noche: "7-10" = 7 p. m. a 10 p. m.; "11-4" = 11 a. m. a 4 p. m.
export function turnoDeTexto(s) {
  const t = String(s || '').replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0').replace(/[lI|](?=\d)|(?<=\d)[lI|]/g, '1').replace(/\s+/g, ' ').trim();
  if (!t || /^(desc|libre|x|-+|—|vac|inc|off|d)\b/i.test(t)) return { descanso: true };
  const m = t.match(/(\d{1,2})(?:[:.,;](\d{2}))?\s*(?:[ap]\.?\s?m\.?)?\s*(?:-|–|—|a|al|to|~)\s*(\d{1,2}|c(?:ierre)?)(?:[:.,;](\d{2}))?/i);
  if (!m) return null;
  const h1 = Number(m[1]);
  if (h1 > 24) return null;
  const ini = h1 >= 1 && h1 <= 9 ? h1 + 12 : h1 === 24 ? 0 : h1;
  let finH, finM = Number(m[4] || 0);
  if (/^c/i.test(m[3])) { finH = 0; finM = 0; } // "C" = cierre: hasta la medianoche
  else {
    const h2 = Number(m[3]);
    const opciones = [h2 % 24, (h2 + 12) % 24];
    const dur = (h) => ((h * 60 + finM - (ini * 60 + Number(m[2] || 0))) % 1440 + 1440) % 1440;
    finH = opciones.filter((h) => dur(h) >= 90 && dur(h) <= 13 * 60).sort((a, b) => dur(a) - dur(b))[0];
    if (finH == null) return null;
  }
  return { ini: `${dos(ini)}:${dos(Number(m[2] || 0))}`, fin: `${dos(finH)}:${dos(finM)}` };
}
export function leerHorario(lineas, { nombre = 'MENDOZA' } = {}) {
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const clave = norm(nombre);
  // la fila: la que tenga "MENDOZA" (o algo parecido, el lector a veces cambia una letra)
  const parecido = (w) => { const a = norm(w).replace(/[^A-Z]/g, ''); if (a.length < 5) return false; let iguales = 0; for (let i = 0; i < Math.min(a.length, clave.length); i++) if (a[i] === clave[i]) iguales++; return a.includes(clave.slice(0, 5)) || iguales >= clave.length - 2; };
  const fila = lineas.find((l) => l.words.some((w) => parecido(w.t)));
  if (!fila) return null;
  // columnas: un renglón de arriba con los días (LUN MAR MIE… o los números de la fecha)
  const DIAS = [/^LU/, /^MA/, /^MI/, /^JU/, /^VI/, /^SA/, /^DO/];
  let centros = null;
  for (const l of lineas) {
    if (l === fila) break;
    const ws = l.words.map((w) => ({ ...w, n: norm(w.t).replace(/[^A-Z]/g, '') }));
    const hallados = DIAS.map((re) => ws.find((w) => re.test(w.n)) || null);
    if (hallados.filter(Boolean).length >= 4) {
      centros = hallados.map((w) => (w ? (w.x0 + w.x1) / 2 : null));
      // los que falten, repartidos entre los vecinos
      for (let i = 0; i < 7; i++) if (centros[i] == null) { const a = centros.findLastIndex((x, j) => j < i && x != null), b = centros.findIndex((x, j) => j > i && x != null); if (a >= 0 && b >= 0) centros[i] = centros[a] + ((centros[b] - centros[a]) * (i - a)) / (b - a); }
    }
  }
  const iNom = fila.words.findIndex((w) => parecido(w.t));
  let resto = fila.words.slice(iNom + 1).filter((w) => !/^JUAN|^[A-Z]{2,},?$/.test(norm(w.t)) || /\d/.test(w.t));
  const dias = Array(7).fill(null);
  if (centros && centros.every((x) => x != null)) {
    const celdas = Array.from({ length: 7 }, () => []);
    for (const w of resto) {
      const c = (w.x0 + w.x1) / 2;
      let k = 0; for (let i = 1; i < 7; i++) if (Math.abs(centros[i] - c) < Math.abs(centros[k] - c)) k = i;
      celdas[k].push(w.t);
    }
    celdas.forEach((c, i) => { dias[i] = turnoDeTexto(c.join(' ')) || (c.length ? null : { descanso: true }); });
  } else {
    // sin encabezado: las celdas se separan por los espacios grandes entre palabras
    const celdas = [];
    let cur = [], fin = null;
    const ancho = resto.length ? sum(resto.map((w) => (w.x1 - w.x0) / Math.max(1, w.t.length))) / resto.length : 10;
    for (const w of resto) { if (fin != null && w.x0 - fin > ancho * 2.5) { celdas.push(cur); cur = []; } cur.push(w.t); fin = w.x1; }
    if (cur.length) celdas.push(cur);
    celdas.slice(0, 7).forEach((c, i) => { dias[i] = turnoDeTexto(c.join(' ')); });
  }
  return { fila: fila.texto, dias, conColumnas: !!centros };
}

export function avisosTodos(D) {
  return [...avisosProximos(D), ...avisosTiempo(D), ...avisosMoto(D), ...avisosNomina(D), ...avisosHoras(D), ...avisoDomingo()].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.turno === b.turno ? 0 : a.turno === 'manana' ? -1 : 1));
}
