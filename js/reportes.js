// Reportes de fallas: Juan le dice a Aria "esto está fallando" y aquí se guarda, junto con lo técnico
// que sirve para encontrar el error (versión, pantalla, últimos errores, últimos mensajes con Aria).
// Claude (una tarea programada en la nube) lee nexo_reportes, arregla el código, publica y deja la
// respuesta; la función "avisos" manda el aviso al celular cuando ya hay respuesta.
import * as Nube from './nube.js';
import * as S from './store.js';

// La versión que se ve en el pie de Ajustes y que va en cada reporte. Subirla en cada publicación.
export const VERSION_APP = 105;

const LLAVE_ERR = 'nexo.errores';
const LLAVE_REP = 'nexo.reportes';
const VIGENCIA = 48 * 3600e3;

// ---------- registro de errores (los últimos 25 de las últimas 48 horas, solo en este equipo) ----------
function leerErr() { try { return JSON.parse(localStorage.getItem(LLAVE_ERR)) || []; } catch { return []; } }
export const errores = () => leerErr().filter((e) => Date.now() - e.t < VIGENCIA);

export function anotarError(tipo, motivo, donde = '') {
  try {
    const texto = String(motivo?.stack || motivo?.message || motivo || '').slice(0, 700);
    if (!texto || /ResizeObserver loop/i.test(texto)) return;
    const lista = errores();
    const ult = lista[lista.length - 1];
    if (ult && ult.texto === texto) { ult.n = (ult.n || 1) + 1; ult.t = Date.now(); }
    else lista.push({ t: Date.now(), tipo, texto, pantalla: location.hash || '#inicio', donde: String(donde).slice(0, 200) });
    localStorage.setItem(LLAVE_ERR, JSON.stringify(lista.slice(-25)));
  } catch {}
}

window.addEventListener('error', (e) => anotarError('error', e.error || e.message, e.filename ? `${e.filename.split('/').pop().split('?')[0]}:${e.lineno}:${e.colno}` : ''));
window.addEventListener('unhandledrejection', (e) => anotarError('promesa', e.reason));
const errorOriginal = console.error.bind(console);
console.error = (...a) => {
  try { anotarError('consola', a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ')); } catch {}
  errorOriginal(...a);
};

// ---------- reportes ----------
export const ESTADOS = {
  nuevo: { nombre: 'En cola', color: 'amarillo' },
  revisando: { nombre: 'Claude lo está revisando', color: 'amarillo' },
  arreglado: { nombre: 'Arreglado', color: '' },
  no_se_pudo: { nombre: 'No se pudo', color: 'rojo' },
  necesita_juan: { nombre: 'Necesita algo de ti', color: 'amarillo' },
};
const FINAL = ['arreglado', 'no_se_pudo', 'necesita_juan'];

export function guardados() { try { return JSON.parse(localStorage.getItem(LLAVE_REP)) || { t: 0, filas: [] }; } catch { return { t: 0, filas: [] }; } }
const guardar = (filas) => { try { localStorage.setItem(LLAVE_REP, JSON.stringify({ t: Date.now(), filas })); } catch {} };

// Ya revisados por Claude y que Juan todavía no ha visto en la app
export const porVer = (filas = guardados().filas) => filas.filter((r) => FINAL.includes(r.estado) && !r.visto);
export const pendientes = (filas = guardados().filas) => filas.filter((r) => !FINAL.includes(r.estado));

// Manda un reporte. chat = lo último que se habló con Aria (para que Claude vea qué pasó)
export async function crear(texto, { chat = [] } = {}) {
  texto = String(texto || '').trim().slice(0, 2000);
  if (texto.length < 3) throw new Error('Dime qué está fallando');
  if (!Nube.estado.usuario) throw new Error('Para mandarle el reporte a Claude necesitas entrar con tu cuenta (Ajustes → Celular y PC)');
  const D = S.get();
  const contexto = {
    version: VERSION_APP,
    pantalla: location.hash || '#inicio',
    cerebro: D.ajustes.aria?.cerebro || 'basico',
    equipo: navigator.userAgent,
    pantallaTam: `${innerWidth}x${innerHeight}`,
    enLinea: navigator.onLine,
    hora: new Date().toString(),
    errores: errores().slice(-12).map((e) => ({ ...e, t: new Date(e.t).toISOString() })),
    chat: chat.filter((x) => !x.solo).slice(-8).map((x) => ({ de: x.de, texto: String(x.texto || (x.accion ? `${x.accion.titulo}: ${x.accion.detalle || ''}` : '')).slice(0, 300) })),
  };
  const fila = await Nube.crearReporte(texto, contexto);
  guardar([fila, ...guardados().filas.filter((r) => r.id !== fila.id)]);
  return fila;
}

// Trae los reportes de la nube (máximo cada 5 minutos, salvo forzar)
let trayendo = null;
export function traer(forzar = false) {
  if (!Nube.estado.usuario) return Promise.resolve(null);
  if (!forzar && Date.now() - guardados().t < 5 * 60000) return Promise.resolve(guardados().filas);
  if (trayendo) return trayendo;
  trayendo = Nube.traerReportes()
    .then((filas) => { if (filas) guardar(filas); return filas; })
    .catch(() => null)
    .finally(() => { trayendo = null; });
  return trayendo;
}

export async function marcarVistos(ids) {
  if (!ids.length) return;
  const g = guardados();
  guardar(g.filas.map((r) => (ids.includes(r.id) ? { ...r, visto: true } : r)));
  await Nube.reportesVistos(ids).catch(() => {});
}
