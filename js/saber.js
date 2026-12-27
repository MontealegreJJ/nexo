// Lo que Aria sabe de Juan, igual desde la app, el reloj, la burbuja y el PhoneBox.
// Solo cuentas con los datos (D): sin pantalla, sin red y sin guardar nada. La app lo usa en aria.js y la función "reloj"
// lo lleva empaquetado en app.js (armar-app.sh). Lo que Aria aprenda a consultar se agrega AQUÍ, para que lo sepa en todas partes.
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import * as G from './agenda.js';
import { alCaso, recientes } from './memoria.js';
import { resumenSueno, ultimaNoche } from './salud.js';
import { categoria } from './store.js';
import { diasEntre, fechaBonita, hoy, plata, sinTildes } from './util.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const nomBloque = (x) => (['tarea', 'evento', 'turno', 'comida', 'traslado'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo);
const probar = (f, porDefecto = null) => { try { return f(); } catch (e) { console.error('saber', e); return porDefecto; } };
const personas = (D, tipo) => (D.deudas || []).filter((x) => x.tipo === tipo && F.saldoDeuda(x) > 0).map((x) => `${x.persona} ${plata(F.saldoDeuda(x))}`);

// Cómo habla Aria en todos los aparatos: corto (la voz se paga por letra) pero como una persona, no como un telegrama.
export const HABLA = `Cómo hablas: casi todo lo que dices se oye en voz alta, así que hablas como un amigo que contesta al paso, no como un informe.
- Contestas lo que preguntó y paras. Casi siempre basta una frase de 10 a 20 palabras; si pide consejo, opinión o el porqué de algo, dos frases, máximo 35 palabras.
- El <contexto> es para que sepas, no para que lo cuentes. No agregas datos, consejos ni "ojo con…" que no pidió. La única excepción es algo urgente de hoy: un pago vencido, que no le alcanza o que va tarde.
- Si pregunta por varias cosas, das la más importante de cada una.
- Corto no es seco: frases completas, con calidez e ingenio. Si te sale un remate con gracia, va en lugar de un dato, no además. Varías cómo empiezas.
- Te ahorras repetir su pregunta, "según la app", ofrecer más ayuda y mandarlo a ver el detalle en otra parte.
- Si pide detalle ("cuéntame más", "explícame bien"), te extiendes: hasta unas 80 palabras, con lo que más pesa.
Así suenas (son ejemplos inventados, no los repitas):
"¿Cuánto debo en la Nu?" → "Debes $350.000, y te toca pagar $120.000 el 5 de marzo."
"¿Cuánta plata tengo?" → "$90.000 en total, casi todo en Nequi."
"¿Será malo trabajar hasta tarde?" → "Malo no; lo malo es dormir poco. Si mañana no madrugas, dale tranquilo."
"¿Cómo dormí?" → "Siete horas y diez, tu mejor noche de la semana. Se vale presumir."
"¿Qué tengo mañana?" → "Turno de 6 a 12, y por la mañana la cita con el odontólogo, a las 9."
"Hoy no quiero hacer nada" → "Te entiendo. Hoy no hay nada urgente, así que descansa sin culpa."`;
/** Va al final de cada mensaje: lo último que lee es lo que más respeta. */
export const BREVE = 'Contéstale como hablando: lo que preguntó y nada más, en una o dos frases cortas (salvo que pida detalle).';

export const sugerencia = (D) => probar(() => G.sugerencia(D, D.ajustes?.sugerenciasNo || []));

const mil = (n) => Math.round(n).toLocaleString('es-CO');
const us = (n) => 'US$' + Number(n).toFixed(2).replace('.', ',');
/** Lo que Juan paga por Aria. u = lo mismo que recibe estadoUso (js/uso.js). Vacío si no se sabe. */
export function costoAria(u) {
  if (!u) return '';
  const num = (n) => typeof n === 'number' && isFinite(n), p = [];
  if (num(u.gastado) && u.recarga > 0) {
    p.push(`La IA (Claude, de Anthropic) va con saldo prepagado, no es una mensualidad: recargó ${us(u.recarga)} y ha gastado ${us(u.gastado)}${u.sinSaldo ? '; el saldo se acabó y contesta Gemini, que es gratis' : `, le quedan ${us(Math.max(0, u.recarga - u.gastado))}`}.`);
  }
  if (num(u.usados) && u.limite > 0) {
    p.push(`La voz (ElevenLabs) es un plan mensual de ${mil(u.limite)} créditos: le quedan ${mil(Math.max(0, u.limite - u.usados))}${u.renueva > Date.now() / 1000 ? ` y se renueva en ${Math.ceil((u.renueva - Date.now() / 1000) / 86400)} días` : ''}.${u.limite === 30000 ? ' Según su página (dic 2026) ese plan vale US$6 al mes; el primer mes a veces sale en US$1.' : ''}`);
  }
  return p.length ? `Lo que Juan paga por ti, Aria (el dictado escribe mal esos nombres: "clavo" es Claude y "elevenlapse" es ElevenLabs): ${p.join(' ')}` : '';
}

/** Las líneas del <contexto> que son iguales en todos los aparatos. */
export function resumen(D, { texto = '', uso = null } = {}) {
  const partes = [], si = (t) => { if (t) partes.push(t); };
  probar(() => {
    const B = F.cajaPorBolsillo(D);
    if (B) si(`Plata disponible hoy: ${plata(B.total)} (Efectivo ${plata(B.efectivo)}, Nequi ${plata(B.nequi)}, Cuenta BBVA ${plata(B.bbva)}).`);
    const urgente = F.consejos(D).filter((c) => c.nivel === 'rojo').slice(0, 2);
    if (urgente.length) si(`Recomendación urgente de plata (díselo si viene al caso o al saludar): ${urgente.map((c) => c.texto).join(' ')}`);
  });
  probar(() => {
    const t = (D.turnos || []).find((x) => x.fecha === hoy() && !/desc/i.test(String(x.tipo || '')));
    if (t) si(`Hoy tiene Domino's de ${T.hora12(T.hm(t.ini))} a ${T.hora12(T.hm(t.finReal || t.fin))}.`);
    if (!(D.turnos || []).length && !(D.tareas || []).length) return;
    const a = T.ahora(D);
    if (a.actual) si(`Ahora le toca: ${nomBloque(a.actual)} (${T.rango(a.actual.ia, a.actual.ib)}).`);
    if (a.siguientes.length) si(`Lo que sigue hoy: ${a.siguientes.map((x) => `${nomBloque(x)} ${T.rango(x.ia, x.ib)}`).join('; ')}.`);
  });
  probar(() => { // sueño del reloj (para el saludo de la mañana)
    const n = ultimaNoche(D);
    if (!n || diasEntre(n.fecha, hoy()) > 1) return;
    const r7 = resumenSueno(D, n.fecha, 7);
    si(`Sueño (reloj): ${n.fecha === hoy() ? 'anoche' : 'antenoche'} durmió ${T.duracion(n.min)} (${n.ini}–${n.fin}${n.score ? `, puntaje ${n.score}` : ''}); promedio de 7 noches ${T.duracion(Math.round(r7.prom))}, meta ${T.duracion(r7.meta)}${r7.estres != null ? `; estrés promedio ${Math.round(r7.estres)}/100` : ''}.`);
  });
  const deben = personas(D, 'meDeben'), debo = personas(D, 'yoDebo');
  if (deben.length || debo.length) si(`Deudas con personas: ${deben.length ? `le deben ${deben.join(', ')}` : ''}${deben.length && debo.length ? '; ' : ''}${debo.length ? `él debe a ${debo.join(', ')}` : ''}.`);
  probar(() => si(`Sus tarjetas (lo que la app dice que debe cada una): ${D.tarjetas.map((t) => `${t.nombre} ${plata(F.estadoTarjeta(D, t).usado)}`).join(', ')}.`));
  const sug = sugerencia(D);
  if (sug) si(`Sugerencia pendiente de su agenda (proponla en una frase solo si están hablando de su día, su semana o su tiempo${sug.si ? '; si dice que sí o que no, usa responder_sugerencia' : ''}): ${sug.texto}`);
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === hoy());
  if (recs.length) si(`Recordatorios de hoy: ${recs.map((r) => `${T.hora12(T.hm(r.hora))} ${r.texto}`).join('; ')}.`);
  si(costoAria(uso));
  const viejos = probar(() => alCaso(D.memoria, texto, new Set(recientes(D.memoria, 60).map((m) => m.id)), 20), []);
  if (viejos.length) si(`Recuerdos tuyos de ${D.ajustes?.nombre || 'Juan'} que vienen al caso:\n${viejos.map((m) => `- ${m.texto}`).join('\n')}`);
  return partes;
}

export function verPlata(D) {
  const per = hoy().slice(0, 7), R = F.resumenMes(D, per), B = F.cajaPorBolsillo(D, per), cons = F.consejos(D);
  const cats = Object.entries(R.porCategoria).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, v]) => `${categoria(c).nombre} ${plata(v)}`);
  const estados = D.tarjetas.map((t) => ({ t, e: F.estadoTarjeta(D, t) }));
  const pagos = estados.filter((x) => x.e.proximo?.pendiente > 0).sort((a, b) => a.e.proximo.pago.localeCompare(b.e.proximo.pago)).slice(0, 5)
    .map((x) => `${x.t.nombre}: ${plata(x.e.proximo.pendiente)} el ${fechaBonita(x.e.proximo.pago, { dia: true })}`);
  const deben = personas(D, 'meDeben'), debo = personas(D, 'yoDebo');
  const pres = R.presupuesto.filter((p) => p.pct >= 0.7).map((p) => `${categoria(p.cat).nombre} ${Math.round(p.pct * 100)} % del tope`);
  return { texto: [
    B ? `Disponible hoy: ${plata(B.total)} → Efectivo ${plata(B.efectivo)}, Nequi ${plata(B.nequi)}, Cuenta BBVA ${plata(B.bbva)}.` : 'Este mes todavía no ha cuadrado sus bolsillos (Efectivo, Nequi, Cuenta BBVA).',
    `Este mes: le queda ${plata(R.queda)} después de fijos y pagos de tarjetas; al ritmo actual cerraría el mes en ${plata(R.proyeccion)}.`,
    `Gastado este mes: ${plata(R.consumo)} (${plata(R.conTarjeta)} con tarjeta). Por categoría: ${cats.join(', ') || 'nada aún'}.`,
    `Ingresos del mes: ${plata(R.ingresos)}.`,
    pagos.length ? `Próximos pagos de tarjetas: ${pagos.join('; ')}.` : 'No hay pagos de tarjeta pendientes.',
    estados.length ? `Tarjetas: ${estados.map(({ t, e }) => `${t.nombre} usado ${plata(e.usado)} de ${plata(e.cupo || 0)}`).join('; ')}.` : '',
    deben.length ? `Le deben: ${deben.join(', ')}.` : '',
    debo.length ? `Él debe a personas: ${debo.join(', ')}.` : '',
    pres.length ? `Presupuestos cerca del tope: ${pres.join(', ')}.` : '',
    cons.length ? `Recomendaciones (dáselas con tus palabras): ${cons.map((c) => `[${c.nivel}] ${c.texto}`).join(' ')}` : '',
  ].filter(Boolean).join('\n') };
}

export function verDia(D, f) {
  if (diasEntre(hoy(), f) < -1 || diasEntre(hoy(), f) > 13) return { error: 'Solo puedo ver desde ayer hasta 2 semanas adelante' };
  const d = T.planear(D, T.lunesDe(f), { desde: hoy() }).dias.find((x) => x.fecha === f);
  const conHorario = (D.turnos || []).some((t) => T.lunesDe(t.fecha) === T.lunesDe(f));
  const bloques = (d?.bloques || []).filter((x) => x.tipo !== 'libre' && !x.antes).map((x) => `${T.rango(x.ia, x.ib)} ${nomBloque(x)}${x.lleva ? ` (lleva ${x.lleva})` : ''}${x.hecho ? ' (hecho)' : ''}`);
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === f).map((r) => `${T.hora12(T.hm(r.hora))} recordatorio: ${r.texto}`);
  const tareas = (D.tareas || []).filter((t) => !t.hecha && t.entrega && t.entrega >= f).sort((a, b) => a.entrega.localeCompare(b.entrega)).slice(0, 4).map((t) => `${t.titulo} (entrega ${fechaBonita(t.entrega, { dia: true })})`);
  return { texto: [
    `${DIAS[new Date(f + 'T12:00').getDay()]} ${fechaBonita(f)}:`,
    conHorario ? '' : "Ojo: esa semana aún no tiene el horario de Domino's cargado.",
    bloques.length ? bloques.join('\n') : 'Nada planeado.',
    recs.join('\n'),
    d?.noche ? `Sueño de esa noche: ${T.duracion(d.noche.min)}, acostándose a las ${T.hora12(d.noche.a)}` : '',
    tareas.length ? `Tareas pendientes: ${tareas.join('; ')}.` : '',
  ].filter(Boolean).join('\n') };
}

export function verDeseos(D) {
  const pend = (D.deseos || []).filter((d) => !d.comprado).sort((a, b) => (a.prioridad || 2) - (b.prioridad || 2));
  if (!pend.length) return { texto: 'La lista "Quiero comprarme" está vacía.' };
  const pr = { 1: 'alta', 2: 'media', 3: 'baja' }, total = pend.reduce((s, d) => s + (Number(d.precio) || 0), 0);
  return { texto: [`Quiere comprarse (${pend.length}, suman ${plata(total)}):`, ...pend.map((d) => `- ${d.nombre}: ${d.precio ? plata(d.precio) : 'sin precio'}, prioridad ${pr[d.prioridad || 2]}${d.cuotas > 1 ? `, piensa ${d.cuotas} cuotas${d.sinInteres ? ' sin interés' : ''}` : ''}${d.nota ? ` (${d.nota})` : ''}. ${F.consejoDeseo(D, d).texto}`)].join('\n') };
}

/** fs: filas de nexo_correos (lo más nuevo primero); cuentas: nexo_correo_cuentas. */
export function verCorreo(fs, cuentas, buscar) {
  const cta = Object.fromEntries((cuentas || []).map((c) => [c.cuenta, c]));
  const nomCuenta = (f) => (cuentas?.length > 1 && cta[f.cuenta] ? `[${cta[f.cuenta].nombre || f.cuenta}${cta[f.cuenta].propia === false ? ', no es de Juan' : ''}] ` : '');
  const q = sinTildes(buscar || '').trim();
  const sirve = (f) => !q || sinTildes(`${f.de} ${f.asunto} ${f.dato?.quien || ''}`).includes(q);
  const linea = (f) => `${f.leido ? '' : '[nuevo] '}${nomCuenta(f)}${(f.fecha || '').slice(0, 10)} · ${f.dato?.quien || f.de} · ${f.asunto}${f.resumen ? ` → ${f.resumen}` : ''}${f.dato?.total ? ` · total ${plata(f.dato.total)}` : ''}${f.dato?.minimo ? ` · mínimo ${plata(f.dato.minimo)}` : ''}${f.dato?.limite ? ` · límite ${f.dato.limite}` : ''}`;
  const imp = fs.filter((f) => f.tipo === 'importante' && sirve(f)).sort((a, b) => Number(a.leido) - Number(b.leido)).slice(0, 12);
  const facturas = fs.filter((f) => (f.tipo === 'extracto' || f.tipo === 'factura') && sirve(f)).slice(0, 10);
  return { nuevos: imp.filter((f) => !f.leido).length, texto: [`Importantes (${imp.length}):`, ...imp.map(linea), `Extractos y facturas (${facturas.length}):`, ...facturas.map(linea), `Botados a la papelera el último mes: ${fs.filter((f) => f.accion === 'papelera').length}.`].join('\n') };
}
