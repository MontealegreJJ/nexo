// Fase 3: tus datos en la nube (Supabase) para tenerlos iguales en el celular y el PC.
// La dirección y la clave pública van aquí; la seguridad la pone la base (cada quien solo ve su fila).
import * as S from './store.js';
import { avisosTodos } from './tiempo.js';
import { avisosModo } from './modo.js';
import * as F from './finanzas.js';
import { costumbres } from './memoria.js';
import { paleta } from './temas.js';
import { hoy } from './util.js';

const URL_NUBE = 'https://dbrdygqbuwprosvalicd.supabase.co';
const CLAVE_PUBLICA = 'sb_publishable_FycK_IPVktfaFldD2Ru6kg_wYQwmX6m';
const VAPID_PUBLICA = 'BIDUjerzgH9ni5yD8mPnCKTyT8TM2hu6EoCail-dB4sxBD9fuOyQsWS7UTuS9flaouK6aplOm59tRtZ-XC6AsmA';
const LLAVE_SESION = 'nexo.sesion';
const LLAVE_USUARIO = 'nexo.nube.usuario';
const LLAVE_ULTIMA = 'nexo.nube.ultima';

export const configurada = () => !!(URL_NUBE && CLAVE_PUBLICA);
export const haySesion = () => configurada() && !!localStorage.getItem(LLAVE_SESION);
export const ultimaVez = () => Number(localStorage.getItem(LLAVE_ULTIMA)) || 0;

const oyentes = new Set();
export const alEstado = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const estado = { usuario: null, correo: '', ocupado: false, error: '' };
const avisar = () => oyentes.forEach((f) => f(estado));

let cliente = null;
async function sb() {
  if (cliente) return cliente;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  cliente = createClient(URL_NUBE, CLAVE_PUBLICA, { auth: { persistSession: true, autoRefreshToken: true, storageKey: LLAVE_SESION } });
  return cliente;
}

let canal = null, temporizador = null, corriendo = null, otraVez = false;

export async function entrar(correo, clave) {
  const c = await sb();
  const { data, error } = await c.auth.signInWithPassword({ email: correo.trim(), password: clave });
  if (error) throw new Error(/invalid/i.test(error.message) ? 'Correo o contraseña incorrectos' : error.message);
  await empezar(data.user);
  return data.user;
}

export async function salir() {
  const c = await sb();
  if (canal) { c.removeChannel(canal); canal = null; }
  await c.auth.signOut().catch(() => {});
  localStorage.removeItem(LLAVE_SESION);
  estado.usuario = null; estado.correo = '';
  avisar();
}

// Al abrir la app: si ya había sesión, conecta y sincroniza
export async function iniciar() {
  if (!haySesion()) return;
  try {
    const c = await sb();
    const { data } = await c.auth.getSession();
    if (data.session?.user) await empezar(data.session.user);
  } catch (e) { estado.error = 'Sin conexión: se sincroniza cuando vuelva la señal'; avisar(); }
}

async function empezar(usuario) {
  estado.usuario = usuario.id; estado.correo = usuario.email || '';
  avisar();
  await sincronizar();
  const c = await sb();
  if (!canal) {
    canal = c.channel('nexo-' + usuario.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nexo_datos', filter: `user_id=eq.${usuario.id}` }, () => sincronizar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nexo_reloj_chat', filter: `user_id=eq.${usuario.id}` }, () => avisarCharla())
      .subscribe();
  }
  avisarCharla();
}

// ---------- órdenes entre los aparatos ("abre YouTube en el PC" dicho desde el celular) ----------
/** Le manda una orden a otro aparato ('pc', 'celular' o 'casa') y espera qué pasó. { nadie: true } = no la tomó. */
export async function mandarOrden(para, orden, limpiar = false) {
  if (!estado.usuario) return { error: 'Para eso entra con tu cuenta en Ajustes → Celular y PC.' };
  const c = await sb();
  const { data: o, error } = await c.from('nexo_ordenes').insert({ para, orden }).select('id').single();
  if (error) return { error: 'No pude mandar la orden: revisa el internet.' };
  const t0 = Date.now();
  for (let tomada = false; Date.now() - t0 < (tomada ? 15000 : 5000);) {
    await new Promise((ok) => setTimeout(ok, 400));
    const { data: r } = await c.from('nexo_ordenes').select('tomado, resultado').eq('id', o.id).maybeSingle();
    if (r?.resultado) { if (limpiar) c.from('nexo_ordenes').update({ orden: { tipo: orden.tipo }, resultado: {} }).eq('id', o.id).then(() => {}); return r.resultado; }
    tomada = !!r?.tomado;
  }
  // que no se haga después, cuando ya nadie la espera
  const { data: q } = await c.from('nexo_ordenes').update({ tomado: new Date().toISOString() }).eq('id', o.id).is('tomado', null).select('id');
  return q?.length ? { nadie: true } : { error: 'Se demoró mucho en contestar: revisa si lo hizo.' };
}
/** El saludo con el Moto para ver las cámaras: trae direcciones de la red, así que se borra apenas llega la respuesta. */
export const pedirCamara = (oferta) => mandarOrden('casa', { tipo: 'camara', oferta }, true);
const atiende = new Set();
/** Este aparato toma las órdenes que sean para él, las hace con `hacer(orden)` y deja el resultado. Cada `para` es una fila aparte. */
export async function atenderOrdenes(para, hacer) {
  if (atiende.has(para) || !estado.usuario) return;
  atiende.add(para);
  const c = await sb(), yo = estado.usuario;
  const revisar = async () => {
    const { data } = await c.from('nexo_ordenes').update({ tomado: new Date().toISOString() }).eq('user_id', yo).eq('para', para).is('tomado', null).gt('creado', new Date(Date.now() - 120000).toISOString()).select('id, orden');
    for (const o of data || []) {
      let r;
      try { r = await hacer(o.orden || {}); } catch (e) { console.error('orden', e); r = { error: 'No pude hacerlo.' }; }
      await c.from('nexo_ordenes').update({ resultado: r || {} }).eq('id', o.id);
    }
  };
  c.channel(`ordenes-${para}-${yo}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'nexo_ordenes', filter: `user_id=eq.${yo}` }, (p) => { if (p.new.para === para) revisar().catch(() => {}); })
    .subscribe((st) => { if (st === 'SUBSCRIBED') revisar().catch(() => {}); });
  setInterval(() => revisar().catch(() => {}), 20000); // por si se cayó el aviso al instante
}

// Baja lo de la nube, lo junta con lo de aquí y sube el resultado si hace falta
export function sincronizar() {
  if (!estado.usuario) return Promise.resolve();
  if (corriendo) { otraVez = true; return corriendo; }
  corriendo = (async () => {
    estado.ocupado = true; avisar();
    try {
      do {
        otraVez = false;
        await unaVuelta();
      } while (otraVez);
      estado.error = '';
      localStorage.setItem(LLAVE_ULTIMA, String(Date.now()));
      subirAvisos().catch(() => {});
    } catch (e) {
      estado.error = navigator.onLine === false ? 'Sin conexión: se sincroniza cuando vuelva la señal' : 'No se pudo sincronizar: ' + (e.message || e);
    } finally {
      estado.ocupado = false; corriendo = null; avisar();
    }
  })();
  return corriendo;
}

async function unaVuelta() {
  const c = await sb();
  const yo = estado.usuario;
  const { data: fila, error } = await c.from('nexo_datos').select('datos').eq('user_id', yo).maybeSingle();
  if (error) throw error;
  const remoto = fila?.datos || null;
  const local = S.get();
  let final;
  const primeraVez = localStorage.getItem(LLAVE_USUARIO) !== yo;
  if (!remoto || !S.tieneDatos(remoto)) final = local;
  else if (primeraVez && S.tieneDatos(local)) {
    // Primera vez en este dispositivo y hay datos en ambos lados: guardo un respaldo de lo de aquí y uso la nube
    const usarNube = confirm('En tu cuenta ya hay datos guardados. ¿Usar esos en este dispositivo?\n\nAceptar: se usan los de la nube (antes te descargo un respaldo de lo que hay aquí).\nCancelar: se juntan los dos.');
    if (usarNube) { descargarRespaldo(); final = remoto; } else final = S.juntar(local, remoto);
  } else final = primeraVez ? remoto : S.juntar(local, remoto);
  localStorage.setItem(LLAVE_USUARIO, yo);
  if (!S.iguales(final, local)) S.ponerDeNube(final);
  if (!remoto || !S.iguales(final, remoto)) {
    const { error: e2 } = await c.from('nexo_datos').upsert({ user_id: yo, datos: S.get(), actualizado: new Date().toISOString() });
    if (e2) throw e2;
  }
}

// ---- Avisos al celular (push) ----
export const avisosSoportados = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = (b64) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
// Registra este dispositivo en la nube (si ya estaba, lo deja igual)
async function registrar(sub) {
  const j = sub.toJSON();
  const c = await sb();
  const { error } = await c.from('nexo_push').upsert({ endpoint: j.endpoint, user_id: estado.usuario, sub: j, dispositivo: /android/i.test(navigator.userAgent) ? 'celular' : 'pc' });
  if (error) throw new Error('No se pudo registrar este dispositivo en la nube: ' + error.message);
}
// Activo = el celular tiene la suscripción Y la nube la conoce. Si falta en la nube, la vuelve a registrar.
export async function avisosActivos() {
  if (!avisosSoportados() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return false;
  if (!estado.usuario) return true;
  const c = await sb();
  const { data } = await c.from('nexo_push').select('endpoint').eq('endpoint', sub.endpoint).maybeSingle();
  if (!data) await registrar(sub);
  return true;
}
const conTiempo = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
export async function activarAvisos() {
  if (!estado.usuario) throw new Error('Primero entra con tu cuenta');
  if (!avisosSoportados()) throw new Error('Este navegador no permite avisos. Abre Aria instalada desde Chrome.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') throw new Error(permiso === 'denied' ? 'Los avisos están bloqueados: actívalos en los ajustes del navegador para Aria' : 'No diste el permiso');
  const reg = await conTiempo(navigator.serviceWorker.ready, 10000, 'La app no terminó de cargar su parte de fondo: ciérrala del todo y ábrela otra vez');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    try { sub = await conTiempo(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID_PUBLICA) }), 20000, 'El celular no respondió (¿sin internet?)'); }
    catch (e) { throw new Error('El celular no dejó suscribirse a avisos: ' + (e.name && e.name !== 'Error' ? e.name + ' · ' : '') + (e.message || e)); }
  }
  await registrar(sub);
  await subirAvisos(true);
}
export async function desactivarAvisos() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const c = await sb();
  await c.from('nexo_push').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
export async function probarAviso() {
  const c = await sb();
  const { data, error } = await c.functions.invoke('avisos', { body: { prueba: true } });
  if (error) {
    let detalle = '';
    try { detalle = (await error.context?.json())?.error || ''; } catch {}
    throw new Error(detalle || error.message || String(error));
  }
  if (!data?.enviados) throw new Error('El servidor no encontró este dispositivo registrado. Toca "Apagar aquí" y luego "Activar" otra vez.');
  return data;
}
// ---- Reloj automático: HC Webhook manda los datos a la función "salud" y aquí se traen ----
export const URL_SALUD = URL_NUBE + '/functions/v1/salud';
const LLAVE_RELOJ = 'nexo.reloj.traido';
// Crea (o devuelve) la clave que HC Webhook manda en el encabezado x-aria-clave
export async function claveReloj(nueva = false) {
  if (!estado.usuario) throw new Error('Primero entra con tu cuenta en Ajustes → Celular y PC');
  const c = await sb();
  if (!nueva) {
    const { data, error } = await c.from('nexo_salud_llaves').select('clave').eq('user_id', estado.usuario).order('creado', { ascending: false }).limit(1);
    if (error) throw new Error(/relation|does not exist|schema cache/i.test(error.message) ? 'Falta crear las tablas del reloj en Supabase (reloj.sql)' : error.message);
    if (data?.[0]) return data[0].clave;
  } else {
    await c.from('nexo_salud_llaves').delete().eq('user_id', estado.usuario);
  }
  const b = crypto.getRandomValues(new Uint8Array(24));
  const clave = 'aria_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  const { error } = await c.from('nexo_salud_llaves').insert({ clave });
  if (error) throw new Error(/relation|does not exist|schema cache/i.test(error.message) ? 'Falta crear las tablas del reloj en Supabase (reloj.sql)' : error.message);
  return clave;
}
export const relojTraido = () => { try { return JSON.parse(localStorage.getItem(LLAVE_RELOJ)) || null; } catch { return null; } };

// ---- Correo: el script de Gmail manda lo nuevo a la función "correo" con su propia clave ----
export const URL_CORREO = URL_NUBE + '/functions/v1/correo';
export const URL_SCRIPT_CORREO = new URL('correo/aria-correo.gs', location.href.split('#')[0]).href;
const sinTablaCorreo = (m) => (/relation|does not exist|schema cache/i.test(m) ? 'Falta crear las tablas del correo en Supabase (correo.sql)' : m);
// {clave, modo, ultimo} de la clave del correo (la crea si no hay o si pides una nueva)
export async function correoLlave(nueva = false) {
  if (!estado.usuario) throw new Error('Primero entra con tu cuenta en Ajustes → Celular y PC');
  const c = await sb();
  if (!nueva) {
    const { data, error } = await c.from('nexo_correo_llaves').select('clave, modo, ultimo').eq('user_id', estado.usuario).order('creado', { ascending: false }).limit(1);
    if (error) throw new Error(sinTablaCorreo(error.message));
    if (data?.[0]) return data[0];
  }
  const modo = nueva ? (await c.from('nexo_correo_llaves').select('modo').eq('user_id', estado.usuario).limit(1)).data?.[0]?.modo || 'botar' : 'botar';
  if (nueva) await c.from('nexo_correo_llaves').delete().eq('user_id', estado.usuario);
  const b = crypto.getRandomValues(new Uint8Array(24));
  const clave = 'aria_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  const { error } = await c.from('nexo_correo_llaves').insert({ clave, modo });
  if (error) throw new Error(sinTablaCorreo(error.message));
  return { clave, modo, ultimo: null };
}
// Cada Gmail donde está instalado el script: {cuenta, nombre, modo, propia, ultimo}
export async function correoCuentas() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const { data, error } = await c.from('nexo_correo_cuentas').select('cuenta,nombre,modo,propia,ultimo,version').order('creado');
  if (error) throw new Error(sinTablaCorreo(error.message));
  return data;
}
export async function cambiarCuentaCorreo(cuenta, cambios) {
  const c = await sb();
  const { error } = await c.from('nexo_correo_cuentas').update(cambios).eq('cuenta', cuenta);
  if (error) throw new Error(error.message);
}
export async function quitarCuentaCorreo(cuenta) {
  const c = await sb();
  const { error } = await c.from('nexo_correo_cuentas').delete().eq('cuenta', cuenta);
  if (error) throw new Error(error.message);
}
// Lo que Aria vio en el correo el último mes, lo más nuevo primero
export async function traerCorreos() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const pedir = () => c.from('nexo_correos').select('id,cuenta,de,asunto,fecha,tipo,resumen,dato,accion,leido').order('fecha', { ascending: false });
  // los extractos, facturas e importantes van aparte: entre cientos de correos quedaban por fuera de los últimos 400
  const [ult, imp] = await Promise.all([pedir().limit(400), pedir().in('tipo', ['extracto', 'factura', 'importante']).limit(150)]);
  const error = ult.error || imp.error;
  if (error) throw new Error(sinTablaCorreo(error.message));
  const ya = new Set(ult.data.map((f) => f.id));
  return [...ult.data, ...imp.data.filter((f) => !ya.has(f.id))].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}
// Movimientos que avisaron los bancos (los lee la función `correo`; aquí solo se comparan con lo anotado)
export async function traerMovs() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const { data, error } = await c.from('nexo_correos').select('id,fecha,dato').not('dato->mov', 'is', null).gt('fecha', new Date(Date.now() - 20 * 864e5).toISOString()).limit(500);
  if (error) throw new Error(sinTablaCorreo(error.message));
  return data;
}
// Pedir que un correo vuelva de la papelera (el script lo hace en su próxima vuelta, máximo 15 min)
export async function recuperarCorreo(id) {
  const c = await sb();
  const { error } = await c.from('nexo_correos').update({ accion: 'recuperar' }).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function correosLeidos(ids) {
  if (!ids.length) return;
  const c = await sb();
  await c.from('nexo_correos').update({ leido: true }).in('id', ids);
}
// ---- Extractos en PDF (nexo_extractos): el script de Gmail los trae, el PC los lee y los borra ----
const COL_EXTRACTO = 'id,correo_id,de,asunto,fecha,nombre,estado,detalle,datos,descartados,cerrado,creado';
export async function traerExtractos() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const { data, error } = await c.from('nexo_extractos').select(COL_EXTRACTO).order('fecha', { ascending: false }).limit(80);
  if (error) throw new Error(error.message);
  return data;
}
export async function pdfExtracto(id) {
  const c = await sb();
  const { data, error } = await c.from('nexo_extractos').select('pdf').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.pdf || null;
}
export async function guardarExtracto(id, cambios) {
  const c = await sb();
  const { error } = await c.from('nexo_extractos').update(cambios).eq('id', id);
  if (error) throw new Error(error.message);
}
// Al quitarlo, el script vuelve a traer el PDF en su próxima vuelta
export async function quitarExtracto(id) {
  const c = await sb();
  const { error } = await c.from('nexo_extractos').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
export const avisarExtracto = (id, { titulo, texto }) => alCorreo({ extracto_leido: { id, titulo, texto } });
export const avisarme = (aviso) => alCorreo({ aviso }); // { titulo, texto, url: '#pagina' }
// Las facturas de Claro, Movistar… comparadas con la del mes anterior
export async function traerFacturas() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb(), { data } = await c.from('nexo_facturas').select('id,empresa,fecha,total,nota').order('fecha', { ascending: false }).limit(60);
  return data;
}
async function alCorreo(cosa) {
  const { clave } = await correoLlave();
  const r = await fetch(URL_CORREO, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-aria-clave': clave }, body: JSON.stringify(cosa) });
  if (!r.ok) throw new Error('No pude mandar el aviso');
}
// Aria en el reloj (función "reloj"): vincular con el código que muestra el reloj, ver y quitar relojes
export async function vincularReloj(codigo) {
  const c = await sb();
  const { data, error } = await c.rpc('vincular_reloj', { p_codigo: String(codigo || '').replace(/\D/g, '') });
  if (error) throw new Error(error.message);
  return data;
}
export async function relojes() {
  if (!estado.usuario) return [];
  const c = await sb();
  const { data, error } = await c.from('nexo_relojes').select('id,nombre,vinculado,ultimo').not('user_id', 'is', null).order('vinculado', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}
export async function quitarReloj(id) {
  const c = await sb();
  const { error } = await c.from('nexo_relojes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
// Reportes de fallas para Claude (tabla nexo_reportes; ver js/reportes.js)
export async function crearReporte(texto, contexto) {
  if (!estado.usuario) throw new Error('Necesitas entrar con tu cuenta');
  const c = await sb();
  const { data, error } = await c.from('nexo_reportes').insert({ texto, contexto }).select('id,creado,texto,estado,respuesta,version,resuelto,visto').single();
  if (error) throw new Error(error.message);
  return data;
}
export async function traerReportes() {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const { data, error } = await c.from('nexo_reportes').select('id,creado,texto,estado,respuesta,version,resuelto,visto').order('creado', { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  return data;
}
export async function reportesVistos(ids) {
  const c = await sb();
  const { error } = await c.from('nexo_reportes').update({ visto: true }).in('id', ids);
  if (error) throw new Error(error.message);
}
// Trae lo que llegó del reloj en los últimos días: [{tipo, t, dato, recibido}] (en páginas de 1000)
// La charla del día es una sola en todos los aparatos: sube lo dicho aquí (js/charla.js) y trae todo: { vista, corte }.
export async function charla(dia, items, corte) {
  const { data, error } = await (await sb()).rpc('nexo_charla', { p_dia: dia, p_items: items, p_corte: corte });
  if (error) throw new Error(error.message);
  return data;
}
let oyenteCharla = () => {};
/** f() se llama cuando puede haber algo nuevo: se habló en otro aparato, volvió la señal o se abrió la app */
export const alCharla = (f) => { oyenteCharla = f; };
const avisarCharla = () => { if (estado.usuario) oyenteCharla(); };

// La charla de un día con Aria en todos los aparatos (para que aprenda). null si no hay conexión.
export async function charlaReloj(dia) {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const { data, error } = await c.from('nexo_reloj_chat').select('vista').eq('dia', dia).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.vista || [];
}

export async function traerReloj(dias = 8) {
  if (!estado.usuario || navigator.onLine === false) return null;
  const c = await sb();
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const filas = [];
  for (let i = 0; i < 20; i++) {
    const { data, error } = await c.from('nexo_salud').select('tipo,t,dato,recibido').gte('t', desde).order('t').range(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    filas.push(...data);
    if (data.length < 1000) break;
  }
  const ultimo = filas.reduce((m, f) => (f.recibido > m ? f.recibido : m), '');
  localStorage.setItem(LLAVE_RELOJ, JSON.stringify({ t: Date.now(), filas: filas.length, ultimo: ultimo || relojTraido()?.ultimo || '' }));
  return filas;
}

// Cuánto se ha gastado hoy desde este celular: mensajes y tokens por IA, y caracteres de voz
const LLAVE_USO = 'nexo.usoIA';
const diaCo = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
export function usoLocal() {
  let u = null;
  try { u = JSON.parse(localStorage.getItem(LLAVE_USO)); } catch {}
  if (!u || u.dia !== diaCo()) u = { dia: diaCo(), gemini: { msj: 0, tok: 0 }, claude: { msj: 0, tok: 0 }, voz: 0 };
  return u;
}
function anotarUso(f) { const u = usoLocal(); f(u); localStorage.setItem(LLAVE_USO, JSON.stringify(u)); }

// Saldo en la nube: mensajes de hoy y qué claves hay (función aria) y caracteres de ElevenLabs (función voz)
const LLAVE_SALDO = 'nexo.saldo';
export const saldoVisto = () => { try { return JSON.parse(localStorage.getItem(LLAVE_SALDO)); } catch { return null; } }; // el último, para pintarlo sin esperar
let saldoCache = null;
export async function saldo(forzar = false) {
  if (!estado.usuario) throw new Error('Entra con tu cuenta en Ajustes → Celular y PC para ver el saldo');
  if (!forzar && saldoCache && Date.now() - saldoCache.t < 120000) return saldoCache.r;
  const c = await sb();
  const pedir = async (fn) => {
    const { data, error } = await conTiempo(c.functions.invoke(fn, { body: { uso: true } }), 20000, 'Tardó demasiado');
    if (error) {
      let d = '';
      try { d = (await error.context?.json())?.error || ''; } catch {}
      if (/^Sin (mensajes|texto)$/.test(d)) d = 'Falta actualizar la función en Supabase (Deploy)';
      throw new Error(d || error.message || String(error));
    }
    return data;
  };
  const [ia, voz] = await Promise.allSettled([pedir('aria'), pedir('voz')]);
  const r = { ia: ia.value || { error: ia.reason?.message }, voz: voz.value || { error: voz.reason?.message } };
  saldoCache = { t: Date.now(), r };
  if (ia.value && voz.value) localStorage.setItem(LLAVE_SALDO, JSON.stringify(r));
  return r;
}

/** Pasa a texto lo que dijo Juan (ElevenLabs, medio segundo). Devuelve '' si no se entendió; si falla, lanza error y la app prueba con Gemini. */
export async function oir(wav, palabras) {
  if (!estado.usuario) throw new Error('Sin cuenta');
  const c = await sb();
  const { data, error } = await conTiempo(c.functions.invoke('voz', { body: { oir: wav, palabras } }), 10000, 'Tardó demasiado');
  if (error || typeof data?.texto !== 'string') throw error || new Error('Respuesta rara');
  return data.texto;
}

// Aria: manda la conversación a la función "aria" (que tiene la clave de Claude) y devuelve su respuesta
export async function aria(payload, { tiempo = 120000 } = {}) {
  if (!estado.usuario) throw new Error('Para hablar con Aria entra con tu cuenta en Ajustes → Celular y PC');
  if (navigator.onLine === false) throw new Error('Sin internet: Aria necesita conexión');
  const c = await sb();
  // Si la petición ni siquiera sale (el celular cambió de red, o la conexión quedó dormida al volver a la app),
  // se reintenta sola dos veces antes de rendirse. Los registros del 6 dic lo mostraron: los mensajes que
  // fallaron nunca llegaron a Supabase.
  let data, error;
  for (let intento = 0; intento < 3; intento++) {
    if (intento) await new Promise((ok) => setTimeout(ok, intento * 1500));
    ({ data, error } = await conTiempo(c.functions.invoke('aria', { body: payload }), tiempo, 'Aria tardó demasiado en responder, intenta otra vez'));
    if (!error || !/failed to send|fetch/i.test(error.message || '') || navigator.onLine === false) break;
  }
  if (error) {
    let detalle = '';
    try { detalle = (await error.context?.json())?.error || ''; } catch {}
    if (!detalle && /not found|404/i.test(error.message || '')) detalle = 'La función de Aria aún no está instalada en la nube';
    if (!detalle && /failed to send|fetch/i.test(error.message || '')) detalle = navigator.onLine === false ? 'Sin internet: Aria necesita conexión' : 'Se cayó la conexión con Aria (lo intenté 3 veces).';
    throw new Error(detalle || error.message || String(error));
  }
  if (payload.buscar && data) return data; // buscar en internet: { texto, fuentes } o { error }
  if (!data?.content) throw new Error('Respuesta vacía de Aria');
  if (data.proveedor) anotarUso((u) => {
    const p = (u[data.proveedor] ||= { msj: 0, tok: 0 });
    p.msj++;
    p.tok += (data.usage?.input_tokens || 0) + (data.usage?.cache_read_input_tokens || 0) + (data.usage?.output_tokens || 0);
    if (data.hoy) { u.hoy = data.hoy; u.tope = data.tope; }
  });
  if (saldoCache && data.hoy) saldoCache.r.ia.hoy = data.hoy;
  return data;
}

// Voz de ElevenLabs: { texto, voz? } → audio (Blob); { listar: true } → { voces, porDefecto }
export async function voz(payload) {
  if (!estado.usuario) throw new Error('Para la voz de ElevenLabs entra con tu cuenta en Ajustes → Celular y PC');
  if (navigator.onLine === false) throw new Error('Sin internet');
  const c = await sb();
  let data, error;
  for (let intento = 0; intento < 2; intento++) {
    if (intento) await new Promise((ok) => setTimeout(ok, 1200));
    ({ data, error } = await conTiempo(c.functions.invoke('voz', { body: payload }), 30000, 'La voz tardó demasiado'));
    if (!error || !/failed to send|fetch/i.test(error.message || '')) break;
  }
  if (error) {
    let cuerpo = {};
    try { cuerpo = (await error.context?.json()) || {}; } catch {}
    let detalle = cuerpo.error || '';
    if (!detalle && /not found|404/i.test(error.message || '')) detalle = 'La función de voz aún no está instalada en la nube';
    if (!detalle && /failed to send|fetch/i.test(error.message || '')) detalle = 'No pude llegar a la función de voz (¿sin internet, o aún no está instalada?)';
    const e = new Error(detalle || error.message || String(error));
    if (cuerpo.sinCreditos) e.sinCreditos = true;
    throw e;
  }
  if (payload.texto) anotarUso((u) => { u.voz = (u.voz || 0) + payload.texto.length; });
  return data;
}

// Sube la lista de próximos avisos (solo si cambió); el servidor los manda a su hora
// Junto con los avisos va un resumen ya calculado (las mismas cifras que muestra la app), para que
// Claude Duet y otras herramientas lo lean sin tener que recalcular las tarjetas.
export function resumenParaFuera(D) {
  try {
    const h = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const R = F.resumenMes(D, h.slice(0, 7));
    const r = (n) => Math.round(Number(n) || 0);
    return {
      fecha: h,
      tema: paleta(D.ajustes.tema),
      disponibleHoy: F.cajaHoy(D) === null ? null : r(F.cajaHoy(D)),
      bolsillos: (() => { const B = F.cajaPorBolsillo(D); return B ? { efectivo: r(B.efectivo), nequi: r(B.nequi), cuentaBBVA: r(B.bbva) } : null; })(),
      recomendaciones: F.consejos(D).map((c) => ({ nivel: c.nivel, texto: c.texto })),
      costumbres: costumbres(D), // lo que Aria ha notado de lo que hace (el reloj y la burbuja lo usan)
      mes: { leQueda: r(R.queda), proyeccionCierre: r(R.proyeccion), gastado: r(R.consumo), conTarjeta: r(R.conTarjeta), ingresos: r(R.ingresos) },
      tarjetas: D.tarjetas.map((t) => { const e = F.estadoTarjeta(D, t); return { nombre: t.nombre, cupo: r(e.cupo), usado: r(e.usado), disponible: r(e.disponible), vencido: r(e.vencido), proximoPago: e.proximo?.pendiente > 0 ? { fecha: e.proximo.pago, monto: r(e.proximo.pendiente) } : null }; }),
      meDeben: D.deudas.filter((d) => d.tipo === 'meDeben' && F.saldoDeuda(d) > 0).map((d) => ({ persona: d.persona, saldo: r(F.saldoDeuda(d)), concepto: d.concepto || '' })),
      yoDebo: D.deudas.filter((d) => d.tipo === 'yoDebo' && F.saldoDeuda(d) > 0).map((d) => ({ persona: d.persona, saldo: r(F.saldoDeuda(d)), concepto: d.concepto || '' })),
    };
  } catch { return null; }
}

async function subirAvisos(forzar = false) {
  if (!estado.usuario) return;
  const D = S.get();
  const lista = [...avisosTodos(D), ...avisosModo(D, hoy())];
  const resumen = resumenParaFuera(D);
  const huella = S.canon(lista) + S.canon(resumen) + new Date().toISOString().slice(0, 10);
  // Aunque nada cambie, se vuelve a subir cada 30 min: "actualizado" le dice al widget del celular
  // qué tan frescas son las cifras (si no, mostraría "Datos de hace X h" con datos al día).
  const reciente = Date.now() - (Number(localStorage.getItem('nexo.avisos.t')) || 0) < 30 * 60e3;
  if (!forzar && reciente && localStorage.getItem('nexo.avisos.h') === huella) return;
  const c = await sb();
  const { error } = await c.from('nexo_avisos').upsert({ user_id: estado.usuario, avisos: lista, resumen, actualizado: new Date().toISOString() });
  if (!error) { localStorage.setItem('nexo.avisos.h', huella); localStorage.setItem('nexo.avisos.t', String(Date.now())); }
}

function descargarRespaldo() {
  const blob = new Blob([S.exportar()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nexo-respaldo-antes-de-nube-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Cada cambio hecho aquí se sube a los 1,5 s (si hay varios seguidos, va uno solo)
S.alGuardarLocal(() => {
  if (!estado.usuario) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(sincronizar, 1500);
});
// Al volver a la app o recuperar la señal, revisa si hay cambios del otro dispositivo
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sincronizar(); avisarCharla(); } });
window.addEventListener('online', () => { sincronizar(); avisarCharla(); });

// ---------- los aparatos: carga, lugar y si dan señales (tabla nexo_aparatos, supabase/aparatos.sql) ----------
const LLAVE_AP = 'nexo.aparatos';
export const aparatos = () => { try { return JSON.parse(localStorage.getItem(LLAVE_AP)) || []; } catch { return []; } };
export async function traerAparatos() {
  if (!estado.usuario || navigator.onLine === false) return aparatos();
  try {
    const { data } = await (await sb()).from('nexo_aparatos').select('aparato,bateria,cargando,lat,lon,lugar,lugar_t,apagado,visto');
    if (data) localStorage.setItem(LLAVE_AP, JSON.stringify(data));
  } catch { /* queda lo último que se supo */ }
  return aparatos();
}
/** El PC se despide antes de apagarse; la función "avisos" espera, mira si volvió a dar señales y le avisa a Juan al celular. */
export async function meApago() {
  if (!estado.usuario) return;
  const c = await sb();
  await c.from('nexo_aparatos').upsert({ user_id: estado.usuario, aparato: 'pc', apagado: true, visto: new Date().toISOString() });
  await c.functions.invoke('avisos', { body: { apagado: true } });
}
/** Este aparato sigue aquí (lo usa el programa del PC). */
export async function aquiEstoy(aparato) {
  if (!estado.usuario || navigator.onLine === false) return;
  await (await sb()).from('nexo_aparatos').upsert({ user_id: estado.usuario, aparato, apagado: false, visto: new Date().toISOString() });
}
