// Aria maneja el PC: abrir y cerrar programas, páginas y pestañas, volumen y música. Solo funciona en el programa del
// PC (pc/AriaWidget.cs), que es el que hace las cosas; aquí se entiende la orden y se escoge a qué se refiere.
import { directa, ordenCasa, sinTildes } from './util.js';

const norm = (t) => sinTildes(String(t || '')).toLowerCase().replace(/[^a-z0-9ñ.+#]+/g, ' ').trim();

const APP = 'https://montealegrejj.github.io/nexo/';
export const SITIOS = {
  youtube: 'https://www.youtube.com/', 'youtube music': 'https://music.youtube.com/', gmail: 'https://mail.google.com/', correo: 'https://mail.google.com/', google: 'https://www.google.com/',
  drive: 'https://drive.google.com/', maps: 'https://www.google.com/maps', 'google maps': 'https://www.google.com/maps', whatsapp: 'https://web.whatsapp.com/', 'whatsapp web': 'https://web.whatsapp.com/',
  netflix: 'https://www.netflix.com/', facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/', twitter: 'https://x.com/', x: 'https://x.com/',
  spotify: 'https://open.spotify.com/', twitch: 'https://www.twitch.tv/', crunchyroll: 'https://www.crunchyroll.com/', 'disney plus': 'https://www.disneyplus.com/', disney: 'https://www.disneyplus.com/',
  'prime video': 'https://www.primevideo.com/', chatgpt: 'https://chatgpt.com/', claude: 'https://claude.ai/', gemini: 'https://gemini.google.com/', github: 'https://github.com/',
  'mercado libre': 'https://www.mercadolibre.com.co/', mercadolibre: 'https://www.mercadolibre.com.co/', amazon: 'https://www.amazon.com/', discord: 'https://discord.com/app', aria: APP,
};
const BUSCAR = {
  youtube: 'https://www.youtube.com/results?search_query=', google: 'https://www.google.com/search?q=', maps: 'https://www.google.com/maps/search/',
  'google maps': 'https://www.google.com/maps/search/', spotify: 'https://open.spotify.com/search/', 'mercado libre': 'https://listado.mercadolibre.com.co/', netflix: 'https://www.netflix.com/search?q=',
};
// como les dice la gente → como se llaman en Windows
const ALIAS = { 'explorador de archivos': ['explorador de archivos', 'file explorer'], archivos: ['explorador de archivos', 'file explorer'], calculadora: ['calculadora', 'calculator'], 'bloc de notas': ['bloc de notas', 'notepad'], configuracion: ['configuracion', 'settings'], ajustes: ['configuracion', 'settings'], word: ['word'], excel: ['excel'], navegador: ['google chrome'], chrome: ['google chrome'], edge: ['microsoft edge'], code: ['visual studio code'], camara: ['camara', 'camera'] };
const PROCESO = { 'explorador de archivos': 'explorer', archivos: 'explorer', navegador: 'chrome', 'google chrome': 'chrome', edge: 'msedge', 'microsoft edge': 'msedge', word: 'winword', excel: 'excel', powerpoint: 'powerpnt', 'visual studio code': 'code', 'bloc de notas': 'notepad' };

const limpia = (q) => q.replace(/^(?:(?:la|el|los|las|un|una|mi|a|de|del|al|app|aplicacion|programa|pagina|ventana|juego)\s+)+/, '').replace(/\s+(?:por favor|porfa|ya)$/, '').trim();
const BUSCADORES = Object.keys(BUSCAR).sort((a, b) => b.length - a.length).join('|');

/** ¿Para cuál aparato lo dijo? 'pc', 'celular' o null (no dijo). Frase en minúsculas y sin tildes. */
export const aparato = (n) => (/\b(?:(?:en|de) (?:el|mi) |del |en )(?:cel|celular|telefono|movil)\b/.test(n) ? 'celular' : /\b(?:(?:en|de) (?:el|mi) |del |en )(?:pc|computador|compu|computadora)\b/.test(n) ? 'pc' : null);
/** "abre youtube en el celular" → 'youtube'; null si no es abrir una app del celular. */
export function appCelular(n) {
  if (aparato(n) !== 'celular') return null;
  const m = n.replace(/[\s,]+(?:(?:en|de) (?:el|mi)|del|en) (?:cel|celular|telefono|movil)\b/, '').replace(/[¿?¡!.]+/g, '').match(/^(?:(?:oye|hola|hey)[\s,]+)?(?:aria[\s,]+)?(?:por favor[\s,]+)?(?:abre|abreme|abrir)\s+(.+?)(?:\s+(?:por favor|porfa))?$/);
  return (m && m[1].split(/\s+/).length <= 4 && limpia(m[1])) || null;
}
export const RE_PRENDER = /^(?:(?:oye|hola|hey)[\s,]+)?(?:aria[\s,]+)?(?:prende(?:me)?|enciende(?:me)?) (?:el|mi) (?:pc|computador|compu|computadora)(?:[\s,]+(?:por favor|porfa))?[\s.!]*$/;
/** Lo que llega de otro aparato: { frase } dicha, o la orden ya armada. */
export function atender(o, pc) {
  const x = o.frase ? ordenCasa(o.frase) || ordenPC(sinTildes(directa(o.frase)).toLowerCase()) : o;
  return x ? hacer(x, pc) : { noEntendi: true };
}

/** Frase en minúsculas y sin tildes → orden para el PC, o null si no es para el PC. */
export function ordenPC(frase) {
  const n = String(frase).replace(/^\s*(?:(?:oye|hola|hey)\s+)?(?:aria[\s,]+)?/, '').replace(/[\s,]+(?:en|del|de) (?:(?:el|mi) )?(?:pc|computador|compu|computadora)\b/g, '').replace(/[¿?¡!]|[.,]+\s*$/g, '').replace(/\s+(?:por favor|porfa)$/, '').replace(/^(?:por favor|porfa|me )\s*/, '').trim();
  let m;
  // volumen y música
  if ((m = n.match(/\b(?:pon|ponle|sube|subele|baja|bajale|deja)\b.*\bvolumen\b.*?\b(?:a|al|en)\s+(\d{1,3})\b/))) return { accion: 'volumen', valor: Math.min(100, Number(m[1])) };
  if (/^(?:sube|subele|aumenta)\b.*\b(?:volumen|sonido)\b|^subele$/.test(n)) return { accion: 'subir_volumen' };
  if (/^(?:baja|bajale)\b.*\b(?:volumen|sonido)\b|^bajale$/.test(n)) return { accion: 'bajar_volumen' };
  if (/^(?:silencia|mutea|quita(?:le)? el (?:sonido|volumen)|sin sonido)\b(?! (?:a|el celular))/.test(n)) return { accion: 'silenciar' };
  if (/^(?:activa|pon|devuelve|quita(?:le)?)\s+(?:el sonido|el mute|el silencio)$/.test(n)) return { accion: 'activar_sonido' };
  if (/^(?:pausa|pausala|pausalo|para la musica|deten la musica|pausa (?:la|el) (?:musica|video|cancion)|dale play|reanuda|play|sigue la musica|quita la pausa)$/.test(n)) return { accion: 'pausa' };
  if (/^(?:pon |pasa a )?(?:la )?(?:siguiente|proxima)(?: cancion| video)?$|^(?:cambia|pasa|salta)(?: de| la| esta)* (?:cancion|musica)$/.test(n)) return { accion: 'siguiente' };
  if (/^(?:pon |vuelve a )?(?:la )?(?:cancion )?anterior(?: cancion)?$/.test(n)) return { accion: 'anterior' };
  // sin decir cuál
  if (/^(?:muestra|muestrame|ve al|ensename) (?:el )?escritorio$|^minimiza todo$/.test(n)) return { accion: 'escritorio' };
  if (/^bloquea(?:lo|r)?(?: (?:el|la))?(?: (?:pc|computador|compu|pantalla|equipo))?$/.test(n)) return { accion: 'bloquear' };
  if (/^que (?:tengo|hay) abierto$|^que (?:pestanas|ventanas|programas) (?:tengo|hay)(?: abiert[oa]s)?$/.test(n)) return { accion: 'que_hay' };
  // buscar en una página
  if ((m = n.match(new RegExp(`^(?:busca|buscame|pon|ponme|abre|reproduce)\\s+(.+?)\\s+en\\s+(${BUSCADORES})$`)))) return { accion: 'buscar', que: m[1], en: m[2] };
  // pestañas
  const PEST = 'pesta(?:n|ñ)as?';
  if ((m = n.match(new RegExp(`^(?:cierra|cierrame|quita|cerrar)\\s+(?:la |esta |esa )?${PEST}(?:\\s+(?:actual|abierta))?(?:\\s+(?:que dice |donde esta )?(.+))?$`)))) return { accion: 'cerrar_pestana', que: limpia(m[1] || '') };
  if ((m = n.match(new RegExp(`^(?:abre|abreme|ve a|pasa a|cambia a|muestrame|ponme|pon|vuelve a)\\s+(?:la )?${PEST}\\s+(.+)$`)))) return { accion: 'ir', que: limpia(m[1]) };
  if (new RegExp(`^(?:abre|abreme) (?:una )?(?:nueva )?${PEST}(?: nueva)?$`).test(n)) return { accion: 'abrir', que: 'google' };
  // ventanas y programas
  if ((m = n.match(/^(?:cierra|cierrame|cerrar|quita la ventana de)(?:\s+(.+))?$/))) {
    const q = limpia((m[1] || '').replace(/^(?:esto|eso|esta ventana|esa ventana|la ventana)$/, ''));
    return /^(?:tod[oa]s?|sesion)\b/.test(q) ? null : { accion: 'cerrar', que: q };
  }
  if ((m = n.match(/^(minimiza|maximiza|agranda)(?:\s+(.+))?$/))) return { accion: m[1] === 'minimiza' ? 'minimizar' : 'maximizar', que: limpia((m[2] || '').replace(/^(?:esto|eso|esta ventana|la ventana)$/, '')) };
  if ((m = n.match(/^(?:cambia a|pasa a|ve a|vuelve a|muestrame)\s+(.+)$/)) && limpia(m[1])) return { accion: 'ir', que: limpia(m[1]) };
  if ((m = n.match(/^(?:abre|abreme|abrir|abras|inicia|ejecuta|lanza|entra a|prende)\s+(.+)$/)) && limpia(m[1])) return { accion: 'abrir', que: limpia(m[1]) };
  return null;
}

/** Qué tanto se parece un título a lo que se pidió: 3 igual, 2 lo contiene, 1 tiene todas las palabras, 0 nada. */
export function parecido(titulo, que) {
  const t = norm(titulo), q = norm(que);
  if (!t || !q) return 0;
  if (t === q) return 3;
  if ((' ' + t + ' ').includes(' ' + q + ' ')) return 2;
  const ps = q.split(' ').filter((w) => w.length > 2 && !['que', 'del', 'las', 'los', 'con', 'por', 'para'].includes(w));
  return ps.length && ps.every((w) => t.includes(w)) ? 1 : 0;
}
const mejores = (xs, texto, que) => {
  const con = xs.map((x) => [parecido(texto(x), que), x]).filter(([p]) => p);
  const max = Math.max(0, ...con.map(([p]) => p));
  return con.filter(([p]) => p === max).map(([, x]) => x);
};
const corto = (t) => String(t).replace(/ - (?:Google Chrome|YouTube|Microsoft? Edge|Opera).*$/, '').slice(0, 60);
const cual = (xs) => `Hay varias que se parecen: ${[...new Set(xs.map((x) => corto(x.titulo)))].slice(0, 4).join('; ')}. ¿Cuál?`;

/** A qué abrir: { app }, { url } o null. Lo instalado con ese mismo nombre gana; luego la página conocida. */
export function queAbrir(que, apps) {
  const q = norm(que);
  const nombres = ALIAS[q] || [q];
  const igual = apps.find((a) => nombres.includes(norm(a.nombre)));
  if (igual) return { app: igual, nombre: igual.nombre };
  if (SITIOS[q]) return { url: SITIOS[q], nombre: que };
  const d = String(que).toLowerCase().replace(/^https?:\/\//, '').replace(/\s+punto\s+/g, '.');
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/.test(d)) return { url: 'https://' + d, nombre: d };
  const cerca = apps.filter((a) => nombres.some((n) => parecido(a.nombre, n)));
  cerca.sort((a, b) => a.nombre.length - b.nombre.length); // "word" → "Word", no "WordPad de prueba"
  return cerca[0] ? { app: cerca[0], nombre: cerca[0].nombre } : null;
}

/** Hace la orden. `pc(accion, datos)` se la pasa al programa del PC. Devuelve { texto } o { error }. */
export async function hacer(o, pc = pedir) {
  const que = String(o.que || '').trim();
  const r = async (accion, datos, texto) => { const x = await pc(accion, datos); return x.error ? { error: x.error } : { texto: typeof texto === 'function' ? texto(x) : texto }; };
  switch (o.accion) {
    case 'abrir': {
      if (!que) return { error: '¿Qué abro?' };
      const a = queAbrir(que, (await pc('apps')).apps || []);
      if (!a) return { error: `No encontré "${que}" en el PC. Si es una página, dime el nombre completo.`, noHay: true };
      return a.app ? r('abrir_app', { app: a.app.id }, `Listo, abriendo ${a.nombre}.`) : r('web', { url: a.url }, `Listo, abriendo ${a.nombre}.`);
    }
    case 'buscar': {
      if (!que) return { error: '¿Qué busco?' };
      const en = BUSCAR[norm(o.en)] ? norm(o.en) : 'google';
      return r('web', { url: BUSCAR[en] + encodeURIComponent(que) }, `Buscando ${que} en ${en.charAt(0).toUpperCase() + en.slice(1)}.`);
    }
    case 'volumen': return r('volumen', { poner: Math.max(0, Math.min(100, Math.round(Number(o.valor) || 0))) }, (x) => `Volumen en ${x.volumen}.`);
    case 'subir_volumen': return r('volumen', { cambio: 10 }, (x) => `Volumen en ${x.volumen}.`);
    case 'bajar_volumen': return r('volumen', { cambio: -10 }, (x) => `Volumen en ${x.volumen}.`);
    case 'silenciar': return r('volumen', { mudo: true }, 'Listo, sin sonido.');
    case 'activar_sonido': return r('volumen', { mudo: false }, (x) => `Listo, el volumen está en ${x.volumen}.`);
    case 'descansar': return r('descansar', {}, 'Listo, el PhoneBox queda con la pantalla apagada. Aplaude dos veces o dime "despierta" para prenderla.');
    case 'despertar': return r('despertar', {}, 'Listo, ya prendí la pantalla.');
    case 'apagar': return r('apagar', {}, 'En 20 segundos apago el PC y te aviso al celular cuando quede apagado. Si te arrepientes, dime "no lo apagues".');
    case 'no_apagar': return r('no_apagar', {}, (x) => (x.iba ? 'Listo, no lo apago.' : 'No lo iba a apagar.'));
    case 'apagar_ia': return r('ia_poner', { puesta: false }, 'Listo, apagué la IA del PC: la tarjeta de video queda libre. Los correos siguen con Gemini.');
    case 'prender_ia': return r('ia_poner', { puesta: true }, 'Listo, la IA del PC quedó prendida.');
    case 'pagina': return r('pagina', { que }, 'Listo, ahí está en el PhoneBox.');
    case 'pausa': case 'siguiente': case 'anterior': case 'escritorio': case 'bloquear': return r(o.accion, {}, 'Listo.');
  }
  if (!['cerrar', 'cerrar_pestana', 'ir', 'minimizar', 'maximizar', 'que_hay'].includes(o.accion)) return { error: 'Eso no lo puedo hacer en el PC.' };
  const L = await pc('listar');
  if (L.error) return { error: L.error };
  const vs = L.ventanas || [], ps = L.pestanas || [];
  if (o.accion === 'que_hay') {
    const nav = new Set(ps.map((p) => p.h));
    const xs = [...vs.filter((v) => !nav.has(v.h)).map((v) => corto(v.titulo)), ...ps.map((p) => 'pestaña ' + corto(p.titulo))];
    return { texto: xs.length ? `Tienes abierto: ${xs.slice(0, 15).join('; ')}${xs.length > 15 ? ` y ${xs.length - 15} más` : ''}.` : 'No tienes nada abierto.' };
  }
  const pestana = (p) => r(o.accion === 'ir' ? 'ir_pestana' : 'cerrar_pestana', { h: p.h, i: p.i, titulo: p.titulo }, o.accion === 'ir' ? `Listo, ahí está ${corto(p.titulo)}.` : `Cerré la pestaña ${corto(p.titulo)}.`);
  if (o.accion === 'cerrar_pestana') {
    const xs = que ? mejores(ps, (p) => p.titulo, que) : ps.filter((p) => p.activa).slice(0, 1); // vienen de la ventana de adelante a la de atrás
    if (!xs.length) return { error: que ? `No veo una pestaña de "${que}".` : 'No veo ninguna pestaña abierta.' };
    return new Set(xs.map((x) => x.titulo)).size > 1 ? { error: cual(xs) } : pestana(xs[0]);
  }
  const hecho = { cerrar: 'Cerré', minimizar: 'Minimicé', maximizar: 'Agrandé' }[o.accion];
  const ventana = async (xs, nombre) => {
    for (const v of xs) { const x = await pc(o.accion, { h: v.h }); if (x.error) return { error: x.error }; }
    return { texto: o.accion === 'ir' ? `Listo, ahí está ${nombre}.` : `${hecho} ${nombre}.` };
  };
  if (!que) return vs.length && o.accion !== 'ir' ? ventana([vs[0]], corto(vs[0].titulo)) : { error: '¿Cuál?' };
  // por el nombre del programa ("cierra Spotify"), luego la pestaña ("cierra YouTube"), luego el título de la ventana
  const q = norm(que), proc = PROCESO[q] || q.replace(/ /g, '');
  const delPrograma = vs.filter((v) => v.proceso === proc);
  if (delPrograma.length) return ventana(o.accion === 'cerrar' ? delPrograma : delPrograma.slice(0, 1), que);
  if (o.accion === 'cerrar' || o.accion === 'ir') {
    const xs = mejores(ps, (p) => p.titulo, que);
    if (xs.length) return o.accion === 'cerrar' && new Set(xs.map((x) => x.titulo)).size > 1 ? { error: cual(xs) } : pestana(xs[0]);
  }
  const xs = mejores(vs, (v) => v.titulo, que);
  if (xs.length > 1 && o.accion === 'cerrar') return { error: cual(xs) };
  return xs.length ? ventana([xs[0]], corto(xs[0].titulo)) : { error: `No veo "${que}" abierto.`, noHay: true };
}

// ---------- hablar con el programa del PC ----------
let num = 0;
const esperan = new Map();
window.chrome?.webview?.addEventListener('message', (e) => {
  if (e.data?.nomina) { alLlegarNomina?.(e.data.nomina); return; }
  if (e.data?.copia !== undefined) { copiaLista?.(e.data.copia === true); return; }
  if (e.data?.descargas) { traeDescargas?.(e.data.descargas); return; }
  if (e.data?.claves) { if (e.data.nueva) alHaberClave(); else pideClaves?.(e.data.claves); return; }
  const f = esperan.get(e.data?.pc);
  if (f) { esperan.delete(e.data.pc); f(e.data.r || {}); }
});
// Las contraseñas de los extractos (Claves.cs): se quedan en este PC. Van aparte de las órdenes para que nada de la nube las pida.
let pideClaves = null, alHaberClave = () => {};
export const clavesPdf = () => new Promise((ok) => { pideClaves = ok; setTimeout(() => ok([]), 4000); window.chrome.webview.postMessage({ claves: 1 }); });
// Los PDF nuevos de la carpeta Descargas (Descargas.cs), para encontrar el desprendible. También va aparte de las órdenes.
let traeDescargas = null;
export const pdfDescargados = (vistos) => new Promise((ok) => { traeDescargas = ok; setTimeout(() => ok([]), 20000); window.chrome.webview.postMessage({ descargas: vistos }); });
// La copia diaria de todos los datos en el disco del PC (Copias.cs). Dice si quedó guardada.
let copiaLista = null;
export const guardarCopia = (texto) => new Promise((ok) => { copiaLista = ok; setTimeout(() => ok(false), 20000); window.chrome.webview.postMessage({ copia: texto }); });
// El comprobante de la página de Alsea (Nomina.cs): se le dice cuáles pagos faltan y él devuelve el texto de la página.
let alLlegarNomina = null;
export const alLeerNomina = (f) => { alLlegarNomina = f; };
export const nominaFalta = (fechas) => window.chrome.webview.postMessage({ nomina_faltan: fechas });
export const alAgregarClave = (f) => { alHaberClave = f; };
export const faltaClave = () => window.chrome.webview.postMessage({ falta_clave: 1 });
export function pedir(accion, datos = {}, espera = 15000) {
  if (!window.chrome?.webview) return Promise.resolve({ error: 'Eso solo lo puedo hacer desde el PC o el PhoneBox.' });
  return new Promise((ok) => {
    const id = ++num;
    esperan.set(id, ok);
    setTimeout(() => { if (esperan.delete(id)) ok({ error: 'El PC no me respondió. Intenta otra vez.' }); }, espera);
    window.chrome.webview.postMessage({ pc: id, accion, ...datos });
  });
}
