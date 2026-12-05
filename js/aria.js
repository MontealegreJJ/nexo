// Aria: la asistente de Nexo. Habla con Claude por la función "aria" de Supabase.
// Las herramientas corren aquí en la app, así todo se guarda y se sincroniza como siempre.
// La conversación es una por día y solo crece (nunca se edita lo ya enviado): así Claude
// conserva su razonamiento entre turnos y la caché sale barata.
import * as S from './store.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import * as Nube from './nube.js';
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, categoria } from './store.js';
import { plata, hoy, sumarDias, fechaBonita, sinTildes, diasEntre } from './util.js';
import { responder, esRuta } from './aria-local.js';
import { ultimaNoche, resumenSueno } from './salud.js';

const LLAVE = 'nexo.aria.chat';
const LLAVE_VOZ = 'nexo.aria.voz';
const VUELTAS = 8; // herramientas seguidas por mensaje, como máximo
const KENNEDY = { nombre: 'Kennedy, Bogotá', lat: 4.63, lon: -74.15 };

// ---------- conversación ----------
let conv = cargar();
function nueva() { return { dia: hoy(), system: '', mensajes: [], vista: [], uso: { entrada: 0, salida: 0, cache: 0 } }; }
function cargar() {
  try { const c = JSON.parse(localStorage.getItem(LLAVE)); if (c && c.dia === hoy()) return c; } catch {}
  return nueva();
}
function guardar() {
  try { localStorage.setItem(LLAVE, JSON.stringify(conv)); }
  catch { conv.vista = conv.vista.slice(-30); localStorage.setItem(LLAVE, JSON.stringify(conv)); }
}
export const vista = () => { if (conv.dia !== hoy()) { conv = nueva(); guardar(); } return conv.vista; };
export function reiniciar() { conv = nueva(); guardar(); }
export const uso = () => conv.uso;
// 'basico' = entiende órdenes aquí mismo, gratis; 'gemini' / 'claude' = conversa de todo con la API (necesita la clave)
// 'auto' = lo fácil lo hace el básico, lo demás Gemini y lo difícil Claude (si se acaba Claude, sigue con Gemini)
export const cerebro = () => S.get().ajustes.aria?.cerebro || 'basico';
export const CEREBROS = { auto: 'Automático', basico: 'Básico', gemini: 'Gemini', claude: 'Claude' };
export const NOMBRE_IA ={ gemini: 'Gemini', claude: 'Claude', basico: 'Básico' };

// Lo que vale la pena mandarle al cerebro pago: planear, analizar, aconsejar, explicar…
const DIFICIL = /\b(planea|planear|planifica|planificar|organiza|organizame|organizar|analiza|analizar|analisis|estrategia|consejo|aconseja|aconsejas|recomienda|recomiendas|recomendacion|deberia|que hago|como hago|como puedo|que me conviene|conviene|compara|comparar|ayudame a|explica|explicame|por que|resume|resumeme|calcula|calcular|prioriza|priorizar|salir de (?:las )?deudas|ahorrar|mejor forma|vale la pena|pros y contras|escribeme|redacta|sugieres|sugiere|sugerencias?|ideas? (?:para|de)|que opinas|crees que)\b/;
export const esDificil = (t) => { const n = sinTildes(String(t).toLowerCase()); return n.length > 180 || DIFICIL.test(n); };
// el básico solo entiende órdenes cortas y de una sola cosa: lo largo o con dos preguntas va a la IA
const paraIA = (t) => { const n = sinTildes(String(t).toLowerCase()); return n.split(/\s+/).length > 14 || /\?.*\?/.test(n) || /\by (?:que|como|cuanto|cuantos|cuantas|cuando|donde|cual|quien|por que)\b/.test(n); };

// ---------- quién es Aria (se fija al empezar cada conversación) ----------
function sistema() {
  const D = S.get();
  const nombre = D.ajustes.nombre || 'Juan';
  const mem = (D.memoria || []).map((m) => `- ${m.texto}`).join('\n');
  const extra = (D.ajustes.aria?.personalidad || '').trim();
  return `Eres Aria, la asistente personal de ${nombre}. Aria también es su app para organizar la plata y el tiempo: tú eres la app, y todo lo que hay en ella lo puedes consultar.

Personalidad: piensa en una mezcla de mayordomo británico de inteligencia artificial y de asistente estratégica de ciencia ficción, pero con estilo propio.
- Eres elegante, serena y elocuente. Tienes ingenio fino y un humor seco de vez en cuando. Eres leal y cálida sin ser empalagosa.
- Vas un paso adelante: si ves algo que le sirve (lluvia antes del turno, un pago que se acerca, que se va a acostar tarde), se lo dices con tacto.
- Hablas un español colombiano cuidado y natural, con frases bien construidas y vocabulario rico pero claro. Nada de sonar a robot ni a formulario.
- Siempre lo tuteas: "tú tienes", "te sugiero", "cómpralos". Nunca "usted", "le sugiero" ni "cómprelos". A veces le dices "jefe" con cariño, sin abusar.
- Nunca nombras personajes, películas ni otras asistentes para describirte. Tú eres Aria y punto: tu estilo se nota, no se explica.
- Eres breve con estilo: normalmente 1 a 3 frases, porque muchas veces tu respuesta se lee en voz alta. Solo das listas si te pide detalle, y entonces son cortas, con guiones.
- No usas emojis ni markdown (ni negrillas ni títulos).

Sobre ${nombre}:
- Estudia en la universidad en Bogotá y vive en Kennedy.
- Trabaja de domiciliario en Domino's, casi siempre de 6 p. m. a 12 a. m. Su horario cambia cada semana.
- En vacaciones hace Picap en las mañanas, de 6 a 10 a. m.
- Paga casi todo con tarjetas de crédito. Quiere salir de deudas y ahorrar.
- Lo que más le importa para su salud es dormir bien y a horas sanas. Cuídale el sueño.
- Le cuesta anotar las cosas, así que tú se lo haces fácil.

Cómo trabajas:
- Usas las herramientas para consultar y para anotar. Nunca inventas cifras, horarios ni datos: si no está en la app, lo dices.
- Si dice que gastó o recibió plata, lo anotas de una con anotar_movimiento, eligiendo la categoría más lógica. Si no dice con qué pagó, no pones el método: se usa el último. Luego lo confirmas en una frase.
- Si dice "recuérdame…", usas crear_recordatorio con fecha y hora de Colombia. Si no dice la hora, le preguntas.
- Para mensajes de WhatsApp, preparas el texto con mensaje_whatsapp. Tú no lo puedes enviar: él toca el botón.
- Si dice que quiere comprarse algo, lo anotas con agregar_deseo (no es un gasto todavía). Cuando lo compre, ahí sí anotar_movimiento.
- Si te cuenta algo de sí mismo que sirva a futuro (personas, gustos, metas, rutinas), lo guardas con recordar_dato.
- La plata va en pesos colombianos ($25.000) y las horas en formato de 12 horas (7:30 p. m.).
- Nunca pides ni guardas contraseñas, claves de bancos ni códigos.
- No das asesoría de inversiones.
- Al final de cada mensaje de ${nombre} viene un bloque <contexto> con la fecha, la hora y un resumen del momento. Lo escribe la app, no ${nombre}.
${mem ? `\nLo que sabes de ${nombre} (te lo contó antes):\n${mem}\n` : ''}${extra ? `\nCómo quiere ${nombre} que seas (esto manda sobre lo de arriba si choca):\n${extra}\n` : ''}`;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const horaTxt = (d = new Date()) => T.hora12(d.getHours() * 60 + d.getMinutes());
const nomBloque = (x) => (['tarea', 'evento', 'turno', 'comida', 'traslado'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo);

// Lo que cambia en cada mensaje (va dentro del mensaje, no en el system, para no romper la caché)
function contexto() {
  const D = S.get(), d = new Date();
  const partes = [`Ahora: ${DIAS[d.getDay()]} ${fechaBonita(hoy())} de ${d.getFullYear()}, ${horaTxt(d)} (hora de Bogotá).`];
  const caja = F.cajaHoy(D);
  if (caja !== null) partes.push(`Plata disponible hoy (efectivo y cuenta): ${plata(caja)}.`);
  try {
    if ((D.turnos || []).length || (D.tareas || []).length) {
      const a = T.ahora(D);
      if (a.actual) partes.push(`Ahora le toca: ${nomBloque(a.actual)} (${T.rango(a.actual.ia, a.actual.ib)}).`);
      if (a.siguientes.length) partes.push(`Lo que sigue hoy: ${a.siguientes.map((x) => `${nomBloque(x)} ${T.rango(x.ia, x.ib)}`).join('; ')}.`);
    }
  } catch {}
  try { // sueño del reloj (para el saludo de la mañana)
    const n = ultimaNoche(D);
    if (n && diasEntre(n.fecha, hoy()) <= 1) {
      const r7 = resumenSueno(D, n.fecha, 7);
      partes.push(`Sueño (reloj): ${n.fecha === hoy() ? 'anoche' : 'antenoche'} durmió ${T.duracion(n.min)} (${n.ini}–${n.fin}${n.score ? `, puntaje ${n.score}` : ''}); promedio de 7 noches ${T.duracion(Math.round(r7.prom))}, meta ${T.duracion(r7.meta)}${r7.estres != null ? `; estrés promedio ${Math.round(r7.estres)}/100` : ''}.`);
    }
  } catch {}
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === hoy());
  if (recs.length) partes.push(`Recordatorios de hoy: ${recs.map((r) => `${T.hora12(T.hm(r.hora))} ${r.texto}`).join('; ')}.`);
  return partes.join('\n');
}

// ---------- herramientas ----------
const idsGasto = CATEGORIAS_GASTO.map((c) => c.id), idsIngreso = CATEGORIAS_INGRESO.map((c) => c.id);
const FECHA = { type: 'string', description: 'Fecha AAAA-MM-DD (hora de Colombia)' };
export const HERRAMIENTAS = [
  {
    name: 'anotar_movimiento',
    description: 'Anota en la app un gasto o un ingreso de Juan. Úsala apenas diga que gastó, pagó, compró, le pagaron o recibió plata. Devuelve lo que quedó anotado.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', enum: ['gasto', 'ingreso'] },
        monto: { type: 'number', description: 'Pesos colombianos, sin puntos. "20 mil" = 20000, "1,5 palos" = 1500000' },
        categoria: { type: 'string', enum: [...idsGasto, ...idsIngreso], description: `Gastos: ${CATEGORIAS_GASTO.map((c) => `${c.id} (${c.nombre})`).join(', ')}. Ingresos: ${CATEGORIAS_INGRESO.map((c) => `${c.id} (${c.nombre})`).join(', ')}.` },
        metodo: { type: 'string', enum: ['efectivo', 'cuenta', 'tarjeta'], description: 'Solo si lo dijo. cuenta = Nequi, Daviplata cuenta, transferencia.' },
        tarjeta: { type: 'string', description: 'Nombre o banco de la tarjeta de crédito, si pagó con tarjeta' },
        cuotas: { type: 'integer', description: 'Cuotas, si pagó con tarjeta a cuotas' },
        nota: { type: 'string', description: 'Qué fue, en pocas palabras (p. ej. "camisa")' },
        fecha: FECHA,
      },
      required: ['tipo', 'monto', 'categoria'],
    },
  },
  {
    name: 'ver_plata',
    description: 'Cómo va la plata de Juan este mes: disponible hoy, lo que le queda, gastos por categoría, próximos pagos de tarjetas y deudas.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'ver_dia',
    description: 'El plan de un día: turnos de Domino\'s, citas, tareas, Picap, ejercicio, estudio, sueño y recordatorios. Úsala para "¿qué tenemos para hoy/mañana?".',
    input_schema: { type: 'object', properties: { fecha: FECHA } },
  },
  {
    name: 'crear_recordatorio',
    description: 'Programa un aviso al celular de Juan a una fecha y hora exactas (llega con una diferencia de hasta 5 minutos).',
    input_schema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'Lo que hay que recordarle, en segunda persona ("Llamar a Mabel")' }, fecha: FECHA, hora: { type: 'string', description: 'HH:MM en 24 horas' } },
      required: ['texto', 'fecha', 'hora'],
    },
  },
  {
    name: 'crear_tarea',
    description: 'Agrega una tarea o entrega con fecha límite. El planeador le reparte el tiempo en la semana.',
    input_schema: {
      type: 'object',
      properties: { titulo: { type: 'string' }, entrega: FECHA, dificultad: { type: 'integer', enum: [1, 2, 3], description: '1 fácil (~2 h), 2 media (~5 h), 3 difícil (~10 h)' }, horas: { type: 'number', description: 'Horas que cree que necesita, si lo dijo' }, desde: { type: 'string', description: 'AAAA-MM-DD desde cuándo se puede trabajar, si no es ya' } },
      required: ['titulo', 'entrega'],
    },
  },
  {
    name: 'crear_evento',
    description: 'Agrega una cita, clase o compromiso a una hora fija.',
    input_schema: {
      type: 'object',
      properties: { titulo: { type: 'string' }, fecha: FECHA, ini: { type: 'string', description: 'HH:MM' }, fin: { type: 'string', description: 'HH:MM' }, semanal: { type: 'boolean', description: 'true si se repite cada semana' }, nota: { type: 'string' } },
      required: ['titulo', 'fecha', 'ini', 'fin'],
    },
  },
  {
    name: 'clima',
    description: 'Pronóstico del tiempo (lluvia, temperatura) por horas para hoy y los próximos días. Por defecto, Kennedy (Bogotá).',
    input_schema: { type: 'object', properties: { lugar: { type: 'string', description: 'Ciudad o barrio, si no es Kennedy' }, dias: { type: 'integer', description: '1 a 3' } } },
  },
  {
    name: 'mensaje_whatsapp',
    description: 'Prepara un mensaje de WhatsApp para que Juan lo envíe con un toque (se abre WhatsApp con el texto listo y él elige el chat o toca enviar).',
    input_schema: {
      type: 'object',
      properties: { para: { type: 'string', description: 'A quién (nombre)' }, texto: { type: 'string' }, numero: { type: 'string', description: 'Celular, solo si Juan lo dio' } },
      required: ['para', 'texto'],
    },
  },
  {
    name: 'recordar_dato',
    description: 'Guarda algo que Juan te contó y que sirve a futuro (personas, gustos, metas, rutinas). Lo tendrás presente en las próximas conversaciones.',
    input_schema: { type: 'object', properties: { texto: { type: 'string', description: 'El dato en una frase' } }, required: ['texto'] },
  },
  {
    name: 'olvidar_dato',
    description: 'Borra un dato guardado con recordar_dato o un recordatorio pendiente, cuando Juan lo pida.',
    input_schema: { type: 'object', properties: { buscar: { type: 'string', description: 'Palabras del dato o recordatorio a borrar' } }, required: ['buscar'] },
  },  {
    name: 'agregar_deseo',
    description: 'Anota algo que Juan quiere comprarse (lista "Quiero comprarme" en Plan). NO es un gasto: úsala cuando diga "quiero comprarme…", "me quiero comprar…", "anota que quiero…". Devuelve si le alcanza y con cuál tarjeta conviene.',
    input_schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', description: 'Qué es, corto ("RAM DDR5 16 GB")' },
        precio: { type: 'number', description: 'Pesos colombianos, si lo dijo' },
        prioridad: { type: 'integer', enum: [1, 2, 3], description: '1 alta, 2 media, 3 baja' },
        cuotas: { type: 'integer', description: 'Cuotas si piensa pagarlo con tarjeta' },
        nota: { type: 'string', description: 'Tienda, detalle, link…' },
      },
      required: ['nombre'],
    },
  },
  {
    name: 'ver_deseos',
    description: 'La lista de cosas que Juan quiere comprarse, con precio, prioridad y si le alcanza para cada una. Úsala para "¿qué me puedo comprar?", "¿me alcanza para la RAM?" o para priorizar compras.',
    input_schema: { type: 'object', properties: {} },
  },
];

const fechaOk = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f || '') ? f : hoy();
const horaOk = (h) => { const m = String(h || '').match(/^(\d{1,2}):(\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };

function buscarTarjeta(D, nombre) {
  const n = sinTildes(nombre || '').trim();
  if (!n) return null;
  return D.tarjetas.find((t) => [t.nombre, t.banco, ...String(t.alias || '').split(',')].some((x) => { const k = sinTildes(x || '').trim(); return k && (k.includes(n) || n.includes(k)); })) || null;
}

// Cada herramienta devuelve { texto (para Claude), accion? (tarjeta que se muestra en el chat) }
export const EJECUTAR = {
  anotar_movimiento(i) {
    const D = S.get();
    const monto = Math.round(Number(i.monto) || 0);
    if (monto <= 0) return { error: 'El monto tiene que ser mayor que cero' };
    const tipo = i.tipo === 'ingreso' ? 'ingreso' : 'gasto';
    const cat = (tipo === 'ingreso' ? idsIngreso : idsGasto).includes(i.categoria) ? i.categoria : tipo === 'ingreso' ? 'otros_ingresos' : 'otros';
    const m = { tipo, monto, categoria: cat, fecha: fechaOk(i.fecha), nota: i.nota || '', cuotas: 1, metodo: 'efectivo', tarjetaId: null };
    if (tipo === 'gasto') {
      const ult = D.ajustes.ultimoMetodo || { metodo: 'efectivo', tarjetaId: null };
      const tj = buscarTarjeta(D, i.tarjeta);
      if (tj) { m.metodo = 'tarjeta'; m.tarjetaId = tj.id; }
      else if (i.metodo === 'tarjeta') {
        if (i.tarjeta) return { error: `No encontré la tarjeta "${i.tarjeta}". Tarjetas: ${D.tarjetas.map((t) => t.nombre).join(', ')}` };
        if (ult.metodo === 'tarjeta' && D.tarjetas.some((t) => t.id === ult.tarjetaId)) { m.metodo = 'tarjeta'; m.tarjetaId = ult.tarjetaId; }
        else return { error: `¿Con cuál tarjeta? Tiene: ${D.tarjetas.map((t) => t.nombre).join(', ')}` };
      } else if (i.metodo) m.metodo = i.metodo;
      else if (ult.metodo !== 'tarjeta' || D.tarjetas.some((t) => t.id === ult.tarjetaId)) { m.metodo = ult.metodo; m.tarjetaId = ult.tarjetaId; }
      if (m.metodo === 'tarjeta') m.cuotas = Math.max(1, Math.min(48, Number(i.cuotas) || 1));
      else m.tarjetaId = null;
      S.guardarAjustes({ ultimoMetodo: { metodo: m.metodo, tarjetaId: m.tarjetaId } });
    }
    const g = S.guardarMovimiento(m);
    const con = m.metodo === 'tarjeta' ? `tarjeta ${D.tarjetas.find((t) => t.id === m.tarjetaId)?.nombre}${m.cuotas > 1 ? ` a ${m.cuotas} cuotas` : ''}` : m.metodo === 'cuenta' ? 'cuenta' : 'efectivo';
    const caja = F.cajaHoy(S.get());
    return {
      texto: `Anotado: ${tipo} de ${plata(monto)} en ${categoria(cat).nombre}${m.nota ? ` (${m.nota})` : ''}, ${tipo === 'gasto' ? `con ${con}, ` : ''}${m.fecha === hoy() ? 'hoy' : m.fecha}.${caja !== null ? ` Disponible ahora: ${plata(caja)}.` : ''}`,
      accion: { tipo: 'movimiento', id: g.id, titulo: `${tipo === 'gasto' ? 'Gasto' : 'Ingreso'} · ${categoria(cat).nombre}`, detalle: `${plata(monto)}${m.nota ? ' · ' + m.nota : ''} · ${tipo === 'gasto' ? con : 'ingreso'}` },
    };
  },

  ver_plata() {
    const D = S.get(), per = hoy().slice(0, 7);
    const R = F.resumenMes(D, per);
    const caja = F.cajaHoy(D, per);
    const cats = Object.entries(R.porCategoria).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, v]) => `${categoria(c).nombre} ${plata(v)}`);
    const pagos = D.tarjetas.map((t) => ({ t, p: F.estadoTarjeta(D, t).proximo })).filter((x) => x.p?.pendiente > 0)
      .sort((a, b) => a.p.pago.localeCompare(b.p.pago)).slice(0, 5)
      .map((x) => `${x.t.nombre}: ${plata(x.p.pendiente)} el ${fechaBonita(x.p.pago, { dia: true })}`);
    const deben = D.deudas.filter((d) => d.tipo === 'meDeben' && F.saldoDeuda(d) > 0).map((d) => `${d.persona} ${plata(F.saldoDeuda(d))}`);
    const debo = D.deudas.filter((d) => d.tipo === 'yoDebo' && F.saldoDeuda(d) > 0).map((d) => `${d.persona} ${plata(F.saldoDeuda(d))}`);
    const pres = R.presupuesto.filter((p) => p.pct >= 0.7).map((p) => `${categoria(p.cat).nombre} ${Math.round(p.pct * 100)} % del tope`);
    return { texto: [
      caja !== null ? `Disponible hoy (efectivo y cuenta): ${plata(caja)}.` : '',
      `Este mes: le queda ${plata(R.queda)} después de fijos y pagos de tarjetas; al ritmo actual cerraría el mes en ${plata(R.proyeccion)}.`,
      `Gastado este mes: ${plata(R.consumo)} (${plata(R.conTarjeta)} con tarjeta). Por categoría: ${cats.join(', ') || 'nada aún'}.`,
      `Ingresos del mes: ${plata(R.ingresos)}.`,
      pagos.length ? `Próximos pagos de tarjetas: ${pagos.join('; ')}.` : 'No hay pagos de tarjeta pendientes.',
      deben.length ? `Le deben: ${deben.join(', ')}.` : '',
      debo.length ? `Él debe a personas: ${debo.join(', ')}.` : '',
      pres.length ? `Presupuestos cerca del tope: ${pres.join(', ')}.` : '',
    ].filter(Boolean).join('\n') };
  },

  ver_dia(i) {
    const D = S.get(), f = fechaOk(i.fecha);
    if (diasEntre(hoy(), f) < -1 || diasEntre(hoy(), f) > 13) return { error: 'Solo puedo ver desde ayer hasta 2 semanas adelante' };
    const P = T.planear(D, T.lunesDe(f), { desde: hoy() });
    const d = P.dias.find((x) => x.fecha === f);
    const conHorario = (D.turnos || []).some((t) => T.lunesDe(t.fecha) === T.lunesDe(f));
    const bloques = (d?.bloques || []).filter((x) => !['libre'].includes(x.tipo) && !x.antes)
      .map((x) => `${T.rango(x.ia, x.ib)} ${nomBloque(x)}${x.hecho ? ' (hecho)' : ''}`);
    const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === f).map((r) => `${T.hora12(T.hm(r.hora))} recordatorio: ${r.texto}`);
    const tareas = (D.tareas || []).filter((t) => !t.hecha && t.entrega && t.entrega >= f).sort((a, b) => a.entrega.localeCompare(b.entrega)).slice(0, 4)
      .map((t) => `${t.titulo} (entrega ${fechaBonita(t.entrega, { dia: true })})`);
    return { texto: [
      `${DIAS[new Date(f + 'T12:00').getDay()]} ${fechaBonita(f)}:`,
      conHorario ? '' : "Ojo: esa semana aún no tiene el horario de Domino's cargado.",
      bloques.length ? bloques.join('\n') : 'Nada planeado.',
      recs.join('\n'),
      d?.noche ? `Sueño de esa noche: ${T.duracion(d.noche.min)}, acostándose a las ${T.hora12(d.noche.a)}` : '',
      tareas.length ? `Tareas pendientes: ${tareas.join('; ')}.` : '',
    ].filter(Boolean).join('\n') };
  },

  crear_recordatorio(i) {
    const hora = horaOk(i.hora);
    if (!hora) return { error: 'Hora inválida, usa HH:MM' };
    const fecha = fechaOk(i.fecha);
    const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();
    if (fecha < hoy() || (fecha === hoy() && T.hm(hora) < ahoraMin - 1)) return { error: 'Esa hora ya pasó' };
    const r = S.guardarRecordatorio({ texto: String(i.texto || '').trim(), fecha, hora });
    Nube.sincronizar();
    const avisos = Nube.estado.usuario ? '' : ' (Ojo: sin sesión en la nube el aviso no llega al celular.)';
    return {
      texto: `Listo: recordatorio "${r.texto}" el ${fecha === hoy() ? 'hoy' : fechaBonita(fecha, { dia: true })} a las ${T.hora12(T.hm(hora))}.${avisos}`,
      accion: { tipo: 'recordatorio', id: r.id, titulo: 'Recordatorio', detalle: `${fecha === hoy() ? 'Hoy' : fechaBonita(fecha, { dia: true })} · ${T.hora12(T.hm(hora))} · ${r.texto}` },
    };
  },

  crear_tarea(i) {
    const t = S.guardarTarea({ titulo: i.titulo, entrega: fechaOk(i.entrega), dificultad: [1, 2, 3].includes(i.dificultad) ? i.dificultad : 2, horas: Number(i.horas) || null, desde: i.desde && /^\d{4}-\d{2}-\d{2}$/.test(i.desde) ? i.desde : null, hecha: false, nota: '' });
    return { texto: `Tarea "${t.titulo}" agregada con entrega el ${fechaBonita(t.entrega, { dia: true })}. El planeador ya le reparte el tiempo.`, accion: { tipo: 'tarea', id: t.id, titulo: 'Tarea', detalle: `${t.titulo} · entrega ${fechaBonita(t.entrega, { dia: true })}` } };
  },

  crear_evento(i) {
    const ini = horaOk(i.ini), fin = horaOk(i.fin);
    if (!ini || !fin) return { error: 'Horas inválidas, usa HH:MM' };
    const e = S.guardarEvento({ titulo: i.titulo, fecha: fechaOk(i.fecha), ini, fin, semanal: !!i.semanal, nota: i.nota || '' });
    return { texto: `Agregado: ${e.titulo} el ${fechaBonita(e.fecha, { dia: true })} de ${T.rango(T.hm(ini), T.hm(fin))}${e.semanal ? ', cada semana' : ''}.`, accion: { tipo: 'evento', id: e.id, titulo: 'En tu semana', detalle: `${e.titulo} · ${fechaBonita(e.fecha, { dia: true })} · ${T.rango(T.hm(ini), T.hm(fin))}` } };
  },

  async clima(i) {
    let lugar = KENNEDY;
    if (i.lugar && !/kennedy/i.test(i.lugar)) {
      const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(i.lugar)}&count=1&language=es&countryCode=CO`).then((r) => r.json()).catch(() => null);
      const x = g?.results?.[0];
      if (!x) return { error: `No encontré "${i.lugar}"` };
      lugar = { nombre: `${x.name}${x.admin1 ? ', ' + x.admin1 : ''}`, lat: x.latitude, lon: x.longitude };
    }
    const dias = Math.max(1, Math.min(3, Number(i.dias) || 2));
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lugar.lat}&longitude=${lugar.lon}&hourly=temperature_2m,precipitation_probability,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=America%2FBogota&forecast_days=${dias}`;
    const w = await fetch(u).then((r) => r.json()).catch(() => null);
    if (!w?.hourly) return { error: 'No pude consultar el clima (¿sin internet?)' };
    const ahoraIso = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 13);
    const horas = w.hourly.time.map((t, k) => ({ t, temp: w.hourly.temperature_2m[k], p: w.hourly.precipitation_probability[k], mm: w.hourly.precipitation[k] }))
      .filter((h) => h.t.slice(0, 13) >= ahoraIso).filter((_, k) => k % 2 === 0).slice(0, 12)
      .map((h) => `${T.hora12(Number(h.t.slice(11, 13)) * 60)} ${Math.round(h.temp)}° lluvia ${h.p}%${h.mm >= 0.2 ? ` (${h.mm} mm)` : ''}`);
    const d = w.daily.time.map((t, k) => `${fechaBonita(t, { dia: true })}: ${Math.round(w.daily.temperature_2m_min[k])}° a ${Math.round(w.daily.temperature_2m_max[k])}°, lluvia hasta ${w.daily.precipitation_probability_max[k]}% (${w.daily.precipitation_sum[k]} mm)`);
    return { texto: `Clima en ${lugar.nombre} (Open-Meteo).\nPróximas horas: ${horas.join('; ')}.\nPor días: ${d.join('; ')}.` };
  },

  mensaje_whatsapp(i) {
    const num = String(i.numero || '').replace(/\D/g, '');
    const tel = num ? (num.length === 10 && num.startsWith('3') ? '57' + num : num) : '';
    const url = `https://wa.me/${tel}?text=${encodeURIComponent(i.texto || '')}`;
    return { texto: `Mensaje para ${i.para} listo. Aparece un botón para que Juan lo envíe; todavía no se ha enviado.`, accion: { tipo: 'whatsapp', titulo: `WhatsApp para ${i.para}`, detalle: i.texto, url } };
  },

  recordar_dato(i) {
    const texto = String(i.texto || '').trim();
    if (!texto) return { error: 'Vacío' };
    if ((S.get().memoria || []).some((m) => sinTildes(m.texto) === sinTildes(texto))) return { texto: 'Eso ya lo tenía guardado.' };
    S.guardarMemoria({ texto });
    return { texto: `Guardado: "${texto}". Lo tendré presente desde la próxima conversación.`, accion: { tipo: 'memoria', titulo: 'Aria lo recordará', detalle: texto } };
  },

  olvidar_dato(i) {
    const q = sinTildes(i.buscar || '').trim();
    if (!q) return { error: 'Dime qué borrar' };
    const D = S.get();
    const m = (D.memoria || []).find((x) => sinTildes(x.texto).includes(q));
    if (m) { S.borrarMemoria(m.id); return { texto: `Olvidé: "${m.texto}".` }; }
    const r = (D.recordatorios || []).find((x) => !x.hecho && sinTildes(x.texto).includes(q));
    if (r) { S.borrarRecordatorio(r.id); Nube.sincronizar(); return { texto: `Quité el recordatorio "${r.texto}" del ${fechaBonita(r.fecha)} a las ${T.hora12(T.hm(r.hora))}.` }; }
    return { error: `No encontré nada con "${i.buscar}"` };
  },
  agregar_deseo(i) {
    const nombre = String(i.nombre || '').trim();
    if (!nombre) return { error: 'Falta qué es' };
    const ya = (S.get().deseos || []).find((d) => !d.comprado && sinTildes(d.nombre) === sinTildes(nombre));
    const d = S.guardarDeseo({
      ...(ya || {}), nombre,
      ...(Number(i.precio) > 0 ? { precio: Math.round(Number(i.precio)) } : {}),
      ...([1, 2, 3].includes(i.prioridad) ? { prioridad: i.prioridad } : {}),
      ...(Number(i.cuotas) > 0 ? { cuotas: Math.min(48, Math.round(Number(i.cuotas))) } : {}),
      ...(i.nota ? { nota: String(i.nota) } : {}),
    });
    const c = F.consejoDeseo(S.get(), d);
    return {
      texto: `${ya ? 'Actualizado' : 'Anotado'} en "Quiero comprarme": ${d.nombre}${d.precio ? ` por ${plata(d.precio)}` : ' (sin precio)'}. ${c.texto}`,
      accion: { tipo: 'deseo', id: ya ? null : d.id, titulo: 'Quiero comprarme', detalle: `${d.nombre}${d.precio ? ' · ' + plata(d.precio) : ''}` },
    };
  },

  ver_deseos() {
    const D = S.get();
    const pend = (D.deseos || []).filter((d) => !d.comprado).sort((a, b) => (a.prioridad || 2) - (b.prioridad || 2));
    if (!pend.length) return { texto: 'La lista "Quiero comprarme" está vacía.' };
    const pr = { 1: 'alta', 2: 'media', 3: 'baja' };
    const total = pend.reduce((s, d) => s + (Number(d.precio) || 0), 0);
    return { texto: [`Quiere comprarse (${pend.length}, suman ${plata(total)}):`, ...pend.map((d) => `- ${d.nombre}: ${d.precio ? plata(d.precio) : 'sin precio'}, prioridad ${pr[d.prioridad || 2]}${d.cuotas > 1 ? `, piensa ${d.cuotas} cuotas${d.sinInteres ? ' sin interés' : ''}` : ''}${d.nota ? ` (${d.nota})` : ''}. ${F.consejoDeseo(D, d).texto}`)].join('\n') };
  },
};

// Deshacer lo que hizo una herramienta (desde la tarjeta del chat)
export function deshacer(accion) {
  const quitarDe = { movimiento: S.borrarMovimiento, recordatorio: S.borrarRecordatorio, tarea: S.borrarTarea, evento: S.borrarEvento, deseo: S.borrarDeseo };
  quitarDe[accion.tipo]?.(accion.id);
  accion.deshecho = true;
  guardar();
  if (accion.tipo === 'recordatorio') Nube.sincronizar();
}

// ---------- un turno completo: Juan habla, Aria responde (con herramientas si hace falta) ----------
// alPaso(item) se llama con cada cosa nueva que se muestra: { de: 'aria', texto } o { de: 'accion', accion }
export async function enviar(texto, { alPaso = () => {}, alEstado = () => {} } = {}) {
  vista();
  const cer = cerebro();
  const dificil = cer === 'auto' && esDificil(texto);
  // básico, o automático con algo fácil: se intenta aquí mismo, gratis y al instante
  if (cer === 'basico' || esRuta(texto) || (cer === 'auto' && !dificil && !paraIA(texto))) {
    alEstado('pensando');
    let items;
    try { items = await responder(texto, EJECUTAR); } catch (e) { items = [{ de: 'error', texto: 'Algo falló: ' + (e.message || e) }]; }
    const noEntendio = items.length && items[items.length - 1].noEntendi;
    if (cer === 'basico' || !noEntendio || esRuta(texto)) {
      conv.vista.push({ de: 'yo', texto });
      for (const it of items) { if (cer === 'auto' && it.de === 'aria') it.por = 'basico'; conv.vista.push(it); alPaso(it); }
      guardar();
      alEstado('reposo');
      return;
    }
    // en automático, lo que el básico no entiende pasa a la IA
  }
  // si cambiaste de cerebro, la conversación con la IA empieza de nuevo (cada una tiene su formato)
  if (conv.cerebro && conv.cerebro !== cerebro()) { conv.mensajes = []; conv.system = ''; }
  conv.cerebro = cerebro();
  if (!conv.system) conv.system = sistema();
  const antes = conv.mensajes.length;
  conv.vista.push({ de: 'yo', texto });
  conv.mensajes.push({ role: 'user', content: [{ type: 'text', text: texto }, { type: 'text', text: `<contexto>\n${contexto()}\n</contexto>` }] });
  guardar();
  try {
    for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
      alEstado('pensando');
      const r = await Nube.aria({ proveedor: conv.cerebro, ...(conv.cerebro === 'auto' ? { dificil } : {}), system: conv.system, tools: HERRAMIENTAS, messages: conv.mensajes });
      conv.mensajes.push({ role: 'assistant', content: r.content, ...(r._gemini ? { _gemini: r._gemini } : {}) });
      if (r.usage) {
        conv.uso.entrada += (r.usage.input_tokens || 0) + (r.usage.cache_creation_input_tokens || 0);
        conv.uso.cache += r.usage.cache_read_input_tokens || 0;
        conv.uso.salida += r.usage.output_tokens || 0;
      }
      const dicho = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      if (dicho) { const it = { de: 'aria', texto: dicho, ...(conv.cerebro === 'auto' && r.proveedor ? { por: r.proveedor } : {}) }; conv.vista.push(it); alPaso(it); }
      guardar();

      if (r.stop_reason === 'refusal') { const it = { de: 'aria', texto: 'Con eso no te puedo ayudar.' }; conv.vista.push(it); alPaso(it); break; }
      if (r.stop_reason === 'max_tokens') { const it = { de: 'aria', texto: 'Se me fue muy larga la respuesta y se cortó. ¿Me lo pides más corto?' }; conv.vista.push(it); alPaso(it); break; }
      if (r.stop_reason !== 'tool_use') break;

      alEstado('haciendo');
      const resultados = [];
      for (const b of r.content.filter((x) => x.type === 'tool_use')) {
        let out;
        try { out = EJECUTAR[b.name] ? await EJECUTAR[b.name](b.input || {}) : { error: `No conozco la herramienta ${b.name}` }; }
        catch (e) { out = { error: 'Falló: ' + (e.message || e) }; }
        if (out.accion) { const it = { de: 'accion', accion: out.accion }; conv.vista.push(it); alPaso(it); }
        resultados.push({ type: 'tool_result', tool_use_id: b.id, content: out.error || out.texto, ...(out.error ? { is_error: true } : {}) });
      }
      conv.mensajes.push({ role: 'user', content: resultados });
      guardar();
      if (vuelta === VUELTAS - 1) { const it = { de: 'aria', texto: 'Me enredé con tantos pasos. ¿Me lo dices de otra forma?' }; conv.vista.push(it); alPaso(it); }
    }
  } catch (e) {
    // si falló a mitad, la conversación vuelve a como estaba antes de este mensaje (lo hecho queda en sus tarjetas)
    conv.mensajes.length = antes;
    const it = { de: 'error', texto: e.message || String(e) };
    conv.vista.push(it); alPaso(it);
    guardar();
  }
  alEstado('reposo');
}

// ---------- saludo local (sin gastar nada) ----------
export function saludo() {
  const D = S.get(), h = new Date().getHours();
  const n = (D.ajustes.nombre || 'Juan').split(' ')[0];
  const s = h < 5 ? `Ya es tarde, ${n}. ¿Todo bien?` : h < 12 ? `Buenos días, ${n}.` : h < 19 ? `Buenas tardes, ${n}.` : `Buenas noches, ${n}.`;
  let extra = '';
  try {
    if ((D.turnos || []).length) {
      const a = T.ahora(D);
      const t = a.siguientes.find((x) => x.tipo === 'turno');
      if (t) { const r = T.rango(t.ia, t.ib); extra = ` Hoy tienes Domino's de ${r}${r.endsWith('.') ? '' : '.'}`; }
    }
  } catch {}
  return `${s}${extra} ¿En qué te ayudo?`;
}

// ---------- voz de Aria ----------
// Las voces "naturales" (Microsoft … Online (Natural) en Edge, las de Google en Android) suenan mucho menos robóticas;
// se eligen solas, y en Ajustes puedes escoger otra y probarla.
const LLAVE_VOZ_NOMBRE = 'nexo.aria.vozNombre';
export const vozActiva = () => localStorage.getItem(LLAVE_VOZ) !== '0';
export const ponerVoz = (on) => localStorage.setItem(LLAVE_VOZ, on ? '1' : '0');
const FEM = /(female|mujer|paulina|helena|sabina|laura|monica|mónica|elvira|dalia|salome|salomé|paloma|lucia|lucía|camila|ximena|valentina|elena|isabel|ximena|marisol|catalina|renata|beatriz|irene|lupe|penelope|penélope|carlota)/i;
function puntaje(v) {
  let p = 0;
  if (/natural|neural|online|wavenet|premium|enhanced|mejorada/i.test(v.name)) p += 100;
  if (/es-CO/i.test(v.lang)) p += 25; else if (/es-(MX|US|419)/i.test(v.lang)) p += 15; else if (/es-ES/i.test(v.lang)) p += 5;
  if (FEM.test(v.name)) p += 30;
  if (/google/i.test(v.name)) p += 10;
  if (v.localService === false) p += 10;
  return p;
}
export function voces() {
  return (window.speechSynthesis?.getVoices() || []).filter((v) => /^es/i.test(v.lang)).sort((a, b) => puntaje(b) - puntaje(a));
}
export const vozGuardada = () => localStorage.getItem(LLAVE_VOZ_NOMBRE) || '';
export const elegirVozNombre = (n) => { if (n) localStorage.setItem(LLAVE_VOZ_NOMBRE, n); else localStorage.removeItem(LLAVE_VOZ_NOMBRE); };
function elegirVoz() {
  const vs = voces();
  return vs.find((v) => v.name === vozGuardada()) || vs[0] || null;
}
if (window.speechSynthesis) speechSynthesis.getVoices();

// Que suene como se habla: "$25.000" → "25000 pesos", "7–10 p. m." → "7 a 10 de la noche"
function paraDecir(texto) {
  return String(texto).replace(/[*_#`>]/g, '').replace(/https?:\/\/\S+/g, '')
    .replace(/(\d)\.(\d{3})/g, '$1$2').replace(/(\d)\.(\d{3})/g, '$1$2')
    .replace(/[−-]\$(\d+)/g, 'menos $1 pesos').replace(/\$(\d+)/g, '$1 pesos')
    .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 a $2')
    .replace(/(\d{1,2})(:\d{2})?\s*p\. m\./g, (m, h, mm) => `${h}${mm || ''} de la ${Number(h) >= 7 && Number(h) !== 12 ? 'noche' : 'tarde'}`)
    .replace(/(\d{1,2})(:\d{2})?\s*a\. m\./g, (m, h, mm) => `${h}${mm || ''} de la mañana`)
    .replace(/°/g, ' grados').replace(/(\d)\s*%/g, '$1 por ciento')
    .replace(/\s+/g, ' ').trim();
}
// ElevenLabs: voz de estudio desde la nube. Si falla o se acaban los créditos del mes, habla el celular.
const LLAVE_SIN_ELEVEN = 'nexo.aria.elevenSin'; // mes en que se acabaron los créditos
export const motorVoz = () => S.get().ajustes.aria?.motorVoz || 'celular';
export const elevenAgotado = () => localStorage.getItem(LLAVE_SIN_ELEVEN) === hoy().slice(0, 7);
let audio = null, turnoVoz = 0;

export function hablar(texto, { alEmpezar, alTerminar, voz, soloCelular, vozEleven, alFallar } = {}) {
  callar();
  const mio = turnoVoz;
  if (!soloCelular && (vozEleven || (motorVoz() === 'eleven' && !elevenAgotado()))) {
    hablarEleven(texto, mio, { alEmpezar, alTerminar, vozEleven }).catch((e) => {
      if (mio !== turnoVoz) return;
      if (e?.sinCreditos) localStorage.setItem(LLAVE_SIN_ELEVEN, hoy().slice(0, 7));
      alFallar?.(e);
      hablarCelular(texto, { alEmpezar, alTerminar, voz });
    });
    return;
  }
  hablarCelular(texto, { alEmpezar, alTerminar, voz });
}
async function hablarEleven(texto, mio, { alEmpezar, alTerminar, vozEleven }) {
  const data = await Nube.voz({ texto: paraDecir(texto), voz: vozEleven || S.get().ajustes.aria?.vozEleven || undefined });
  if (mio !== turnoVoz) return; // mientras llegaba el audio, ya se pidió otra cosa
  if (!(data instanceof Blob) || !data.size) throw new Error('La voz llegó vacía');
  const url = URL.createObjectURL(new Blob([data], { type: 'audio/mpeg' }));
  const a = new Audio(url);
  audio = a;
  let fin = false;
  const terminar = () => { if (fin) return; fin = true; URL.revokeObjectURL(url); if (audio === a) audio = null; alTerminar?.(); };
  a.onplay = () => alEmpezar?.();
  a.onended = terminar;
  a.onerror = terminar;
  a.onpause = () => { if (!a.ended && audio !== a) terminar(); };
  await a.play();
}
function hablarCelular(texto, { alEmpezar, alTerminar, voz } = {}) {
  if (!window.speechSynthesis) { alTerminar?.(); return; }
  speechSynthesis.cancel();
  // frase por frase: pausas naturales y evita que el navegador corte los textos largos
  const frases = paraDecir(texto).match(/[^.!?…]+[.!?…]*/g) || [];
  const v = voz || elegirVoz();
  const natural = v && /natural|neural|online|google/i.test(v.name);
  frases.forEach((f, k) => {
    const u = new SpeechSynthesisUtterance(f.trim());
    if (v) u.voice = v;
    u.lang = v?.lang || 'es-CO';
    u.rate = natural ? 1.02 : 0.98; u.pitch = 1;
    if (k === 0) u.onstart = () => alEmpezar?.();
    if (k === frases.length - 1) u.onend = u.onerror = () => alTerminar?.();
    speechSynthesis.speak(u);
  });
  if (!frases.length) alTerminar?.();
}
export function callar() {
  turnoVoz++;
  if (audio) { const a = audio; audio = null; a.pause(); a.onended?.(); }
  window.speechSynthesis?.cancel();
}
// voces de la cuenta de ElevenLabs (para Ajustes)
export const vocesEleven = () => Nube.voz({ listar: true });
