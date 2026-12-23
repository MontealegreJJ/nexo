// La moto de Juan (Pulsar N160): qué se le hizo, cuándo le toca y cuándo se vencen los papeles. Puro, sin IA.
// D.moto: [{id,que,fecha,km?,aprox?,vence?,monto?,nota?}] (aprox = el km lo calculó la app, no lo dijo él). que = 'km' (solo el kilometraje), el id de una COSA u 'otro'.
// Los intervalos son los del manual de Bajaj para la N160; Juan los puede cambiar (ajustes.moto.cada[id]).
import { hoy, sumarDias, diasEntre, fechaBonita, sinTildes } from './util.js';

export const COSAS = [
  { id: 'soat', nombre: 'SOAT', papel: true, info: 'Dura un año.' },
  { id: 'tecno', nombre: 'Tecnomecánica', papel: true, info: 'La primera es a los 2 años de la matrícula; después, cada año.' },
  { id: 'impuesto', nombre: 'Impuesto', papel: true, info: 'Lo pagan las motos de más de 125 cc. Las fechas cambian cada año.' },
  { id: 'aceite', nombre: 'Aceite y filtro de aceite', cada: 5000, info: 'El manual da hasta 10.000 km con el aceite Bajaj DTS-i 10000. Puse 5.000 porque la moto trabaja todos los días. Le caben 1.250 ml.' },
  { id: 'servicio', nombre: 'Revisión general', cada: 5000, dias: 120, info: 'El manual: cada 5.000 km o 120 días, lo que llegue primero.' },
  { id: 'cadena', nombre: 'Lubricar la cadena', cada: 500, info: 'El manual: lubricarla cada 500 km. Debe quedar con 20 a 30 mm de juego.' },
  { id: 'aire', nombre: 'Filtro de aire', cada: 20000, info: 'El manual: cambiarlo cada 20.000 km.' },
  { id: 'bujia', nombre: 'Bujía', cada: 30000, info: 'El manual: cambiarla cada 30.000 km y limpiarla cada 10.000.' },
  { id: 'pastillas', nombre: 'Pastillas de freno', cada: 15000, info: 'El manual: cambiarlas cada 15.000 km, y mirarlas en cada revisión.' },
  { id: 'liquido', nombre: 'Líquido de frenos', cada: 30000, info: 'El manual: DOT 4, cambiarlo cada 30.000 km.' },
  { id: 'valvulas', nombre: 'Calibrar válvulas', cada: 20000, info: 'El manual: revisarlas cada 20.000 km.' },
  { id: 'suspension', nombre: 'Aceite de la suspensión', cada: 30000, info: 'El manual: aceite y retenedores cada 30.000 km.' },
  { id: 'llantas', nombre: 'Llantas', info: 'No tienen kilometraje fijo: se cambian cuando el labrado llega a la marca de desgaste.' },
  { id: 'arrastre', nombre: 'Kit de arrastre', info: 'No tiene kilometraje fijo: se cambia cuando los dientes están afilados o la cadena ya no se deja tensar.' },
  { id: 'bateria', nombre: 'Batería', info: 'No tiene kilometraje fijo. Si sale el aviso de batería baja, cárgala o revísala pronto.' },
];
export const PRESION = 'Adelante 25 PSI. Atrás 28 PSI solo y 32 con pasajero.';
export const cosa = (id) => COSAS.find((c) => c.id === id) || null;

const miles = (n) => Math.round(n).toLocaleString('es-CO');
export const kmTxt = (n) => `${miles(n)} km`;
const cadaDe = (D, c) => { const x = Number(D.ajustes?.moto?.cada?.[c.id]); return x > 0 ? x : c.cada || null; };
const orden = (a, b) => a.fecha.localeCompare(b.fecha) || (a.km || 0) - (b.km || 0) || (a._m || 0) - (b._m || 0);

/** El kilometraje: el último anotado, cuántos hace al día y en cuánto debe ir hoy. null = nunca lo ha dicho. */
export function kilometraje(D) {
  const ls = (D.moto || []).filter((x) => x.km > 0 && !x.aprox && x.fecha <= hoy()).sort(orden);
  const u = ls.at(-1);
  if (!u) return null;
  const antes = ls.find((x) => diasEntre(x.fecha, u.fecha) <= 90 && diasEntre(x.fecha, u.fecha) >= 7);
  const alDia = antes && u.km > antes.km ? Math.min(400, (u.km - antes.km) / diasEntre(antes.fecha, u.fecha)) : null;
  const pasaron = Math.max(0, diasEntre(u.fecha, hoy()));
  return { km: u.km, fecha: u.fecha, alDia, hoy: Math.round(u.km + (alDia || 0) * Math.min(pasaron, 60)), estimado: !!alDia && pasaron > 0, viejo: pasaron };
}

/** Cómo va cada cosa. nivel: 'rojo' (vencido o pasado), 'amarillo' (ya casi), 'verde', 'nada' (falta saber cuándo fue la última). */
export function estado(D) {
  const K = kilometraje(D), h = hoy();
  return COSAS.map((c) => {
    const rs = (D.moto || []).filter((x) => x.que === c.id).sort(orden);
    const u = rs.at(-1) || null, cada = cadaDe(D, c);
    const r = { id: c.id, nombre: c.nombre, papel: !!c.papel, info: c.info, cada, ultimo: u, nivel: 'nada', texto: '', pct: null, fecha: null };
    if (c.papel) {
      const v = rs.filter((x) => x.vence).at(-1)?.vence; // la última que dijo: así una corrección gana
      if (!v) return { ...r, texto: 'Dime cuándo se vence.' };
      const d = diasEntre(h, v);
      return { ...r, fecha: v, dias: d, nivel: d < 0 ? 'rojo' : d <= 30 ? 'amarillo' : 'verde',
        texto: d < 0 ? `Se venció el ${fechaBonita(v, { dia: true })}` : d === 0 ? 'Se vence hoy' : `Se vence el ${fechaBonita(v, { dia: true })}, en ${d} ${d === 1 ? 'día' : 'días'}` };
    }
    if (!u) return { ...r, texto: '¿Cuándo fue la última vez?' };
    const hace = u.km > 0 && K ? Math.max(0, K.hoy - u.km) : null;
    if (!cada) return { ...r, nivel: 'verde', texto: `Último cambio: ${fechaBonita(u.fecha, { dia: true })}${hace !== null ? `, hace ${kmTxt(hace)}` : ''}` };
    const faltaKm = hace !== null ? cada - hace : null, faltaDias = c.dias ? c.dias - diasEntre(u.fecha, h) : null;
    if (faltaKm === null && faltaDias === null) return { ...r, texto: `Último: ${fechaBonita(u.fecha, { dia: true })}. Falta saber a cuántos kilómetros.` };
    const porKm = faltaKm !== null && K.alDia ? Math.ceil(faltaKm / K.alDia) : null; // en cuántos días llega
    const ya = (faltaKm !== null && faltaKm <= 0) || (faltaDias !== null && faltaDias <= 0);
    const casi = (faltaKm !== null && faltaKm <= Math.min(500, cada * 0.15)) || (faltaDias !== null && faltaDias <= 10);
    const cuando = [porKm, faltaDias].filter((x) => x !== null).sort((a, b) => a - b)[0];
    return { ...r, faltaKm, faltaDias, pct: Math.max(faltaKm !== null ? hace / cada : 0, faltaDias !== null ? 1 - faltaDias / c.dias : 0),
      nivel: ya ? 'rojo' : casi ? 'amarillo' : 'verde', fecha: cuando > 0 ? sumarDias(h, cuando) : null,
      texto: ya ? (faltaKm !== null && faltaKm <= 0 ? `Ya le toca: se pasó ${kmTxt(-faltaKm)}` : `Ya le toca: pasaron ${diasEntre(u.fecha, h)} días`)
        : [faltaKm !== null ? `Faltan ${kmTxt(faltaKm)}` : `Faltan ${faltaDias} días`, cuando > 0 && faltaKm !== null ? `más o menos el ${fechaBonita(sumarDias(h, cuando), { dia: true })}` : ''].filter(Boolean).join(', ') };
  });
}
export const urgentes = (D) => estado(D).filter((x) => x.nivel === 'rojo' || x.nivel === 'amarillo').sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'rojo' ? -1 : 1));

/** Avisos al celular: los papeles 30, 8 y 1 día antes y el mismo día; lo de kilómetros, junto y solo los lunes. */
export function avisosMoto(D, dias = 40) {
  if (!(D.moto || []).length) return [];
  const h = hoy(), fin = sumarDias(h, dias), out = [], E = estado(D);
  const add = (fecha, id, titulo, texto) => { if (fecha >= h && fecha <= fin) out.push({ id, fecha, turno: 'manana', titulo, texto, url: '#moto' }); };
  for (const x of E) {
    if (!x.papel || !x.fecha) continue;
    for (const n of [30, 8, 1, 0]) add(sumarDias(x.fecha, -n), `moto-${x.id}-${x.fecha}-${n}`, `${x.nombre} de la moto: ${n === 0 ? 'se vence hoy' : n === 1 ? 'se vence mañana' : `se vence en ${n} días`}`, 'Cuando lo tengas listo, dile a Aria la fecha nueva.');
  }
  const lunes = sumarDias(h, (8 - (new Date(h + 'T12:00:00').getDay() || 7)) % 7);
  const toca = E.filter((x) => !x.papel && (x.nivel === 'rojo' || x.nivel === 'amarillo' || (x.fecha && x.fecha <= sumarDias(lunes, 6))));
  const K = kilometraje(D);
  if (toca.length) add(lunes, `moto-toca-${lunes}`, 'A la moto le toca', toca.map((x) => x.nombre.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase()) + '.');
  else if (K && diasEntre(K.fecha, lunes) >= 14) add(lunes, `moto-km-${lunes}`, '¿En cuánto va la moto?', 'Dile a Aria el kilometraje para avisarte a tiempo del aceite.');
  return out;
}

/** Qué se guarda cuando dice que hizo algo. Los papeles sin fecha de vencimiento: un año (el impuesto, en mayo del otro año). */
export function registro(D, i) {
  const c = cosa(i.que), h = hoy();
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(i.fecha || '') && i.fecha <= h ? i.fecha : h;
  if (i.que !== 'km' && i.que !== 'otro' && !c) return { error: 'No sé qué parte de la moto es.' };
  let km = Math.round(Number(i.km) || 0), aprox = false;
  const K = kilometraje(D);
  if (km < 0 || km > 400000) return { error: 'Ese kilometraje no parece real. ¿Me lo repites?' };
  if (i.que === 'km' && !km) return { error: '¿En cuántos kilómetros va la moto?' };
  if (i.que === 'km' && K && km < K.km && fecha >= K.fecha) return { error: `Antes habías dicho ${kmTxt(K.km)}, y ahora ${kmTxt(km)}. Si el anterior está mal, bórralo en la página Moto.` };
  if (!km && c && !c.papel && fecha === h && K) { km = K.hoy; aprox = K.estimado; } // hoy, sin decir el kilometraje: el que debe llevar
  const x = { que: i.que, fecha, ...(km ? { km, ...(aprox ? { aprox } : {}) } : {}), ...(Number(i.monto) > 0 ? { monto: Math.round(Number(i.monto)) } : {}), ...(i.nota ? { nota: String(i.nota).slice(0, 200) } : {}) };
  if (c?.papel) x.vence = /^\d{4}-\d{2}-\d{2}$/.test(i.vence || '') ? i.vence : i.que === 'impuesto' ? `${Number(fecha.slice(0, 4)) + 1}-05-01` : sumarDias(`${Number(fecha.slice(0, 4)) + 1}${fecha.slice(4) === '-02-29' ? '-02-28' : fecha.slice(4)}`, -1);
  return { x, puse: !!c?.papel && !i.vence };
}
/** Lo que se le dice a Juan después de guardar. D ya con lo nuevo. */
export function confirmar(D, x, puse) {
  if (x.que === 'km') { const u = urgentes(D).filter((y) => !y.papel); return `Listo, la moto va en ${kmTxt(x.km)}.${u.length ? ` Le toca: ${u.map((y) => y.nombre.toLowerCase()).join(', ')}.` : ''}`; }
  const e = estado(D).find((y) => y.id === x.que);
  if (!e) return `Anotado en la moto: ${x.nota || 'otro arreglo'}.`;
  return `Anotado: ${e.nombre}. ${e.texto.replace(/[.?]$/, '')}.${puse ? ' Si la fecha es otra, dímela.' : ''}${!e.papel && !x.km ? ' Dime en cuántos kilómetros va la moto y te aviso cuándo le toca otra vez.' : ''}`;
}
/** Respuesta a "¿cómo va la moto?" o "¿cuándo le toca el aceite?". */
export function resumen(D, que = null) {
  const E = estado(D), K = kilometraje(D);
  if (que) { const e = E.find((x) => x.id === que); if (e) return `${e.nombre}: ${e.texto.replace(/[.]$/, '')}${/[?]$/.test(e.texto) ? '' : '.'}${e.ultimo && !e.papel && e.cada ? ` La última vez fue el ${fechaBonita(e.ultimo.fecha, { dia: true })}${e.ultimo.km ? `, a los ${kmTxt(e.ultimo.km)}` : ''}.` : ''}`; }
  if (!(D.moto || []).length) return 'Todavía no sé nada de la moto. Dime en cuántos kilómetros va y cuándo le cambiaste el aceite.';
  const u = urgentes(D), papeles = E.filter((x) => x.papel && x.fecha && x.nivel === 'verde');
  return [K ? `La moto va en ${K.estimado ? 'más o menos ' : ''}${kmTxt(K.hoy)}.` : '', u.length ? u.map((x) => `${x.nombre}: ${x.texto}.`).join(' ') : 'No tiene nada pendiente de lo que me has contado.', papeles.length ? papeles.map((x) => `${x.nombre}: ${x.texto.charAt(0).toLowerCase() + x.texto.slice(1)}.`).join(' ') : ''].filter(Boolean).join(' ');
}

// ---------- entender frases ----------
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NOMBRES = [
  ['soat', /\bsoat\b/], ['tecno', /\btecno ?mecanica\b|\btecnicomecanica\b|\btecnico mecanica\b|\btecno\b/], ['impuesto', /\bimpuestos?\b/],
  ['suspension', /\b(?:suspension|barras|telescopios?)\b/], ['liquido', /\bliquido (?:de|del|de los) frenos?\b/], ['aire', /\bfiltro (?:de|del) aire\b/],
  ['aceite', /\baceite\b/], ['pastillas', /\bpastillas\b/], ['bujia', /\bbujias?\b/], ['valvulas', /\bvalvulas\b/], ['llantas', /\bllantas?\b/], ['arrastre', /\bkit de arrastre\b|\barrastre\b/],
  ['cadena', /\bcadena\b/], ['bateria', /\bbateria\b/], ['servicio', /\b(?:revision|servicio|mantenimiento|sincronizacion)\b/],
];
/** "el 5 de marzo", "5/3/2027", "ayer", "hoy". Sin año: hacia adelante o hacia atrás. */
export function leerFecha(n, adelante) {
  const h = hoy();
  if (/\bayer\b/.test(n)) return sumarDias(h, -1);
  if (/\bhoy\b/.test(n)) return h;
  let m = n.match(new RegExp(`\\b(\\d{1,2}|primero) (?:de )?(${MESES.join('|')})(?: (?:de |del )?(\\d{4}))?\\b`)), d, mes, a;
  if (m) { d = m[1] === 'primero' ? 1 : Number(m[1]); mes = MESES.indexOf(m[2]) + 1; a = Number(m[3]) || 0; }
  else if ((m = n.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/))) { d = Number(m[1]); mes = Number(m[2]); a = Number(m[3]) || 0; if (a && a < 100) a += 2000; }
  else return null;
  if (!(d >= 1 && d <= 31 && mes >= 1 && mes <= 12)) return null;
  const hacer = (y) => `${y}-${String(mes).padStart(2, '0')}-${String(Math.min(d, new Date(y, mes, 0).getDate())).padStart(2, '0')}`;
  if (a) return hacer(a);
  const y = Number(h.slice(0, 4)), f = hacer(y);
  return adelante ? (f >= h ? f : hacer(y + 1)) : f <= h ? f : hacer(y - 1);
}
const NUM = '(\\d{1,3}(?:[.,]\\d{3})+|\\d+)(?:\\s*(mil)(?:\\s+(\\d{1,3})\\b)?)?';
const numero = (m) => (m[2] ? Number(m[1].replace(/[.,]/g, '')) * 1000 + Number(m[3] || 0) : Number(m[1].replace(/[.,]/g, '')));
const RE_KM = [new RegExp(`${NUM}\\s*(?:km|kms|kilometros)\\b`), new RegExp(`\\ba los ${NUM}(?!\\s*(?:pesos|lucas))`), new RegExp(`\\b(?:moto|pulsar|kilometraje)\\b[^\\d]*\\b(?:va|van|esta|anda|marca|lleva|es)\\b[^\\d]{0,8}${NUM}(?!\\s*(?:pesos|lucas))`)];
// quién hizo qué: "limpié el filtro" o "revisé las llantas" no es cambiarlos
const SOLO = { cadena: /\b(?:lubrique|engrase|aceite|lubricaron|engrasaron)\b/, valvulas: /\b(?:calibre|calibraron|revise|revisaron)\b/, servicio: /\b(?:lleve|revisaron)\b/ };
const PAGO = /\b(?:compre|pague|saque|renove|hice|hicieron)\b/;

/** Frase → { hacer:{que,km,fecha,vence}, resto } | { ver: id|true } | null si no es de la moto. `resto` = la frase sin kilometraje ni fecha (para buscar la plata). */
export function leerMoto(frase) {
  const bajo = String(frase).toLowerCase().normalize('NFC');
  const n = sinTildes(bajo).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim();
  const moto = /\b(?:moto|pulsar)\b/.test(n), que = NOMBRES.find(([, re]) => re.test(n))?.[0] || null;
  if (/\b(?:recuerdame|recordar|quiero comprar|picap|carro|pc|computador|celular|casa|cocina)\b/.test(n)) return null;
  const papel = !!cosa(que)?.papel;
  const propio = ['soat', 'tecno', 'arrastre', 'bujia'].includes(que) || /\bfiltro del? aire\b|\bpastillas de(?: los)? frenos?\b/.test(n); // solo pueden ser de la moto
  const pregunta = /\?/.test(bajo) || /^(?:oye |hola )?(?:aria,? )?(?:y )?(?:cuando|hace cuanto|cuanto|a los cuantos|en cuanto|como|que)\b/.test(n);
  if (pregunta) {
    if (!/\b(?:cuando|hace cuanto|a los cuantos|cuanto (?:le |me )?falta|como (?:va|esta|anda)|que (?:le )?(?:toca|falta|hay)|le toca|(?:en|por) cuanto va|cuantos (?:km|kilometros)|vence|kilometraje)\b/.test(n) || /\b(?:gaste|cuesta|vale|costo)\b/.test(n)) return null;
    return moto || propio || que === 'aceite' ? { ver: que || true } : null;
  }
  if (/\b(?:voy a|tengo que|toca|debo|hay que|quiero|necesito|falta|cancela|no)\b/.test(n) || /(?<!\b(?:de|en|por|esta) (?:la )?)\bmanana\b/.test(n)) return null; // todavía no lo ha hecho
  const cambio = /\bcambi[eéó](?![a-zñáéíóú])/.test(bajo) || /\b(?:cambiaron|puse|pusieron|hice|hicieron)\b/.test(n);
  let km = 0, resto = n;
  for (const re of RE_KM) { const m = n.match(re); if (m) { km = numero(m); resto = n.replace(m[0], ' '); break; } }
  resto = resto.replace(new RegExp(`\\b(?:el )?(?:\\d{1,2}|primero) (?:de )?(?:${MESES.join('|')})(?: (?:de |del )?\\d{4})?\\b`), ' ').replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/, ' ');
  if (papel) {
    if (!moto && !propio) return null;
    if (/\b(?:vence|vencio|hasta)\b/.test(n)) { const v = leerFecha(n, !/\bvencio\b/.test(n)); return v ? { hacer: { que, vence: v }, resto: '' } : null; }
    return PAGO.test(n) ? { hacer: { que, fecha: leerFecha(n, false) || hoy() }, resto } : null;
  }
  if (que && (cambio || SOLO[que]?.test(n)) && (moto || propio || ['aceite', 'pastillas', 'llantas', 'cadena'].includes(que))) return { hacer: { que, ...(km ? { km } : {}), fecha: leerFecha(n, false) || hoy() }, resto };
  if (km >= 100 && !que && (moto || /\bkilometraje\b/.test(n)) && /\b(?:va|van|esta|anda|marca|lleva|kilometraje)\b/.test(n) && !/\b(?:gaste|pague|costo|vale|debo|vend\w*|gasolina|tanque\w*|eche|pesos|lucas)\b/.test(n)) return { hacer: { que: 'km', km }, resto: '' };
  return null;
}
