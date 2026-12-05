// Fase 3: tus datos en la nube (Supabase) para tenerlos iguales en el celular y el PC.
// La dirección y la clave pública van aquí; la seguridad la pone la base (cada quien solo ve su fila).
import * as S from './store.js';
import { avisosTodos } from './tiempo.js';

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
      .subscribe();
  }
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
// Aria: manda la conversación a la función "aria" (que tiene la clave de Claude) y devuelve su respuesta
export async function aria(payload) {
  if (!estado.usuario) throw new Error('Para hablar con Aria entra con tu cuenta en Ajustes → Celular y PC');
  if (navigator.onLine === false) throw new Error('Sin internet: Aria necesita conexión');
  const c = await sb();
  const { data, error } = await conTiempo(c.functions.invoke('aria', { body: payload }), 120000, 'Aria tardó demasiado en responder, intenta otra vez');
  if (error) {
    let detalle = '';
    try { detalle = (await error.context?.json())?.error || ''; } catch {}
    if (!detalle && /not found|404/i.test(error.message || '')) detalle = 'La función de Aria aún no está instalada en la nube';
    if (!detalle && /failed to send|fetch/i.test(error.message || '')) detalle = 'No pude llegar a Aria en la nube (¿sin internet, o la función aún no está instalada?)';
    throw new Error(detalle || error.message || String(error));
  }
  if (!data?.content) throw new Error('Respuesta vacía de Aria');
  return data;
}

// Voz de ElevenLabs: { texto, voz? } → audio (Blob); { listar: true } → { voces, porDefecto }
export async function voz(payload) {
  if (!estado.usuario) throw new Error('Para la voz de ElevenLabs entra con tu cuenta en Ajustes → Celular y PC');
  if (navigator.onLine === false) throw new Error('Sin internet');
  const c = await sb();
  const { data, error } = await conTiempo(c.functions.invoke('voz', { body: payload }), 30000, 'La voz tardó demasiado');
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
  return data;
}

// Sube la lista de próximos avisos (solo si cambió); el servidor los manda a su hora
async function subirAvisos(forzar = false) {
  if (!estado.usuario) return;
  const lista = avisosTodos(S.get());
  const huella = S.canon(lista) + new Date().toISOString().slice(0, 10);
  if (!forzar && localStorage.getItem('nexo.avisos.h') === huella) return;
  const c = await sb();
  const { error } = await c.from('nexo_avisos').upsert({ user_id: estado.usuario, avisos: lista, actualizado: new Date().toISOString() });
  if (!error) localStorage.setItem('nexo.avisos.h', huella);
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
window.addEventListener('online', () => sincronizar());
