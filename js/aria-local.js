// Aria en modo básico: entiende órdenes cortas aquí mismo, sin IA en la nube (gratis y sin internet de IA).
// Usa las mismas herramientas que el modo con Claude, así lo que anota es idéntico.
import * as S from './store.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import { interpretar, numerosEnPalabras } from './parser.js';
import { plata, hoy, sumarDias, fechaBonita, sinTildes } from './util.js';
import * as Sa from './salud.js';
import * as Rs from './resumen.js';
import * as Dm from './domicilios.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const DIAS_TXT = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const minAhora = () => new Date().getHours() * 60 + new Date().getMinutes();
const punto = (s) => (/[.!?]$/.test(s) ? s : s + '.');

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
function leerCuando(n) {
  let fecha = hoy(), hora = null, fechaDicha = false, manana = false, tarde = false;
  const quitar = [];
  if (/\b(de|en) la manana\b/.test(n)) { manana = true; quitar.push(/\b(de|en) la manana\b/); }
  if (/\b(de la tarde|en la tarde|de la noche|en la noche|esta noche|esta tarde)\b/.test(n)) { tarde = true; quitar.push(/\b(de la tarde|en la tarde|de la noche|en la noche|esta noche|esta tarde)\b/); }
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
    return { fecha, hora: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, quitar: [...quitar, /\ben (\d+|un|una|media) (minutos?|mins?|horas?)\b/] };
  }
  const ab = n.match(/\b(?:a las|a la|tipo|como a las|sobre las)\s+(\d{1,2})(?:(?::|\s?y\s?|\s)(\d{2}|media|cuarto))?\s*(am|pm|a ?m|p ?m)?\b/);
  if (ab) {
    let h = Number(ab[1]);
    const m = ab[2] === 'media' ? 30 : ab[2] === 'cuarto' ? 15 : Number(ab[2] || 0);
    const suf = (ab[3] || '').replace(/\s/g, '');
    if (suf === 'pm' || tarde) { if (h < 12) h += 12; }
    else if (suf === 'am' || manana) { if (h === 12) h = 0; }
    else if (h >= 1 && h <= 6) h += 12; // "a las 5" casi siempre es de la tarde
    else if (h < 12 && fecha === hoy() && h * 60 + m <= minAhora() && (h + 12) * 60 + m > minAhora()) h += 12;
    if (h > 23 || m > 59) return null;
    if (!fechaDicha && h * 60 + m <= minAhora()) fecha = sumarDias(hoy(), 1);
    hora = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    quitar.push(/\b(?:a las|a la|tipo|como a las|sobre las)\s+\d{1,2}(?:(?::|\s?y\s?|\s)(\d{2}|media|cuarto))?\s*(am|pm|a ?m|p ?m)?\b/);
  }
  return hora ? { fecha, hora, quitar } : null;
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
  partes.push(turno ? `Jefe, ${cuando} tienes Domino's de ${T.rango(turno.ia, turno.ib)}` : conHorario ? `${cap(cuando)} no trabajas en Domino's` : `Aún no tengo tu horario de Domino's para ${cuando}`);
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
  const R = F.resumenMes(D, per), caja = F.cajaHoy(D, per);
  const partes = [];
  if (caja !== null) partes.push(`Tienes ${plata(caja)} disponibles hoy entre efectivo y cuenta`);
  partes.push(`Cuando entre lo que falta y pagues lo pendiente, terminas el mes con unos ${plata(R.queda)}`);
  const prox = D.tarjetas.map((t) => ({ t, p: F.estadoTarjeta(D, t).proximo })).filter((x) => x.p?.pendiente > 0).sort((a, b) => a.p.pago.localeCompare(b.p.pago))[0];
  if (prox) partes.push(`El próximo pago es ${prox.t.nombre}: ${plata(prox.p.pendiente)} el ${fechaBonita(prox.p.pago, { dia: true })}`);
  const deben = D.deudas.filter((d) => d.tipo === 'meDeben' && F.saldoDeuda(d) > 0);
  if (deben.length) partes.push(`Te deben ${plata(deben.reduce((a, d) => a + F.saldoDeuda(d), 0))} entre ${deben.length} personas`);
  return partes.map(punto).join(' ');
}

async function climaTexto(n) {
  const lat = 4.63, lon = -74.15;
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
  const cuando = manana ? 'Mañana en Kennedy' : 'En Kennedy';
  if (lluvia.length) return `Sí, lleva impermeable. ${cuando} hay ${Math.max(...lluvia.map((h) => h.p))} % de probabilidad de lluvia, desde las ${hora(lluvia[0])} más o menos. Temperatura entre ${tmin}° y ${tmax}°.`;
  if (max >= 25) return `${cuando} puede caer algo (hasta ${max} %). Si sales en la moto, mejor llévalo por si acaso. Entre ${tmin}° y ${tmax}°.`;
  return `${cuando} no se ve lluvia (máximo ${max} %). Entre ${tmin}° y ${tmax}°${tmin <= 11 ? ', eso sí, abrígate para la madrugada' : ''}.`;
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
export async function responder(textoOriginal, EJECUTAR) {
  const orig = numerosEnPalabras(String(textoOriginal).normalize('NFC').trim());
  const n = sinTildes(orig);
  const D = S.get();
  const out = [];
  const di = (texto) => out.push({ de: 'aria', texto });
  const usar = async (nombre, entrada, frase) => {
    const r = await EJECUTAR[nombre](entrada);
    if (r.error) { di(r.error); return null; }
    if (r.accion) out.push({ de: 'accion', accion: r.accion });
    if (frase) di(frase(r)); return r;
  };

  // recordatorios
  if (/\b(recuerdame|recordarme|recuerdeme|acuerdame|avisame|aviseme|ponme un recordatorio|pon un recordatorio)\b/.test(n)) {
    const c = leerCuando(n);
    if (!c) { di('¿A qué hora te lo recuerdo? Dime por ejemplo "recuérdame llamar a Mabel a las 5".'); return out; }
    let texto = cortar(orig, n, [/\b(recuerdame|recordarme|recuerdeme|acuerdame|avisame|aviseme|ponme un recordatorio|pon un recordatorio)\b/, /\b(aria|nexo|por favor|porfa)\b/, ...c.quitar]);
    texto = cap(texto.replace(/^(que|de|para|a)\s+/i, '').replace(/[\s,.]+$/, '')) || 'Lo que me pediste';
    await usar('crear_recordatorio', { texto, fecha: c.fecha, hora: c.hora }, () => `Listo, te aviso ${c.fecha === hoy() ? 'hoy' : c.fecha === sumarDias(hoy(), 1) ? 'mañana' : 'el ' + fechaBonita(c.fecha, { dia: true })} a las ${T.hora12(T.hm(c.hora))}: ${texto.charAt(0).toLowerCase() + texto.slice(1)}.`);
    return out;
  }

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
    const s = Dm.nuevaSalida(d, ped);
    const lista = s.pedidos.map((p, i) => `${i + 1}. ${p.dir}${p.detalle ? ` (${p.detalle})` : ''}${p.pos ? '' : ' — esta no la ubico, va al final'}`).join('\n');
    di(`Listo, ${s.pedidos.length === 1 ? 'una parada' : `${s.pedidos.length} paradas`}, de la más cerca a la más lejos${d.tienda ? ' de la tienda' : ''}:\n${lista}${d.tienda ? '' : '\nOjo: pon la dirección de tu tienda en Domicilios para ordenarlas desde ahí.'}`);
    out.push({ de: 'accion', accion: { tipo: 'mapa', titulo: 'Ruta en Google Maps', detalle: `${s.pedidos.length} ${s.pedidos.length === 1 ? 'parada' : 'paradas'} en ese orden`, url: Dm.enlaceMapsRuta(d.tienda, s.pedidos) } });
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
  if (/\b(domicilios?|nueva salida|tengo \w+ pedidos|ruta de (los )?pedidos|modo trabajo)\b/.test(n) && !/\b(gaste|pague|compre)\b/.test(n)) {
    di('Abre Domicilios, tómale foto a la pantalla de las comandas y te armo la ruta.');
    out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: 'Domicilios', detalle: 'Foto de la pantalla → ruta en Waze', url: '#domicilios' } });
    return out;
  }

  // plata: gastos e ingresos
  const r = interpretar(orig, D);
  if (r.monto > 0 && !/\b(cuanto|como voy|queda)\b/.test(n)) {
    if (r.tipo === 'prestamo' || r.tipo === 'abono') {
      out.push({ de: 'accion', accion: { tipo: 'abrir', titulo: r.tipo === 'prestamo' ? 'Préstamo' : 'Abono', detalle: `${plata(r.monto)}${r.persona ? ' · ' + r.persona : ''}`, url: `#nuevo?t=${encodeURIComponent(orig)}` } });
      di('Eso es un préstamo o un abono. Revísalo y guárdalo con el botón, para que quede bien la deuda.');
      return out;
    }
    const SOBRA = new Set(['me', 'yo', 'ya', 'gaste', 'pague', 'compre', 'invirti', 'pagaron', 'gastamos', 'aria', 'nexo']);
    const PREP = new Set(['en', 'de', 'por', 'con', 'para', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las']);
    const pal = String(r.nota || '').split(/\s+/).filter((w) => w && !SOBRA.has(sinTildes(w)));
    while (pal.length && PREP.has(sinTildes(pal[0]))) pal.shift();
    const nota = cap(pal.join(' '));
    const tj = r.tarjetaId ? D.tarjetas.find((t) => t.id === r.tarjetaId)?.nombre : null;
    await usar('anotar_movimiento', { tipo: r.tipo, monto: r.monto, categoria: r.categoria || (r.tipo === 'ingreso' ? 'otros_ingresos' : 'otros'), metodo: r.metodo || undefined, tarjeta: tj || undefined, cuotas: r.cuotas, nota, fecha: r.fecha },
      (x) => x.texto.replace(/^Anotado: /, 'Anotado: ').replace(/Disponible ahora/, 'Te quedan disponibles'));
    if (!r.categoria) di('No supe la categoría y lo dejé en "Otros". Si quieres, tócalo en Movimientos y lo cambias.');
    return out;
  }

  // clima
  if (/\b(clima|llov\w*|lluvia|llueve|impermeable|sombrilla|paraguas|temperatura|frio|calor|va a hacer)\b/.test(n)) { di(await climaTexto(n)); return out; }

  // el día
  if (/\b(que tenemos|que tengo|que hay|mi dia|agenda|plan|planes|horario|que me toca|trabajo|turno|dominos)\b/.test(n)) {
    const c = leerCuando(n + ' a las 12') || { fecha: hoy() };
    let fecha = /\bpasado manana\b/.test(n) ? sumarDias(hoy(), 2) : /\bmanana\b/.test(n.replace(/\b(de|en) la manana\b/g, '')) ? sumarDias(hoy(), 1) : hoy();
    const md = n.match(new RegExp(`\\b(${DIAS.join('|')})\\b`));
    if (md && fecha === hoy()) fecha = c.fecha;
    di(diaTexto(fecha));
    return out;
  }

  // plata: preguntas
  if (/\b(plata|dinero|cuanto me queda|como voy|saldo|disponible|cuanto tengo|presupuesto|me deben|deudas?|tarjetas?)\b/.test(n)) { di(plataTexto()); return out; }

  if (/\b(gracias|grax|listo|perfecto|vale)\b/.test(n) && n.split(' ').length <= 4) { di('¡Con gusto, jefe!'); return out; }
  if (/\b(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo|aria)\b/.test(n) && n.split(' ').length <= 5) { di(saludoCorto()); return out; }

  out.push({ de: 'aria', noEntendi: true, texto: 'En modo básico entiendo órdenes cortas: "me gasté 20 mil en una camisa", "¿qué tenemos para hoy?", "¿llevo impermeable?", "recuérdame llamar a Mabel a las 5", "envíale a Mabel que voy en camino" o "¿cómo voy de plata?". Para conversar de todo, en Ajustes cambia el cerebro a Automático, Gemini o Claude.' });
  return out;
}

function saludoCorto() {
  const h = new Date().getHours();
  return h < 5 ? '¿Todavía despierto, jefe? Acuérdate de dormir. ¿Qué necesitas?' : h < 12 ? '¡Buenos días, jefe! ¿Qué necesitas?' : h < 19 ? '¡Buenas tardes! ¿En qué te ayudo?' : '¡Buenas noches! ¿Qué hacemos?';
}
