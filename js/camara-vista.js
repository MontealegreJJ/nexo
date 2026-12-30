// Página Cámara: el video en vivo, las flechas para moverla y las posiciones guardadas. La conexión está en camara.js.
import { esc } from './util.js';
import { ic } from './icons.js';
import { conectar, Pantalla, alGirar } from './camara.js';

const LLAVE = 'nexo.camaras'; // solo los nombres, para entender "muéstrame la sala" antes de conectarse
export const sabe = () => { try { return JSON.parse(localStorage.getItem(LLAVE)) || {}; } catch { return {}; } };
const recordar = (x) => { try { localStorage.setItem(LLAVE, JSON.stringify({ ...sabe(), ...x })); } catch { /* sin espacio */ } };

// Una sola conexión: la página se vuelve a pintar al sincronizar y el video no se puede cortar por eso
const E = { con: null, turno: 0, nombre: '', estado: 'cerrada', texto: '', info: null, hd: true, puesto: -1, guardando: false, nombrando: false, pendiente: null, ultimo: 0, reintentos: 0 };
let lienzo = null, pantalla = null, raiz = null, ayuda = {}, reloj = null, flecha = null;

const giro = () => ayuda.giro?.(E.nombre) || 0; // cuánto se gira la imagen, si la cámara quedó montada de lado
const ocultos = () => ayuda.ocultos?.(E.nombre) || []; // los puestos que sobran: solo salen al guardar otra posición
const FLECHAS = [['arriba', 'M6 15l6-6 6 6', 'Subir'], ['izquierda', 'M15 6l-6 6 6 6', 'Girar a la izquierda'], ['derecha', 'M9 6l6 6-6 6', 'Girar a la derecha'], ['abajo', 'M6 9l6 6 6-6', 'Bajar']];

export function html() {
  return `<a class="volver" href="#inicio">${ic('atras')} Inicio</a><section class="card cam" data-cam>
    <div class="cam-cuales" data-cam-cuales></div>
    <div class="cam-marco" data-cam-marco><div class="cam-aviso" data-cam-aviso role="status"></div>
      <div class="cam-flechas" data-cam-flechas hidden>${FLECHAS.map(([l, d, t]) => `<button type="button" class="cam-f f-${l}" data-lado="${l}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div>
    </div>
    <div class="fila cam-pie"><small class="muted" data-cam-datos></small><div class="botones"><button type="button" class="btn chico" data-cam-hd title="La baja se ve menos nítida y gasta menos datos"></button><button type="button" class="btn chico" data-cam-girar>Girar imagen</button><button type="button" class="btn chico" data-cam-grande>Pantalla completa</button></div></div>
    <div data-cam-pos></div></section>`;
}

function pintar() {
  if (!raiz?.isConnected) return;
  const q = (s) => raiz.querySelector(s), viendo = E.estado === 'viendo', cams = sabe().camaras || [];
  q('[data-cam-cuales]').innerHTML = cams.length > 1 ? `<div class="seg">${cams.map((c) => `<button type="button" data-cam-ver="${esc(c)}" class="${c === E.nombre ? 'on' : ''}" aria-pressed="${c === E.nombre}">${esc(c)}</button>`).join('')}</div>` : `<h3>${esc(E.nombre || cams[0] || 'Cámara')}</h3>`;
  const a = q('[data-cam-aviso]');
  a.hidden = viendo;
  a.innerHTML = `<p>${esc(E.texto)}</p>${E.estado === 'error' ? '<button type="button" class="btn primario" data-cam-otra>Probar otra vez</button>' : ''}`;
  q('[data-cam-flechas]').hidden = !viendo || !E.info?.mueve;
  q('[data-cam-datos]').innerHTML = viendo ? '<span class="cam-vivo"></span> En vivo' : '';
  q('[data-cam-hd]').textContent = E.hd ? 'Calidad: alta' : 'Calidad: baja';
  if (pantalla) pantalla.giro = giro();
  q('[data-cam-marco]').classList.toggle('de-lado', giro() % 180 !== 0);
  const f = q('[data-cam-pos]');
  if (!viendo || !E.info?.mueve) { f.innerHTML = ''; return; }
  if (f.contains(document.activeElement) && document.activeElement.matches('input')) return; // está escribiendo el nombre
  const ps = E.info.puestos || [], n = E.puesto, suyo = ps[n];
  f.innerHTML = !ps.length ? '' : `<h4>Posiciones</h4>
    <div class="cam-ps">${ps.map((p, i) => (!E.guardando && ocultos().includes(i) ? '' : `<button type="button" class="btn chico${i === n && !E.guardando ? ' on' : ''}" data-cam-puesto="${i}">${esc(p || `Puesto ${i + 1}`)}</button>`)).join('')}</div>
    ${E.guardando ? '<p class="chico">Toca el puesto donde la guardo. Lo que haya en ese puesto se reemplaza.</p>'
    : suyo !== undefined && (!suyo || E.nombrando) ? `<form class="cam-nueva" data-cam-nueva><input name="n" maxlength="30" placeholder="¿Cómo se llama?" value="${esc(suyo)}" autocomplete="off" aria-label="Nombre de esta posición"><button class="btn chico primario">Ponerle nombre</button></form>
      ${E.info.sueltos?.length ? `<div class="cam-ps">${E.info.sueltos.map((x) => `<button type="button" class="btn chico" data-cam-suelto="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}` : ''}
    <div class="botones"><button type="button" class="btn chico" data-cam-guardar>${E.guardando ? 'Cancelar' : 'Guardar lo que se ve'}</button>${suyo && !E.nombrando && !E.guardando ? '<button type="button" class="btn chico" data-cam-nombrar>Cambiar nombre</button>' : ''}${suyo !== undefined && !E.guardando ? '<button type="button" class="btn chico" data-cam-quitar>Quitar</button>' : ''}</div>
    <p class="muted chico">Son las mismas de V380 Pro. Si tocas un puesto y la cámara no se mueve, está vacío.</p>`;
}
const poner = (estado, texto = '') => { E.estado = estado; E.texto = texto; pintar(); };

function hacerPendiente() {
  const p = E.pendiente; E.pendiente = null;
  if (!p || !E.info) return;
  if (p.mover) { if (!E.info.mueve) return ayuda.toast('Esta cámara no se mueve'); mover(p.mover); setTimeout(parar, p.ms || 1300); }
  else if (p.ir) irPorNombre(p.ir);
}
function ir(i) { E.puesto = i; E.nombrando = false; E.con?.decir({ ir: i }); pintar(); }
function irPorNombre(n) { const i = (E.info.puestos || []).findIndex((x) => x.toLowerCase() === n.toLowerCase()); if (i < 0) ayuda.toast(`No tengo la posición ${n}`); else ir(i); }
function quitar() {
  const i = E.puesto, nombre = E.info.puestos[i];
  if (!confirm(`¿Quitar ${nombre || `el puesto ${i + 1}`} de la lista?`)) return;
  if (nombre) llamar('');
  E.puesto = -1; ayuda.ocultar?.(E.nombre, [...ocultos().filter((x) => x !== i), i]); pintar();
}
function llamar(nombre) { E.nombrando = false; E.con?.decir({ llamar: E.puesto, nombre }); }
function mensaje(m) {
  if (m.camaras) {
    const ps = sabe().posiciones || {}; recordar({ camaras: m.camaras, posiciones: Object.fromEntries(m.camaras.filter((c) => ps[c]).map((c) => [c, ps[c]])) });
    if (!m.camaras.length) return poner('error', 'El Moto no tiene cámaras. Agrégala en Aria Widget → Cámara de la casa.');
    E.nombre = m.camaras.find((c) => c.toLowerCase() === E.nombre.toLowerCase()) || (E.nombre ? '' : m.camaras[0]);
    if (!E.nombre) { E.nombre = m.camaras[0]; ayuda.toast('No tengo una cámara con ese nombre'); }
    return ver(E.nombre);
  }
  if (m.abierta) { E.info = m; E.nombre = m.abierta; }
  if (m.puestos) { E.info = { ...E.info, puestos: m.puestos, sueltos: m.sueltos }; recordar({ posiciones: { ...sabe().posiciones, [E.nombre]: m.puestos.filter(Boolean) } }); }
  if (m.error) { E.info = null; return poner('error', m.error); }
  pintar();
}
function ver(nombre) {
  E.nombre = nombre; E.info = null; E.puesto = -1; E.guardando = E.nombrando = false; E.ultimo = Date.now(); pantalla.cerrar();
  poner('buscando', `Abriendo ${nombre}…`); E.con?.decir({ ver: nombre, alta: E.hd });
}

async function abrir() {
  const mio = ++E.turno;
  E.con?.cerrar(); E.con = null; E.info = null;
  if (!('VideoDecoder' in window) || !('RTCPeerConnection' in window)) return poner('error', 'Este navegador no sabe mostrar el video. Actualiza Chrome.');
  lienzo ||= Object.assign(document.createElement('canvas'), { className: 'cam-lienzo' });
  pantalla ||= new Pantalla(lienzo, () => { E.ultimo = Date.now(); if (E.estado === 'buscando' && E.info) { E.reintentos = 0; poner('viendo'); hacerPendiente(); } });
  poner('conectando', 'Llamando al Moto…');
  const con = await conectar(ayuda.pedir, {
    alMensaje: (m) => { if (mio === E.turno) mensaje(m); },
    alCuadro: (q) => { if (mio === E.turno && E.info) pantalla.cuadro(q); },
    alCerrar: () => { if (mio !== E.turno) return; E.con = null; if (E.reintentos++ < 2) { poner('conectando', 'Se cortó. Conectando otra vez…'); setTimeout(() => { if (mio === E.turno) abrir(); }, 1500); } else poner('error', 'Se cortó la conexión con el Moto.'); },
  });
  if (mio !== E.turno) return con.cerrar?.();
  if (con.error) return poner('error', con.error);
  E.con = con;
  if (sabe().camaras?.length && E.estado === 'conectando') poner('buscando', 'Abriendo la cámara…');
}

function mover(lado) { parar(false); if (E.puesto >= 0) { E.puesto = -1; pintar(); } const va = () => E.con?.decir({ mover: alGirar(lado, giro()) }); va(); flecha = setInterval(va, 300); }
function parar(avisar = true) { if (!flecha) return; clearInterval(flecha); flecha = null; if (avisar) E.con?.decir({ quieta: true }); }

/** Desde la voz: { ver, ir, mover, ms }. Queda pendiente hasta que se vea el video. */
export function pedir(p) {
  E.pendiente = p.mover || p.ir ? p : null;
  const otra = p.ver && p.ver.toLowerCase() !== E.nombre.toLowerCase();
  if (E.con && raiz?.isConnected) { if (otra) ver(p.ver); else hacerPendiente(); } else if (p.ver) E.nombre = p.ver;
}

export function montar(el, opciones) {
  raiz = el.querySelector('[data-cam]'); ayuda = opciones;
  if (E.estado === 'cerrada') { E.reintentos = 0; abrir(); }
  if (lienzo) raiz.querySelector('[data-cam-marco]').prepend(lienzo);
  pintar();
  raiz.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.camVer) ver(d.camVer);
    else if ('camOtra' in d) { E.reintentos = 0; abrir(); }
    else if ('camHd' in d) { E.hd = !E.hd; if (E.con) ver(E.nombre); else pintar(); }
    else if ('camGirar' in d) { ayuda.girar?.(E.nombre, (giro() + 90) % 360); pintar(); }
    else if ('camGrande' in d) { const m = raiz.querySelector('[data-cam-marco]'); if (document.fullscreenElement) document.exitFullscreen(); else m.requestFullscreen?.().catch(() => {}); }
    else if (d.camPuesto) { const i = +d.camPuesto; if (E.guardando) { E.guardando = false; E.puesto = i; E.nombrando = false; E.con?.decir({ guardar: i }); if (ocultos().includes(i)) ayuda.ocultar?.(E.nombre, ocultos().filter((x) => x !== i)); ayuda.toast('Guardada'); pintar(); } else ir(i); }
    else if (d.camSuelto) llamar(d.camSuelto);
    else if ('camGuardar' in d) { E.guardando = !E.guardando; pintar(); }
    else if ('camQuitar' in d) quitar();
    else if ('camNombrar' in d) { E.nombrando = true; pintar(); raiz.querySelector('[data-cam-nueva] input').focus(); }
  };
  raiz.onsubmit = (e) => { e.preventDefault(); const i = e.target.elements.n, n = i.value.trim(); if (!n) return i.focus(); i.blur(); llamar(n); };
  const fl = raiz.querySelector('[data-cam-flechas]');
  fl.onpointerdown = (e) => { const l = e.target.closest('[data-lado]')?.dataset.lado; if (l) { e.preventDefault(); try { fl.setPointerCapture(e.pointerId); } catch { /* nada */ } mover(l); } };
  fl.onpointerup = fl.onpointercancel = () => parar();
  fl.oncontextmenu = (e) => e.preventDefault();
  fl.onkeydown = (e) => { const l = e.target.dataset?.lado; if (l && !e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mover(l); } };
  fl.onkeyup = () => parar();
  reloj ||= setInterval(() => { if (['viendo', 'buscando'].includes(E.estado) && E.con && Date.now() - E.ultimo > 15000) ver(E.nombre); }, 3000); // se quedó quieto: se pide otra vez
}

/** Al salir de la página o esconder la app se suelta la cámara: no queda nada prendido ni gastando datos. */
export function soltar() {
  if (E.estado === 'cerrada') return;
  E.turno++; parar(); E.con?.cerrar(); E.con = null; E.info = null; E.estado = 'cerrada'; pantalla?.cerrar();
  if (lienzo) { lienzo.width = lienzo.width; lienzo.remove(); }
  clearInterval(reloj); reloj = null;
}
