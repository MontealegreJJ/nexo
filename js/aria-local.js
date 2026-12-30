// Aria en modo básico: entiende órdenes cortas aquí mismo, sin IA en la nube (gratis y sin internet de IA).
// Usa las mismas herramientas que el modo con Claude, así lo que anota es idéntico.
import { pedirClima, saludoManana, tocaSaludo } from './saludo.js';
import * as Ap from './aparatos.js';
import { decirCobros, pideCobros } from './cobros.js';
import * as S from './store.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import { interpretar, numerosEnPalabras, leerMonto } from './parser.js';
import { plata, hoy, sumarDias, fechaBonita, sinTildes, directa, ordenCasa, pideInternet, pidePrender } from './util.js';
import * as Sa from './salud.js';
import * as Rs from './resumen.js';
import * as Dm from './domicilios.js';
import * as U from './ubicacion.js';
import { ordenPC, aparato, appCelular } from './pc.js';
import { enWidgetPC } from './voz.js';
import { pideCamara } from './camara.js';
import * as Cam from './camara-vista.js';
import { categoria } from './store.js';
import * as Mo from './moto.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const DIAS_TXT = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const minAhora = () => new Date().getHours() * 60 + new Date().getMinutes();
const punto = (s) => (/[.!?]$/.test(s) ? s : s + '.');
const RE_RECORDAR = /\b(recuerdame|recordarme|recuerdeme|acuerdame|acuerdate|acordarme|avisame|aviseme|ponme un recordatorio|pon un recordatorio|no me dejes olvidar|que no se me olvide|agendame|agendalo|anotame en la agenda|anotalo en la agenda|apuntame en la agenda|ponme en la agenda|pon en la agenda|ponlo en la agenda)\b/;
// "está fallando…", "no funciona…", "reporta que…", "hay un error en…" (sin tildes y en minúsculas)
const RE_FALLA = /\b(reportale|reporta(?= (?:que|esto|eso|una falla|un error|un problema|el|la|lo)\b)|esta(?:s)? fallando|funciona(?:s)? mal|esta(?:s)? mal hech[oa]|no (?:me )?(?:funciona|funcionan|sirve|sirven|carga|cargan|abre|guarda|guardo|deja|muestra|aparece|aparecen|suena|actualiza)|se (?:dano|trabo|traba|bloquea|bloqueo|cierra|cerro|pega|pego|congela|congelo)|(?:hay|tiene|sale|salio|me sale|me salio) (?:un|una) (?:error|bug|problema|falla)|esta bugueado|se bugueo)\b/;
const RE_VER_REPORTES = /\b(mis reportes|los reportes|como van? (?:mis |los )?reportes|ya (?:lo )?arreglaste|ya arreglaron|ya quedo arreglado|claude (?:ya )?(?:lo )?arreglo)\b/;
// "¿puedo gastar 80 mil en…?", "¿me alcanza para…?" ("¿puedo pagar la Nu?" no: eso es de cómo va la plata)
const RE_PUEDO = /\b(?:(?:puedo|podria|deberia) (?:gastar(?:me)?|comprar(?:me|lo|la)?|permitirme|darme)|(?:me )?alcanza (?:para|si)|me da para)\b/;
// un recordatorio al que le falta la hora: el siguiente mensaje puede ser solo la hora ("11")
// cambios de la agenda, sin tildes: "hoy salgo a la 1", "mañana no trabajo", "cancela la cita del jueves"
const DIA_RE = '(?:hoy|manana|pasado manana|(?:el |este )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))';
const FLEX = 'picap|ejercicio|gym|gimnasio|entreno|entrenar|estudio|estudiar|proyecto|jugar|juegos?|series?';
let recPendiente = null;
// una pregunta de bolsillo sin responder ("¿De Nequi o de la Cuenta BBVA?"): se completa con la respuesta
let bolPendiente = null;

// Bolsillo mencionado: Nequi, efectivo o la Cuenta BBVA ("bbva" solo, sin "cuenta", es la tarjeta)
function bolsilloEn(n) {
  if (/\bnequi\b/.test(n)) return 'nequi';
  if (/\b(efectivo|cash)\b/.test(n)) return 'efectivo';
  if (/\b(?:cuenta|debito|ahorros?)\s+(?:de\s+|del\s+)?(?:la\s+|el\s+)?bbva\b|\bbbva\s+(?:cuenta|debito|ahorros?)\b/.test(n)) return 'bbva';
  return null;
}
// "efectivo 28 mil, nequi 152.800 y en la cuenta bbva 73.400" → { efectivo, nequi, bbva }
function montosPorBolsillo(orig) {
  const n = ' ' + sinTildes(orig) + ' ';
  const CLAVE = '(efectivo|nequi|(?:la\\s+)?cuenta\\s+(?:de\\s+)?(?:la\\s+)?bbva|bbva)';
  const NUM = '(\\$?\\s?\\d[\\d.,]*\\s*(?:mil|k|lucas?|millon(?:es)?|palos?)?)';
  const out = {};
  const id = (w) => (w.includes('nequi') ? 'nequi' : w.includes('efectivo') ? 'efectivo' : 'bbva');
  for (const m of n.matchAll(new RegExp(`${CLAVE}\\s*(?:tengo|hay|me quedan?|tiene|:|=|,)?\\s*${NUM}`, 'g'))) { const v = leerMonto(m[2])?.valor || 0; if (v > 0 && !(id(m[1]) in out)) out[id(m[1])] = v; }
  for (const m of n.matchAll(new RegExp(`${NUM}\\s*(?:pesos\\s+)?(?:en|de)\\s+(?:el\\s+|la\\s+)?${CLAVE}`, 'g'))) { const v = leerMonto(m[1])?.valor || 0; if (v > 0 && !(id(m[2]) in out)) out[id(m[2])] = v; }
  for (const k of Object.keys(out)) if (out[k] < 1000) out[k] *= 1000; // "28" = 28 mil
  return out;
}

// Quita del texto original los pedazos que coinciden en el texto normalizado (mismo largo, sin tildes)
function cortar(orig, norm, regexes) {
  const rangos = [];
  for (const re of regexes) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags + 'd' : re.flags + 'gd');
    for (const m of norm.matchAll(g)) rangos.push([m.indices[0][0], m.indices[0][1]]);
  }
  let out = '';
  for (let k = 0; k < orig.length; k++) if (!rangos.some(([a, b]) => k >= a && k < b)) out += orig[k];
  return out.replace(/\s+/g, ' ').trim();
}

// ---- cuándo: "a las 5", "mañana a las 8 de la mañana", "en 20 minutos", "el lunes a las 3:30 pm" ----
// Devuelve { fecha, hora, dia, quitar } o null. dia = el día que dijo; fecha = el del aviso ("hoy a las 12 de la noche" ya es mañana a las 00:00).
// hora null = dijo el día pero no la hora, o esa hora ya pasó: hay que preguntarla. base = el día que ya se sabía; ahora = minutos del día.
const RE_NOCHE = /\b(de la|en la|por la|esta) noche\b/, RE_TARDE = /\b(de la|en la|por la|esta) tarde\b/, RE_MADRUGADA = /\b(de la|en la|por la|esta) madrugada\b/;
const RE_MEDIANOCHE = /\b(?:a (?:la )?)?media ?noche\b/, RE_MEDIODIA = /\b(?:al? )?medio ?dia\b/;
export function leerCuando(n, base = null, ahora = minAhora()) {
  let fecha = hoy(), hora = null, fechaDicha = false;
  const quitar = [], noche = RE_NOCHE.test(n), tarde = RE_TARDE.test(n), madrugada = RE_MADRUGADA.test(n), manana = /\b(de|en) la manana\b/.test(n);
  if (manana) quitar.push(/\b(de|en) la manana\b/);
  for (const [va, re] of [[noche, RE_NOCHE], [tarde, RE_TARDE], [madrugada, RE_MADRUGADA]]) if (va) quitar.push(re);
  const sinMan = n.replace(/\b(de|en) la manana\b/g, ' ');
  if (/\bpasado manana\b/.test(sinMan)) { fecha = sumarDias(hoy(), 2); fechaDicha = true; quitar.push(/\bpasado manana\b/); }
  else if (/\bmanana\b/.test(sinMan)) { fecha = sumarDias(hoy(), 1); fechaDicha = true; quitar.push(/\bmanana\b(?! *$)|(?<!la )\bmanana\b/); }
  else if (/\bhoy\b/.test(n)) { fechaDicha = true; quitar.push(/\bhoy\b/); }
  const md = n.match(new RegExp(`\\b(?:el |este |el proximo )?(${DIAS.join('|')})\\b`));
  if (md && !fechaDicha) {
    const obj = DIAS.indexOf(md[1]), d = new Date().getDay();
    fecha = sumarDias(hoy(), ((obj - d + 7) % 7) || 7); fechaDicha = true; quitar.push(new RegExp(md[0].replace(/\s+/g, '\\s+')));
  }
  const rel = n.match(/\ben (\d+|un|una|media) (minutos?|mins?|horas?)\b/);
  if (rel) {
    const k = rel[1] === 'media' ? 0.5 : /^un/.test(rel[1]) ? 1 : Number(rel[1]);
    const t = new Date(Date.now() + k * (/^h/.test(rel[2]) ? 60 : 1) * 60000);
    fecha = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return { fecha, dia: fecha, hora: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, quitar: [...quitar, /\ben (\d+|un|una|media) (minutos?|mins?|horas?)\b/] };
  }
  if (!fechaDicha && base) { fecha = base; fechaDicha = true; }
  if (/\besta (noche|tarde)\b/.test(n)) fechaDicha = true;
  const dia = fecha, preguntar = () => ({ fecha: dia, dia, hora: null, quitar });
  const ab = n.match(/\b(?:a las|a la|tipo|como a las|sobre las)\s+(\d{1,2})(?:(?::|\s?y\s?|\s)(\d{2}|media|cuarto))?\s*(am|pm|a ?m|p ?m)?\b/);
  const mn = !ab && RE_MEDIANOCHE.test(n), mdia = !ab && !mn && RE_MEDIODIA.test(n);
  if (ab || mn || mdia) {
    let h = ab ? Number(ab[1]) : 12, otroDia = false;
    const m = !ab ? 0 : ab[2] === 'media' ? 30 : ab[2] === 'cuarto' ? 15 : Number(ab[2] || 0);
    const suf = (ab?.[3] || '').replace(/\s/g, ''), am = suf === 'am' || manana || madrugada, pm = suf === 'pm' || tarde || mdia || /\bdel dia\b/.test(n);
    if (h === 12) {
      // la medianoche que viene: si dijo "de la noche", o "a las 12" cuando ya pasó el mediodía
      if (mn || noche || (!am && !pm && dia === hoy() && 720 + m <= ahora)) { h = 0; otroDia = true; } else if (am) h = 0;
    } else if (noche && h <= 4) otroDia = true; // "la 1 de la noche"
    else if (pm || noche) { if (h < 12) h += 12; }
    else if (am) { /* tal cual */ }
    else if (h >= 1 && h <= 5 && base && base === hoy() && ahora >= 20 * 60) otroDia = true; // le preguntó a qué hora esta noche y dijo "2"
    else if (h >= 1 && h <= 6) h += 12; // "a las 5" casi siempre es de la tarde
    else if (h < 12 && dia === hoy() && h * 60 + m <= ahora && (h + 12) * 60 + m > ahora) h += 12;
    if (h > 23 || m > 59) return null;
    const min = h * 60 + m;
    quitar.push(ab ? /\b(?:a las|a la|tipo|como a las|sobre las)\s+\d{1,2}(?:(?::|\s?y\s?|\s)(\d{2}|media|cuarto))?\s*(am|pm|a ?m|p ?m)?\b/ : mn ? RE_MEDIANOCHE : RE_MEDIODIA);
    if (otroDia && dia === hoy() && ahora < 300 && min > ahora) otroDia = false; // ya es de madrugada: es la de ahorita
    if (otroDia) fecha = sumarDias(dia, 1);
    else if (dia === hoy() && min <= ahora) { if (fechaDicha && h >= 6) return preguntar(); fecha = sumarDias(hoy(), 1); }
    hora = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (!hora) {
    // solo la franja, sin hora exacta: noche 8 p. m., tarde 3 p. m., mañana (la franja) 8 a. m.
    const franja = noche ? 20 * 60 : tarde ? 15 * 60 : manana ? 8 * 60 : null;
    if (franja == null) return fechaDicha || madrugada ? preguntar() : null;
    if (dia === hoy() && franja <= ahora) { if (fechaDicha) return preguntar(); fecha = sumarDias(hoy(), 1); }
    hora = `${String(franja / 60).padStart(2, '0')}:00`;
  }
  return { fecha, dia, hora, quitar };
}

// ---- respuestas que leen datos ----
function diaTexto(fecha) {
  const D = S.get();
  const P = T.planear(D, T.lunesDe(fecha), { desde: hoy() });
  const d = P.dias.find((x) => x.fecha === fecha);
  const esHoy = fecha === hoy(), t = minAhora();
  const nom = (x) => (['tarea', 'evento', 'turno'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo);
  const bloques = (d?.bloques || []).filter((x) => !x.antes && !['libre', 'comida', 'traslado', 'sueno'].includes(x.tipo) && !/levantarte/i.test(x.titulo || '') && !(esHoy && x.ib <= t));
  const turno = bloques.find((x) => x.tipo === 'turno');
  const otros = bloques.filter((x) => x !== turno && !x.hecho).map((x) => `${nom(x).toLowerCase()} a las ${T.hora12(x.ia)}`);
  const conHorario = (D.turnos || []).some((x) => T.lunesDe(x.fecha) === T.lunesDe(fecha));
  const cuando = esHoy ? 'hoy' : fecha === sumarDias(hoy(), 1) ? 'mañana' : `el ${DIAS_TXT[new Date(fecha + 'T12:00').getDay()]}`;
  const partes = [];
  partes.push(turno ? `${cap(cuando)} tienes Domino's de ${T.rango(turno.ia, turno.ib)}` : conHorario ? `${cap(cuando)} no trabajas en Domino's` : `Aún no tengo tu horario de Domino's para ${cuando}`);
  if (otros.length) partes.push(`${turno ? 'Antes y después' : 'En el plan'}: ${otros.slice(0, 5).join(', ')}`);
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === fecha && !(esHoy && T.hm(r.hora) < t));
  if (recs.length) partes.push(`Te recuerdo: ${recs.map((r) => `${r.texto} a las ${T.hora12(T.hm(r.hora))}`).join('; ')}`);
  if (d?.noche) partes.push(`Para dormir ${T.duracion(d.noche.min)}, acuéstate a las ${T.hora12(d.noche.a)}`);
  const tarea = (D.tareas || []).filter((x) => !x.hecha && x.entrega >= fecha).sort((a, b) => a.entrega.localeCompare(b.entrega))[0];
  if (tarea) partes.push(`Y no se te olvide: ${tarea.titulo}, para el ${fechaBonita(tarea.entrega, { dia: true })}`);
  return partes.map(punto).join(' ');
}

function plataTexto() {
  const D = S.get(), per = hoy().slice(0, 7);
  const R = F.resumenMes(D, per), B = F.cajaPorBolsillo(D, per);
  const partes = [];
  if (B) partes.push(`Tienes ${plata(B.total)} disponibles hoy: ${plata(B.efectivo)} en efectivo, ${plata(B.nequi)} en Nequi y ${plata(B.bbva)} en la Cuenta BBVA`);
  partes.push(`Cuando entre lo que falta y pagues lo pendiente, terminas el mes con unos ${plata(R.queda)}`);
  const prox = D.tarjetas.map((t) => ({ t, p: F.estadoTarjeta(D, t).proximo })).filter((x) => x.p?.pendiente > 0).sort((a, b) => a.p.pago.localeCompare(b.p.pago))[0];
  if (prox) partes.push(`El próximo pago es ${prox.t.nombre}: ${plata(prox.p.pendiente)} el ${fechaBonita(prox.p.pago, { dia: true })}`);
  const deben = D.deudas.filter((d) => d.tipo === 'meDeben' && F.saldoDeuda(d) > 0);
  if (deben.length) partes.push(`Te deben ${plata(deben.reduce((a, d) => a + F.saldoDeuda(d), 0))} entre ${deben.length} personas`);
  const cons = F.consejos(D).slice(0, 2);
  return partes.map(punto).join(' ') + (cons.length ? ` Te recomiendo: ${cons.map((c) => c.texto).join(' ')}` : '');
}

async function climaTexto(n) {
  const L = U.lugarActual(), lat = L.lat, lon = L.lon; // GPS de las últimas 3 h, o Kennedy
  const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FBogota&forecast_days=3`).then((r) => r.json()).catch(() => null);
  if (!w?.hourly) return 'No pude consultar el clima ahora. ¿Tienes internet?';
  const manana = /\bmanana\b/.test(n.replace(/\b(de|en) la manana\b/g, ''));
  const desde = manana ? `${sumarDias(hoy(), 1)}T05` : new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 13);
  const hasta = manana ? `${sumarDias(hoy(), 1)}T23` : null;
  const hs = w.hourly.time.map((t, k) => ({ t, p: w.hourly.precipitation_probability[k], c: w.hourly.temperature_2m[k] }))
    .filter((h) => h.t.slice(0, 13) >= desde && (!hasta || h.t.slice(0, 13) <= hasta)).slice(0, manana ? 19 : 14);
  const lluvia = hs.filter((h) => h.p >= 50);
  const max = Math.max(...hs.map((h) => h.p));
  const tmin = Math.round(Math.min(...hs.map((h) => h.c))), tmax = Math.round(Math.max(...hs.map((h) => h.c)));
  const hora = (h) => T.hora12(Number(h.t.slice(11, 13)) * 60);
  const cuando = `${manana ? 'Mañana en' : 'En'} ${L.nombre === 'Aquí' ? 'donde estás' : L.nombre}`;
  if (lluvia.length) return `Sí, lleva impermeable. ${cuando} hay ${Math.max(...lluvia.map((h) => h.p))} % de probabilidad de lluvia, desde las ${hora(lluvia[0])} más o menos. Temperatura entre ${tmin}° y ${tmax}°.`;
  if (max >= 25) return `${cuando} puede caer algo (hasta ${max} %). Si sales en la moto, mejor llévalo por si acaso. Entre ${tmin}° y ${tmax}°.`;
  return `${cuando} no se ve lluvia (máximo ${max} %). Entre ${tmin}° y ${tmax}°${tmin <= 11 ? ', eso sí, abrígate para la madrugada' : ''}.`;
}

// La tarjeta que nombra (por nombre, banco o palabra clave: "la Bogotá", "la Nu")
// cifras de plata dichas: "20 mil", "50k", "2 palos", "$30.000", "35000"
const DINERO = /\b(mil|k|lucas?|palos?|millon|millones|pesos)\b|\$|\b\d{4,}\b|\b\d{1,3}[.,]\d{3}\b/;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function aliasTarjeta(t) {
  const xs = [t.nombre, t.banco, ...String(t.alias || '').split(',')].map((x) => sinTildes(x || '').trim()).filter((x) => x.length > 1);
  for (const w of sinTildes(t.nombre || '').split(/\s+/)) if (w.length > 3 && !['banco', 'tarjeta', 'credito'].includes(w)) xs.push(w);
  return [...new Set(xs)].sort((a, b) => b.length - a.length);
}
function tarjetaEn(n, D) {
  for (const t of D.tarjetas) for (const a of aliasTarjeta(t)) if (new RegExp(`\\b${escRe(a)}\\b`).test(n)) return t;
  return null;
}
// "pagué toda la Bogotá", "le aboné 200 mil a la Nu" (pero no "pagué un almuerzo con la Nu" ni "voy a pagar…")
function tarjetaPagada(n, D) {
  const entre = '(?:\\s+(?:\\$?\\d[\\d.,]*|k|mil|millon|millones|palos?|todo|toda|el|la|lo|total|de|del|a|al|tarjeta|banco|saldo|completa|completo|ya))*';
  for (const t of D.tarjetas) for (const a of aliasTarjeta(t)) {
    if (new RegExp(`\\b(?:ya\\s+)?(?:pague|abone|cancele|le meti|le abone|le pague)\\b${entre}\\s+${escRe(a)}\\b`).test(n)) return t;
  }
  return null;
}

// ¿Juan dictó direcciones para una ruta? (una sola con "voy", "ruta", "pedido"…; dos o más, siempre)
function pedidosRuta(texto) {
  const ps = Dm.pedidosDeTexto(texto);
  if (!ps.length) return null;
  const n = sinTildes(texto);
  return ps.length > 1 || /\b(voy|vamos|ruta|direccion(es)?|pedidos?|domicilios?|entregas?|entregar|llevo|llevar|salgo|arma|armame|navega|llevame)\b/.test(n) ? ps : null;
}
export const esRuta = (t) => !!pedidosRuta(numerosEnPalabras(String(t || '')));

// ---- la entrada: devuelve una lista de cosas para mostrar ----
// Horas de un rango dicho: "de 7 a 11", "de 7 y media a 10"
const RANGO = /\bde (\d{1,2})(?::(\d{2})| y (media|cuarto))?\s*(am|pm|a ?m|p ?m)? a (\d{1,2}|cierre)(?::(\d{2})| y (media|cuarto))?\s*(am|pm|a ?m|p ?m)?\b/;
const minDe = (dd, w) => (dd ? Number(dd) : w === 'media' ? 30 : w === 'cuarto' ? 15 : 0);
/** Convierte una frase en una orden para cambiar_agenda, o null si no habla de eso. n viene sin tildes y en minúsculas. */
export function ordenAgenda(n) {
  const c = leerCuando(n), dicho = new RegExp(`\\b${DIA_RE}\\b`).test(n.replace(/\b(?:de|en) la manana\b/g, ' '));
  const fecha = dicho ? c?.dia : undefined;
  const rg = n.match(RANGO);
  let m;
  // "mañana no trabajo", "el viernes tengo libre", "me dieron descanso el jueves"
  if (/\b(?:no (?:me toca )?(?:trabajo|trabajar|tengo turno|voy a trabajar)|(?:tengo|me dieron|estoy de) (?:libre|descanso|el dia libre))\b/.test(n) && dicho) return { accion: 'sin_turno', fecha };
  // turno con horas
  if (rg && /\b(?:turno|trabajo|trabajar|domino'?s?|horario)\b/.test(n) && !/\b(?:trabaje|hice|gast|gane|pague)/.test(n)) {
    const t = T.turnoDeTexto(`${rg[1]}:${String(minDe(rg[2], rg[3])).padStart(2, '0')}-${rg[5] === 'cierre' ? 'C' : `${rg[5]}:${String(minDe(rg[6], rg[7])).padStart(2, '0')}`}`);
    if (t?.ini) { if (/^a/.test(rg[4] || '')) t.ini = `${String(Number(rg[1]) % 12).padStart(2, '0')}${t.ini.slice(2)}`; return { accion: 'turno', fecha, ini: t.ini, fin: t.fin }; }
  }
  // "hoy salgo a la 1", "salí a las 12 y media"
  if ((m = n.match(/\b(?:salgo|sali|voy a salir|me toca salir|saldre)\b(?: del? (?:trabajo|turno|domino'?s?))?(?: \w+){0,2}? a las? (\d{1,2})(?::(\d{2})| y (media|cuarto)| (\d{2})\b)?/)) && !/\b(?:para|hacia|con|de la casa|de mi casa|de viaje)\b/.test(n)) {
    let h = Number(m[1]); const mm = minDe(m[2] || m[4], m[3]);
    if (h === 12) h = /\bdel dia\b|\bpm\b/.test(n) ? 12 : 0; else if (h >= 6 && h < 12 && !/\bam\b|de la manana/.test(n)) h += 12; else if (h < 6 && /\bpm\b|de la tarde/.test(n)) h += 12;
    if (h < 24 && mm < 60) return { accion: 'salida', fecha: fecha === hoy() ? undefined : fecha, fin: `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
  }
  // "hoy no hago ejercicio", "mañana no voy a hacer picap"
  if ((m = n.match(new RegExp(`\\bno (?:voy a |puedo |quiero |alcanzo a )?(?:hago |hacer |ir al? |voy al? )?(?:nada de )?(${FLEX})\\b`)))) return { accion: 'saltar', que: m[1], fecha };
  // "ya hice picap de 6 a 9", "ya estudié"
  if ((m = n.match(new RegExp(`\\b(?:ya )?(?:hice|termine de hacer) (?:el |la |mi )?(${FLEX})\\b`))) || (m = n.match(/\bya (estudie|entrene|jugue)\b/))) {
    const que = { estudie: 'estudio', entrene: 'ejercicio', jugue: 'juego' }[m[1]] || m[1], o = { accion: 'hecho', que, fecha };
    if (rg && rg[5] !== 'cierre') { // la opción más reciente que ya pasó; Picap siempre es de mañana
      const a = Number(rg[1]) % 12 * 60 + minDe(rg[2], rg[3]), b0 = Number(rg[5]) % 12 * 60 + minDe(rg[6], rg[7]), dura = (b0 - a + 720) % 720 || 720;
      const tarde = /p/.test(rg[8] || rg[4] || '') || /de la (?:tarde|noche)/.test(n), am = /a/.test(rg[8] || rg[4] || '') || /de la manana/.test(n) || que === 'picap';
      const pasa = (x) => (fecha && fecha < hoy()) || x + dura <= minAhora();
      const ini = tarde ? a + 720 : am ? a : pasa(a + 720) ? a + 720 : a;
      o.ini = T.aHM(ini); o.fin = T.aHM(ini + dura);
    }
    return o;
  }
  // "ya entregué el ensayo"
  if ((m = n.match(/\bya (?:entregue|termine|acabe) (?:con )?(?:el |la |los |las |mi )?(.+)$/)) && !/\b(?:turno|trabajar|domicilio|pedido)\b/.test(m[1])) return { accion: 'entregada', que: m[1] };
  // "cancela la cita del jueves", "pasa el odontólogo para el viernes a las 3"
  const COSA = /\b(?:cita|evento|clase|reunion|compromiso|tarea|entrega|recordatorio)\b/;
  const limpio = (s) => { let x = s; for (const re of c?.quitar || []) x = x.replace(re, ' '); return x.replace(/\b(?:para siempre|de todas las semanas|de la agenda|por favor|porfa)\b/g, ' ').replace(/\b(?:para|al|a|el|del|de)\s*$/g, '').replace(/\s+(?:para|al|del|de|a)\s*$/, '').replace(/\s+/g, ' ').trim(); };
  if ((m = n.match(/\b(?:cancela|cancelame|cancelaron|cancele|quita|quitame|borra|borrame|elimina)\s+(.+)$/)) && COSA.test(m[1])) return { accion: 'cancelar', que: limpio(m[1]), fecha, todas: /\b(?:para siempre|todas)\b/.test(n) || undefined };
  if ((m = n.match(/\b(?:pasa|pasame|mueve|mueveme|corre|correme|cambia|cambiame|aplaza|aplazaron|movieron|pasaron|me pasaron|cambiaron)\s+(.+)$/)) && COSA.test(m[1]) && c) return { accion: 'mover', que: limpio(m[1]), fecha: dicho ? c.fecha : undefined, ini: c.hora && /\ba las? \d|\d\s*(?:am|pm)/.test(n) ? c.hora : undefined };
  return null;
}

export async function responder(textoOriginal, EJECUTAR) {
  const orig = numerosEnPalabras(String(textoOriginal).normalize('NFC').trim());
  const n = sinTildes(orig);
  const D = S.get();
  const out = [];
  const di = (texto) => out.push({ de: 'aria', texto });
  const usar = async (nombre, entrada, frase) => {
    const r = await EJECUTAR[nombre](entrada);
    if (r.pide === 'bolsillo') { bolPendiente = { nombre, entrada, campo: r.campo, frase, t: Date.now() }; di(r.pregunta); return null; }
    if (r.error) { di(r.error); return null; }
    if (r.accion) out.push({ de: 'accion', accion: r.accion });
    if (frase) di(frase(r)); return r;
  };

  const crearRec = (texto, c) => usar('crear_recordatorio', { texto, fecha: c.fecha, hora: c.hora }, () => `Listo, te aviso ${c.fecha === hoy() ? 'hoy' : c.fecha === sumarDias(hoy(), 1) ? (c.hora < '05:00' ? (c.hora < '01:00' ? 'esta noche' : 'esta madrugada') : 'mañana') : 'el ' + fechaBonita(c.fecha, { dia: true })} a las ${T.hora12(T.hm(c.hora))}: ${texto.charAt(0).toLowerCase() + texto.slice(1)}.`);

  // "¿cuánta carga tiene el reloj?", "¿dónde está mi celular?"
  if (Ap.pregunta(orig)) { di(Ap.responder(orig, (await EJECUTAR.ver_aparatos?.()) || [])); return out; }

  // "¿me cobraron algo raro?": lo de los extractos nunca pasa por la IA ni por la voz de internet (privado)
  if (pideCobros(orig)) {
    let filas; try { filas = await EJECUTAR.ver_extractos(); } catch { di('No pude mirar tus extractos. Revisa el internet.'); return out; }
    if (!filas) { di('Para mirar tus extractos necesito internet y tu cuenta abierta.'); return out; }
    const r = decirCobros(D, filas);
    out.push({ de: 'aria', texto: r.texto, privado: 1 });
    if (r.n) out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Cobros para mirar', detalle: 'Uno por uno, con su extracto', url: '#cobros' } });
    return out;
  }

  // "buenos días": el saludo con todo lo de hoy
  if (tocaSaludo(orig)) { di(saludoManana(D, { clima: await pedirClima(U.lugarActual()) })); return out; }

  // la respuesta a "¿A qué hora te lo recuerdo?": "11", "11 y media", "a las 11 pm", "mañana a las 8", "en una hora"
  if (bolPendiente && Date.now() - bolPendiente.t < 10 * 60000) {
    const b = bolsilloEn(n) || (/^\s*(?:en |de |con |desde |la |el )*(?:la )?(?:cuenta|bbva)\b/.test(n) && n.split(/\s+/).length <= 4 ? 'bbva' : null);
    if (b && n.split(/\s+/).length <= 6) {
      const p = bolPendiente;
      bolPendiente = null;
      await usar(p.nombre, { ...p.entrada, [p.campo]: b }, p.frase);
      return out;
    }
    bolPendiente = null;
  }
  let recPerdido = null; // la respuesta no traía hora: si nada más la entiende, se vuelve a preguntar
  if (recPendiente && Date.now() - recPendiente.t < 10 * 60000 && !RE_RECORDAR.test(n)) {
    const p = recPendiente;
    recPendiente = null;
    const c = leerCuando(/^\d/.test(n) ? 'a las ' + n : n, p.fecha);
    if (c?.hora) { await crearRec(p.texto, c); return out; }
    if (c) { recPendiente = { ...p, fecha: c.fecha, t: Date.now() }; di(`¿A qué hora ${c.fecha === hoy() ? (minAhora() >= 18 * 60 ? 'esta noche' : 'hoy') : c.fecha === sumarDias(hoy(), 1) ? 'mañana' : 'el ' + fechaBonita(c.fecha, { dia: true })}? Dime solo la hora, por ejemplo "9" o "9 de la noche".`); return out; }
    recPerdido = p;
  } else if (recPendiente && RE_RECORDAR.test(n)) recPendiente = null;

  // en el PC: "abre YouTube", "cierra esa pestaña", "sube el volumen"
  // y desde cualquier lado: "abre YouTube en el PC", "abre WhatsApp en el celular", "prende el PC"
  const nd = directa(n);
  const cam = pideCamara(orig, Cam.sabe()); // "muéstrame la cámara", "mueve la cámara a la derecha"
  if (cam) {
    if (enWidgetPC) { const r = await EJECUTAR.controlar_pc({ accion: 'camara', ver: cam.ver }); di(r.texto || r.error); return out; }
    di(cam.mover ? 'Listo, la muevo.' : cam.ir ? `Listo, apunto a ${cam.ir}.` : `Listo, te muestro ${cam.ver || 'la cámara'}.`);
    Cam.pedir(cam);
    setTimeout(() => { if (!location.hash.startsWith('#camara')) location.hash = '#camara'; }, 900);
    return out;
  }
  if (pidePrender(orig)) { const r = await EJECUTAR.prender_pc(); di(r.texto || r.error); return out; }
  const box = ordenCasa(orig); // "a descansar", "despierta el PhoneBox", "apaga el PC": desde cualquier aparato
  if (box) { const r = await EJECUTAR.controlar_pc(box); di(r.texto || r.error); return out; }
  const enCel = appCelular(nd);
  if (enCel) { const r = await EJECUTAR.abrir_en_celular({ app: enCel }); di(r.texto || r.error); return out; }
  const opc = aparato(n) !== 'celular' && (enWidgetPC || aparato(n) === 'pc') && ordenPC(nd);
  if (opc) {
    const r = await EJECUTAR.controlar_pc(opc);
    if (!r.noHay || !/\b(domicilios|semana|tarjetas?|deudas?|movimientos|ajustes|salud|correo)\b/.test(n)) { di(r.texto || r.error); return out; }
  }

  // fallas de la app: van a Claude para que las arregle ("Aria, está fallando el botón de anotar")
  if (RE_VER_REPORTES.test(n)) { await usar('ver_reportes', {}, (r) => r.texto.split('\n').slice(0, 3).join(' ')); return out; }
  if (RE_FALLA.test(n) && !RE_RECORDAR.test(n)) {
    const desc = cortar(orig, n, [/^\s*(aria|oye aria|hola aria)[\s,]*/]) || orig;
    if (desc.split(/\s+/).length < 3) { di('¿Qué es lo que está fallando? Cuéntame dónde estabas y qué pasó, y se lo paso a Claude para que lo arregle.'); return out; }
    await usar('reportar_falla', { descripcion: desc }, (r) => `Listo, ya le pasé el reporte a Claude. Lo revisa en unas horas y te llega un aviso cuando quede arreglado.`);
    return out;
  }

  // recordatorios
  if (RE_RECORDAR.test(n)) {
    const c = leerCuando(n); // con hora, o solo con el día ("mañana"): entonces se pregunta la hora
    let texto = cortar(orig, n, [RE_RECORDAR, /\ben la agenda\b/, /\b(aria|nexo|por favor|porfa)\b/, /\b(a lo que llegue|cuando llegue|apenas llegue|al llegar)\b/, ...(c ? c.quitar : [])]);
    texto = cap(texto.replace(/^[\s,.]+/, '').replace(/^(que|de|para|a)\s+/i, '').replace(/[\s,.]+$/, '')) || 'Lo que me pediste';
    if (!c?.hora) {
      recPendiente = { texto, fecha: c?.fecha, t: Date.now() };
      di(/\b(a lo que llegue|cuando llegue|apenas llegue|al llegar)\b/.test(n)
        ? `¿A qué hora más o menos llegas? Dime la hora (por ejemplo "11" o "11 y media") y te recuerdo: ${texto.charAt(0).toLowerCase() + texto.slice(1)}.`
        : c?.fecha === hoy() && minAhora() >= 18 * 60 ? '¿A qué hora esta noche te lo recuerdo? Dime solo la hora, por ejemplo "11 y media" o "12".'
        : `¿A qué hora te lo recuerdo? Dime solo la hora, por ejemplo "5" o "mañana a las 8".`);
      return out;
    }
    await crearRec(texto, c);
    return out;
  }

  // la moto: "le cambié el aceite a los 12 mil", "la moto va en 12.500", "el SOAT vence el 5 de marzo", "¿cuándo le toca el aceite?"
  const mo = Mo.leerMoto(orig);
  if (mo?.ver) { await usar('ver_moto', mo.ver === true ? {} : { que: mo.ver }, (x) => x.texto); return out; }
  if (mo) {
    const g = DINERO.test(mo.resto) ? interpretar(mo.resto, D) : null; // si dijo cuánto costó, también queda como gasto
    if (g?.monto > 0 && g.monto < 1000) g.monto *= 1000;
    const ok = await usar('anotar_moto', { ...mo.hacer, ...(g?.monto > 0 ? { monto: g.monto } : {}) }, (x) => x.texto);
    if (ok && g?.monto > 0) await usar('anotar_movimiento', { tipo: 'gasto', monto: g.monto, categoria: 'moto', metodo: g.bolsillo || g.metodo || undefined, tarjeta: D.tarjetas.find((t) => t.id === g.tarjetaId)?.nombre, cuotas: g.cuotas, nota: Mo.cosa(mo.hacer.que)?.nombre || 'Moto', fecha: mo.hacer.fecha }, (x) => x.texto);
    return out;
  }

  // la agenda: cambia el dato, reacomoda la semana y cuenta qué se movió
  const ord = /\?\s*$/.test(orig) || /^\s*(?:que|cuando|cual|como|por que)\b/.test(n) ? null : ordenAgenda(n);
  if (ord) { await usar('cambiar_agenda', ord, (x) => x.texto); return out; }

  // WhatsApp: "envíale a Mabel que voy en camino", "dile a mi mamá que ya llegué"
  const wa = n.match(/\b(?:enviale|enviarle|envia|mandale|mandarle|manda|escribele|escribirle|dile|decirle)\b(?:\s+(?:un|el)\s+(?:mensaje|wasap|whatsapp|texto))?(?:\s+por\s+(?:whatsapp|wasap))?\s+a\s+((?:mi\s+)?[a-zñ]+)\s*(?:,|:)?\s*(?:que\s+|diciendole que\s+)?(.+)$/d)
    || n.match(/\bmensaje\s+(?:por\s+(?:whatsapp|wasap)\s+)?a\s+((?:mi\s+)?[a-zñ]+)\s*(?:,|:)?\s*(?:que\s+|diciendo que\s+)?(.+)$/d);
  if (wa) {
    const para0 = orig.slice(wa.indices[1][0], wa.indices[1][1]); const para = /^mi\s/i.test(para0) ? para0.toLowerCase() : cap(para0);
    const msj = cap(orig.slice(wa.indices[2][0], wa.indices[2][1]).replace(/[\s,]+$/, ''));
    await usar('mensaje_whatsapp', { para, texto: msj }, () => `Te dejé el mensaje para ${para}. Toca "Abrir WhatsApp", elige su chat y envíalo.`);
    return out;
  }

  // memoria
  const mem = n.match(/\b(?:recuerda que|acuerdate (?:de )?que|ten en cuenta que|guarda que|no olvides que)\s+(.+)$/d);
  if (mem) {
    await usar('recordar_dato', { texto: cap(orig.slice(mem.indices[1][0], mem.indices[1][1])) }, () => 'Anotado, lo tendré presente.');
    return out;
  }

  // "¿puedo gastar 80 mil en unos tenis?", "¿me alcanza para una camisa de 50 mil?": hace la cuenta, no anota nada
  const rg = RE_PUEDO.test(n) ? interpretar(orig, D) : null;
  if (rg && (rg.monto > 0 || /\b(gastar|gastarme|comprar|comprarme)\b/.test(n))) {
    const monto = rg.monto > 0 && rg.monto < 1000 && Number.isInteger(rg.monto) ? rg.monto * 1000 : rg.monto;
    if (!(monto > 0)) { di('¿Cuánto cuesta? Pregúntame por ejemplo "¿puedo gastar 80 mil en unos tenis?".'); return out; }
    await usar('puedo_gastar', { monto, categoria: rg.categoria || 'otros', tarjeta: tarjetaEn(n, D)?.nombre, cuotas: rg.cuotas }, (x) => x.texto);
    return out;
  }

  // lista de deseos: "quiero comprarme una RAM de 1.050.000" (no es un gasto todavía)
  const QUIERO = /\b(?:quiero comprarme|me quiero comprar|quiero comprar|me gustaria comprar(?:me)?|anota que quiero(?: comprarme| comprar)?|agrega a (?:la|mi) lista(?: de (?:deseos|compras))?)\b\s*/;
  if (QUIERO.test(n) && !/\?|\b(alcanza|puedo|deberia|conviene)\b/.test(n)) {
    // el precio: "de 180 mil", "por 1.050.000", "que vale 50k" (no "de 16 gb")
    const PRECIO = /\s*(?:,\s*)?\b(?:(?:que )?(?:cuesta|vale|sale|esta)(?: (?:en|por|a))?|de|por|a|en)\s+\$?\s*(?:\d[\d.,]*\s*(?:k|mil|millones?|millon|palos?|lucas?)\b|\d{1,3}(?:[.,]\d{3})+\b|\d{4,}\b).*$/;
    const mp = n.match(PRECIO);
    const monto = mp ? interpretar(mp[0].replace(/^\s*,?\s*(?:que\s+)?\S+\s+(?:(?:en|por|a)\s+)?/, ''), D).monto || 0 : 0;
    let nombre = cortar(orig, n, [QUIERO, /\b(aria|nexo|por favor|porfa)\b/]);
    nombre = cortar(nombre, sinTildes(nombre), [PRECIO]);
    nombre = cap(nombre.replace(/^(?:un|una|unos|unas|el|la|los|las)\s+/i, '').replace(/[\s,.]+$/, ''));
    if (!nombre) { di('¿Qué quieres comprarte? Dime por ejemplo "quiero comprarme un tapete de 50 mil".'); return out; }
    await usar('agregar_deseo', { nombre, ...(monto > 0 ? { precio: monto } : {}) }, (x) => x.texto.replace(/^(Anotado|Actualizado) en "Quiero comprarme": /, '$1 en tu lista: '));
    return out;
  }
  if (/\b(que quiero comprar(?:me)?|lista de (?:deseos|compras)|mis deseos|cosas que quiero)\b/.test(n)) {
    await usar('ver_deseos', {}, (x) => x.texto.replace(/^Quiere comprarse/, 'Quieres comprarte').replace(/piensa (\d+) cuotas/g, 'a $1 cuotas'));
    return out;
  }

  // ruta de domicilios: "voy para la carrera 114A 151D 09, la calle 145A 143 12 y…" → arma la salida y la ruta en Maps
  const ped = pedidosRuta(orig);
  if (ped) {
    const d = Dm.cargar();
    const s = Dm.nuevaSalida(d, ped, U.posReciente());
    const lista = s.pedidos.map((p, i) => `${i + 1}. ${p.dir}${p.detalle ? ` (${p.detalle})` : ''}${p.pos ? '' : ' — esta no la ubico, va al final'}`).join('\n');
    di(`Listo, ${s.pedidos.length === 1 ? 'una parada' : `${s.pedidos.length} paradas`}, de la más cerca a la más lejos${s.desdeGps ? ' de donde estás' : d.tienda ? ' de la tienda' : ''}:\n${lista}${s.desdeGps || d.tienda ? '' : '\nOjo: activa el GPS o pon la dirección de tu tienda en Domicilios para ordenarlas desde ahí.'}`);
    out.push({ de: 'accion', accion: { tipo: 'mapa', titulo: 'Ruta en Google Maps', detalle: `${s.pedidos.length} ${s.pedidos.length === 1 ? 'parada' : 'paradas'} en ese orden`, url: Dm.enlaceMapsRuta(s.desdeGps ? '' : d.tienda, s.pedidos) } });
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Domicilios', detalle: 'Waze, llamar y tiempos de cada pedido', url: '#domicilios' } });
    return out;
  }
  // sueño (datos del reloj)
  if (/\b(como dormi|cuanto dormi|dormi bien|mi sueno|como estoy durmiendo|como he dormido)\b/.test(n)) {
    const x = Sa.ultimaNoche(D);
    if (!x) di('Todavía no tengo datos del reloj. En Salud te explico cómo bajarlos de Samsung Health (toma un minuto).');
    else {
      const r7 = Sa.resumenSueno(D, x.fecha, 7);
      di(`${x.fecha === hoy() ? 'Anoche' : 'La última noche que tengo'} dormiste ${T.duracion(x.min)}${x.score ? `, con puntaje ${x.score}` : ''}. En la semana vas en ${T.duracion(Math.round(r7.prom))} por noche y tu meta es ${T.duracion(r7.meta)}${r7.cortas ? `; ${r7.cortas} ${r7.cortas === 1 ? 'noche fue corta' : 'noches fueron cortas'}` : ''}.`);
    }
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Salud', detalle: 'Sueño y signos vitales', url: '#salud' } });
    return out;
  }
  // resumen de la semana
  if (/\b(resumen de (la|mi|esta) semana|como me fue (esta|la|en la) semana|como fue (la|mi) semana)\b/.test(n)) {
    const rs = Rs.resumenSemana(D);
    di(`Esta semana gastaste ${plata(rs.total)}${rs.cambio != null ? ` (${rs.cambio > 0 ? '+' : ''}${rs.cambio} % que la anterior)` : ''}.${rs.consejos[0] ? ' ' + rs.consejos[0].texto : ''}`);
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Resumen de la semana', detalle: Rs.tituloSemana(rs), url: '#resumen' } });
    return out;
  }
  // domicilios
  if (/\b(domicilios?|nueva salida|tengo \w+ pedidos|ruta de (los )?pedidos|modo trabajo)\b/.test(n) && !/\b(gaste|pague|compre|pagaron|gane|me hice|hice|recibi|propinas?|cuanto)\b/.test(n) && !DINERO.test(n)) {
    di('Abre Domicilios, tómale foto a la pantalla de las comandas y te armo la ruta.');
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Domicilios', detalle: 'Foto de la pantalla → ruta en Waze', url: '#domicilios' } });
    return out;
  }

  // "¿cuánto le debo a Mabel?", "¿cuánto me debe Tomás?", "¿quién me debe?"
  const sinMonto = !(interpretar(orig, D).monto > 0);
  if (/\b(cuanto|que|quien|quienes)\b.*\b(debo|debe|deben|le debo)\b/.test(n) && !/\b(gaste|pague|compre)\b/.test(n) && sinMonto) {
    const abiertas = D.deudas.filter((d) => F.saldoDeuda(d) > 0);
    const n2 = n.replace(/\b(mi )?(madre|mami|cucha)\b/, 'mama').replace(/\b(mi )?(padre|papi|cucho)\b/, 'papa');
    const quien = abiertas.find((d) => new RegExp(`(^|[^a-z])${escRe(sinTildes(d.persona).toLowerCase().split(' ')[0])}($|[^a-z])`).test(n2));
    const sumaDe = (xs) => xs.reduce((a, d) => a + F.saldoDeuda(d), 0);
    if (quien) {
      const suyas = abiertas.filter((d) => sinTildes(d.persona) === sinTildes(quien.persona));
      const meDebe = sumaDe(suyas.filter((d) => d.tipo === 'meDeben')), lesDebo = sumaDe(suyas.filter((d) => d.tipo === 'yoDebo'));
      di([meDebe ? `${quien.persona} te debe ${plata(meDebe)}` : '', lesDebo ? `${meDebe ? 'y tú le debes' : `Le debes a ${quien.persona}`} ${plata(lesDebo)}` : ''].filter(Boolean).join(' ') + '.');
    } else if (!abiertas.length) di('No hay deudas pendientes: nadie te debe y no le debes a nadie.');
    else {
      const lista = (tipo) => abiertas.filter((d) => d.tipo === tipo).map((d) => `${d.persona} ${plata(F.saldoDeuda(d))}`).join(', ');
      const md = lista('meDeben'), yd = lista('yoDebo');
      di([md ? `Te deben: ${md}.` : 'Nadie te debe.', yd ? `Tú debes: ${yd}.` : 'Tú no le debes a nadie.'].join(' '));
    }
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Deudas', detalle: 'Quién te debe y a quién le debes', url: '#deudas' } });
    return out;
  }
  // "¿cuánto gasté hoy / esta semana / este mes?"
  if (/\b(cuanto|que)\b.*\b(gaste|he gastado|llevo gastado|gastado|gastos)\b/.test(n) && sinMonto) {
    const desde = /\bhoy\b/.test(n) ? hoy() : /\bayer\b/.test(n) ? sumarDias(hoy(), -1) : /\bsemana\b/.test(n) ? T.lunesDe(hoy()) : hoy().slice(0, 7) + '-01';
    const hasta = /\bayer\b/.test(n) ? desde : hoy();
    const gs = (D.movimientos || []).filter((m) => m.tipo === 'gasto' && !m.ajuste && m.fecha >= desde && m.fecha <= hasta);
    const total = gs.reduce((a, m) => a + (Number(m.monto) || 0), 0);
    const porCat = {};
    for (const m of gs) porCat[m.categoria || 'otros'] = (porCat[m.categoria || 'otros'] || 0) + (Number(m.monto) || 0);
    const top = Object.entries(porCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, v]) => `${categoria(c).nombre.toLowerCase()} ${plata(v)}`).join(', ');
    const cuando = /\bhoy\b/.test(n) ? 'hoy' : /\bayer\b/.test(n) ? 'ayer' : /\bsemana\b/.test(n) ? 'esta semana' : 'este mes';
    di(gs.length ? `${cap(cuando)} ${cuando === 'ayer' ? 'gastaste' : 'llevas'} ${plata(total)}${cuando === 'ayer' ? '' : ' en gastos'} (${gs.length} ${gs.length === 1 ? 'movimiento' : 'movimientos'})${top ? `; lo que más: ${top}` : ''}.` : `${cap(cuando)} no tienes gastos anotados.`);
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Movimientos', detalle: 'Todo lo anotado', url: '#movimientos' } });
    return out;
  }

  // "busca en internet…": lo contesta Google (gratis), sin gastar mensajes de más
  const web = pideInternet(orig);
  if (web) { await usar('buscar_internet', { pregunta: web }, (x) => x.texto.replace(/\s*\(Fuentes: [\s\S]*$/, '')); return out; }

  // revisar si algo está anotado (no anota nada)
  if (/\b(revisa|revisame|verifica|verificame|confirma|confirmame|busca|buscame)\b/.test(n) || /\b(esta|quedo|estaba) anotad[oa]\b|\bsi (esta|quedo|estaba)\b.*\b(compra|gasto|ingreso|pago)\b/.test(n)) {
    const rb = interpretar(orig, D);
    const tj = tarjetaEn(n, D);
    const texto = rb.categoria ? categoria(rb.categoria).nombre : '';
    await usar('buscar_movimientos', { ...(tj ? { tarjeta: tj.nombre } : {}), ...(rb.monto > 0 ? { monto: rb.monto } : {}), ...(texto ? { texto } : {}) }, (x) => x.texto.replace(/^Encontré/, 'Esto es lo que hay anotado. Encontré'));
    return out;
  }

  // "en Nequi tengo 152.800 y en efectivo 28 mil": cuadrar cada bolsillo con lo real
  const sinGasto = !/\?|\b(cuanto|cuanta|gaste|pague|compre|saque|pase|transferi|debo|debe|meti|recargue|consigne|preste|presto)\b/.test(n);
  const mb0 = sinGasto ? montosPorBolsillo(orig) : {};
  if (sinGasto && (/\b(tengo|me quedan|me queda|hay|cuadra|cuadrar|saldos?)\b/.test(n) || Object.keys(mb0).length >= 2)) {
    const mb = mb0;
    if (Object.keys(mb).length) { await usar('cuadrar_plata', mb, (x) => x.texto); return out; }
    if (/\b(disponibles?|en total|de plata|en plata)\b/.test(n)) { di('¿Cuánto tienes en cada bolsillo? Dime algo como: efectivo 28 mil, Nequi 152 mil y Cuenta BBVA 73 mil.'); return out; }
  }

  // traslados entre bolsillos: "saqué 50 mil del cajero", "pasé 100 mil de BBVA a Nequi"
  const esTraslado = /\b(saque|retire|retiro)\b.*\b(cajero|efectivo)\b/.test(n) || /\b(pase|pasé|transferi|movi|meti|consigne|recargue|cargue)\b.*\b(a|al|en|hacia)\s+(?:la\s+|mi\s+)?(nequi|efectivo|cuenta(?:\s+bbva)?|bbva)\b/.test(n);
  if (esTraslado && !/\?/.test(n)) {
    const rt = interpretar(orig, D);
    if (rt.monto > 0) {
      const monto = rt.monto < 1000 ? rt.monto * 1000 : rt.monto;
      const aB = (w) => (w.includes('nequi') ? 'nequi' : w.includes('efectivo') || w.includes('cajero') ? 'efectivo' : 'bbva');
      let hacia = /\b(cajero)\b/.test(n) ? 'efectivo' : null, desde = null;
      const mh = n.match(/\b(?:a|al|en|hacia)\s+(?:la\s+|mi\s+)?(nequi|efectivo|cuenta(?:\s+bbva)?|bbva)\b/); if (!hacia && mh) hacia = aB(mh[1]);
      const md = n.match(/\b(?:de|del|desde)\s+(?:la\s+|mi\s+|el\s+)?(nequi|efectivo|cuenta(?:\s+bbva)?|bbva)\b/); if (md) desde = aB(md[1]);
      if (desde === hacia) desde = null;
      const frase = (x) => x.texto;
      if (!desde) { bolPendiente = { nombre: 'trasladar', entrada: { hacia, monto, fecha: rt.fecha }, campo: 'desde', frase, t: Date.now() }; di(`¿De dónde salió la plata: Nequi${hacia === 'efectivo' ? '' : ', efectivo'} o la Cuenta BBVA?`); return out; }
      await usar('trasladar', { desde, hacia, monto, fecha: rt.fecha }, frase);
      return out;
    }
  }

  // "la Daviplata debe 2.904.209": cuadrar la tarjeta con lo que dice el banco
  const tDeuda = tarjetaEn(n, D);
  if (tDeuda && /\b(debe|debo|deuda|saldo|cuadra|cuadrar|ajusta|ajustar|esta en|quedo en|tiene)\b/.test(n) && !/\b(pague|pago|abone|abono|cancele|compre|gaste)\b/.test(n) && !/\?|\b(cuanto|como voy)\b/.test(n)) {
    const rq = interpretar(orig, D);
    if (rq.monto >= 1000) { await usar('cuadrar_tarjeta', { tarjeta: tDeuda.nombre, deuda: rq.monto }, (x) => x.texto); return out; }
  }

  // pago de una tarjeta de crédito (no es un gasto)
  const tPagada = tarjetaPagada(n, D);
  if (tPagada) {
    const rp = interpretar(orig, D);
    const todo = /\b(todo|toda|total|completa|completo)\b/.test(n) || !(rp.monto > 0);
    await usar('pagar_tarjeta', { tarjeta: tPagada.nombre, ...(todo ? { todo: true } : { monto: rp.monto }), fecha: rp.fecha, ...(bolsilloEn(n) ? { desde: bolsilloEn(n) } : {}) }, (x) => x.texto);
    return out;
  }

  // plata: gastos e ingresos
  const r = interpretar(orig, D);
  // ¿de verdad habla de plata? ("tengo 3 pedidos" no es un gasto de 3 pesos)
  const hayPlata = DINERO.test(n) || /\b(gaste|gastamos|gastado|pague|compre|invirti|pagaron|pago|gane|cobre|recibi|abono|abone|debe|debo|deben|preste|presto|me hice|ingreso|quincena|sueldo|nomina|salario)\b/.test(n);
  if (!hayPlata) r.monto = 0;
  // "los 100" = 100 mil (nadie anota 100 pesos)
  if (r.monto > 0 && r.monto < 1000 && Number.isInteger(r.monto)) r.monto *= 1000;
  // "Tomás me pagó todo" (sin monto): salda la deuda
  if (r.tipo === 'abono' && r.persona && !(r.monto > 0) && /\b(todo|completo|completa|paz y salvo|lo que (?:me|le) debia)\b/.test(n)) {
    await usar('registrar_abono', { persona: r.persona, sentido: r.sub === 'yoDebo' ? 'yo_pague' : 'me_pagaron', fecha: r.fecha, ...(bolsilloEn(n) ? { bolsillo: bolsilloEn(n) } : {}) }, (y) => y.texto);
    return out;
  }
  if (r.monto > 0 && !/\b(cuanto|como voy|queda)\b/.test(n)) {
    // abonos y préstamos van a la deuda de la persona (antes quedaban como ingreso suelto: pasó con Tomás)
    if (r.tipo === 'abono' && r.persona) {
      const x = await usar('registrar_abono', { persona: r.persona, monto: r.monto, sentido: r.sub === 'yoDebo' ? 'yo_pague' : 'me_pagaron', fecha: r.fecha, ...(bolsilloEn(n) ? { bolsillo: bolsilloEn(n) } : {}) }, (y) => y.texto);
      if (!x && !bolPendiente) out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Abono', detalle: `${plata(r.monto)} · ${r.persona}`, url: `#nuevo?t=${encodeURIComponent(orig)}` } });
      return out;
    }
    if (r.tipo === 'prestamo' && r.persona) {
      await usar('registrar_prestamo', { persona: r.persona, monto: r.monto, sentido: r.sub === 'yoDebo' ? 'yo_debo' : 'me_deben', fecha: r.fecha, salio_plata: /\b(preste|presto)\b/.test(n), ...(bolsilloEn(n) ? { bolsillo: bolsilloEn(n) } : {}) }, (y) => y.texto);
      return out;
    }
    if (r.tipo === 'prestamo' || r.tipo === 'abono') {
      out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: r.tipo === 'prestamo' ? 'Préstamo' : 'Abono', detalle: `${plata(r.monto)}${r.persona ? ' · ' + r.persona : ''}`, url: `#nuevo?t=${encodeURIComponent(orig)}` } });
      di('Eso es un préstamo o un abono, pero no supe de quién. Revísalo y guárdalo con el botón.');
      return out;
    }
    const SOBRA = new Set(['anota', 'anotame', 'apunta', 'apuntame', 'pon', 'ponme', 'agrega', 'otro', 'otra', 'me', 'yo', 'ya', 'gaste', 'pague', 'compre', 'invirti', 'pagaron', 'gastamos', 'aria', 'nexo']);
    const PREP = new Set(['en', 'de', 'por', 'con', 'para', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las']);
    const pal = String(r.nota || '').split(/\s+/).filter((w) => w && !SOBRA.has(sinTildes(w)));
    while (pal.length && PREP.has(sinTildes(pal[0]))) pal.shift();
    const nota = cap(pal.join(' '));
    const tj = r.tarjetaId ? D.tarjetas.find((t) => t.id === r.tarjetaId)?.nombre : null;
    await usar('anotar_movimiento', { tipo: r.tipo, monto: r.monto, categoria: r.categoria || (r.tipo === 'ingreso' ? 'otros_ingresos' : 'otros'), metodo: r.bolsillo || r.metodo || undefined, tarjeta: tj || undefined, cuotas: r.cuotas, nota, fecha: r.fecha, aunque_repetido: /\b(otro|otra|de nuevo|otra vez)\b/.test(n) },
      (x) => x.texto);
    if (!r.categoria && !bolPendiente) di('No supe la categoría y lo dejé en "Otros". Si quieres, tócalo en Movimientos y lo cambias.');
    return out;
  }

  // clima
  if (/\b(clima|llov\w*|lluvia|llueve|impermeable|sombrilla|paraguas|temperatura|frio|calor|va a hacer)\b/.test(n)) { di(await climaTexto(n)); return out; }

  // el día
  if (/\b(que tenemos|que tengo|que hay|mi dia|agenda|plan|planes|horario|que me toca|trabajo|turno|dominos)\b/.test(n)) {
    const c = leerCuando(n + ' a las 12') || { fecha: hoy() };
    let fecha = /\bpasado manana\b/.test(n) ? sumarDias(hoy(), 2) : /\bmanana\b/.test(n.replace(/\b(de|en) la manana\b/g, '')) ? sumarDias(hoy(), 1) : hoy();
    const md = n.match(new RegExp(`\\b(${DIAS.join('|')})\\b`));
    if (md && fecha === hoy()) fecha = c.dia;
    di(diaTexto(fecha));
    return out;
  }

  // plata: preguntas
  if (/\b(plata|dinero|cuanto me queda|como voy|saldo|disponible|cuanto tengo|presupuesto|me deben|deudas?|tarjetas?)\b/.test(n)) { di(plataTexto()); return out; }

  if (/\b(gracias|grax|listo|perfecto|vale)\b/.test(n) && n.split(' ').length <= 4) { di('¡Con gusto!'); return out; }
  if (/\b(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo|aria)\b/.test(n) && n.split(' ').length <= 5) { di(saludoCorto()); return out; }

  if (recPerdido) {
    recPendiente = { ...recPerdido, t: Date.now() };
    di(`No te entendí la hora. Dime una hora, por ejemplo "8" o "9 y media de la noche", y te recuerdo: ${recPerdido.texto.charAt(0).toLowerCase() + recPerdido.texto.slice(1)}.`);
    return out;
  }
  out.push({ de: 'aria', noEntendi: true, texto: 'En modo básico entiendo órdenes cortas: "me gasté 20 mil en una camisa", "¿qué tenemos para hoy?", "¿llevo impermeable?", "recuérdame llamar a Mabel a las 5", "envíale a Mabel que voy en camino" o "¿cómo voy de plata?". Para conversar de todo, en Ajustes cambia el cerebro a Automático, Gemini o Claude.' });
  return out;
}

function saludoCorto() {
  const h = new Date().getHours();
  return h < 5 ? '¿Todavía despierto? Acuérdate de dormir. ¿Qué necesitas?' : h < 12 ? '¡Buenos días! ¿Qué necesitas?' : h < 19 ? '¡Buenas tardes! ¿En qué te ayudo?' : '¡Buenas noches! ¿Qué hacemos?';
}
