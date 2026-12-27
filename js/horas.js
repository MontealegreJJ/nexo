// Horas de Domino's: cuenta las nocturnas, dominicales y festivas de los turnos y las compara con el desprendible.
// Puro (sin pantalla ni internet). Vale la hora programada, salvo que Juan diga a qué hora entró o salió de verdad.
import { aFecha, iso, hoy, sumarDias, diasEntre, moverPeriodo, sinTildes } from './util.js';

const DIA = 1440, NOCHE = 19 * 60, MADRUGADA = 6 * 60; // nocturna: 7 p. m. a 6 a. m. (Ley 2466 de 2025, desde el 25 dic 2025)
const min = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const lunesDe = (f) => sumarDias(f, -((aFecha(f).getDay() + 6) % 7));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
export const TIPOS_HORA = { noct: 'nocturnas', dom: 'nocturnas de domingo o festivo', domDia: 'de día en domingo o festivo' };

// ---------- festivos de Colombia ----------
const porAno = {};
function festivosDe(y) {
  if (porAno[y]) return porAno[y];
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const x = h + l - 7 * m + 114, pascua = `${y}-${String(Math.floor(x / 31)).padStart(2, '0')}-${String((x % 31) + 1).padStart(2, '0')}`;
  const alLunes = (f) => sumarDias(f, (8 - aFecha(f).getDay()) % 7);
  return (porAno[y] = new Set([
    ...['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'].map((f) => `${y}-${f}`),
    ...['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11'].map((f) => alLunes(`${y}-${f}`)),
    ...[-3, -2, 43, 64, 71].map((n) => sumarDias(pascua, n)),
  ]));
}
export const festivo = (f) => festivosDe(Number(f.slice(0, 4))).has(f);
const esDomFest = (f) => aFecha(f).getDay() === 0 || festivo(f);

// ---------- partir los turnos ----------
/** Horas de un turno: noct (noche normal), dom (noche de domingo o festivo), domDia, dia (sin recargo) */
export function partes(t) {
  const a = min(t.iniReal || t.ini); let b = min(t.finReal || t.fin); if (b <= a) b += DIA;
  const r = { noct: 0, dom: 0, domDia: 0, dia: 0 }, cortes = [a, b, MADRUGADA, NOCHE, DIA, DIA + MADRUGADA, DIA + NOCHE].filter((x) => x >= a && x <= b).sort((x, y) => x - y);
  for (let i = 1; i < cortes.length; i++) {
    const x = cortes[i - 1], hora = x % DIA, noche = hora >= NOCHE || hora < MADRUGADA, df = esDomFest(x >= DIA ? sumarDias(t.fecha, 1) : t.fecha);
    r[df ? (noche ? 'dom' : 'domDia') : noche ? 'noct' : 'dia'] += (cortes[i] - x) / 60;
  }
  return r;
}
const esHora = (s) => /^\d{1,2}:\d{2}$/.test(s || '');
/** Los turnos de Domino's entre dos fechas, sin repetidos */
export function turnosEntre(D, desde, hasta) {
  const m = new Map();
  for (const t of D.turnos || []) {
    if ((t.tipo || 'dominos') !== 'dominos' || t.fecha < desde || t.fecha > hasta || !esHora(t.ini) || !esHora(t.fin)) continue;
    const k = `${t.fecha} ${t.ini}`, ya = m.get(k);
    if (!ya || (t._m || 0) > (ya._m || 0)) m.set(k, t);
  }
  return [...m.values()].sort((a, b) => `${a.fecha} ${a.ini}`.localeCompare(`${b.fecha} ${b.ini}`));
}
export function sumar(D, desde, hasta) {
  const r = { noct: 0, dom: 0, domDia: 0, dia: 0, turnos: 0 };
  for (const t of turnosEntre(D, desde, hasta)) { const p = partes(t); for (const k in p) r[k] += p[k]; r.turnos++; }
  return r;
}
/** Semanas (lunes) de esas fechas en las que no hay ningún turno puesto */
function semanasVacias(D, desde, hasta) {
  const out = [];
  for (let l = lunesDe(desde); l <= hasta; l = sumarDias(l, 7)) if (!turnosEntre(D, l, sumarDias(l, 6)).length) out.push(l);
  return out;
}

// ---------- lo que paga cada desprendible ----------
/** Los recargos llegan una quincena después: el pago del 30 trae lo del 1 al 15; el del 15, lo del 16 al fin del mes pasado. */
export function quincenaDe(fechaPago) {
  const dia = Number(fechaPago.slice(8)), per = fechaPago.slice(0, 7), ant = moverPeriodo(per, -1);
  if (dia > 20) return { desde: `${per}-01`, hasta: `${per}-15` };
  if (dia <= 5) return { desde: `${ant}-01`, hasta: `${ant}-15` };
  return { desde: `${ant}-16`, hasta: sumarDias(`${per}-01`, -1) };
}
/** La quincena de una fecha y cuándo se paga */
export function quincenaDeFecha(f) {
  const per = f.slice(0, 7), sig = moverPeriodo(per, 1), fin = sumarDias(`${sig}-01`, -1);
  return Number(f.slice(8)) <= 15 ? { desde: `${per}-01`, hasta: `${per}-15`, pago: Number(fin.slice(8)) < 30 ? fin : `${per}-30` } : { desde: `${per}-16`, hasta: fin, pago: `${sig}-15` };
}
const recargoDom = (f) => (f >= '2027-07-01' ? 1 : f >= '2026-07-01' ? 0.9 : f >= '2025-07-01' ? 0.8 : 0.75);
const horasMes = (f) => (f >= '2026-07-15' ? 210 : 220); // 42 y 44 horas a la semana
const MINIMO = { 2025: 1423500, 2026: 1750905 };
function sueldoDe(d) {
  const c = (d?.conceptos || []).find((x) => x.tipo === 'dev' && /sueldo basico|salario basico/.test(sinTildes(x.nombre)));
  return c?.cant > 0 && c.valor > 0 ? (c.valor / c.cant) * 30 : 0;
}
/** Lo que vale la hora ese día, o 0 si no se sabe. Medio tiempo: el sueldo es la mitad, pero también las horas. */
function valorHora(D, d, fecha) {
  const ds = [...(D.desprendibles || [])].filter(sueldoDe).sort((a, b) => a.fechaPago.localeCompare(b.fechaPago));
  const jornadaDe = (x) => { const m = MINIMO[x.fechaPago.slice(0, 4)]; return m ? Math.min(1, sueldoDe(x) / m) : 0; };
  const jornada = [d, ...ds.reverse()].filter(sueldoDe).map(jornadaDe).find(Boolean);
  if (!jornada) return 0;
  // el sueldo del mes en que se trabajó (en enero sube)
  const del = ds.find((x) => x.fechaPago.slice(0, 7) === fecha.slice(0, 7)) || (sueldoDe(d) ? d : ds[0]);
  return del ? sueldoDe(del) / jornada / horasMes(fecha) : 0;
}
/** Los renglones de recargos y extras del desprendible */
function lineasDe(d, fecha) {
  const p = recargoDom(fecha), out = [];
  for (const c of d.conceptos || []) {
    const n = sinTildes(c.nombre);
    if (c.tipo !== 'dev' || !/recar|rec\.|hora|hrs/.test(n)) continue;
    const df = /domin|fest/.test(n), noche = /noct/.test(n), extra = /\bext/.test(n);
    if (!df && !noche && !extra) continue;
    out.push({ nombre: c.nombre, cant: Number(c.cant) || 0, valor: c.valor, tipo: df ? (noche ? 'dom' : 'domDia') : noche ? 'noct' : null, factor: extra ? 1 + (df ? p : 0) + (noche ? 0.75 : 0.25) : (df ? p : 0) + (noche ? 0.35 : 0) });
  }
  return out;
}
export const FACTOR = (tipo, fecha) => ({ noct: 0.35, dom: recargoDom(fecha) + 0.35, domDia: recargoDom(fecha) }[tipo]);
/** Lo que deberían pagar por esas horas (solo el recargo, que va aparte del sueldo básico) */
export function valorDe(D, horas, fecha) {
  const v = valorHora(D, null, fecha);
  return v ? Object.keys(TIPOS_HORA).reduce((s, k) => s + horas[k] * FACTOR(k, fecha) * v, 0) : 0;
}

/**
 * Compara un desprendible con los turnos de la quincena que paga.
 * estado: bien | faltan (pagaron menos horas) | sobran | precio (pagaron la hora más barata) | sin_horario | sin_detalle
 */
export function revisar(D, d) {
  const q = quincenaDe(d.fechaPago), r = { ...q, estado: 'sin_detalle', deben: sumar(D, q.desde, q.hasta), pagaron: { noct: 0, dom: 0, domDia: 0 }, dif: [], precios: [], plata: 0, semanas: semanasVacias(D, q.desde, q.hasta) };
  const ls = lineasDe(d, q.desde);
  if (!sueldoDe(d) || ls.some((l) => !l.cant) || (D.ajustes?.nomina?.frecuencia || 'quincenal') !== 'quincenal') return r;
  const v = valorHora(D, d, q.desde);
  for (const l of ls) {
    if (l.tipo) r.pagaron[l.tipo] += l.cant;
    const debia = l.cant * l.factor * v;
    if (v && debia - l.valor > Math.max(20, debia * 0.02)) { r.precios.push({ nombre: l.nombre, pago: l.valor, debia }); r.plata += debia - l.valor; }
  }
  if (r.precios.length) r.estado = 'precio';
  if (r.semanas.length) { if (r.estado !== 'precio') r.estado = 'sin_horario'; return r; }
  let neto = 0;
  for (const k in TIPOS_HORA) {
    const h = Math.round((r.deben[k] - r.pagaron[k]) * 100) / 100;
    if (Math.abs(h) <= 0.26) continue; // redondean a medias horas
    const plata = h * FACTOR(k, q.desde) * v; neto += plata;
    r.dif.push({ tipo: k, horas: h, plata });
  }
  const menos = r.dif.some((x) => x.horas > 0);
  if (menos && (neto > 500 || !v)) { r.estado = 'faltan'; r.plata += neto; } else if (r.estado !== 'precio') r.estado = r.dif.length ? 'sobran' : 'bien';
  return r;
}
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreQuincena = (q) => `del ${Number(q.desde.slice(8))} al ${Number(q.hasta.slice(8))} de ${MES[Number(q.desde.slice(5, 7)) - 1]}`;
/** Lo que se le dice a Juan de esa revisión, o null si no hay nada seguro que decir */
export function novedadHoras(D, d) {
  const r = revisar(D, d), q = nombreQuincena(r);
  if (r.estado === 'faltan') {
    const det = r.dif.map((x) => `${TIPOS_HORA[x.tipo]}: trabajaste ${num(r.deben[x.tipo])} h y pagaron ${num(r.pagaron[x.tipo])} h`).join('; ');
    return { nivel: 'amarillo', texto: `Horas ${q}, según tu horario. ${det[0].toUpperCase() + det.slice(1)}.${r.plata > 0 ? ` Serían unos ${pesos(r.plata)} menos.` : ''}` };
  }
  if (r.estado === 'precio') return { nivel: 'amarillo', texto: `${r.precios.map((x) => `"${x.nombre}" salió a menos de lo que manda la ley: pagaron ${pesos(x.pago)} y debían ser ${pesos(x.debia)}`).join('. ')}.` };
  if (r.estado === 'sobran') return { nivel: 'info', texto: `Horas ${q}: pagaron más de las que tengo anotadas. Quizá saliste más tarde algún día y no me lo dijiste.` };
  if (r.estado === 'bien') return { nivel: 'info', texto: `Las horas nocturnas, dominicales y festivas ${q} están bien pagadas.` };
  return null;
}

// ---------- la hora de salida ----------
const contestado = (t) => !!(t.salidaOk || t.finReal);
function finDe(t) { const a = min(t.ini), b = min(t.fin); return b <= a ? b + DIA : b; }
const hora12 = (s) => { const [h, m] = s.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}`; };
/** Media hora después de cada turno: "¿Saliste a las 11?" */
export function avisosHoras(D, dias = 10) {
  if (!(D.ajustes?.nomina?.activo || (D.desprendibles || []).length)) return [];
  const h = hoy();
  return turnosEntre(D, sumarDias(h, -1), sumarDias(h, dias)).filter((t) => !contestado(t)).map((t) => {
    const m = finDe(t) + 30;
    return { id: `salida-${t.id}`, fecha: sumarDias(t.fecha, Math.floor(m / DIA)), turno: 'hora', hora: `${String(Math.floor((m % DIA) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
      titulo: `¿Saliste a las ${hora12(t.fin)}?`, texto: 'Si fue a esa hora, no hagas nada. Si no, tócame y pon a qué hora saliste.', url: `#salida/${t.id}` };
  }).filter((a) => a.fecha >= h);
}
/** El último turno terminado (hasta ayer) del que no ha dicho a qué hora salió */
export function porContestar(D, ahora = new Date()) {
  const h = iso(ahora), m = ahora.getHours() * 60 + ahora.getMinutes();
  const t = turnosEntre(D, sumarDias(h, -1), h).filter((x) => finDe(x) <= diasEntre(x.fecha, h) * DIA + m).pop();
  return t && !contestado(t) ? t : null;
}
