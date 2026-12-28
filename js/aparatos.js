// Los aparatos de Juan: si están prendidos, cuánta carga tienen y dónde están. Lo usan la app y la función "reloj" (sin IA).
// filas: las de nexo_aparatos. Cada aparato da señales solo; el que se calla está apagado o sin internet, y no hay cómo saber cuál.
import { sinTildes } from './util.js';

export const APARATOS = [
  { id: 'reloj', nombre: 'Reloj', el: 'el reloj', calla: 90, re: /\breloj\b/ },
  { id: 'celular', nombre: 'Celular', el: 'el celular', calla: 90, re: /\b(cel|celu|celular|telefono|a56)\b/ },
  { id: 'casa', nombre: 'PhoneBox', el: 'el PhoneBox', calla: 6, fijo: true, re: /\b(phone ?box|fone ?box|moto g\w*)\b/ },
  { id: 'pc', nombre: 'PC', el: 'el PC', calla: 3, fijo: true, enchufado: true, re: /\b(pc|compu|computador|computadora)\b/ },
];

const metros = (a, b) => { const k = Math.PI / 180, x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k), y = (b.lat - a.lat) * k; return 6371000 * Math.hypot(x, y); };
export const hace = (min) => (min < 2 ? 'hace un momento' : min < 60 ? `hace ${Math.round(min)} minutos` : min < 1440 ? `hace ${Math.round(min / 60)} ${Math.round(min / 60) === 1 ? 'hora' : 'horas'}` : `hace ${Math.round(min / 1440)} ${Math.round(min / 1440) === 1 ? 'día' : 'días'}`);

/** [{id, nombre, el, estado: 'prendido'|'apagado'|'callado'|'nunca', bateria, cargando, donde, desde, lat, lon}] */
export function estado(filas, ahora = Date.now()) {
  const casa = (filas || []).find((f) => f.aparato === 'casa' && f.lat != null);
  return APARATOS.map((a) => {
    const f = (filas || []).find((x) => x.aparato === a.id);
    if (!f) return { ...a, estado: 'nunca', donde: '' };
    const min = Math.max(0, (ahora - Date.parse(f.visto)) / 60000), prendido = !f.apagado && min <= a.calla;
    const enCasa = a.fijo || (casa && f.lat != null && metros(casa, f) < 150);
    return { ...a, estado: f.apagado ? 'apagado' : prendido ? 'prendido' : 'callado', min, bateria: a.enchufado ? null : f.bateria ?? null, cargando: !!f.cargando && prendido,
      donde: enCasa ? 'en la casa' : f.lugar || '', desde: !a.fijo && f.lugar_t ? Math.max(0, (ahora - Date.parse(f.lugar_t)) / 60000) : 0, lat: a.fijo ? null : f.lat ?? null, lon: a.fijo ? null : f.lon ?? null };
  });
}

const como = (x) => (x.estado === 'prendido' ? 'está prendido' : x.estado === 'apagado' ? `se apagó ${hace(x.min)}` : `no da señales desde ${hace(x.min)}: está apagado o sin internet`);
const carga = (x) => (x.bateria == null ? '' : `${x.estado === 'prendido' ? 'tiene' : 'tenía'} ${x.bateria} % de carga${x.cargando ? ' y está cargando' : ''}`);
const lugar = (x) => (!x.donde ? '' : `${x.estado === 'prendido' && x.desde < 60 ? 'está' : 'estaba'} ${/^en /.test(x.donde) ? x.donde : 'en ' + x.donde}${x.desde >= 60 ? ` ${hace(x.desde)}` : ''}`);

const RE_LUGAR = /\b(donde (esta|estan|quedo|deje|anda)|ubicacion)\b/, RE_CARGA = /\b(carga|cargado|cargando|bateria|pila)\b/, RE_VIVO = /\b(se (?:apago|prendio)|prendid[oa]s?|encendid[oa]s?|apagad[oa]s?|conectad[oa]s?)\b/;
const RE_TODOS = /\b(mis (aparatos|dispositivos|equipos)|(los|todos los) (aparatos|dispositivos|equipos)|estado de (los|mis))\b/;

/** "¿Cuánta carga tiene el reloj?", "¿dónde está mi celular?", "¿el PC está prendido?", "¿cómo están mis aparatos?". null = no pregunta eso. */
export function responder(texto, filas, ahora = Date.now()) {
  const t = sinTildes(String(texto || '')).toLowerCase().replace(/[¿?¡!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > 90 || /\b(recuerdame|recordar|gaste|compre|pague|anota|abre|abrir|pon|cierra)\b/.test(t)) return null;
  const q = { lugar: RE_LUGAR.test(t), carga: RE_CARGA.test(t), vivo: RE_VIVO.test(t) }, todos = RE_TODOS.test(t);
  if (!q.lugar && !q.carga && !q.vivo && !(todos && /\b(estado|como (estan|van))\b/.test(t))) return null;
  const E = estado(filas, ahora), pedidos = todos ? E : E.filter((x) => x.re.test(t));
  if (!pedidos.length) return null;
  const sabidos = pedidos.filter((x) => x.estado !== 'nunca');
  if (!sabidos.length) return todos ? 'Todavía ningún aparato me ha contado cómo está.' : `Todavía no sé nada ${('de ' + pedidos[0].el).replace('de el ', 'del ')}: le falta la versión nueva de Aria.`;
  return sabidos.map((x) => {
    const ps = todos ? [como(x), carga(x)] : [q.vivo || x.estado !== 'prendido' ? como(x) : '', q.carga ? carga(x) || (x.enchufado ? 'va siempre enchufado' : '') : '', q.lugar ? lugar(x) || 'no me ha dicho dónde está' : ''];
    const s = ps.filter(Boolean).join(', ');
    return `${x.el[0].toUpperCase()}${x.el.slice(1)} ${s}.`;
  }).join(' ');
}

/** ¿El PC está apagado? (se despidió, o no da señales). Sin datos: false. */
export const pcApagado = (filas, ahora = Date.now()) => ['apagado', 'callado'].includes(estado(filas, ahora).find((x) => x.id === 'pc').estado);

export const pregunta = (texto) => responder(texto, []) !== null;

/** Un renglón para el contexto de la IA. */
export function linea(filas, ahora = Date.now()) {
  const xs = estado(filas, ahora).filter((x) => x.estado !== 'nunca');
  return xs.length ? 'Aparatos de Juan: ' + xs.map((x) => `${x.nombre} ${x.estado === 'prendido' ? 'prendido' : x.estado === 'apagado' ? `se apagó ${hace(x.min)}` : `sin señal desde ${hace(x.min)}`}${x.bateria == null ? '' : ` ${x.bateria} %${x.cargando ? ' cargando' : ''}`}${x.donde && !x.fijo ? ` ${lugar(x)}` : ''}`).join('; ') + '.' : '';
}
