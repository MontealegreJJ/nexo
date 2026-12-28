// Cambiar la agenda hablando y contar qué se movió. Son cuentas, sin IA, y nada de aquí guarda:
// `ordenar` devuelve qué registros cambian y aria.js los guarda (y los puede deshacer).
// El plan no está guardado: se calcula con turnos, tareas y citas. Para saber qué se movió se
// compara el plan de antes con el de después.
import * as Ps from './pasos.js';
import { hoy, sumarDias, diasEntre, fechaBonita, sinTildes, uid } from './util.js';
import * as T from './tiempo.js';

const DIA = 1440;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const minAhora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f || '');
const esHora = (h) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h || '');
const hora = (h) => h.padStart(5, '0');
export const cuando = (f) => { const n = diasEntre(hoy(), f); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 1 && n < 7 ? `el ${DIAS[new Date(f + 'T12:00').getDay()]}` : `el ${fechaBonita(f, { dia: true })}`; };
const deDia = (f) => cuando(f).replace(/^el /, 'del ').replace(/^(hoy|mañana|ayer)$/, 'de $1');
const alDia = (f) => cuando(f).replace(/^el /, 'al ').replace(/^(hoy|mañana|ayer)$/, 'a $1');
const largo = (t) => { const d = T.hm(t.finReal || t.fin) - T.hm(t.ini); return d > 0 ? d : d + DIA; };
const nombre = (x) => (x.tipo === 'tarea' ? `"${x.tarea || x.titulo}"` : x.tipo === 'juego' ? 'juegos' : T.TIPOS[x.tipo]?.nombre || x.titulo);

// ---------- qué se movió ----------
function planes(D) { // lo flexible de aquí al otro domingo, por cosa y por día; y las noches
  const h = hoy(), t = minAhora(), cosas = new Map(), noches = {};
  for (const l of [T.lunesDe(h), sumarDias(T.lunesDe(h), 7)]) {
    const P = T.planear(D, l, { desde: h });
    for (const d of P.dias) {
      if (d.fecha < sumarDias(h, -1)) continue;
      if (d.noche) noches[d.fecha] = d.noche;
      for (const x of d.bloques) {
        if (x.antes || x.hecho || !T.FLEXIBLES.includes(x.tipo) || d.fecha < h || (d.fecha === h && x.ia <= t)) continue;
        const k = `${x.tipo}|${x.tareaId || ''}`;
        if (!cosas.has(k)) cosas.set(k, { x, dias: {} });
        const c = cosas.get(k).dias; (c[d.fecha] ||= { min: 0, ia: x.ia }).min += x.rb - x.ra;
      }
    }
  }
  return { cosas, noches };
}

/** Frases con lo que cambió del plan (las más cercanas primero). excepto: lo que él mismo pidió quitar. */
export function queSeMovio(D1, D2, { max = 3 } = {}) {
  const A = planes(D1), B = planes(D2), out = [];
  for (const f of Object.keys(B.noches).sort()) {
    const a = A.noches[f], b = B.noches[f];
    if (!a || (f < hoy() && minAhora() > 9 * 60) || (Math.abs(a.a - b.a) < 15 && Math.abs(a.min - b.min) < 15)) continue;
    out.push({ f, o: 0, t: `${f === hoy() || f < hoy() ? 'te acuestas' : `${cuando(f)} te acuestas`} a las ${T.hora12(b.a)} y duermes ${T.duracion(b.min)}` });
    break; // con la primera noche basta
  }
  for (const k of new Set([...A.cosas.keys(), ...B.cosas.keys()])) {
    const a = A.cosas.get(k)?.dias || {}, b = B.cosas.get(k)?.dias || {}, n = nombre((B.cosas.get(k) || A.cosas.get(k)).x);
    const menos = [], mas = [], movidos = [];
    for (const f of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      const da = a[f], db = b[f];
      if (da && !db) menos.push(f);
      else if (!da && db) mas.push(f);
      else if (Math.abs(da.ia - db.ia) >= 30) movidos.push(f);
    }
    while (menos.length && mas.length) { const x = menos.shift(), y = mas.shift(); out.push({ f: x < y ? x : y, o: 1, t: `${n} pasa ${deDia(x)} ${alDia(y)}` }); }
    for (const f of menos) out.push({ f, o: 1, t: `quité ${n} ${deDia(f)} porque ya no cabe` });
    for (const f of mas) out.push({ f, o: 2, t: `quedó espacio para ${n} ${cuando(f)}` });
    for (const f of movidos) out.push({ f, o: 3, t: `${n} ${deDia(f)} queda a las ${T.hora12(b[f].ia)}` });
  }
  out.sort((p, q) => (p.o > 0) - (q.o > 0) || p.f.localeCompare(q.f) || p.o - q.o);
  const frases = out.slice(0, max).map((x) => x.t);
  if (out.length > max) frases.push(`${out.length - max === 1 ? 'hay un cambio más' : `hay ${out.length - max} cambios más`} en Semana`);
  return frases;
}
export const juntar = (xs) => (xs.length ? cap(xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join('; ')}, y ${xs[xs.length - 1]}`).replace(/\.?$/, '.') : '');

// ---------- encontrar de qué habla ----------
const VACIAS = new Set(['la', 'el', 'los', 'las', 'de', 'del', 'con', 'mi', 'una', 'un', 'cita', 'evento', 'tarea', 'trabajo', 'recordatorio', 'clase', 'al', 'para', 'a', 'que', 'lo']);
const palabras = (s) => sinTildes(String(s || '')).toLowerCase().split(/[^a-z0-9ñ]+/).filter((w) => w.length > 1);
const parecido = (que, titulo) => {
  const q = palabras(que), t = palabras(titulo);
  const claves = q.filter((w) => !VACIAS.has(w));
  if (claves.length) return claves.filter((w) => t.some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w) || w.startsWith(x))))).length / claves.length;
  return q.some((w) => t.includes(w)) ? 0.6 : 0;
};
const CLASES = { evento: /\b(cita|evento|clase|reunion|compromiso)\b/, tarea: /\b(tarea|entrega|trabajo|taller|parcial|ensayo)\b/, recordatorio: /\brecordatorio\b/ };
function candidatos(D, que, { fecha, clases = ['evento', 'tarea', 'recordatorio'] } = {}) {
  const h = hoy(), n = sinTildes(String(que || '')).toLowerCase(), todo = [];
  if (clases.includes('evento')) for (const e of D.eventos || []) if (e.semanal ? !e.hasta || e.hasta >= h : e.fecha >= h) todo.push({ clase: 'evento', lista: 'eventos', x: e, titulo: e.titulo, f: e.semanal ? null : e.fecha });
  if (clases.includes('tarea')) for (const t of D.tareas || []) if (!t.hecha) todo.push({ clase: 'tarea', lista: 'tareas', x: t, titulo: t.titulo, f: t.entrega });
  if (clases.includes('recordatorio')) for (const r of D.recordatorios || []) if (!r.hecho && r.fecha >= h) todo.push({ clase: 'recordatorio', lista: 'recordatorios', x: r, titulo: r.texto, f: r.fecha });
  const claves = palabras(que).filter((w) => !VACIAS.has(w));
  const conNombre = todo.map((c) => ({ ...c, p: parecido(que, c.titulo) })).filter((c) => c.p >= 0.5).sort((a, b) => b.p - a.p);
  let xs = conNombre.filter((c) => c.p === conNombre[0].p);
  if (!claves.length && !xs.length) { const cl = Object.keys(CLASES).find((k) => CLASES[k].test(n)); xs = todo.filter((c) => !cl || c.clase === cl); } // "cancela la cita": la única que haya
  if (fecha && xs.length > 1) { const m = xs.filter((c) => c.f === fecha || (c.f === null && new Date(c.x.fecha + 'T12:00').getDay() === new Date(fecha + 'T12:00').getDay())); if (m.length) xs = m; }
  return xs;
}
function una(D, que, op) {
  const xs = candidatos(D, que, op);
  if (!xs.length) return { error: `No encontré ${que ? `"${que}"` : 'eso'} en tu agenda.` };
  if (xs.length > 1) return { error: `Tengo varias: ${xs.slice(0, 4).map((c) => `${c.titulo}${c.f ? ` (${cuando(c.f)})` : ''}`).join(', ')}. ¿Cuál es?` };
  return xs[0];
}

/** ¿Lo que dijo es un paso de un trabajo? → { t, p } · { error } · null */
function pasoDicho(D, frase) {
  const con = (D.tareas || []).filter((t) => !t.hecha && Ps.actual(t));
  if (!con.length || !frase) return null;
  if (/\bpasos?\b/.test(sinTildes(String(frase)).toLowerCase())) {
    const suyos = con.map((t) => ({ t, n: parecido(frase, t.titulo) })).sort((a, b) => b.n - a.n);
    if (con.length > 1 && !(suyos[0].n > suyos[1].n)) return { error: `¿De cuál trabajo? Tienes ${con.map((t) => t.titulo).join(', ')}.` };
    const t = suyos[0].t, p = Ps.porNumero(t, frase);
    return p ? { t, p } : { error: `"${t.titulo}" tiene ${t.pasos.length} pasos.` };
  }
  // tiene que parecerse más al paso que al nombre de cualquier trabajo
  const titulo = Math.max(...(D.tareas || []).filter((t) => !t.hecha).map((t) => parecido(frase, t.titulo)));
  const xs = con.flatMap((t) => t.pasos.filter((p) => !p.ok).map((p) => ({ t, p, solo: parecido(frase, p.t), n: parecido(frase, `${p.t} ${t.titulo}`) }))).filter((x) => x.solo > 0 && x.n >= 0.6 && x.n > titulo).sort((a, b) => b.n - a.n || b.solo - a.solo);
  if (!xs.length) return null;
  const mejores = xs.filter((x) => x.n === xs[0].n && x.solo === xs[0].solo);
  return mejores.length > 1 && mejores.some((x) => x.t !== mejores[0].t) ? { error: `¿De cuál trabajo? ${mejores.map((x) => x.t.titulo).join(' o ')}.` } : xs[0];
}
/** La próxima sesión de un trabajo: { fecha, a, b, titulo } o null */
export function primera(D, id) {
  const h = hoy(), ahora = minAhora();
  for (let k = 0; k < 5; k++) {
    for (const d of T.planear(D, sumarDias(T.lunesDe(h), 7 * k), { desde: h }).dias) {
      const x = d.bloques.find((y) => y.tareaId === id && !y.hecho && !y.antes && (d.fecha > h || (d.fecha === h && y.ia >= ahora)));
      if (x) return { fecha: d.fecha, a: x.ra, b: x.rb, titulo: x.titulo };
    }
  }
  return null;
}

const TIPO = [['picap', /\bpicap\b/], ['ejercicio', /\b(ejercicio|gym|gimnasio|entrenar|entreno|entrenamiento|rutina)\b/], ['estudio', /\b(estudio|estudiar|estudie)\b/], ['proyecto', /\bproyecto\b/], ['juego', /\b(juegos?|jugar|jugue|series?)\b/]];
export const tipoDe = (s) => TIPO.find(([, re]) => re.test(sinTildes(String(s || '')).toLowerCase()))?.[0] || null;

/** El turno del que habla: el que dijo por fecha o, sin fecha, el que está corriendo (también pasada la medianoche) o el de hoy. */
export function turnoDe(D, fecha) {
  const ts = (D.turnos || []).filter((t) => esHora(t.ini) && esHora(t.fin)), h = hoy(), ahora = minAhora();
  const ayer = ts.find((t) => t.fecha === sumarDias(h, -1) && T.hm(t.ini) + Math.max(largo(t), 0) + 180 > ahora + DIA && T.hm(t.ini) + largo(t) > DIA - 1);
  if ((!fecha || fecha === h) && ahora < 6 * 60 && ayer) return ayer;
  return ts.find((t) => t.fecha === (fecha || h)) || null;
}

// ---------- las órdenes ----------
/**
 * orden: { accion, que, fecha, ini, fin, todas }
 * accion: turno | sin_turno | salida | saltar | hecho | entregada | mover | cancelar
 * → { D2, cambios: [{ lista, id, antes, despues }], hecho: 'frase' } o { error }
 */
export function ordenar(D, o) {
  const f = esFecha(o.fecha) ? o.fecha : null, h = hoy(), cambios = [];
  const poner = (lista, antes, despues) => cambios.push({ lista, id: (despues || antes).id, antes: antes ? { ...antes } : null, despues: despues ? { ...despues } : null });
  const fin = (hecho) => ({ D2: aplicado(D, cambios), cambios, hecho });
  const ini = esHora(o.ini) ? hora(o.ini) : null, hf = esHora(o.fin) ? hora(o.fin) : null;

  const listo = (t, p) => {
    const pasos = t.pasos.map((x) => (x.id === p.id ? { ...x, ok: true } : x)), sig = pasos.find((x) => !x.ok);
    poner('tareas', t, { ...t, pasos });
    return fin(sig ? `"${p.t}" queda terminado (${pasos.filter((x) => x.ok).length} de ${pasos.length}). Sigue ${sig.t}` : `terminaste todos los pasos de "${t.titulo}". Cuando lo entregues, me dices`);
  };

  switch (o.accion) {
    case 'paso': {
      const con = (D.tareas || []).filter((t) => !t.hecha && Ps.actual(t));
      let t = null;
      if (o.que) { const c = una(D, o.que, { clases: ['tarea'] }); if (!c.error) t = c.x; else if (!pasoDicho(D, o.que)?.t) return c; }
      if (t && !Ps.tiene(t)) return { error: `"${t.titulo}" no tiene pasos todavía. ¿Lo parto en pasos?` };
      if (!t) {
        const d = pasoDicho(D, o.paso || o.que);
        if (d) return d.error ? d : listo(d.t, d.p);
        if (con.length !== 1) return { error: con.length ? `¿De cuál trabajo? Tienes ${con.map((x) => x.titulo).join(', ')}.` : 'No tienes trabajos con pasos pendientes.' };
        t = con[0];
      }
      const p = !o.paso ? Ps.actual(t) : Ps.porNumero(t, o.paso) || t.pasos.map((x) => ({ x, n: parecido(o.paso, x.t) })).filter((y) => y.n >= 0.5).sort((a, b) => b.n - a.n)[0]?.x;
      return p ? listo(t, p) : { error: `No encontré ese paso. Los de "${t.titulo}" son: ${t.pasos.map((x) => x.t).join(', ')}.` };
    }
    case 'trabajo': { // uno nuevo: { titulo, entrega, dificultad, horas, desde, pasos }
      if (!o.titulo) return { error: '¿Qué trabajo es?' };
      if (!esFecha(o.entrega)) return { error: `¿Para cuándo es "${o.titulo}"?` };
      const horas = Number(o.horas) || null, pasos = Ps.limpiar(o.pasos, { horas });
      const t = { id: uid(), titulo: String(o.titulo).trim(), entrega: o.entrega, dificultad: [1, 2, 3].includes(o.dificultad) ? o.dificultad : 2, horas: pasos.length ? Ps.suma(pasos) : horas, desde: esFecha(o.desde) ? o.desde : null, hecha: false, nota: '', creado: Date.now(), ...(pasos.length ? { pasos } : {}) };
      poner('tareas', null, t);
      const x = primera(aplicado(D, cambios), t.id);
      return { ...fin(`"${t.titulo}" es para ${cuando(t.entrega)}${pasos.length ? `, en ${pasos.length} pasos y ${T.duracion(Ps.suma(pasos) * 60)} en total: ${pasos.map((p) => p.t).join(', ')}` : ''}. ${x ? `Empieza ${cuando(x.fecha)}, ${T.rango(x.a, x.b)}` : 'No encontré un hueco libre antes de la entrega'}`), nuevo: true };
    }
    case 'partir': {
      const c = una(D, o.que, { clases: ['tarea'] });
      if (c.error) return c;
      const pasos = Ps.limpiar(o.pasos?.length ? o.pasos : c.x.pasos, { horas: Number(o.horas) || null, antes: c.x.pasos || [] });
      if (!pasos.length) return { error: `¿En qué pasos parto "${c.titulo}"?` };
      poner('tareas', c.x, { ...c.x, pasos, horas: Ps.suma(pasos) });
      return fin(`"${c.titulo}" queda en ${pasos.length} pasos, ${T.duracion(Ps.suma(pasos) * 60)} en total. ${Ps.actual({ pasos }) ? `Toca ${Ps.actual({ pasos }).t}` : ''}`.trim());
    }
    case 'turno': {
      const dia = f || h;
      if (!ini || !hf) return { error: '¿De qué hora a qué hora es el turno?' };
      if (dia < h) return { error: 'Ese día ya pasó.' };
      const nuevo = { ini, fin: hf };
      if (largo(nuevo) > 14 * 60) return { error: `De ${T.rango(T.hm(ini), T.hm(hf))} son ${T.duracion(largo(nuevo))}. ¿Seguro que es así?` };
      const otros = (D.turnos || []).filter((t) => t.fecha === dia && (t.tipo || 'dominos') === 'dominos');
      const a = otros[0];
      for (const t of otros.slice(1)) poner('turnos', t, null);
      poner('turnos', a || null, a ? { ...a, ...nuevo, finReal: null } : { id: uid(), tipo: 'dominos', fecha: dia, ...nuevo });
      return fin(`${cuando(dia)} trabajas de ${T.rango(T.hm(ini), T.hm(hf))}`);
    }
    case 'sin_turno': {
      const dia = f || h, ts = (D.turnos || []).filter((t) => t.fecha === dia && (t.tipo || 'dominos') === 'dominos');
      if (!ts.length) return { error: `${cap(cuando(dia))} no tenías turno anotado, así que queda igual.` };
      ts.forEach((t) => poner('turnos', t, null));
      return fin(`quité el turno ${deDia(dia)}`);
    }
    case 'salida': {
      if (!hf) return { error: '¿A qué hora sales?' };
      const t = turnoDe(D, f);
      if (!t) return { error: `No tienes turno anotado ${cuando(f || h)}. Dime de qué hora a qué hora trabajas.` };
      const n = { ...t, finReal: hf };
      if (largo(n) > 14 * 60) return { error: `Tu turno empieza a las ${T.hora12(T.hm(t.ini))}: no me cuadra que salgas a las ${T.hora12(T.hm(hf))}. ¿A qué hora sales?` };
      poner('turnos', t, n);
      return fin(`sales a las ${T.hora12(T.hm(hf))}`);
    }
    case 'saltar': {
      const dia = f || h, tipo = tipoDe(o.que);
      if (dia < h) return { error: 'Ese día ya pasó.' };
      let tarea = null;
      if (!tipo) { const c = una(D, o.que, { clases: ['tarea'] }); if (c.error) return c; tarea = c.x; }
      poner('hechos', null, { id: uid(), fecha: dia, a: 0, b: 0, tipo: tipo || 'tarea', tareaId: tarea?.id || null, salto: true, titulo: tarea?.titulo || T.TIPOS[tipo].nombre });
      return fin(`${cuando(dia)} no haces ${tarea ? `"${tarea.titulo}"` : nombre({ tipo })}`);
    }
    case 'hecho': {
      const dia = f || h, tipo = tipoDe(o.que);
      if (dia > h) return { error: 'Eso todavía no ha pasado.' };
      let tarea = null;
      if (!tipo) { const c = una(D, o.que, { clases: ['tarea'] }); if (c.error) return c; tarea = c.x; }
      let a = ini ? T.hm(ini) : null, b = hf ? T.hm(hf) : null;
      if (a == null || b == null) { // sin horas: el rato que tenía planeado ese día
        const x = T.planear(D, T.lunesDe(dia), { desde: dia }).dias.find((y) => y.fecha === dia)?.bloques.find((y) => y.tipo === (tipo || 'tarea') && !y.hecho && !y.antes && (!tarea || y.tareaId === tarea.id) && (dia < h || y.ia < minAhora()));
        if (!x) return { error: `¿De qué hora a qué hora hiciste ${tarea ? `"${tarea.titulo}"` : nombre({ tipo })}?` };
        a = x.ra; b = x.rb;
        if (dia === h && b > minAhora()) b = minAhora();
      }
      if (b <= a) b += DIA;
      if (b - a > 14 * 60) return { error: 'Esas horas no me cuadran. ¿De qué hora a qué hora fue?' };
      poner('hechos', null, { id: uid(), fecha: dia, a, b, tipo: tipo || 'tarea', tareaId: tarea?.id || null, ...(Ps.actual(tarea) ? { paso: Ps.actual(tarea).id } : {}), titulo: tarea?.titulo || T.TIPOS[tipo].nombre });
      return fin(`anoté ${tarea ? `"${tarea.titulo}"` : nombre({ tipo })} ${cuando(dia)} de ${T.rango(a, b)}`);
    }
    case 'entregada': {
      const ps = pasoDicho(D, o.que); // "ya terminé de redactar" es un paso, no todo el trabajo
      if (ps) return ps.error ? ps : listo(ps.t, ps.p);
      const c = una(D, o.que, { clases: ['tarea'] });
      if (c.error) return c;
      poner('tareas', c.x, { ...c.x, hecha: true });
      return fin(`"${c.titulo}" queda entregada`);
    }
    case 'mover': {
      const c = una(D, o.que, {});
      if (c.error) return c;
      if (!f && !ini) return { error: `¿Para cuándo paso "${c.titulo}"?` };
      if (f && f < h) return { error: 'Ese día ya pasó.' };
      if (c.clase === 'tarea') {
        if (!f) return { error: `¿Para qué día queda la entrega de "${c.titulo}"?` };
        poner('tareas', c.x, { ...c.x, entrega: f });
        return fin(`"${c.titulo}" ahora se entrega ${cuando(f)}`);
      }
      const dia = f || (c.x.semanal ? null : c.x.fecha);
      if (c.clase === 'recordatorio') {
        const n = { ...c.x, fecha: dia, hora: ini || c.x.hora };
        if (n.fecha === h && T.hm(n.hora) <= minAhora()) return { error: 'Esa hora ya pasó. ¿A qué hora te lo recuerdo?' };
        poner('recordatorios', c.x, n);
        return fin(`te recuerdo "${c.titulo}" ${cuando(n.fecha)} a las ${T.hora12(T.hm(n.hora))}`);
      }
      if (c.x.semanal) return { error: `"${c.titulo}" es de todas las semanas. Cámbiala tocándola en Semana, o dime que cancele solo la de un día.` };
      const a = ini || c.x.ini, dura = ((T.hm(c.x.fin) - T.hm(c.x.ini)) + DIA) % DIA || 60;
      poner('eventos', c.x, { ...c.x, fecha: dia, ini: a, fin: hf || T.aHM(T.hm(a) + dura) });
      return fin(`"${c.titulo}" queda ${cuando(dia)} a las ${T.hora12(T.hm(a))}`);
    }
    case 'cancelar': {
      const c = una(D, o.que, { fecha: f });
      if (c.error) return c;
      if (c.clase === 'evento' && c.x.semanal && !o.todas) {
        if (!f) return { error: `"${c.titulo}" es de todas las semanas. ¿Cancelo solo una (dime el día) o la quito para siempre?` };
        if (new Date(f + 'T12:00').getDay() !== new Date(c.x.fecha + 'T12:00').getDay()) return { error: `"${c.titulo}" no es ${cuando(f)}: es los ${DIAS[new Date(c.x.fecha + 'T12:00').getDay()]}.` };
        poner('eventos', c.x, { ...c.x, saltos: [...(c.x.saltos || []), f] });
        return fin(`cancelé "${c.titulo}" solo ${cuando(f)}`);
      }
      poner(c.lista, c.x, null);
      if (c.clase === 'tarea') for (const x of (D.hechos || []).filter((y) => y.tareaId === c.x.id)) poner('hechos', x, null);
      return fin(`cancelé "${c.titulo}"`);
    }
    default: return { error: 'No entendí qué cambiar de la agenda.' };
  }
}

/** Una copia de los datos con los cambios puestos (los originales no se tocan). */
export function aplicado(D, cambios) {
  const D2 = { ...D };
  for (const c of cambios) { D2[c.lista] = (D2[c.lista] || []).filter((x) => x.id !== c.id); if (c.despues) D2[c.lista] = [...D2[c.lista], c.despues]; }
  return D2;
}

// ---------- sugerencias: propone, nunca cambia nada sola ----------
/** Una sola, la más útil: { clave, texto, si, hecho, cambios?, metasSemana? } o null. ocultas: claves a las que dijo que no. */
export function sugerencia(D, ocultas = []) {
  const h = hoy(), no = new Set(ocultas), l = T.lunesDe(h);
  // 1. una entrega que ya pasó y sigue pendiente: ensucia todo el plan
  const vieja = (D.tareas || []).filter((t) => !t.hecha && t.entrega && t.entrega < h && !no.has(`entrega-${t.id}`)).sort((a, b) => a.entrega.localeCompare(b.entrega))[0];
  if (vieja) return { clave: `entrega-${vieja.id}`, texto: `"${vieja.titulo}" era para ${cuando(vieja.entrega)} y sigue pendiente. ¿Ya la entregaste?`, si: 'Sí, ya', hecho: `Listo: "${vieja.titulo}" queda entregada`, cambios: [{ lista: 'tareas', id: vieja.id, antes: { ...vieja }, despues: { ...vieja, hecha: true } }] };
  if (!(D.turnos || []).some((t) => T.lunesDe(t.fecha) === l)) return null; // sin horario el plan no es de verdad

  const P = T.planear(D, l, { desde: h });
  // 2. una tarea no cabe, pero sí cabría si empieza hoy
  for (const x of P.abasto.tareasFaltan) {
    const t = x.tarea, clave = `empezar-${t.id}`;
    if (x.falta < 30 || !(t.desde > h) || no.has(clave)) continue;
    const c = [{ lista: 'tareas', id: t.id, antes: { ...t }, despues: { ...t, desde: null } }];
    const y = T.planear(aplicado(D, c), l, { desde: h }).tareas.find((z) => z.tarea.id === t.id);
    if (y && y.falta <= x.falta - 30) return { clave, texto: `A "${t.titulo}" le faltan ${T.duracion(x.falta)} que no caben antes de la entrega. ¿La empiezas hoy?`, si: 'Sí, desde hoy', hecho: 'Listo, empieza hoy', cambios: c };
  }
  for (const x of P.abasto.tareasFaltan) {
    const clave = `nocabe-${x.tarea.id}`;
    if (x.falta >= 30 && !no.has(clave)) return { clave, texto: `Aun usando todos tus ratos libres, a "${x.tarea.titulo}" le faltan ${T.duracion(x.falta)} antes de la entrega. Mira si puedes pedir más plazo o cambiar un turno.`, si: null };
  }
  // 3. una meta no cabe: quitarle a otra menos importante o bajarla, solo por esta semana
  if (P.iDesde > 5) return null; // sábado en la noche y domingo ya no hay semana que arreglar
  const con = (cambio) => ({ ...D, ajustes: { ...D.ajustes, metasSemana: { [l]: { ...(D.ajustes?.metasSemana?.[l] || {}), ...cambio } } } });
  const T2 = (k, v) => (k === 'ejercicio' ? `${v} ${v === 1 ? 'vez' : 'veces'}` : T.duracion(v * 60));
  for (const k of ['picap', 'estudio', 'ejercicio', 'proyecto']) {
    const r = P.resumen[k], clave = `meta-${k}-${l}`, unidad = k === 'ejercicio' ? 1 : 60;
    if (!(r.falta >= unidad) || no.has(clave)) continue;
    for (const v of ['juego', 'proyecto', 'estudio']) {
      if (v === k || !(P.resumen[v].plan >= 60)) continue;
      const quita = Math.min(2, Math.floor(P.resumen[v].plan / 60)), meta = Math.max(0, P.A.metas[v] - quita);
      const y = T.planear(con({ [v]: meta }), l, { desde: h }).resumen[k];
      if (y.falta <= r.falta - unidad) return { clave, texto: `Esta semana no te cabe todo: a ${nombre({ tipo: k })} le faltan ${T2(k, r.falta / unidad)}. ¿Le quito ${T2(v, quita)} a ${nombre({ tipo: v })}, solo esta semana?`, si: 'Sí, hazlo', hecho: `Listo, solo por esta semana`, metasSemana: { [l]: { [v]: meta } } };
    }
    const cabe = Math.round((r.hecho + r.plan) / unidad * 2) / 2;
    return { clave, texto: `Esta semana no te caben ${T2(k, r.meta / unidad)} de ${nombre({ tipo: k })}. ¿Dejo la meta en ${T2(k, cabe)}, solo esta semana?`, si: 'Sí, déjala así', hecho: 'Listo, solo por esta semana', metasSemana: { [l]: { [k]: cabe } } };
  }
  return null;
}
