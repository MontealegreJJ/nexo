import * as Rp from './reportes.js';
import * as S from './store.js';
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, COLORES_TARJETA, categoria } from './store.js';
import { iso, plata, plataCorta, hoy, nombreMes, fechaBonita, fechaRelativa, moverPeriodo, diasEntre, diasMes, esc, sum, periodoDe, sinTildes, mesCorto, uid, sumarDias, dudoso, msDeVoz, reglasDictado } from './util.js';
import * as N from './nomina.js';
import * as H from './horas.js';
import { guardarArchivo, borrarArchivo, borrarArchivos, abrirArchivo } from './archivos.js';
import * as F from './finanzas.js';
import * as Nube from './nube.js';
import * as T from './tiempo.js';
import { interpretar, leerMonto } from './parser.js';
import { ic } from './icons.js';
import { enWidgetPC, vozDisponible, escuchar, detener, cancelar, escuchando, mensajeError, ponerTranscriptor, ponerModo } from './voz.js';
import * as A from './aria.js';
import { APARATOS } from './charla.js';
import { revisarGasto } from './gastos.js';
import { iniciarCosmos, PLANETAS } from './cosmos.js';
import * as Tab from './tablero.js';
import { esManana, pedirClima, saludoManana } from './saludo.js';
import { pedir as pedirPC, atender as atenderPC, clavesPdf, alAgregarClave, faltaClave, guardarCopia, pdfDescargados, alLeerNomina, nominaFalta } from './pc.js';
import { TEMAS, ponerTema, esColor, tono, alCambiarTema } from './temas.js';
import * as Menu from './menu.js';
import * as Dm from './domicilios.js';
import * as Sa from './salud.js';
import * as Rs from './resumen.js';
import * as U from './ubicacion.js';
import * as Mo from './moto.js';
import * as Ex from './extractos.js';
import * as ExV from './extractos-vista.js';
import * as Ba from './bancos.js';
import * as Bv from './bancos-vista.js';
import * as Co from './cobros.js';
import * as Cam from './camara-vista.js';
import * as Mando from './mando.js';
import * as Uso from './uso.js';
import { cambioDeModo, metasDe } from './modo.js';
import * as Ps from './pasos.js';
import { primera } from './agenda.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');
const leerPlata = (v) => leerMonto(String(v || '').replace(/\$/g, ''))?.valor || 0;
const pct = (n, d = 1) => `${Number(n).toLocaleString('es-CO', { maximumFractionDigits: d })} %`;
const cuotasTxt = (n) => (n > 1 ? ` · ${n} cuotas` : '');

let mesVista = hoy().slice(0, 7);
let filtroMov = 'todos';
let pestañaDeuda = 'meDeben';
const reco = { monto: 0, cat: 'comida', cuotas: 1 };

// ---------- navegación ----------
function ruta() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'inicio';
  const [base, q] = h.split('?');
  const [r, id] = base.split('/');
  return { r, id, q: new URLSearchParams(q || '') };
}

// Abajo van tres accesos, el orbe y el menú con todas las páginas (menu.js). Al cambiar, la vista sale
// hacia un lado y la nueva entra por el otro (como deslizar); hacia Aria se acerca desde el orbe.
ponerTema(S.get().ajustes.tema); // antes de dibujar nada, para que no se vea el dorado un momento
const cosmos = iniciarCosmos($('#cosmos'));
const GRUPO = { tarjeta: 'tarjetas', deuda: 'deudas', ajustes: 'plan', nomina: 'plan', salida: 'plan', resumen: 'semana', correo: 'inicio', extracto: 'inicio', cobros: 'inicio', movs: 'inicio', camara: 'inicio', reportes: 'plan' };
const ORDEN = ['inicio', 'semana', 'domicilios', 'moto', 'salud', 'movimientos', 'tarjetas', 'deudas', 'plan', 'chat'];
const ANIMS = ['sale', 'sale-izq', 'sale-der', 'aterriza', 'entra', 'entra-der', 'entra-izq'];
let salto = null; // dónde tocaste (para que Aria se abra desde el orbe)
document.addEventListener('click', (e) => {
  const p = e.target.closest('.acc, .nucleo');
  if (!p) return;
  const r = p.getBoundingClientRect();
  salto = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, true);

// Barra de abajo y columna del PC
let barraPintada = '';
function pintarMenu(r) {
  const html = Menu.htmlBarra(S.get().ajustes, r) + '|' + r;
  if (html === barraPintada) return;
  barraPintada = html;
  $('#barra').innerHTML = html.slice(0, html.lastIndexOf('|'));
  $('#riel').innerHTML = Menu.htmlRiel(r);
}
function abrirMenu(elige = null) {
  abrirHoja(Menu.htmlMenu(ruta().r, elige), (hj) => {
    hj.addEventListener('click', (e) => {
      const a = e.target.closest('a.acc');
      if (a || e.target.closest('[data-cerrar]')) { cerrarHoja(); return; }
      if (e.target.closest('[data-menu-elegir]')) { elige = [...Menu.accesos(S.get().ajustes)]; repinta(); return; }
      const x = e.target.closest('[data-elige]');
      if (x) {
        const id = x.dataset.elige;
        if (elige.includes(id)) elige = elige.filter((y) => y !== id);
        else if (elige.length < 3) elige = [...elige, id];
        else { toast('Ya tienes 3: quita una primero'); return; }
        repinta(); return;
      }
      if (e.target.closest('[data-menu-guardar]') && elige?.length === 3) { S.guardarAjustes({ accesos: elige }); cerrarHoja(); pintarMenu(ruta().r); toast('Listo, así quedan abajo'); }
    });
    const repinta = () => { hj.innerHTML = `<div class="agarre"></div>${Menu.htmlMenu(ruta().r, elige)}`; };
  });
}
$('#barra').addEventListener('click', (e) => { if (e.target.closest('[data-menu]')) abrirMenu(); });

// páginas donde se ve la charla: ahí Aria contesta sin cambiarte de sitio
const CON_CHARLA = ['inicio', 'aria', 'chat', 'tablero'];

function render() {
  const { r } = ruta();
  if (r === 'inicio' && pintar.ultima === 'inicio' && render.grupo === 'inicio' && $('#mando')) { pintarMando(); return; }
  const grupo = GRUPO[r] || r;
  const cambia = render.grupo && grupo !== render.grupo && !['nuevo', 'voz'].includes(r);
  const ia = ORDEN.indexOf(render.grupo), ib = ORDEN.indexOf(grupo);
  const dir = ia >= 0 && ib >= 0 ? Math.sign(ib - ia) : 0;
  if (cambia && render.deslizo) { // ya salió con el dedo: solo entra la nueva
    render.grupo = grupo; render.deslizo = 0;
    if (!sinMovimiento) cosmos.saltar(dir);
    pintar(sinMovimiento ? false : dir || 'zoom');
    return;
  }
  if (cambia && !sinMovimiento) {
    render.grupo = grupo;
    cosmos.saltar(dir);
    view.classList.remove(...ANIMS);
    view.classList.add(dir > 0 ? 'sale-izq' : dir < 0 ? 'sale-der' : 'sale');
    clearTimeout(render.t);
    render.t = setTimeout(() => { view.classList.remove(...ANIMS); pintar(dir || 'zoom'); }, 160);
    return;
  }
  render.grupo = grupo;
  pintar(false);
}

function pintar(viaje) {
  const { r, id, q } = ruta();
  if (r === 'aria' && q.get('t')) { const t = q.get('t'); history.replaceState(null, '', '#aria'); render(); ariaEnviar(t); return; }
  if (r === 'nuevo' || r === 'voz') { history.replaceState(null, '', '#inicio'); render(); hojaMovimiento({ linea: q.get('t') || '', voz: r === 'voz' }); return; }
  const vistas = { inicio: vInicio, camara: Cam.html, movimientos: vMovimientos, tarjetas: vTarjetas, tarjeta: vTarjeta, deudas: vDeudas, deuda: vDeuda, plan: vPlan, ajustes: vAjustes, nomina: vNomina, salida: vSalida, semana: vSemana, aria: vAria, chat: vChat, domicilios: vDomicilios, moto: vMoto, salud: vSalud, resumen: vResumen, correo: vCorreo, extracto: vExtracto, cobros: vCobros, movs: vMovs, reportes: vReportes, tablero: vTablero };
  const f = vistas[r] || vInicio;
  const nueva = r !== pintar.ultima || id !== pintar.ultimoId;
  const y = nueva ? 0 : window.scrollY;
  const grupo = GRUPO[r] || r;
  ponerTema(S.get().ajustes.tema);
  if (document.body.dataset.planeta !== grupo) {
    document.body.dataset.planeta = grupo;
    cosmos.tinte((PLANETAS[grupo] || PLANETAS.aria).rgb);
  }
  document.body.classList.toggle('en-aria', r === 'aria');
  document.body.classList.toggle('en-chat', r === 'chat');
  document.body.classList.toggle('en-tablero', r === 'tablero');
  document.body.classList.toggle('en-mando', f === vInicio);
  document.body.dataset.pag = r;
  view.classList.remove('arrastrando');
  view.style.transition = ''; view.style.transform = ''; view.style.opacity = '';
  view.innerHTML = f(id);
  ubicarOrbe();
  if (viaje === 'zoom') {
    const s = salto || { x: innerWidth / 2, y: innerHeight - 60 };
    const caja = view.getBoundingClientRect();
    view.style.setProperty('--ox', `${s.x - caja.left}px`);
    view.style.setProperty('--oy', `${s.y - caja.top + window.scrollY}px`);
    view.classList.remove(...ANIMS); void view.offsetWidth; view.classList.add('aterriza');
    salto = null;
  } else if (viaje) {
    view.classList.remove(...ANIMS); void view.offsetWidth; view.classList.add(viaje > 0 ? 'entra-der' : 'entra-izq');
    salto = null;
  } else if (nueva) { view.classList.remove(...ANIMS); void view.offsetWidth; view.classList.add('entra'); }
  pintar.ultima = r; pintar.ultimoId = id;
  marcarCorreoArriba();
  window.scrollTo(0, y);
  contar();
  pintarMenu(r);
  if (!CON_CHARLA.includes(r)) ariaSalir();
  if (r !== 'camara') Cam.soltar();
  if (!['aria', 'inicio'].includes(r)) ariaMicApagar();
  montar[r]?.(id);
}

// Deslizar con el dedo: la vista sigue al dedo; al soltar pasa a la
// sección vecina. No se activa sobre cosas que ya se arrastran de lado (tablas, chips).
// Antes, deslizar un movimiento lo borraba: el 5 dic se borraron así dos compras de la Daviplata al
// cambiar de sección. Ahora un movimiento solo se borra desde su hoja (tocarlo → Borrar).
(() => {
  const NO = 'input, textarea, select, .tabla-scroll, .hoja, .seg, .cam-marco';
  let ini = null, recien = 0;
  const desplazableX = (el) => {
    for (; el && el !== view; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  };
  const grupoActual = () => { const { r } = ruta(); return GRUPO[r] || r; };
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || document.body.classList.contains('en-aria')) return;
    const i = ORDEN.indexOf(grupoActual());
    if (i < 0 || e.target.closest(NO) || desplazableX(e.target)) return;
    ini = { x: e.clientX, y: e.clientY, i, id: e.pointerId, activo: false, dx: 0, v: 0, tx: e.clientX, tt: e.timeStamp };
  });
  view.addEventListener('pointermove', (e) => {
    if (!ini || e.pointerId !== ini.id) return;
    const dx = e.clientX - ini.x, dy = e.clientY - ini.y;
    if (!ini.activo) {
      // está bajando la página (se necesita más de lado que de arriba a abajo, con algo de margen)
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 0.9) { ini = null; return; }
      if (Math.abs(dx) < 10) return;
      ini.activo = true;
      try { view.setPointerCapture(e.pointerId); } catch { /* nada */ }
      view.classList.remove(...ANIMS);
      view.classList.add('arrastrando');
    }
    const borde = (ini.i === 0 && dx > 0) || (ini.i === ORDEN.length - 1 && dx < 0);
    const d = borde ? dx / 3 : dx; // en las puntas se resiste
    ini.dx = d;
    // velocidad del dedo (px/ms, suavizada): un "flick" rápido cambia de sección aunque sea corto
    const dt = Math.max(1, e.timeStamp - ini.tt);
    ini.v = ini.v * 0.6 + ((e.clientX - ini.tx) / dt) * 0.4; ini.tx = e.clientX; ini.tt = e.timeStamp;
    // se pinta una vez por cuadro (el dedo manda más eventos que cuadros)
    if (!ini.cuadro) ini.cuadro = requestAnimationFrame(() => {
      if (!ini) return;
      ini.cuadro = 0;
      view.style.transition = 'none';
      view.style.transform = `translate3d(${ini.dx * 0.7}px,0,0)`;
      view.style.opacity = String(1 - Math.min(0.55, Math.abs(ini.dx) / 420));
    });
  });
  const soltar = (e) => {
    if (!ini || e.pointerId !== ini.id) return;
    const { activo, dx, i, v, cuadro } = ini; ini = null;
    if (cuadro) cancelAnimationFrame(cuadro);
    if (!activo) return;
    recien = Date.now();
    view.classList.remove('arrastrando');
    // pasa si lo arrastraste bastante o si lo lanzaste rápido hacia ese lado
    const dir = e.type === 'pointercancel' && Math.abs(dx) < 90 ? 0 : (dx < -55 || (dx < -25 && v < -0.45)) ? 1 : (dx > 55 || (dx > 25 && v > 0.45)) ? -1 : 0;
    const j = i + dir;
    if (!dir || j < 0 || j >= ORDEN.length) { // vuelve a su puesto
      view.style.transition = 'transform .3s cubic-bezier(.2,.85,.25,1), opacity .3s';
      view.style.transform = ''; view.style.opacity = '';
      setTimeout(() => { view.style.transition = ''; }, 320);
      return;
    }
    view.style.transition = 'transform .15s ease-in, opacity .15s ease-in';
    view.style.transform = `translateX(${-dir * 45}%)`; view.style.opacity = '0';
    setTimeout(() => { render.deslizo = dir; location.hash = '#' + ORDEN[j]; }, 140);
  };
  view.addEventListener('pointerup', soltar);
  view.addEventListener('pointercancel', soltar);
  // si acabas de arrastrar, ese toque no abre lo que había debajo
  view.addEventListener('click', (e) => { if (Date.now() - recien < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
  // en el PC: flechas izquierda/derecha
  document.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]') || document.querySelector('.hoja')) return;
    const i = ORDEN.indexOf(grupoActual());
    const j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (i >= 0 && j >= 0 && j < ORDEN.length) location.hash = '#' + ORDEN[j];
  });
})();
window.addEventListener('hashchange', render);
// Una sola vez: lo primero que Juan pidió para su lista "Quiero comprarme" (ids fijos: si otro
// celular también lo agrega, se juntan en vez de duplicarse; si los borra, no vuelven)
if (!S.get().ajustes.deseosIniciales) {
  const ya = new Set((S.get().deseos || []).map((d) => d.id));
  const t = Date.now();
  [
    { id: 'deseo-ram', nombre: 'RAM DDR5 16 GB', precio: 1050000, prioridad: 1, cuotas: 9, sinInteres: true, link: '', nota: 'XPG 5600 MHz en Mercado Libre', creado: t, comprado: null },
    { id: 'deseo-cargador', nombre: 'Cargador', precio: 180000, prioridad: 2, cuotas: null, link: '', nota: '', creado: t + 1, comprado: null },
    { id: 'deseo-tapete', nombre: 'Tapete', precio: 0, prioridad: 3, cuotas: null, link: '', nota: '', creado: t + 2, comprado: null },
  ].filter((d) => !ya.has(d.id) && !(S.get().borrados || {})[d.id]).forEach((d) => S.guardarDeseo(d));
  S.guardarAjustes({ deseosIniciales: true });
}
S.alCambiar(() => { ponerTema(S.get().ajustes.tema); if (['aria', 'chat'].includes(ruta().r)) return; if (ruta().r === 'tablero') { pintarTablero(); return; } if (!document.querySelector('.hoja-fondo:not(.saliendo)')) render(); else render.pendiente = true; });

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const vibrar = (ms = 12) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch {} };

// Las cifras grandes cuentan desde su valor anterior hasta el nuevo
const previos = {};
function contar() {
  for (const el of $$('[data-cuenta]')) {
    const k = el.dataset.cuenta, hasta = Number(el.dataset.v) || 0;
    const desde = previos[k] ?? (sinMovimiento ? hasta : 0);
    previos[k] = hasta;
    if (desde === hasta) continue;
    const t0 = performance.now(), dur = 650;
    const paso = (t) => {
      const x = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - x, 3);
      el.textContent = plata(desde + (hasta - desde) * e);
      if (x < 1 && el.isConnected) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
}

// ---------- piezas de interfaz ----------
function toast(texto, deshacer, ms, nivel) {
  const t = $('#toast');
  t.dataset.nivel = nivel || '';
  vibrar();
  t.classList.remove('on'); void t.offsetWidth;
  t.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button>Deshacer</button>' : ''}`;
  t.classList.add('on');
  clearTimeout(toast.tm);
  if (deshacer) t.querySelector('button').onclick = () => { deshacer(); t.classList.remove('on'); };
  toast.tm = setTimeout(() => t.classList.remove('on'), ms || (deshacer ? 6000 : 3000));
}

function abrirHoja(html, alMontar, alCerrar) {
  cerrarHoja();
  const fondo = document.createElement('div');
  fondo._alCerrar = alCerrar;
  fondo.className = 'hoja-fondo';
  fondo.innerHTML = `<div class="hoja" role="dialog"><div class="agarre"></div>${html}</div>`;
  fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrarHoja(); });
  document.body.appendChild(fondo);
  document.body.classList.add('sin-scroll');
  requestAnimationFrame(() => fondo.classList.add('on'));
  const hoja = fondo.querySelector('.hoja');
  arrastrarParaCerrar(hoja);
  alMontar?.(hoja);
}
function arrastrarParaCerrar(hoja) {
  let y0 = null, dy = 0;
  hoja.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.agarre, .hoja-cab') || e.target.closest('button')) return;
    y0 = e.clientY; dy = 0; hoja.classList.add('arrastrando'); hoja.setPointerCapture(e.pointerId);
  });
  hoja.addEventListener('pointermove', (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.clientY - y0);
    hoja.style.transform = `translateY(${dy}px)`;
  });
  const soltar = () => {
    if (y0 === null) return;
    y0 = null; hoja.classList.remove('arrastrando');
    if (dy > 90) cerrarHoja(); else hoja.style.transform = '';
  };
  hoja.addEventListener('pointerup', soltar);
  hoja.addEventListener('pointercancel', soltar);
}
function cerrarHoja() {
  const f = $('.hoja-fondo:not(.saliendo)');
  if (!f) return;
  f.classList.add('saliendo');
  f.classList.remove('on');
  if (f._alCerrar) { const cb = f._alCerrar; f._alCerrar = null; setTimeout(cb, 220); }
  setTimeout(() => f.remove(), sinMovimiento ? 0 : 200);
  document.body.classList.remove('sin-scroll');
  if (render.pendiente) { render.pendiente = false; render(); }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarHoja(); });

const cabHoja = (titulo) => `<div class="hoja-cab"><h2>${esc(titulo)}</h2><button class="icono" data-cerrar aria-label="Cerrar">${ic('cerrar')}</button></div>`;
const barra = (pct, color) => `<div class="barra"><i style="width:${Math.min(100, Math.max(0, pct * 100)).toFixed(1)}%;${color ? `background:${color}` : ''}"></i></div>`;
const colorPct = (p) => (p > 1 ? 'var(--rojo)' : p >= (S.get().ajustes.alertaPct || 80) / 100 ? 'var(--amarillo)' : '');
// texto oscuro sobre tarjetas claras
const textoSobre = (hex) => { const n = parseInt(String(hex || '#333').slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.55 ? '#0b0b0c' : '#fafafa'; };
const nombreTarjeta = (id) => S.get().tarjetas.find((t) => t.id === id)?.nombre || 'Tarjeta';
function metodoTxt(m) {
  if (m.metodo === 'tarjeta') return nombreTarjeta(m.tarjetaId) + cuotasTxt(m.cuotas);
  if (m.tipo === 'ingreso' && !m.bolsillo) return '';
  return S.bolsillo(F.bolsilloDe(m))?.corto || 'Efectivo';
}
// chips de Efectivo / Nequi / Cuenta BBVA (sel = id elegido, o null)
const opcionesBol = () => [['', 'Elige…'], ...S.BOLSILLOS.map((b) => [b.id, b.nombre])];
const chipsBol = (sel, attr = 'data-bol') => S.BOLSILLOS.map((b) => `<button type="button" class="chip ${sel === b.id ? 'on' : ''}" ${attr}="${b.id}">${b.nombre}</button>`).join('');

// Formulario genérico
function formulario({ titulo, campos, valores = {}, guardar, borrar, textoGuardar = 'Guardar', pie = '' }) {
  const v = { ...valores };
  const campo = (c) => {
    const val = v[c.k] ?? c.def ?? '';
    const id = `f_${c.k}`;
    const ayuda = c.ayuda ? `<small>${c.ayuda}</small>` : '';
    let input;
    switch (c.tipo) {
      case 'select': input = `<select id="${id}" name="${c.k}">${c.opciones.map(([o, l]) => `<option value="${esc(o)}" ${String(o) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; break;
      case 'plata': input = `<input id="${id}" name="${c.k}" inputmode="decimal" autocomplete="off" placeholder="${c.ph || '$0'}" value="${val ? plata(val) : ''}">`; break;
      case 'numero': input = `<input id="${id}" name="${c.k}" type="number" inputmode="decimal" step="${c.step || 'any'}" ${c.min !== undefined ? `min="${c.min}"` : ''} ${c.max !== undefined ? `max="${c.max}"` : ''} placeholder="${c.ph || ''}" value="${esc(val)}">`; break;
      case 'fecha': input = `<input id="${id}" name="${c.k}" type="date" value="${esc(val || (c.vacia ? '' : hoy()))}">`; break;
      case 'hora': input = `<input id="${id}" name="${c.k}" type="time" step="300" value="${esc(val)}">`; break;
      case 'check': return `<label class="check"><input type="checkbox" name="${c.k}" ${val ? 'checked' : ''}> <span>${c.label}</span></label>${ayuda}`;
      case 'color': return `<div class="campo"><label>${c.label}</label><div class="chips colores">${COLORES_TARJETA.map((col) => `<button type="button" class="chip color ${col === val ? 'on' : ''}" data-color="${col}" style="--c:${col}"></button>`).join('')}<input type="hidden" name="${c.k}" value="${esc(val || COLORES_TARJETA[0])}"></div></div>`;
      case 'multicat': return `<div class="campo"><label>${c.label}</label><div class="chips mini multicat" data-k="${c.k}">${CATEGORIAS_GASTO.map((cat) => `<button type="button" class="chip ${(val || []).includes(cat.id) ? 'on' : ''}" data-mc="${cat.id}" style="--c:${cat.color}">${cat.nombre}</button>`).join('')}</div>${ayuda}</div>`;
      case 'beneficios': return `<div class="campo"><label>${c.label}</label>${ayuda}<div class="benef" data-k="${c.k}">${(val || []).map(filaBenef).join('')}</div><button type="button" class="btn chico" data-mas-benef>${ic('mas')} Agregar beneficio</button></div>`;
      default: input = `<input id="${id}" name="${c.k}" autocomplete="off" placeholder="${esc(c.ph || '')}" value="${esc(val)}">`;
    }
    return `<div class="campo"><label for="${id}">${c.label}</label>${input}${ayuda}</div>`;
  };
  abrirHoja(`${cabHoja(titulo)}<form class="form">${campos.map((c) => (c.html ? c.html : campo(c))).join('')}
    ${pie}
    <div class="acciones">${borrar ? `<button type="button" class="btn peligro" data-borrar>${ic('basura')} Borrar</button>` : ''}<button class="btn primario">${textoGuardar}</button></div></form>`, (h) => {
    h.querySelector('[data-cerrar]').onclick = cerrarHoja;
    $$('.chip.color', h).forEach((b) => (b.onclick = () => { $$('.chip.color', h).forEach((x) => x.classList.remove('on')); b.classList.add('on'); b.parentElement.querySelector('input').value = b.dataset.color; }));
    $$('input[inputmode="decimal"]:not([type])', h).forEach((i) => i.addEventListener('blur', () => { const n = leerPlata(i.value); i.value = n ? plata(n) : ''; }));
    $$('[data-mc]', h).forEach((b) => (b.onclick = () => b.classList.toggle('on')));
    const mb = h.querySelector('[data-mas-benef]');
    if (mb) mb.onclick = () => h.querySelector('.benef').insertAdjacentHTML('beforeend', filaBenef({ categoria: 'todas', pct: '' }));
    h.querySelector('.benef')?.addEventListener('click', (e) => { if (e.target.closest('[data-quitar]')) e.target.closest('.fila-benef').remove(); });
    if (borrar) h.querySelector('[data-borrar]').onclick = () => { if (confirm('¿Seguro que quieres borrarlo?')) { borrar(); cerrarHoja(); } };
    h.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const out = { ...valores };
      for (const c of campos) {
        if (!c.k) continue;
        const el = h.querySelector(`[name="${c.k}"]`);
        if (c.tipo === 'multicat') { out[c.k] = $$(`.multicat[data-k="${c.k}"] .chip.on`, h).map((b) => b.dataset.mc); continue; }
        if (c.tipo === 'beneficios') {
          out[c.k] = $$('.fila-benef', h).map((f) => ({ categoria: f.querySelector('select').value, pct: Number(f.querySelector('input').value) || 0, tipo: f.querySelector('input[name=tipo]')?.value || '' })).filter((b) => b.pct > 0);
          continue;
        }
        if (!el) continue;
        out[c.k] = c.tipo === 'plata' ? leerPlata(el.value) : c.tipo === 'numero' ? (el.value === '' ? null : Number(el.value)) : c.tipo === 'check' ? el.checked : el.value.trim();
      }
      const err = guardar(out);
      if (err) { toast(err); return; }
      cerrarHoja();
    };
    const primero = h.querySelector('input:not([type=hidden]):not([type=checkbox])');
    if (primero && !valores.id) setTimeout(() => primero.focus(), 60);
  });
}
function filaBenef(b) {
  const ops = [['todas', 'Todas las compras'], ...CATEGORIAS_GASTO.map((c) => [c.id, c.nombre])];
  return `<div class="fila-benef"><select>${ops.map(([o, l]) => `<option value="${o}" ${o === (b.categoria || 'todas') ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input type="number" step="0.1" min="0" inputmode="decimal" placeholder="%" value="${esc(b.pct ?? '')}"><span>%</span>
    <button type="button" class="icono" data-quitar aria-label="Quitar">${ic('cerrar')}</button></div>`;
}

// ---------- anotar rápido (la pieza más importante) ----------
function hojaMovimiento({ linea = '', mov = null, tipo = null, auto = false, voz = false, sug = null } = {}) {
  const D = S.get();
  const ult = D.ajustes.ultimoMetodo || { metodo: 'efectivo', tarjetaId: null };
  const f = mov
    ? { ...mov, sub: null, bol: F.bolsilloDe(mov) }
    : { tipo: tipo || 'gasto', monto: 0, categoria: null, metodo: ult.metodo, tarjetaId: ult.tarjetaId, cuotas: 1, persona: '', deudaId: null, fecha: hoy(), nota: '', sub: 'meDeben', afectaCaja: true,
      bol: ult.metodo === 'tarjeta' ? 'efectivo' : (ult.bolsillo || (ult.metodo === 'efectivo' ? 'efectivo' : null)) };
  if (sug) Object.assign(f, sug, { bol: sug.metodo === 'tarjeta' ? null : sug.bolsillo || null, manual: true }); // lo que avisó el banco, para corregirlo
  const visto = () => { if (sug) verMovs(sug.correo); };
  if (f.metodo === 'tarjeta' && !D.tarjetas.some((t) => t.id === f.tarjetaId)) { f.metodo = 'efectivo'; f.tarjetaId = null; }
  const editando = !!mov;
  const tipos = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['prestamo', 'Préstamo'], ['abono', 'Abono']];

  abrirHoja(`${cabHoja(editando ? 'Editar movimiento' : 'Anotar')}
    ${editando ? '' : `<div class="linea-rapida">${ic('rayo')}<input id="linea" autocomplete="off" placeholder="25k almuerzo nu 3 cuotas" value="${esc(linea)}">${vozDisponible ? `<button type="button" class="mic" id="hm-mic" aria-label="Dictar">${ic('mic')}</button>` : ''}</div>
    <p class="pista" id="hm-pista-linea">${vozDisponible ? 'Escríbelo o díctalo como te salga.' : 'Escríbelo como te salga.'} También puedes llenar los campos de abajo.</p>`}
    <div id="hm-cuerpo"></div>
    <div class="acciones">${editando ? `<button class="btn peligro" id="hm-borrar">${ic('basura')} Borrar</button>` : ''}<button class="btn primario" id="hm-guardar">Guardar</button></div>`, (h) => {
    h.querySelector('[data-cerrar]').onclick = cerrarHoja;
    const cuerpo = h.querySelector('#hm-cuerpo');

    const pintar = () => {
      const D = S.get();
      const esMov = f.tipo === 'gasto' || f.tipo === 'ingreso';
      const cats = f.tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;
      const abiertas = D.deudas.filter((d) => d.tipo === f.sub && F.saldoDeuda(d) > 0);
      const personas = [...new Set(D.deudas.map((d) => d.persona))];
      cuerpo.innerHTML = `
        ${editando ? '' : `<div class="seg">${tipos.map(([k, l]) => `<button type="button" data-tipo="${k}" class="${f.tipo === k ? 'on' : ''}">${l}</button>`).join('')}</div>`}
        ${f.tipo === 'prestamo' ? `<div class="seg sub">${[['meDeben', 'Yo le presté'], ['yoDebo', 'Me prestaron']].map(([k, l]) => `<button type="button" data-sub="${k}" class="${f.sub === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
        ${f.tipo === 'abono' ? `<div class="seg sub">${[['meDeben', 'Me pagaron'], ['yoDebo', 'Yo pagué']].map(([k, l]) => `<button type="button" data-sub="${k}" class="${f.sub === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
        <input id="hm-monto" class="monto-grande" inputmode="decimal" autocomplete="off" placeholder="$0" value="${f.monto ? plata(f.monto) : ''}">
        ${esMov ? `<div class="campo"><label>Categoría</label><div class="chips">${cats.map((c) => `<button type="button" class="chip ${f.categoria === c.id ? 'on' : ''}" data-cat="${c.id}" style="--c:${c.color}">${c.nombre}</button>`).join('')}</div></div>` : ''}
        ${f.tipo === 'gasto' ? `<div class="campo"><label>¿Con qué pagaste?</label><div class="chips">
            ${chipsBol(f.metodo === 'tarjeta' ? null : f.bol)}
            ${D.tarjetas.map((t) => `<button type="button" class="chip ${f.metodo === 'tarjeta' && f.tarjetaId === t.id ? 'on' : ''}" data-tj="${t.id}" style="--c:${t.color}">${esc(t.nombre)}</button>`).join('')}
          </div></div>
          ${f.metodo === 'tarjeta' ? `<div class="campo fila-cuotas"><label>Cuotas</label><div class="stepper"><button type="button" data-cuo="-1">−</button><b>${f.cuotas}</b><button type="button" data-cuo="1">+</button></div>
            <div class="chips mini">${[1, 3, 6, 12, 24, 36].map((n) => `<button type="button" class="chip ${f.cuotas === n ? 'on' : ''}" data-cuotas="${n}">${n}</button>`).join('')}</div></div>` : ''}
          <div id="hm-pista" class="pista-tarjeta"></div>` : ''}
        ${f.tipo === 'ingreso' ? `<div class="campo"><label>¿A dónde entró?</label><div class="chips">${chipsBol(f.bol)}</div></div>` : ''}
        ${f.tipo === 'prestamo' ? `<div class="campo"><label>${f.sub === 'meDeben' ? '¿A quién?' : '¿Quién te prestó?'}</label><input id="hm-persona" list="hm-personas" autocomplete="off" value="${esc(f.persona || '')}"><datalist id="hm-personas">${personas.map((p) => `<option value="${esc(p)}">`).join('')}</datalist></div>
          <label class="check"><input type="checkbox" id="hm-caja" ${f.afectaCaja ? 'checked' : ''}> <span>${f.sub === 'meDeben' ? 'La plata salió de mi bolsillo este mes' : 'La plata me entró este mes'}</span></label>
          ${f.afectaCaja ? `<div class="campo"><label>${f.sub === 'meDeben' ? '¿De dónde salió?' : '¿A dónde entró?'}</label><div class="chips">${chipsBol(f.bol)}</div></div>` : ''}` : ''}
        ${f.tipo === 'abono' ? (abiertas.length ? `<div class="campo"><label>¿De cuál deuda?</label><select id="hm-deuda">${abiertas.map((d) => `<option value="${d.id}" ${d.id === f.deudaId ? 'selected' : ''}>${esc(d.persona)} · debe ${plata(F.saldoDeuda(d))}${d.concepto ? ' · ' + esc(d.concepto) : ''}</option>`).join('')}</select></div>`
          : `<p class="vacio-mini">No hay deudas abiertas ${f.sub === 'meDeben' ? 'de otras personas contigo' : 'tuyas'}.</p>`) : ''}
        ${f.tipo === 'abono' && abiertas.length ? `<div class="campo"><label>${f.sub === 'meDeben' ? '¿A dónde te entró?' : '¿De dónde salió?'}</label><div class="chips">${chipsBol(f.bol)}</div></div>` : ''}
        <div class="dos">
          <div class="campo"><label>Fecha</label><input id="hm-fecha" type="date" value="${f.fecha}"></div>
          <div class="campo"><label>${f.tipo === 'prestamo' ? 'Concepto' : 'Nota'}</label><input id="hm-nota" autocomplete="off" value="${esc(f.nota || '')}" placeholder="Opcional"></div>
        </div>`;
      if (f.tipo === 'abono' && abiertas.length && !abiertas.some((d) => d.id === f.deudaId)) f.deudaId = abiertas[0].id;
      pista();
    };

    const pista = () => {
      const el = h.querySelector('#hm-pista');
      if (!el) return;
      const D = S.get();
      if (f.metodo !== 'tarjeta' || !f.monto) { el.innerHTML = ''; return; }
      const t = D.tarjetas.find((x) => x.id === f.tarjetaId);
      if (!t) { el.innerHTML = ''; return; }
      const cs = F.cuotasDe(t, { monto: f.monto, fecha: f.fecha, cuotas: f.cuotas });
      const interes = sum(cs, (c) => c.interes);
      let txt = `Se cobra en el extracto que pagas el <b>${fechaBonita(cs[0].pago)}</b>`;
      txt += f.cuotas > 1 ? ` · primera cuota ≈ <b>${plata(cs[0].total)}</b> · intereses totales ≈ <b>${plata(interes)}</b>` : ` · sin intereses`;
      if (!editando && D.tarjetas.length > 1) {
        const r = F.recomendar(D, { monto: f.monto, categoria: f.categoria, cuotas: f.cuotas, fecha: f.fecha });
        if (r[0] && r[0].t.id !== t.id && isFinite(r[0].puntaje)) txt += `<br><span class="sug">${ic('estrella')} Te conviene más <b>${esc(r[0].t.nombre)}</b>: ${r[0].razones.join(', ')}.</span>`;
      }
      el.innerHTML = txt;
    };

    const autoTarjeta = () => {
      if (f.manual || f.tipo !== 'gasto' || editando) return;
      const t = F.tarjetaPara(S.get(), f.categoria);
      if (t) { f.metodo = 'tarjeta'; f.tarjetaId = t.id; }
    };

    const leerCampos = () => {
      const g = (s) => h.querySelector(s);
      if (g('#hm-monto')) f.monto = leerPlata(g('#hm-monto').value);
      if (g('#hm-fecha')) f.fecha = g('#hm-fecha').value || hoy();
      if (g('#hm-nota')) f.nota = g('#hm-nota').value.trim();
      if (g('#hm-persona')) f.persona = g('#hm-persona').value.trim();
      if (g('#hm-deuda')) f.deudaId = g('#hm-deuda').value;
      if (g('#hm-caja')) f.afectaCaja = g('#hm-caja').checked;
    };

    cuerpo.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      leerCampos();
      if (b.dataset.tipo) { f.tipo = b.dataset.tipo; f.categoria = null; }
      if (b.dataset.sub) f.sub = b.dataset.sub;
      if (b.dataset.cat) { f.categoria = b.dataset.cat; autoTarjeta(); if (f.tipo === 'ingreso' && f.categoria === 'sueldo') f.bol = S.get().ajustes.bolsilloNomina || 'bbva'; }
      if (b.dataset.bol) { if (f.tipo === 'gasto') { f.metodo = b.dataset.bol === 'efectivo' ? 'efectivo' : 'cuenta'; f.tarjetaId = null; f.cuotas = 1; f.manual = true; } f.bol = b.dataset.bol; }
      if (b.dataset.tj) { f.metodo = 'tarjeta'; f.tarjetaId = b.dataset.tj; f.manual = true; }
      if (b.dataset.cuo) f.cuotas = Math.min(48, Math.max(1, f.cuotas + Number(b.dataset.cuo)));
      if (b.dataset.cuotas) f.cuotas = Number(b.dataset.cuotas);
      pintar();
    });
    cuerpo.addEventListener('change', (e) => { if (e.target.id === 'hm-caja') { leerCampos(); pintar(); } });
    cuerpo.addEventListener('input', (e) => {
      if (e.target.id === 'hm-monto' || e.target.id === 'hm-fecha') { leerCampos(); pista(); }
    });
    cuerpo.addEventListener('focusout', (e) => { if (e.target.id === 'hm-monto') e.target.value = f.monto ? plata(f.monto) : ''; });

    const lin = h.querySelector('#linea');
    if (lin) {
      const aplicar = () => {
        const r = interpretar(lin.value, S.get());
        if (!lin.value.trim()) return;
        f.tipo = r.tipo; f.monto = r.monto; f.fecha = r.fecha; f.cuotas = r.cuotas;
        if (r.categoria) f.categoria = r.categoria;
        f.manual = !!r.metodo;
        if (r.metodo) { f.metodo = r.metodo; f.tarjetaId = r.tarjetaId; if (r.metodo !== 'tarjeta') f.bol = r.bolsillo || (r.metodo === 'efectivo' ? 'efectivo' : null); } else autoTarjeta();
        if (r.sub) f.sub = r.sub;
        if (r.persona) f.persona = r.persona;
        if (r.deudaId) f.deudaId = r.deudaId;
        f.nota = r.nota;
        if (r.tipo === 'prestamo') f.afectaCaja = !/\bme debe\b|\ble debo\b/.test(sinTildes(lin.value));
        pintar();
      };
      lin.addEventListener('input', aplicar);
      lin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicar(); guardarMov(); } });
      const micH = h.querySelector('#hm-mic');
      const oir = () => {
        if (micH.classList.contains('oyendo')) { detener(); return; }
        cancelarCuenta();
        micH.classList.add('oyendo');
        h.querySelector('#hm-pista-linea').textContent = 'Te escucho…';
        escuchar({
          alParcial: (t) => { lin.value = t; aplicar(); },
          alAviso: (t) => { h.querySelector('#hm-pista-linea').textContent = t; },
          alFinal: (t) => { lin.value = t; aplicar(); autoGuardar(); },
          alError: (c) => toast(mensajeError(c)),
          alTerminar: () => { micH.classList.remove('oyendo'); h.querySelector('#hm-pista-linea').textContent = 'Toca el micrófono para dictar otra vez.'; },
        });
      };
      if (micH) micH.onclick = oir;
      if (voz && micH) oir(); else if (!sug) lin.focus(); // en el mismo toque, para que el celular abra el teclado
      if (linea) setTimeout(() => { aplicar(); if (auto) autoGuardar(); });
    }

    // Si lo dictado quedó completo, se guarda solo en 3 s (tocar cualquier cosa lo cancela)
    let cuenta = null;
    const completo = () => f.monto > 0 && (
      (f.tipo === 'gasto' && f.categoria && (f.metodo !== 'tarjeta' || f.tarjetaId)) || f.tipo === 'ingreso' ||
      (f.tipo === 'prestamo' && f.persona) || (f.tipo === 'abono' && f.deudaId));
    function autoGuardar() {
      if (!completo() || cuenta) return;
      const btn = h.querySelector('#hm-guardar');
      let n = 3;
      btn.classList.add('cuenta'); btn.textContent = `Guardando en ${n}…`;
      cuenta = setInterval(() => {
        if (!h.isConnected || h.closest('.saliendo')) { clearInterval(cuenta); cuenta = null; return; }
        n--;
        if (n <= 0) { clearInterval(cuenta); cuenta = null; guardarMov(); } else btn.textContent = `Guardando en ${n}…`;
      }, 1000);
    }
    function cancelarCuenta() {
      if (!cuenta) return;
      clearInterval(cuenta); cuenta = null;
      const b = h.querySelector('#hm-guardar'); b.textContent = 'Guardar'; b.classList.remove('cuenta');
    }
    h.addEventListener('pointerdown', (e) => { if (!e.target.closest('#hm-guardar')) cancelarCuenta(); }, true);
    h.addEventListener('keydown', (e) => { if (e.key !== 'Enter') cancelarCuenta(); }, true);

    const guardarMov = () => {
      if (cuenta) { clearInterval(cuenta); cuenta = null; }
      leerCampos();
      const D = S.get();
      if (!(f.monto > 0)) { toast('Falta el valor'); h.querySelector('#hm-monto')?.focus(); return; }
      if (f.tipo === 'gasto' || f.tipo === 'ingreso') {
        if (f.tipo === 'gasto' && f.metodo === 'tarjeta' && !f.tarjetaId) { toast('¿Con cuál tarjeta?'); return; }
        if ((f.tipo === 'ingreso' || f.metodo !== 'tarjeta') && !f.bol) { toast(f.tipo === 'ingreso' ? '¿A dónde entró: Efectivo, Nequi o Cuenta BBVA?' : '¿Con qué pagaste: Efectivo, Nequi o Cuenta BBVA?'); return; }
        const m = {
          id: mov?.id, tipo: f.tipo, monto: f.monto, fecha: f.fecha, nota: f.nota,
          categoria: f.categoria || (f.tipo === 'ingreso' ? 'otros_ingresos' : 'otros'),
          metodo: f.tipo === 'gasto' && f.metodo === 'tarjeta' ? 'tarjeta' : f.bol === 'efectivo' ? 'efectivo' : 'cuenta', tarjetaId: f.tipo === 'gasto' && f.metodo === 'tarjeta' ? f.tarjetaId : null,
          ...(f.tipo === 'gasto' && f.metodo === 'tarjeta' ? {} : { bolsillo: f.bol }),
          cuotas: f.tipo === 'gasto' && f.metodo === 'tarjeta' ? f.cuotas : 1, previa: mov?.previa || false,
          ...(sug ? { correo: sug.correo, origen: 'correo' } : {}),
        };
        // sueldo variable: se anota como pago de nómina (sin documento)
        if (!editando && m.tipo === 'ingreso' && m.categoria === 'sueldo' && ((D.desprendibles || []).length || !D.fijos.some((x) => x.tipo === 'ingreso' && x.categoria === 'sueldo'))) {
          const dsp = S.guardarDesprendible({ fechaPago: m.fecha, neto: m.monto, devengado: 0, deducciones: 0, conceptos: [], manual: true });
          visto(); cerrarHoja();
          toast(`Pago de nómina anotado: ${plata(m.monto)}. Sube el desprendible en Nómina para ver el detalle`, () => S.borrarDesprendible(dsp.id));
          return;
        }
        // sueldo fijo: marcarlo como recibido en vez de duplicarlo
        if (!editando && m.tipo === 'ingreso' && m.categoria === 'sueldo') {
          const per = periodoDe(m.fecha);
          const fijo = D.fijos.find((x) => x.tipo === 'ingreso' && x.categoria === 'sueldo' && x.activo && !(D.fijosHechos[per] || []).includes(x.id));
          if (fijo) {
            S.marcarFijo(fijo.id, per, true);
            const dif = m.monto - fijo.monto;
            let extra = null;
            if (Math.abs(dif) >= 1 && dif > 0) extra = S.guardarMovimiento({ ...m, monto: dif, nota: `Extra sobre el sueldo fijo${m.nota ? ' · ' + m.nota : ''}` });
            visto(); cerrarHoja();
            toast(`Marqué "${fijo.nombre}" como recibido${extra ? ` y anoté ${plata(dif)} extra` : ''}`, () => { S.marcarFijo(fijo.id, per, false); if (extra) S.borrarMovimiento(extra.id); });
            return;
          }
        }
        if (!editando && m.tipo === 'gasto') S.guardarAjustes({ ultimoMetodo: { metodo: m.metodo, tarjetaId: m.tarjetaId, bolsillo: m.bolsillo || null } });
        const antes = mov ? { ...mov } : null;
        const g = S.guardarMovimiento(m);
        cerrarHoja();
        const alerta = revisarGasto(S.get(), g);
        const aviso = alerta ? `. ${alerta.texto}` : avisoPresupuesto(m);
        toast(`${editando ? 'Actualizado' : 'Anotado'}: ${categoria(m.categoria).nombre} ${plata(m.monto)}${aviso}`, () => (antes ? S.guardarMovimiento(antes) : S.borrarMovimiento(g.id)), alerta ? 9000 : undefined, alerta?.nivel);
        return;
      }
      if (f.tipo === 'prestamo') {
        if (!f.persona) { toast('¿Con quién?'); h.querySelector('#hm-persona')?.focus(); return; }
        if (f.afectaCaja && !f.bol) { toast(f.sub === 'meDeben' ? '¿De dónde salió la plata?' : '¿A dónde entró la plata?'); return; }
        const d = S.guardarDeuda({ tipo: f.sub, persona: f.persona, concepto: f.nota, monto: f.monto, fecha: f.fecha, afectaCaja: f.afectaCaja, ...(f.afectaCaja ? { bolsillo: f.bol } : {}) });
        visto(); cerrarHoja();
        toast(f.sub === 'meDeben' ? `${f.persona} te debe ${plata(f.monto)}` : `Le debes ${plata(f.monto)} a ${f.persona}`, () => S.borrarDeuda(d.id));
        return;
      }
      if (f.tipo === 'abono') {
        const d = D.deudas.find((x) => x.id === f.deudaId);
        if (!d) { toast(f.persona ? `No encontré una deuda abierta con ${f.persona}` : 'Elige la deuda'); return; }
        if (!f.bol) { toast(d.tipo === 'meDeben' ? '¿A dónde te entró la plata?' : '¿De dónde salió la plata?'); return; }
        const a = S.abonar(d.id, f.monto, f.fecha, f.nota, f.bol);
        visto(); cerrarHoja();
        const queda = F.saldoDeuda(S.get().deudas.find((x) => x.id === d.id));
        toast(queda > 0 ? `Abono de ${plata(f.monto)}. ${d.tipo === 'meDeben' ? `${d.persona} aún debe` : 'Aún debes'} ${plata(queda)}` : `${d.tipo === 'meDeben' ? d.persona + ' quedó a paz y salvo' : 'Quedaste a paz y salvo con ' + d.persona}`, () => S.quitarAbono(d.id, a.id));
      }
    };
    h.querySelector('#hm-guardar').onclick = guardarMov;
    const hb = h.querySelector('#hm-borrar');
    if (hb) hb.onclick = () => { const copia = { ...mov }; S.borrarMovimiento(mov.id); cerrarHoja(); toast('Movimiento borrado', () => S.guardarMovimiento(copia)); };
    pintar();
    if (editando) setTimeout(() => h.querySelector('#hm-monto')?.focus(), 60);
  });
}

// ---------- bolsillos: mover plata y cuadrar ----------
function formTraslado() {
  const f = { desde: 'bbva', hacia: 'efectivo' };
  abrirHoja(`${cabHoja('Mover plata')}
    <p class="muted chico">Pasar plata entre tus bolsillos no es gasto ni ingreso: solo cambia dónde está.</p>
    <input id="tr-monto" class="monto-grande" inputmode="decimal" autocomplete="off" placeholder="$0">
    <div id="tr-cuerpo"></div>
    <div class="dos"><div class="campo"><label>Fecha</label><input id="tr-fecha" type="date" value="${hoy()}"></div>
      <div class="campo"><label>Nota</label><input id="tr-nota" autocomplete="off" placeholder="Cajero, recarga…"></div></div>
    <div class="acciones"><button class="btn primario" id="tr-guardar">Mover</button></div>`, (h) => {
    h.querySelector('[data-cerrar]').onclick = cerrarHoja;
    const cuerpo = h.querySelector('#tr-cuerpo');
    const pintar = () => {
      const B = F.cajaPorBolsillo(S.get());
      const saldo = (id) => (B ? ` <small>${plataCorta(B[id])}</small>` : '');
      const fila = (campo, sel) => S.BOLSILLOS.map((b) => `<button type="button" class="chip ${sel === b.id ? 'on' : ''}" data-${campo}="${b.id}">${b.nombre}${saldo(b.id)}</button>`).join('');
      cuerpo.innerHTML = `<div class="campo"><label>Sale de</label><div class="chips">${fila('desde', f.desde)}</div></div>
        <div class="campo"><label>Llega a</label><div class="chips">${fila('hacia', f.hacia)}</div></div>`;
    };
    cuerpo.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.desde) { f.desde = b.dataset.desde; if (f.hacia === f.desde) f.hacia = S.BOLSILLOS.find((x) => x.id !== f.desde).id; }
      if (b.dataset.hacia) { f.hacia = b.dataset.hacia; if (f.hacia === f.desde) f.desde = S.BOLSILLOS.find((x) => x.id !== f.hacia).id; }
      pintar();
    });
    h.querySelector('#tr-guardar').onclick = () => {
      const monto = leerPlata(h.querySelector('#tr-monto').value);
      if (!(monto > 0)) { toast('Falta el valor'); return; }
      const t = S.guardarTraslado({ desde: f.desde, hacia: f.hacia, monto, fecha: h.querySelector('#tr-fecha').value || hoy(), nota: h.querySelector('#tr-nota').value.trim() });
      cerrarHoja();
      toast(`Moví ${plata(monto)} de ${S.bolsillo(f.desde).corto} a ${S.bolsillo(f.hacia).corto}`, () => S.borrarTraslado(t.id));
    };
    pintar();
    setTimeout(() => h.querySelector('#tr-monto')?.focus(), 60);
  });
}

function formCuadrarPlata() {
  const B = F.cajaPorBolsillo(S.get());
  abrirHoja(`${cabHoja('Cuadrar saldos')}
    <p class="muted chico">Pon lo que tienes de verdad en cada bolsillo (mira Nequi y la app del BBVA). La diferencia queda anotada como un ajuste. Deja vacío el que no quieras tocar.</p>
    ${S.BOLSILLOS.map((b) => `<div class="campo"><label>${b.nombre}${B ? ` <small class="muted">· la app dice ${plata(B[b.id])}</small>` : ''}</label><input data-real="${b.id}" inputmode="decimal" autocomplete="off" placeholder="$0" value="${B ? plata(Math.max(0, Math.round(B[b.id]))) : ''}"></div>`).join('')}
    <div class="acciones"><button class="btn primario" id="cp-guardar">Cuadrar</button></div>`, (h) => {
    h.querySelector('[data-cerrar]').onclick = cerrarHoja;
    h.querySelector('#cp-guardar').onclick = () => {
      const v = {};
      h.querySelectorAll('[data-real]').forEach((i) => { if (i.value.trim()) v[i.dataset.real] = leerPlata(i.value); });
      if (!Object.keys(v).length) { toast('Pon al menos un saldo'); return; }
      const r = A.cuadrarBolsillos(v);
      cerrarHoja();
      toast(r.ids.length ? `Listo: ${r.lineas.filter((l) => !/ya estaba/.test(l)).length} ${r.ids.length === 1 ? 'bolsillo cuadrado' : 'bolsillos cuadrados'} · tienes ${plata(r.B.total)}` : 'Ya estaba todo cuadrado', r.ids.length ? () => r.ids.forEach((id) => S.borrarMovimiento(id)) : null, 7000);
    };
    const pr = h.querySelector('[data-real]');
    setTimeout(() => { pr?.focus(); pr?.select(); }, 60);
  });
}

function avisoPresupuesto(m) {
  if (m.tipo !== 'gasto') return '';
  const D = S.get();
  const tope = D.presupuestos[m.categoria];
  if (!tope) return '';
  const R = F.resumenMes(D, periodoDe(m.fecha));
  const p = (R.porCategoria[m.categoria] || 0) / tope;
  if (p > 1) return ` · ¡te pasaste en ${categoria(m.categoria).nombre} (${Math.round(p * 100)} %)!`;
  if (p >= (D.ajustes.alertaPct || 80) / 100) return ` · ya vas en ${Math.round(p * 100)} % del presupuesto`;
  return '';
}

// ---------- INICIO ----------
// Los datos de la portada (el centro de mando; lo dibuja mando.js)
function datosMando() {
  const D = S.get();
  const h = hoy(), per = h.slice(0, 7);
  const R = F.resumenMes(D, per);
  const bols = F.cajaPorBolsillo(D, per);
  const caja = bols ? bols.total : null;
  const cons = F.consejos(D).filter((c) => c.clave !== 'tope'); // los topes de presupuesto ya salen en los avisos
  const al = F.alertas(D).filter((a) => !(cons.some((c) => c.clave === 'pagar') && /^Pagar /.test(a.texto)) && !(cons.some((c) => c.clave === 'cupo') && /% del cupo/.test(a.texto)));
  const nuevo = !D.tarjetas.length && !D.fijos.length && !D.movimientos.length && !(D.desprendibles || []).length;
  const diasRest = diasMes(...per.split('-').map(Number)) - Number(h.slice(8)) + 1;
  const base = caja !== null ? Math.min(caja, R.queda) : R.queda;
  const porDia = base > 0 ? base / diasRest : 0;

  const proximos = [];
  for (const t of D.tarjetas) {
    const e = F.estadoTarjeta(D, t).proximo;
    if (e.pendiente > 0 && diasEntre(h, e.pago) <= 20) proximos.push({ fecha: e.pago, nombre: t.nombre, monto: e.pendiente, color: t.color, ir: `#tarjeta/${t.id}` });
  }
  const dia = Number(h.slice(8));
  for (const f of R.fijosGas) if (!R.hechos.has(f.id) && f.metodo !== 'tarjeta') proximos.push({ fecha: `${per}-${String(Math.min(f.dia, diasMes(...per.split('-').map(Number)))).padStart(2, '0')}`, nombre: f.nombre, monto: f.monto, fijo: f.id, vencido: f.dia < dia });
  proximos.sort((a, b) => a.fecha.localeCompare(b.fecha));

  const pic = F.picapMes(D, per);
  const ya = (D.turnos || []).length || (D.tareas || []).length ? T.ahora(D) : null;
  const meDeben = sum(D.deudas.filter((d) => d.tipo === 'meDeben'), F.saldoDeuda);
  const debo = sum(D.deudas.filter((d) => d.tipo === 'yoDebo'), F.saldoDeuda);
  const ultimos = [...D.movimientos].filter((m) => !m.previa).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado).slice(0, 5);

  const items = A.vista();
  let desde = -1;
  items.forEach((it, k) => { if (it.de === 'yo') desde = k; });
  const avisos = `${nuevo ? `<section class="card bienvenida"><h3>Empecemos</h3>
    <label class="btn primario ancho">${ic('subir')} Cargar mis datos<input type="file" accept=".json,application/json" data-cargar-datos hidden></label>
    <p class="muted chico">Si tienes tu archivo de datos (nómina, tarjetas, gastos fijos y deudas), cárgalo aquí. Si no:</p>
    <ol><li><a href="#tarjetas">Agrega tus tarjetas</a> con su día de corte y de pago.</li>
    <li><a href="#nomina">Sube tu último desprendible</a> para saber tu sueldo, y <a href="#plan">pon tus gastos fijos</a> (arriendo, celular, suscripciones…).</li>
    <li>Anota lo que gastes escribiéndole a Aria aquí mismo, o con el botón <b>+</b>.</li></ol></section>` : ''}${cardSugerencia()}${Bv.cardInicio(porAnotar())}${ExV.cardInicio(D, extractos.filas)}${Co.cardInicio(cobrosRaros())}${vCorreoInicio()}${vReportesInicio()}${cardsInicioExtra(D)}`;
  return { D, R, bols, caja, cons, al, proximos, pic, ya, meDeben, debo, porDia, avisos, colorPct,
    ultimos: ultimos.map(filaMov).join(''), tab: sessionStorage.getItem('aria.tab') || 'hoy',
    fecha: new Date().toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, ''),
    hora: T.hora12(new Date().getHours() * 60 + new Date().getMinutes()), lugar: U.lugarActual().nombre, estado: ARIA_ESTADOS[ariaEstado],
    uso: Uso.htmlUso(usoAhora()), aparatos: Nube.aparatos(),
    sub: desde >= 0 ? items.slice(desde).map((it, j) => burbujaAria(it, desde + j)).join('') : `<div class="msg ella">${esc(A.saludo())}</div>` };
}
const vInicio = () => Mando.html(datosMando());
// El indicador de lo que queda de Claude y de la voz: se pinta con lo último que se supo y se pone al día solo
const usoAhora = () => Uso.datosUso(Nube.saldoVisto(), S.get().ajustes.aria?.recarga);
let usoT = 0;
const USO_CADA = enWidgetPC ? 110000 : 590000; // el PhoneBox siempre está a la vista; un poco menos que el reloj de abajo para no saltarse vueltas
function refrescarUso(espera = 0, cada = USO_CADA) {
  setTimeout(() => {
    if (!Nube.estado.usuario || (document.hidden && !enWidgetPC) || Date.now() - usoT < cada) return;
    usoT = Date.now();
    Nube.saldo(true).then(() => { const el = $('#m-uso'); if (el) el.innerHTML = Uso.htmlUso(usoAhora()); avisarPanel(); }).catch(() => {});
  }, espera);
}
setInterval(() => refrescarUso(), USO_CADA + 10000);
// Tus aparatos: al abrir y cada minuto con la app a la vista
let apT = 0;
function refrescarAparatos() {
  if (!Nube.estado.usuario || document.hidden || Date.now() - apT < 50000) return;
  apT = Date.now();
  Nube.traerAparatos().then(() => { if (ruta().r === 'inicio') pintarMando(); });
}
setInterval(refrescarAparatos, 60000);
document.addEventListener('visibilitychange', refrescarAparatos);
Nube.alEstado(refrescarAparatos);
document.addEventListener('visibilitychange', () => refrescarUso());
Nube.alEstado(() => refrescarUso());

// Cambió un dato: se repintan los paneles, pero no la charla ni lo que estés escribiendo
function pintarMando() {
  if (!$('#mando')) return;
  const nuevo = document.createElement('template');
  nuevo.innerHTML = vInicio();
  for (const id of Mando.PARTES) {
    const a = document.getElementById(id), b = nuevo.content.getElementById(id);
    if (a && b && a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML;
  }
  const hud = $('#m-hud'), clima = $('#hud-clima')?.textContent;
  if (hud) { hud.innerHTML = nuevo.content.getElementById('m-hud').innerHTML; if (clima) $('#hud-clima').textContent = clima; }
  ponerTema(S.get().ajustes.tema);
  contar(); ubicarOrbe();
}
// En la portada el orbe va en el centro del aro del día, y sube y baja con la página
function ubicarOrbe() {
  const el = $('#m-orbe'), n = $('#nucleo');
  if (!el) return;
  let x = 0, y = 0;
  for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } // offset*: no lo mueven las animaciones de entrada
  n.style.setProperty('--mx', `${x + el.offsetWidth / 2}px`);
  n.style.setProperty('--my', `${document.documentElement.clientHeight - y - el.offsetHeight / 2}px`);
  n.style.setProperty('--mt', `${el.offsetHeight * 0.8}px`);
}
addEventListener('resize', ubicarOrbe);

function filaMov(m) {
  if (m._tr) return `<button class="item mov" data-traslado="${m.id}"><span class="punto" style="background:var(--muted)"></span>
    <span class="txt"><b>${esc(S.bolsillo(m.desde)?.corto || m.desde)} → ${esc(S.bolsillo(m.hacia)?.corto || m.hacia)}</b><small>Mover plata · ${fechaRelativa(m.fecha)}${m.nota ? ' · ' + esc(m.nota) : ''}</small></span>
    <span class="val muted">${plata(m.monto)}</span></button>`;
  const c = categoria(m.categoria);
  const sub = [metodoTxt(m), m.previa ? 'saldo que ya traías' : ''].filter(Boolean).join(' · ');
  return `<button class="item mov" data-mov="${m.id}"><span class="punto" style="background:${c.color}"></span>
    <span class="txt"><b>${esc(m.nota || c.nombre)}</b><small>${m.nota ? c.nombre + ' · ' : ''}${fechaRelativa(m.fecha)}${sub ? ' · ' + esc(sub) : ''}</small></span>
    <span class="val ${m.tipo === 'ingreso' ? 'verde' : ''}">${m.tipo === 'ingreso' ? '+' : ''}${plata(m.monto)}</span></button>`;
}

const montar = {
  inicio() {
    montarAriaComun(); hudClima(); ariaAbajo();
    const txt = $('#aria-txt');
    $('#aria-form').onsubmit = (e) => { e.preventDefault(); const t = txt.value; txt.value = ''; ariaEnviar(t); };
    $('[data-anotar]').onclick = () => { const t = txt.value.trim(); txt.value = ''; hojaMovimiento({ linea: t }); };
    $('#m-tabs').onclick = (e) => {
      const b = e.target.closest('[data-mtab]');
      if (!b) return;
      sessionStorage.setItem('aria.tab', b.dataset.mtab);
      $('#mando').dataset.tab = b.dataset.mtab;
      for (const x of $$('[data-mtab]')) x.setAttribute('aria-pressed', x === b);
      const tope = $('#aria-form').getBoundingClientRect().bottom + scrollY - 50; // si ibas abajo, la pestaña nueva se ve desde el principio
      if (scrollY > tope) scrollTo(0, tope);
    };
    clearInterval(ariaReloj);
    let n = 0;
    ariaReloj = setInterval(() => { hudHora(); if (++n % 4 === 0) pintarMando(); }, 15000); // cada minuto: la aguja y lo que sigue
  },
  tarjetas() {
    const pintar = () => {
      const D = S.get();
      const el = $('#reco-res');
      if (!el) return;
      if (!reco.monto) { el.innerHTML = '<p class="muted chico">Pon el valor de la compra para comparar.</p>'; return; }
      const r = F.recomendar(D, { monto: reco.monto, categoria: reco.cat, cuotas: reco.cuotas });
      el.innerHTML = r.map((x, i) => `<div class="reco ${i === 0 && !x.sinCupo ? 'gana' : ''} ${x.sinCupo ? 'apagada' : ''}">
        <span class="punto" style="background:${x.t.color}"></span><div class="txt"><b>${i === 0 && !x.sinCupo ? ic('estrella') + ' ' : ''}${esc(x.t.nombre)}</b><small>${x.razones.join(' · ')}</small></div>
        <div class="val"><small>${reco.cuotas > 1 ? '1.ª cuota' : 'pagas'}</small>${plata(x.primeraCuota)}</div></div>`).join('');
    };
    const m = $('#reco-monto');
    if (!m) return;
    m.addEventListener('input', () => { reco.monto = leerPlata(m.value); pintar(); });
    m.addEventListener('blur', () => { m.value = reco.monto ? plata(reco.monto) : ''; });
    $('#reco-cat').onchange = (e) => { reco.cat = e.target.value; pintar(); };
    $('#reco-cuotas').onchange = (e) => { reco.cuotas = Number(e.target.value); pintar(); };
    pintar();
  },
};

function descripcion(r) {
  const D = S.get();
  const partes = [];
  if (r.tipo === 'gasto') partes.push(`Gasto${r.categoria ? ' en <b>' + categoria(r.categoria).nombre + '</b>' : ''}`);
  if (r.tipo === 'ingreso') partes.push(`Ingreso <b>${categoria(r.categoria).nombre}</b>`);
  if (r.tipo === 'prestamo') partes.push(r.sub === 'meDeben' ? `<b>${esc(r.persona)}</b> te debe` : `Le debes a <b>${esc(r.persona)}</b>`);
  if (r.tipo === 'abono') partes.push(`Abono ${r.sub === 'meDeben' ? 'de' : 'a'} <b>${esc(r.persona)}</b>${r.deudaId ? '' : ' <span class="rojo">(sin deuda abierta)</span>'}`);
  partes.push(r.monto ? `<b>${plata(r.monto)}</b>` : '<span class="rojo">falta el valor</span>');
  if (r.tipo === 'gasto') partes.push(r.metodo === 'tarjeta' ? `con <b>${esc(r.tarjetaId ? nombreTarjeta(r.tarjetaId) : '¿cuál tarjeta?')}</b>${cuotasTxt(r.cuotas)}` : r.metodo === 'cuenta' ? 'de la cuenta' : r.metodo === 'efectivo' ? 'en efectivo' : '');
  if (r.fecha !== hoy()) partes.push(fechaRelativa(r.fecha));
  return partes.filter(Boolean).join(' · ') + ' <span class="muted">— Enter para revisar</span>';
}

// ---------- MOVIMIENTOS ----------
function vMovimientos() {
  const D = S.get();
  const R = F.resumenMes(D, mesVista);
  let movs = D.movimientos.filter((m) => periodoDe(m.fecha) === mesVista);
  if (filtroMov === 'gastos') movs = movs.filter((m) => m.tipo === 'gasto');
  if (filtroMov === 'ingresos') movs = movs.filter((m) => m.tipo === 'ingreso');
  if (filtroMov === 'tarjeta') movs = movs.filter((m) => m.metodo === 'tarjeta' && m.tipo === 'gasto');
  if (filtroMov === 'todos') movs = movs.concat((D.traslados || []).filter((t) => periodoDe(t.fecha) === mesVista).map((t) => ({ ...t, _tr: true, tipo: 'traslado', creado: t.creado || t._m || 0 })));
  movs.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  const grupos = {};
  for (const m of movs) (grupos[m.fecha] ||= []).push(m);
  const cats = Object.entries(R.porCategoria).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  return `
  <div class="mes-nav"><button class="icono" data-mes="-1" aria-label="Mes anterior">${ic('atras')}</button><h2>${nombreMes(mesVista)}</h2><button class="icono" data-mes="1" aria-label="Mes siguiente">${ic('adelante')}</button></div>
  <section class="kpis card"><div><small>Ingresos</small><b class="verde">${plataCorta(R.ingresosVar - R.ajusteIng)}</b></div><div><small>Gastos</small><b>${plataCorta(R.consumo)}</b></div><div><small>Con tarjeta</small><b>${plataCorta(R.conTarjeta)}</b></div></section>
  ${cats.length ? `<section class="card"><h3>¿En qué se fue?</h3>${cats.map(([c, v]) => `<div class="cat-barra"><span>${categoria(c).nombre}</span>${barra(v / max, categoria(c).color)}<b>${plataCorta(v)}</b></div>`).join('')}</section>` : ''}
  <p class="pista centro">Toca un movimiento para editarlo · deslízalo a la izquierda para borrarlo</p>
  <div class="chips filtros">${[['todos', 'Todos'], ['gastos', 'Gastos'], ['ingresos', 'Ingresos'], ['tarjeta', 'Con tarjeta']].map(([k, l]) => `<button class="chip ${filtroMov === k ? 'on' : ''}" data-filtro="${k}">${l}</button>`).join('')}</div>
  ${Object.keys(grupos).length ? Object.entries(grupos).map(([f, ms]) => `<h4 class="dia">${fechaBonita(f, { dia: true })}<span>${plata(sum(ms.filter((m) => m.tipo === 'gasto' && !m.previa && !m.ajuste), (m) => m.monto))}</span></h4><div class="lista card">${ms.map(filaMov).join('')}</div>`).join('')
    : `<div class="vacio">${ic('lista')}<p>No hay movimientos en ${nombreMes(mesVista)}.</p><button class="btn primario" data-nuevo>${ic('mas')} Anotar algo</button></div>`}`;
}

// ---------- TARJETAS ----------
function tcVisual(t, s, grande = false) {
  return `<a class="tc ${grande ? 'grande' : ''}" href="#tarjeta/${t.id}" style="--c:${t.color};--t:${textoSobre(t.color)}">
    <div class="tc-top"><b>${esc(t.nombre)}</b>${t.incompleta ? '<span class="tag">Faltan datos</span>' : `<span>${esc(t.banco || '')}</span>`}</div>
    <div class="tc-mid"><small>Próximo pago · ${fechaBonita(s.proximo.pago)}</small><div class="tc-cifra">${plata(s.proximo.pendiente)}</div></div>
    <div class="tc-bot"><span>${t.ultimos ? '•••• ' + esc(t.ultimos) : `Corte ${t.diaCorte} · Pago ${t.diaPago}`}</span><span>${s.cupo ? `Libre ${plata(s.disponible)}` : ''}</span></div>
    ${s.cupo ? `<div class="tc-cupo"><i style="width:${Math.min(100, s.pctUsado * 100)}%"></i></div>` : ''}
  </a>`;
}

function vTarjetas() {
  const D = S.get();
  if (!D.tarjetas.length) return `<h2 class="titulo">Tarjetas</h2><div class="vacio">${ic('tarjeta')}<p>Agrega tus tarjetas de crédito. Con el día de corte y de pago calculo cuánto te toca pagar cada mes y cuál te conviene para cada compra.</p><button class="btn primario" data-mis-tarjetas>${ic('tarjeta')} Cargar mis 6 tarjetas</button><small>Banco de Bogotá, BBVA, Codensa, Daviplata, Nu y RappiCard</small><button class="btn" data-nueva-tarjeta>${ic('mas')} Agregar otra</button></div>`;
  const est = D.tarjetas.map((t) => ({ t, s: F.estadoTarjeta(D, t) }));
  const E = F.estudio(D);
  const totalProx = sum(est, (x) => x.s.proximo.pendiente);
  const usado = sum(est, (x) => x.s.usado), cupo = sum(est, (x) => x.s.cupo);
  return `
  <div class="fila"><h2 class="titulo">Tarjetas</h2><button class="btn chico" data-nueva-tarjeta>${ic('mas')} Agregar</button></div>
  <section class="kpis card"><div><small>Por pagar (próximos)</small><b>${plataCorta(totalProx)}</b></div><div><small>Deuda total</small><b>${plataCorta(usado)}</b></div><div><small>Cupo libre</small><b class="verde">${plataCorta(cupo - usado)}</b></div></section>
  ${D.tarjetas.some((t) => t.incompleta) ? `<div class="alerta info">${ic('info')}<span>Completa el <b>día de corte, día de pago, cupo y tasa</b> de: ${D.tarjetas.filter((t) => t.incompleta).map((t) => `<a href="#tarjeta/${t.id}">${esc(t.nombre)}</a>`).join(', ')}. Salen en el extracto o en la app de cada banco.</span></div>` : ''}
  <div class="tcs">${est.map(({ t, s }) => tcVisual(t, s)).join('')}</div>
  ${seccionPlanUso(D)}

  <section class="card"><h3>¿Con cuál pago?</h3>
    <div class="reco-form"><input id="reco-monto" inputmode="decimal" placeholder="Valor de la compra" value="${reco.monto ? plata(reco.monto) : ''}">
      <select id="reco-cat">${CATEGORIAS_GASTO.map((c) => `<option value="${c.id}" ${reco.cat === c.id ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select>
      <select id="reco-cuotas">${[1, 2, 3, 6, 12, 24, 36].map((n) => `<option value="${n}" ${reco.cuotas === n ? 'selected' : ''}>${n === 1 ? 'Una cuota' : n + ' cuotas'}</option>`).join('')}</select></div>
    <div id="reco-res"></div>
  </section>

  <section class="card"><h3>Estudio de tus tarjetas</h3>
    ${E.ganadores ? `<div class="ganadores">
      <div>${ic('estrella')}<span>Para <b>diferir a cuotas</b>: <b>${esc(E.ganadores.diferir.t.nombre)}</b> (tasa ${pct(E.ganadores.diferir.t.tasaEA)} EA)</span></div>
      <div>${ic('estrella')}<span>Para <b>comprar hoy a 1 cuota</b>: <b>${esc(E.ganadores.hoy.t.nombre)}</b> (pagas en ${E.ganadores.hoy.dias} días)</span></div>
      <div>${ic('estrella')}<span><b>Más barata de mantener</b>: <b>${esc(E.ganadores.barata.t.nombre)}</b> (${plata(E.ganadores.barata.manejoAnual)} al año)</span></div>
      ${E.porCategoria.map((x) => `<div>${ic('estrella')}<span>En <b>${x.cat === 'todas' ? 'todo' : categoria(x.cat).nombre}</b>: <b>${esc(x.t.nombre)}</b> (${x.pct} %)</span></div>`).join('')}
    </div>` : ''}
    <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Tarjeta</th><th>Tasa EA</th><th>Tasa mes</th><th>Diferir $1 M a 12</th><th>Manejo/año</th><th>Días si compras hoy</th><th>Cupo usado</th></tr></thead>
    <tbody>${E.filas.map((f) => `<tr><td><span class="punto" style="background:${f.t.color}"></span>${esc(f.t.nombre)}</td><td>${f.t.tasaEA ? pct(f.t.tasaEA) : '—'}</td><td>${f.t.tasaEA ? pct(f.tasaMV, 2) : '—'}</td><td>${f.t.tasaEA ? plataCorta(f.costo12) : '—'}</td><td>${plataCorta(f.manejoAnual)}</td><td>${f.dias}</td><td>${f.s.cupo ? Math.round(f.s.pctUsado * 100) + ' %' : '—'}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted chico">"Diferir $1 M a 12" es lo que pagarías solo en intereses. Los cálculos son aproximados: el banco puede liquidar distinto.</p>
  </section>`;
}

function seccionPlanUso(D) {
  const P = F.planUso(D);
  if (!P) return '';
  const aplicado = P.grupos.every((g) => g.cats.every((c) => F.tarjetaPara(D, c)?.id === g.t.id));
  const actual = F.GRUPOS_USO.map((g) => ({ g, ts: [...new Set(g.cats.map((c) => F.tarjetaPara(D, c)).filter(Boolean))] }));
  const hayAsignacion = actual.some((x) => x.ts.length);
  return `<section class="card"><h3>Plan de uso</h3>
    <p class="muted chico">Para qué sirve mejor cada tarjeta según tasa, beneficios, cuota de manejo y cupo libre. Se reparte para que todas tengan algo de uso.</p>
    <div class="plan-uso">${P.grupos.map((g) => `<div class="grupo"><span class="punto" style="background:${g.t.color}"></span><div class="txt"><b>${g.nombre}: ${esc(g.t.nombre)}</b><small>${g.motivo}</small></div></div>`).join('')}</div>
    ${aplicado ? `<p class="chico verde">${ic('check')} Este plan ya está aplicado. Puedes cambiarlo en cada tarjeta, en "Usarla para".</p>` : `<button class="btn primario" data-aplicar-plan>${ic('check')} Usar este plan</button>${hayAsignacion ? '<small class="muted">Reemplaza lo que tienes asignado ahora.</small>' : ''}`}
    ${P.menos.length ? `<h3 class="sub">Úsalas menos</h3><div class="plan-uso">${P.menos.map((x) => `<div class="grupo"><span class="punto" style="background:${x.t.color}"></span><div class="txt"><b>${esc(x.t.nombre)}</b><small>${x.motivo}</small></div></div>`).join('')}</div>` : ''}
    <h3 class="sub">Para tu historial de crédito</h3><ul class="consejos">${P.consejos.map((c) => `<li>${c}</li>`).join('')}</ul>
    ${D.tarjetas.some((t) => t.incompleta) ? '<p class="muted chico">El plan mejora cuando completes tasa, cuota de manejo y beneficios de cada tarjeta.</p>' : ''}
  </section>`;
}

function vTarjeta(id) {
  const D = S.get();
  const t = D.tarjetas.find((x) => x.id === id);
  if (!t) return `<div class="vacio"><p>Esa tarjeta no existe.</p><a class="btn" href="#tarjetas">Volver</a></div>`;
  const s = F.estadoTarjeta(D, t);
  const h = hoy();
  const pers = [...new Set([...s.cargos.map((c) => c.periodo), h.slice(0, 7)])].sort();
  const mostrar = pers.filter((p) => p >= moverPeriodo(h.slice(0, 7), -2)).slice(0, 8);
  const extractos = mostrar.map((p) => F.extracto(D, t, p, s.cargos)).filter((e) => e.total > 0 || e.periodo === s.proximo.periodo);
  const compras = D.movimientos.filter((m) => m.tarjetaId === t.id && m.tipo === 'gasto').sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10);
  const benef = (t.beneficios || []).map((b) => `${b.categoria === 'todas' || !b.categoria ? 'Todo' : categoria(b.categoria).nombre} ${b.pct} %`).join(' · ');
  return `
  <a class="volver" href="#tarjetas">${ic('atras')} Tarjetas</a>
  ${tcVisual(t, s, true)}
  <div class="botones"><button class="btn primario" data-pagar-tc="${t.id}">${ic('check')} Registrar pago</button><button class="btn" data-editar-tc="${t.id}">${ic('editar')} Editar</button></div>
  <section class="kpis card exactos"><div><small>Cupo</small><b>${s.cupo ? plata(s.cupo) : '—'}</b></div><div><small>Usado</small><b>${plata(s.usado)}</b></div><div><small>Disponible</small><b class="verde">${s.cupo ? plata(s.disponible) : '—'}</b></div></section>
  ${s.proximo.pagado > 0 && s.proximo.pago >= hoy() ? `<p class="muted chico">Ya te descuento ${plata(s.proximo.pagado)} que tienes abonados o de saldo a favor para el extracto que pagas el ${fechaBonita(s.proximo.pago, { dia: true })}. Si en el banco ves menos disponible, es porque las compras de los últimos días salen completas hasta que se asientan (1 a 3 días).</p>` : ''}
  <section class="card datos-tc"><div><small>Corte</small><b>${t.diaCorte >= 31 ? 'último día' : 'día ' + t.diaCorte}</b></div><div><small>Pago</small><b>día ${t.diaPago}</b></div><div><small>Tasa</small><b>${t.tasaEA ? pct(t.tasaEA) + ' EA' : '—'}</b></div><div><small>Manejo</small><b>${plataCorta(t.cuotaManejo || 0)}/mes</b></div>${benef ? `<div class="ancho"><small>Beneficios</small><b>${esc(benef)}</b></div>` : ''}${(t.usos || []).length ? `<div class="ancho"><small>Usarla para</small><b>${t.usos.map((c) => categoria(c).nombre).join(', ')}</b></div>` : ''}</section>
  ${t.nota ? `<p class="banner">${esc(t.nota)}</p>` : ''}

  <h3 class="sub">Extractos</h3>
  ${extractos.map((e) => {
    const estado = e.pendiente <= 0 && e.total > 0 ? '<span class="tag verde">Pagado</span>' : e.pago < h ? '<span class="tag rojo">Vencido</span>' : e.periodo === s.proximo.periodo ? '<span class="tag">Próximo</span>' : '';
    return `<details class="card extracto" ${e.periodo === s.proximo.periodo ? 'open' : ''}><summary><div><b>Pago ${fechaBonita(e.pago)}</b> ${estado}<small>corte ${fechaBonita(e.corte)} · ${e.items.length} cargos</small></div><div class="der"><b>${plata(e.total)}</b>${e.pagado ? `<small>pagado ${plata(e.pagado)}</small>` : ''}</div></summary>
      <div class="lista">${e.items.map((c) => `<div class="item"><span class="txt"><b>${esc(c.nombre)}</b><small>${fechaBonita(c.fechaCompra)}${c.n > 1 ? ` · cuota ${c.k} de ${c.n}` : ''}${c.fijo ? ' · fijo' : ''}</small></span><span class="val">${plata(c.total)}${c.interes ? `<small>int. ${plata(c.interes)}</small>` : ''}</span></div>`).join('')}
      ${e.manejo ? `<div class="item"><span class="txt"><b>Cuota de manejo</b></span><span class="val">${plata(e.manejo)}</span></div>` : ''}
      ${e.pagos.map((p) => `<div class="item"><span class="txt"><b class="verde">Pago registrado</b><small>${fechaBonita(p.fecha)}</small></span><span class="val verde">−${plata(p.monto)}</span><button class="icono" data-quitar-pago="${p.id}" aria-label="Quitar pago">${ic('cerrar')}</button></div>`).join('')}</div>
      ${e.intereses ? `<p class="muted chico">Capital ${plata(e.capital)} + intereses ≈ ${plata(e.intereses)}</p>` : ''}
    </details>`;
  }).join('')}
  <button class="btn primario ancho" data-cuadrar-tc="${t.id}">${ic('check')} Cuadrar con el banco</button>
  <button class="btn ancho" data-previa="${t.id}">${ic('mas')} Agregar deuda que ya traigo en esta tarjeta</button>
  ${compras.length ? `<h3 class="sub">Compras recientes</h3><div class="lista card">${compras.map(filaMov).join('')}</div>` : ''}
  <button class="btn peligro ancho" data-borrar-tc="${t.id}">${ic('basura')} Borrar tarjeta</button>`;
}

function formTarjeta(t = null) {
  const dias = Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]);
  formulario({
    titulo: t ? 'Editar tarjeta' : 'Nueva tarjeta',
    valores: t || { color: COLORES_TARJETA[S.get().tarjetas.length % COLORES_TARJETA.length], diaCorte: 15, diaPago: 30, beneficios: [] },
    campos: [
      { k: 'nombre', label: 'Nombre', ph: 'Nu, Visa Bancolombia, Falabella…' },
      { html: '<div class="dos">' },
      { k: 'banco', label: 'Banco', ph: 'Bancolombia' },
      { k: 'ultimos', label: 'Últimos 4 (opcional)', ph: '1234' },
      { html: '</div>' },
      { k: 'alias', label: 'Palabras para reconocerla', ph: 'nu, morada', ayuda: 'Separadas por coma. Así entiendo "25k almuerzo nu".' },
      { k: 'color', label: 'Color', tipo: 'color' },
      { k: 'cupo', label: 'Cupo total', tipo: 'plata' },
      { html: '<div class="dos">' },
      { k: 'diaCorte', label: 'Día de corte', tipo: 'select', opciones: dias },
      { k: 'diaPago', label: 'Día límite de pago', tipo: 'select', opciones: dias },
      { html: '</div><div class="dos">' },
      { k: 'tasaEA', label: 'Tasa de interés (% E.A.)', tipo: 'numero', step: '0.01', ph: '26.5' },
      { k: 'cuotaManejo', label: 'Cuota de manejo y seguros al mes', tipo: 'plata' },
      { html: '</div>' },
      { k: 'beneficios', label: 'Beneficios (cashback, puntos, millas)', tipo: 'beneficios', ayuda: 'Pon cuánto vale en % aproximado. Ej: 1 % en todo, 5 % en mercado.' },
      { k: 'usos', label: 'Usarla para', tipo: 'multicat', ayuda: 'Cuando anotes un gasto de estas categorías, se elige esta tarjeta sola.' },
    ],
    guardar: (v) => {
      if (!v.nombre) return 'Ponle un nombre';
      v.diaCorte = Number(v.diaCorte); v.diaPago = Number(v.diaPago);
      v.incompleta = false;
      // una categoría solo puede tener una tarjeta asignada
      for (const o of S.get().tarjetas) if (o.id !== v.id && o.usos) o.usos = o.usos.filter((c) => !(v.usos || []).includes(c));
      const g = S.guardarTarjeta(v);
      toast(t ? 'Tarjeta actualizada' : `Tarjeta ${g.nombre} agregada`);
    },
    borrar: t ? () => { S.borrarTarjeta(t.id); location.hash = '#tarjetas'; } : null,
  });
}

function formPagoTarjeta(t) {
  const D = S.get();
  const s = F.estadoTarjeta(D, t);
  const pers = [...new Set(s.cargos.map((c) => c.periodo))].sort().map((p) => F.extracto(D, t, p, s.cargos)).filter((e) => e.pendiente > 0);
  if (!pers.length) pers.push(s.proximo);
  formulario({
    titulo: `Pago de ${t.nombre}`,
    valores: { periodo: pers[0].periodo, monto: pers[0].pendiente, fecha: hoy() },
    campos: [
      { k: 'periodo', label: '¿Qué extracto pagaste?', tipo: 'select', opciones: pers.map((e) => [e.periodo, `Pago del ${fechaBonita(e.pago)} · debes ${plata(e.pendiente)}`]) },
      { k: 'monto', label: 'Valor pagado', tipo: 'plata' },
      { k: 'bolsillo', label: '¿Con qué plata la pagaste?', tipo: 'select', opciones: opcionesBol() },
      { k: 'fecha', label: 'Fecha', tipo: 'fecha' },
    ],
    guardar: (v) => {
      if (!v.monto) return 'Falta el valor';
      if (!v.bolsillo) return '¿Con qué plata la pagaste: Efectivo, Nequi o Cuenta BBVA?';
      const p = S.pagarTarjeta({ tarjetaId: t.id, periodo: v.periodo, monto: v.monto, fecha: v.fecha, bolsillo: v.bolsillo });
      toast(`Pago de ${plata(v.monto)} registrado`, () => S.borrarPagoTarjeta(p.id));
    },
  });
}

function formCuadrar(t) {
  const D = S.get();
  const usado = Math.round(F.estadoTarjeta(D, t).usado);
  formulario({
    titulo: `Cuadrar ${t.nombre} con el banco`,
    valores: {},
    campos: [
      { k: 'monto', label: 'Lo que debes hoy según el banco (deuda total)', tipo: 'plata', ayuda: 'En la app del banco sale como "saldo total", "deuda total" o "pago total".' },
    ],
    pie: `<p class="muted chico">La app calcula ${plata(usado)} con las compras y cuotas anotadas. La diferencia (intereses, seguros, otros cargos) se anota sola y no cuenta como gasto del mes.</p>`,
    guardar: (v) => {
      if (!(v.monto > 0)) return 'Falta el valor (si ya está en $0, usa "pagué toda")';
      const r = A.cuadrarTarjeta(t, v.monto);
      if (r.error) return r.error;
      toast(r.dif ? `${t.nombre}: quedó en ${plata(v.monto)}` : 'Ya estaba igual que el banco', r.accion ? () => A.deshacer(r.accion) : null);
    },
  });
}

function formPrevia(t) {
  const D = S.get();
  const prox = F.estadoTarjeta(D, t).proximo;
  formulario({
    titulo: 'Deuda que ya traigo',
    valores: { cuotas: 1 },
    campos: [
      { k: 'nota', label: '¿Qué es?', ph: 'Celular, saldo anterior…' },
      { k: 'monto', label: 'Lo que falta por pagar (capital)', tipo: 'plata', ayuda: 'Está en el extracto o en la app del banco como "saldo" de esa compra.' },
      { k: 'cuotas', label: 'Cuotas que faltan', tipo: 'numero', min: 1, max: 48, step: 1 },
      { k: 'sinInteres', label: 'Sin intereses (promoción, p. ej. Mercado Pago)', tipo: 'check' },
    ],
    pie: `<p class="muted chico">La primera de esas cuotas se cobra en el pago del ${fechaBonita(prox.pago)}. No se cuenta como gasto de este mes.</p>`,
    guardar: (v) => {
      if (!v.monto) return 'Falta el valor';
      const fecha = prox.corte < hoy() ? prox.corte : hoy();
      S.guardarMovimiento({ tipo: 'gasto', previa: true, monto: v.monto, cuotas: Math.max(1, v.cuotas || 1), sinInteres: !!v.sinInteres, fecha, metodo: 'tarjeta', tarjetaId: t.id, categoria: 'otros', nota: v.nota || 'Saldo anterior' });
      toast('Deuda anterior agregada');
    },
  });
}

// ---------- DEUDAS ----------
function vDeudas() {
  const D = S.get();
  const lista = D.deudas.filter((d) => d.tipo === pestañaDeuda);
  const abiertas = lista.filter((d) => F.saldoDeuda(d) > 0).sort((a, b) => F.saldoDeuda(b) - F.saldoDeuda(a));
  const cerradas = lista.filter((d) => F.saldoDeuda(d) <= 0);
  const total = sum(abiertas, F.saldoDeuda);
  // agrupar por persona
  const porPersona = {};
  for (const d of abiertas) (porPersona[d.persona] ||= []).push(d);
  return `
  <div class="fila"><h2 class="titulo">Deudas</h2><button class="btn chico" data-nueva-deuda>${ic('mas')} Nueva</button></div>
  <div class="seg">${[['meDeben', 'Me deben'], ['yoDebo', 'Yo debo']].map(([k, l]) => `<button data-pest="${k}" class="${pestañaDeuda === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <section class="card centro"><small class="muted">${pestañaDeuda === 'meDeben' ? 'Te deben en total' : 'Debes en total'}</small><div class="cifra ${pestañaDeuda === 'meDeben' ? 'verde' : ''}" data-cuenta="deudas-${pestañaDeuda}" data-v="${Math.round(total)}">${plata(total)}</div><small class="muted">${Object.keys(porPersona).length} ${Object.keys(porPersona).length === 1 ? 'persona' : 'personas'}</small></section>
  ${abiertas.length ? `<div class="lista card">${Object.entries(porPersona).map(([p, ds]) => ds.map((d) => {
    const pagado = sum(d.abonos, (a) => a.monto);
    return `<a class="item" href="#deuda/${d.id}"><span class="avatar">${esc(p.charAt(0).toUpperCase())}</span><span class="txt"><b>${esc(p)}</b><small>${d.concepto ? esc(d.concepto) + ' · ' : ''}${fechaRelativa(d.fecha)}${d.abonos.length ? ` · ${d.abonos.length} abonos` : ''}</small>${barra(pagado / d.monto, 'var(--verde)')}</span><span class="val">${plata(F.saldoDeuda(d))}<small>de ${plataCorta(d.monto)}</small></span></a>`;
  }).join('')).join('')}</div>` : `<div class="vacio">${ic('personas')}<p>${pestañaDeuda === 'meDeben' ? 'Nadie te debe nada. Cuando prestes plata escribe: "le presté 50k a Andrés".' : 'No le debes a nadie.'}</p></div>`}
  ${cerradas.length ? `<details class="card"><summary><b>A paz y salvo (${cerradas.length})</b></summary><div class="lista">${cerradas.map((d) => `<a class="item" href="#deuda/${d.id}"><span class="txt"><b>${esc(d.persona)}</b><small>${d.concepto ? esc(d.concepto) + ' · ' : ''}${fechaBonita(d.fecha)}</small></span><span class="val verde">${plata(d.monto)}</span></a>`).join('')}</div></details>` : ''}`;
}

function vDeuda(id) {
  const D = S.get();
  const d = D.deudas.find((x) => x.id === id);
  if (!d) return `<div class="vacio"><p>Esa deuda no existe.</p><a class="btn" href="#deudas">Volver</a></div>`;
  const saldo = F.saldoDeuda(d), pagado = sum(d.abonos, (a) => a.monto);
  const msg = `Hola ${d.persona.split(' ')[0]}, te recuerdo lo que quedó pendiente${d.concepto ? ` (${d.concepto})` : ''}: ${plata(saldo)}. ¡Gracias!`;
  return `
  <a class="volver" href="#deudas">${ic('atras')} Deudas</a>
  <section class="card centro"><span class="avatar grande">${esc(d.persona.charAt(0).toUpperCase())}</span><h2>${esc(d.persona)}</h2>
    <small class="muted">${d.tipo === 'meDeben' ? 'Te debe' : 'Le debes'}${d.concepto ? ' · ' + esc(d.concepto) : ''} · desde ${fechaBonita(d.fecha)}</small>
    <div class="cifra ${saldo <= 0 ? 'verde' : ''}">${saldo > 0 ? plata(saldo) : 'A paz y salvo'}</div>
    ${barra(pagado / d.monto, 'var(--verde)')}<small class="muted">${plata(pagado)} pagado de ${plata(d.monto)}</small></section>
  ${saldo > 0 ? `<form class="card abono-rapido" id="abono-form"><label>Registrar abono</label><div class="fila"><input id="abono-monto" inputmode="decimal" placeholder="$0" autocomplete="off"><button class="btn primario">Abonar</button></div>
    <div class="chips mini"><button type="button" class="chip" data-todo="${saldo}">Todo (${plataCorta(saldo)})</button>${saldo >= 20000 ? `<button type="button" class="chip" data-todo="${Math.round(saldo / 2)}">La mitad</button>` : ''}</div>
    <div class="chips mini" id="abono-bol"><span class="muted chico">${d.tipo === 'meDeben' ? 'Entró a:' : 'Salió de:'}</span>${chipsBol(null, 'data-abono-bol')}</div></form>` : ''}
  <div class="botones">${saldo > 0 && d.tipo === 'meDeben' ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${ic('whatsapp')} Recordarle</a>` : ''}<button class="btn" data-editar-deuda="${d.id}">${ic('editar')} Editar</button></div>
  ${d.abonos.length ? `<h3 class="sub">Abonos</h3><div class="lista card">${[...d.abonos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((a) => `<div class="item"><span class="txt"><b>${plata(a.monto)}</b><small>${fechaBonita(a.fecha)}${a.nota ? ' · ' + esc(a.nota) : ''}</small></span><button class="icono" data-quitar-abono="${a.id}" aria-label="Quitar abono">${ic('cerrar')}</button></div>`).join('')}</div>` : ''}`;
}

function formDeuda(d = null) {
  const personas = [...new Set(S.get().deudas.map((x) => x.persona))];
  formulario({
    titulo: d ? 'Editar deuda' : 'Nueva deuda',
    valores: d || { tipo: pestañaDeuda, fecha: hoy(), afectaCaja: false },
    campos: [
      { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: [['meDeben', 'Me deben'], ['yoDebo', 'Yo debo']] },
      { k: 'persona', label: 'Persona', ph: 'Nombre' },
      { html: `<datalist id="dl-personas">${personas.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>` },
      { k: 'monto', label: 'Valor total', tipo: 'plata' },
      { k: 'concepto', label: 'Concepto', ph: 'Almuerzo, préstamo, boletas…' },
      { k: 'fecha', label: 'Fecha', tipo: 'fecha' },
      { k: 'afectaCaja', label: 'La plata salió (o entró) de mi bolsillo este mes', tipo: 'check', ayuda: 'Déjalo sin marcar si es una deuda de antes.' },
      { k: 'bolsillo', label: 'Si salió o entró: ¿de qué bolsillo?', tipo: 'select', opciones: opcionesBol() },
    ],
    guardar: (v) => {
      if (!v.persona) return 'Falta la persona';
      if (!v.monto) return 'Falta el valor';
      if (v.afectaCaja && !v.bolsillo) return '¿De qué bolsillo salió o entró la plata?';
      if (!v.afectaCaja) delete v.bolsillo;
      S.guardarDeuda(v);
      if (!d) pestañaDeuda = v.tipo;
      toast(d ? 'Deuda actualizada' : 'Deuda anotada');
    },
    borrar: d ? () => { S.borrarDeuda(d.id); location.hash = '#deudas'; } : null,
  });
  $('#f_persona')?.setAttribute('list', 'dl-personas');
}

// ---------- PLAN (sueldo, fijos, presupuesto) ----------
function vPlan() {
  const D = S.get();
  const per = hoy().slice(0, 7);
  const R = F.resumenMes(D, per);
  const hechos = new Set(D.fijosHechos[per] || []);
  const ing = D.fijos.filter((f) => f.tipo === 'ingreso');
  const gas = D.fijos.filter((f) => f.tipo === 'gasto').sort((a, b) => a.dia - b.dia);
  const filaFijo = (f) => `<div class="item ${f.activo ? '' : 'apagada'}">
    ${f.metodo === 'tarjeta' && f.tipo === 'gasto' ? `<span class="check-redondo auto" title="Se cobra en la tarjeta">${ic('tarjeta')}</span>` : `<button class="check-redondo ${hechos.has(f.id) ? 'on' : ''}" data-hecho="${f.id}" aria-label="Marcar">${ic('check')}</button>`}
    <button class="txt" data-editar-fijo="${f.id}"><b>${esc(f.nombre)}</b><small>día ${f.dia} · ${f.tipo === 'ingreso' ? (hechos.has(f.id) ? 'recibido' : 'por recibir') : f.metodo === 'tarjeta' ? 'con ' + esc(nombreTarjeta(f.tarjetaId)) : hechos.has(f.id) ? 'pagado' : 'por pagar'}${f.activo ? '' : ' · pausado'}</small></button>
    <span class="val ${f.tipo === 'ingreso' ? 'verde' : ''}">${plata(f.monto)}</span></div>`;
  const catsOrden = [...CATEGORIAS_GASTO].sort((a, b) => (D.presupuestos[b.id] ? 1 : 0) - (D.presupuestos[a.id] ? 1 : 0) || (R.porCategoria[b.id] || 0) - (R.porCategoria[a.id] || 0));
  const totalPresu = sum(Object.values(D.presupuestos));
  const libre = R.ingresosFijos - sum(R.fijosGas, (f) => f.monto) - R.pagoTarjetas;
  const metaHoy = sum((D.metas || []).map((m) => F.planAhorro(D, m).esteMes.falta));
  return `
  <div class="fila"><h2 class="titulo">Plan del mes</h2><a class="btn chico" href="#ajustes">${ic('ajustes')} Ajustes</a></div>
  ${(D.metas || []).map(cardMeta).join('')}
  ${(D.metas || []).length ? '' : `<button class="card enlace ancho izq" data-nueva-meta><div class="fila"><h3>${ic('meta')} Meta de ahorro</h3><span class="chico muted">Crear ›</span></div><p class="muted chico">Dime cuánto quieres juntar y para cuándo, y te digo cuánto guardar cada mes con tu sueldo, tus fijos y tus cuotas.</p></button>`}
  ${cardDeseos(D)}
  <section class="card"><div class="fila"><h3>Ingresos fijos</h3><button class="btn chico" data-nuevo-fijo="ingreso">${ic('mas')} Agregar</button></div>
    ${ing.length ? `<div class="lista">${ing.map(filaFijo).join('')}</div>` : '<p class="muted chico">Si tu sueldo cambia cada mes, no lo pongas aquí: sube tus desprendibles en Nómina y uso tu promedio.</p>'}
    ${(D.desprendibles || []).length && ing.some((f) => f.categoria === 'sueldo') ? '<p class="muted chico">El sueldo fijo de aquí no se cuenta: manda el promedio de Nómina.</p>' : ''}
    <a class="btn ancho" href="#nomina">${ic('billetera')} ${(D.desprendibles || []).length ? 'Nómina y sueldo promedio' : 'Nómina: sube tus desprendibles'}</a></section>
  <section class="card"><div class="fila"><h3>Gastos fijos</h3><button class="btn chico" data-nuevo-fijo="gasto">${ic('mas')} Agregar</button></div>
    ${gas.length ? `<div class="lista">${gas.map(filaFijo).join('')}</div><p class="muted chico">Total ${plata(sum(gas.filter((f) => f.activo), (f) => f.monto))} al mes · toca el círculo cuando lo pagues.</p>` : '<p class="muted chico">Arriendo, servicios, celular, suscripciones, cuota de la moto…</p>'}</section>
  <section class="card"><h3>Presupuesto por categoría</h3>
    <p class="muted chico">Después de fijos y tarjetas te quedan ≈ <b>${plata(libre)}</b>${metaHoy ? ` y, apartando lo de tu meta, ≈ <b class="${libre - metaHoy < 0 ? 'rojo' : ''}">${plata(libre - metaHoy)}</b>` : ''} para gastos del mes${totalPresu ? `; tu presupuesto suma <b class="${totalPresu > libre ? 'rojo' : ''}">${plata(totalPresu)}</b>` : ''}. Te aviso al ${D.ajustes.alertaPct || 80} % y cuando te pases.</p>
    <div class="presus">${catsOrden.map((c) => {
      const tope = D.presupuestos[c.id] || 0, g = R.porCategoria[c.id] || 0;
      return `<div class="presu-ed"><span class="punto" style="background:${c.color}"></span><span class="nom">${c.nombre}<small>${g ? 'llevas ' + plataCorta(g) : ''}</small></span><input data-presu="${c.id}" inputmode="decimal" placeholder="Sin tope" value="${tope ? plata(tope) : ''}">${tope ? barra(g / tope, colorPct(g / tope)) : ''}</div>`;
    }).join('')}</div></section>`;
}

function cardMeta(m) {
  const P = F.planAhorro(S.get(), m);
  const mesFin = nombreMes(m.fecha);
  const ult = [...(m.aportes || [])].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 4);
  const listo = P.ahorrado >= m.objetivo;
  return `<section class="card meta">
    <div class="fila"><h3>${ic('meta')} ${esc(m.nombre)}</h3><button class="btn chico" data-editar-meta="${m.id}">${ic('editar')} Editar</button></div>
    <div class="fila"><div><small class="muted">Llevas</small><div class="grande" data-cuenta="meta-${m.id}" data-v="${Math.round(P.ahorrado)}">${plata(P.ahorrado)}</div></div><div class="der"><small class="muted">Meta a ${esc(mesFin)}</small><div class="grande">${plataCorta(m.objetivo)}</div></div></div>
    ${barra(P.pct)}
    <p class="chico muted">${Math.round(P.pct * 100)} % · ${listo ? '¡Meta cumplida!' : `faltan ${plata(P.falta)} en ${P.meses.length} ${P.meses.length === 1 ? 'mes' : 'meses'}`}</p>
    ${listo ? '' : `<p class="nota-tc">${ic('billetera')}<span>${P.esteMes.meta ? (P.esteMes.falta ? `Este mes guarda <b>${plata(P.esteMes.falta)}</b>${P.esteMes.llevas ? ` más (ya llevas ${plata(P.esteMes.llevas)} de ${plata(P.esteMes.meta)})` : ''}.` : `Este mes ya guardaste lo que tocaba (${plata(P.esteMes.llevas)}).`) : 'Este mes no te queda para guardar: se va en fijos y cuotas. Arranca el próximo.'}</span></p>
    <p class="chico ${P.alcanza ? 'muted' : 'rojo'}">${P.alcanza
      ? (P.vida ? `Te alcanza gastando ≈ ${plataCorta(P.vida)} al mes en comida, gasolina y lo demás.` : `Te alcanza si en comida, gasolina, salidas y lo demás gastas menos de ≈ <b>${plataCorta(P.vidaMax)}</b> al mes.`)
      : `Con tu sueldo no alcanza${P.vida ? ` gastando ${plataCorta(P.vida)} al mes en lo demás` : ', ni sin gastar en comida ni gasolina'}: faltan ≈ <b>${plata(P.faltante)}</b>, unos <b>${plataCorta(P.extraMes)}</b> extra al mes (Picap, primas, lo que te deben).`}</p>
    <details class="plan-meta"><summary class="chico">Plan mes a mes ›</summary><div class="lista">${P.meses.map((x) => `<div class="item"><span class="txt"><b>${esc(nombreMes(x.per))}</b><small>te quedan ${plataCorta(x.libre)} después de fijos (${plataCorta(x.gastoFijo)}) y tarjetas (${plataCorta(x.tarjetas)})</small></span><span class="val">${x.guardar ? plata(x.guardar) : '—'}</span></div>`).join('')}</div>
      <p class="muted chico">No cuento primas, Picap ni lo que te deben: todo eso adelanta la meta.</p></details>`}
    <div class="botones"><button class="btn primario" data-aportar="${m.id}">${ic('mas')} Guardé plata</button><button class="btn" data-sacar="${m.id}">Saqué plata</button></div>
    ${ult.length ? `<div class="lista">${ult.map((a) => `<div class="item"><span class="txt"><b>${a.monto < 0 ? 'Sacaste' : 'Guardaste'}</b><small>${fechaBonita(a.fecha, { dia: true })}${a.nota ? ' · ' + esc(a.nota) : ''}</small></span><span class="val ${a.monto < 0 ? 'rojo' : 'verde'}">${plata(a.monto)}</span><button class="icono" data-quitar-aporte="${m.id}|${a.id}" aria-label="Quitar">${ic('cerrar')}</button></div>`).join('')}</div>` : ''}
  </section>`;
}
// ---------- Quiero comprarme (lista de deseos) ----------
const PRIORIDADES = [[1, 'Alta'], [2, 'Media'], [3, 'Baja']];
function cardDeseos(D) {
  const todos = D.deseos || [];
  const pend = todos.filter((d) => !d.comprado).sort((a, b) => (a.prioridad || 2) - (b.prioridad || 2) || (a.creado || 0) - (b.creado || 0));
  const hechos = todos.filter((d) => d.comprado).sort((a, b) => String(b.comprado).localeCompare(String(a.comprado)));
  const total = sum(pend, (d) => Number(d.precio) || 0);
  const sinPrecio = pend.filter((d) => !d.precio).length;
  const fila = (d) => {
    const c = F.consejoDeseo(D, d);
    const pr = (PRIORIDADES.find(([n]) => n === (d.prioridad || 2)) || [])[1];
    let link = '';
    try { if (d.link) link = `<a class="chico" href="${esc(d.link)}" target="_blank" rel="noopener">Ver en ${esc(new URL(d.link).hostname.replace(/^www\./, ''))} ›</a>`; } catch { /* link mal escrito */ }
    return `<div class="deseo">
      <div class="fila"><button class="txt" data-editar-deseo="${d.id}"><b>${esc(d.nombre)}</b><small>prioridad ${pr.toLowerCase()}${d.cuotas > 1 ? ` · ${d.cuotas} cuotas${d.sinInteres ? ' sin interés' : ''}` : ''}${d.nota ? ' · ' + esc(d.nota) : ''}</small></button><span class="val">${d.precio ? plata(d.precio) : '—'}</span></div>
      <p class="chico ${c.nivel === 'rojo' ? 'rojo' : c.nivel === 'verde' ? 'verde' : 'muted'}">${esc(c.texto)}</p>
      <div class="botones">${link}<button class="btn chico" data-comprado-deseo="${d.id}">${ic('check')} Ya lo compré</button></div>
    </div>`;
  };
  return `<section class="card deseos"><div class="fila"><h3>${ic('bolsa')} Quiero comprarme</h3><button class="btn chico" data-nuevo-deseo>${ic('mas')} Agregar</button></div>
    ${pend.length ? `${pend.map(fila).join('')}<p class="muted chico">Todo suma ${plata(total)}${sinPrecio ? ` (y ${sinPrecio} sin precio)` : ''}. Toca el nombre para editarlo.</p>` : '<p class="muted chico">Anota lo que quieres comprarte y te digo si te alcanza de contado o con cuál tarjeta conviene.</p>'}
    ${hechos.length ? `<details><summary class="chico">Ya comprado (${hechos.length}) ›</summary><div class="lista">${hechos.map((d) => `<div class="item"><button class="txt" data-editar-deseo="${d.id}"><b>${esc(d.nombre)}</b><small>${fechaBonita(d.comprado, { dia: true })}</small></button><span class="val">${d.precio ? plata(d.precio) : ''}</span></div>`).join('')}</div></details>` : ''}
  </section>`;
}
function formDeseo(d = null) {
  formulario({
    titulo: d ? 'Editar' : 'Quiero comprarme…',
    valores: d || { prioridad: 2 },
    campos: [
      { k: 'nombre', label: '¿Qué es?', ph: 'RAM, cargador, tapete…' },
      { k: 'precio', label: 'Precio (opcional)', tipo: 'plata', ph: 'Si no sabes, déjalo vacío' },
      { k: 'prioridad', label: '¿Qué tanto lo necesitas?', tipo: 'select', opciones: PRIORIDADES },
      { k: 'cuotas', label: 'Cuotas si lo pagas con tarjeta (opcional)', tipo: 'numero', min: 1, max: 48, step: 1, ph: '1' },
      { k: 'sinInteres', label: 'Esas cuotas son sin interés (promoción de la tienda)', tipo: 'check' },
      { k: 'link', label: 'Link (opcional)', ph: 'https://…' },
      { k: 'nota', label: 'Nota (opcional)', ph: 'Tienda, color, 0 % interés…' },
      ...(d?.comprado ? [{ k: 'comprado', label: 'Ya lo compraste', tipo: 'check', ayuda: 'Quita la marca si al final no lo compraste.' }] : []),
    ],
    guardar: (v) => {
      if (!v.nombre) return 'Ponle un nombre';
      v.prioridad = Number(v.prioridad) || 2;
      if (d?.comprado) v.comprado = v.comprado ? d.comprado : null;
      S.guardarDeseo(v);
      toast(d ? 'Actualizado' : 'Anotado en tu lista');
    },
    borrar: d ? () => S.borrarDeseo(d.id) : null,
  });
}

function formMeta(m = null) {
  const h = hoy().slice(0, 7);
  const meses = Array.from({ length: 48 }, (_, i) => moverPeriodo(h, i + 1)).map((p) => [p, nombreMes(p)]);
  formulario({
    titulo: m ? 'Editar meta' : 'Meta de ahorro',
    valores: m || { nombre: 'Ahorro', objetivo: 0, fecha: moverPeriodo(h, 12) },
    campos: [
      { k: 'nombre', label: '¿Para qué es?', ph: 'Ahorro, moto, viaje…' },
      { k: 'objetivo', label: '¿Cuánto quieres juntar?', tipo: 'plata' },
      { k: 'fecha', label: '¿Para cuándo?', tipo: 'select', opciones: meses },
      { k: 'vida', label: 'Lo que gastas al mes en comida, gasolina, salidas y lo demás (opcional)', tipo: 'plata', ph: 'Si no sabes, déjalo vacío', ayuda: 'Con esto te digo si de verdad alcanza. Lo puedes sacar de lo que anotes en Movimientos.' },
    ],
    guardar: (v) => {
      if (!v.nombre) return 'Ponle un nombre';
      if (!v.objetivo) return 'Falta cuánto quieres juntar';
      S.guardarMeta(v);
      toast(m ? 'Meta actualizada' : 'Meta creada');
    },
    borrar: m ? () => S.borrarMeta(m.id) : null,
  });
}
function formAporte(m, signo) {
  formulario({
    titulo: signo > 0 ? `Guardé para ${m.nombre}` : `Saqué de ${m.nombre}`,
    valores: { fecha: hoy() },
    campos: [
      { k: 'monto', label: '¿Cuánto?', tipo: 'plata' },
      { k: 'fecha', label: 'Fecha', tipo: 'fecha' },
      { k: 'nota', label: 'Nota (opcional)', ph: signo > 0 ? 'Quincena, prima, cobro a Manuel…' : '¿Para qué?' },
    ],
    guardar: (v) => {
      if (!v.monto) return 'Falta el valor';
      S.aportarMeta(m.id, signo * Math.abs(v.monto), v.fecha, v.nota);
      toast(signo > 0 ? '¡Bien! Guardado en tu meta' : 'Anotado');
    },
  });
}

function formFijo(f = null, tipo = 'gasto') {
  const D = S.get();
  const t = f?.tipo || tipo;
  const metodos = [['efectivo', 'Efectivo'], ['b:nequi', 'Nequi'], ['b:bbva', 'Cuenta BBVA / débito automático'], ...D.tarjetas.map((x) => [`tc:${x.id}`, `Tarjeta ${x.nombre}`])];
  const dondeEntra = S.BOLSILLOS.map((b) => [`b:${b.id}`, b.nombre]);
  const metDe = (x) => (x.metodo === 'tarjeta' ? `tc:${x.tarjetaId}` : x.metodo === 'efectivo' && !x.bolsillo ? 'efectivo' : `b:${F.bolsilloDe(x, x.categoria === 'sueldo' ? (D.ajustes.bolsilloNomina || 'bbva') : 'bbva')}`);
  const cats = (t === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO).map((c) => [c.id, c.nombre]);
  formulario({
    titulo: f ? 'Editar fijo' : t === 'ingreso' ? 'Ingreso fijo' : 'Gasto fijo',
    valores: f ? { ...f, met: metDe(f) } : { tipo: t, dia: t === 'ingreso' ? 30 : 5, categoria: t === 'ingreso' ? 'sueldo' : 'hogar', met: 'b:bbva', activo: true },
    campos: [
      { k: 'nombre', label: 'Nombre', ph: t === 'ingreso' ? 'Sueldo' : 'Arriendo, Netflix, plan celular…' },
      { k: 'monto', label: 'Valor al mes', tipo: 'plata', ayuda: t === 'ingreso' ? 'Si te pagan por quincenas, agrega dos (día 15 y día 30).' : '' },
      { html: '<div class="dos">' },
      { k: 'dia', label: 'Día del mes', tipo: 'select', opciones: Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]) },
      { k: 'categoria', label: 'Categoría', tipo: 'select', opciones: cats },
      { html: '</div>' },
      t === 'gasto' ? { k: 'met', label: '¿Cómo se paga?', tipo: 'select', opciones: metodos } : { k: 'met', label: '¿A dónde entra?', tipo: 'select', opciones: dondeEntra },
      { k: 'activo', label: 'Activo', tipo: 'check', ayuda: 'Desmárcalo para pausarlo sin borrarlo.' },
    ],
    guardar: (v) => {
      if (!v.nombre) return 'Ponle un nombre';
      if (!v.monto) return 'Falta el valor';
      v.dia = Number(v.dia);
      if (v.met?.startsWith('tc:')) { v.metodo = 'tarjeta'; v.tarjetaId = v.met.slice(3); delete v.bolsillo; }
      else { const b = v.met?.startsWith('b:') ? v.met.slice(2) : 'efectivo'; v.bolsillo = b; v.metodo = b === 'efectivo' ? 'efectivo' : 'cuenta'; v.tarjetaId = null; }
      delete v.met;
      S.guardarFijo(v);
      toast(f ? 'Actualizado' : 'Agregado');
    },
    borrar: f ? () => S.borrarFijo(f.id) : null,
  });
}

// ---------- NÓMINA ----------
const urlNomina = () => location.origin + location.pathname + '#nomina';

function vNomina() {
  const D = S.get();
  const E = N.estadisticas(D), A = E.A;
  const docs = [...(D.desprendibles || [])].sort((a, b) => b.fechaPago.localeCompare(a.fechaPago) || b.creado - a.creado);
  const pend = N.pagosPendientes(D);
  const ultimo = docs[0];
  const nov = ultimo ? N.novedades(D, ultimo) : [];
  const meses = E.meses.slice(-12);
  const maxG = Math.max(1, ...meses.map((m) => m.neto));
  const dev = E.conceptos.filter((c) => c.tipo === 'dev'), ded = E.conceptos.filter((c) => c.tipo === 'ded');
  const prom = E.promedio3 || E.estimado;
  const frec = [['mensual', 'Cada mes'], ['quincenal', 'Cada quincena'], ['semanal', 'Cada semana']];
  return `
  <a class="volver" href="#plan">${ic('atras')} Plan</a>
  <div class="fila"><h2 class="titulo">Nómina</h2><button class="btn chico" data-nom-manual>${ic('mas')} Sin documento</button></div>
  ${pend.map((p) => `<div class="alerta ${p.dias >= 3 ? 'amarillo' : 'info'}">${ic('alerta')}<span>${p.dias === 0 ? 'Hoy es día de pago.' : `Falta el desprendible del pago del ${fechaBonita(p.fecha)}.`} Súbelo apenas te llegue.</span></div>`).join('')}
  <label class="btn primario grande-btn">${ic('subir')} Subir desprendible<input type="file" id="nom-archivo" accept="application/pdf,image/*,.json,application/json" multiple hidden></label>
  <p class="pista centro">PDF, foto o captura de pantalla; puedes elegir varios. Se leen aquí mismo y no se envían a ningún lado.</p>
  ${!docs.length ? `<div class="vacio">${ic('billetera')}<p>Sube tus desprendibles cada vez que te paguen. Con ellos saco tu sueldo promedio, te muestro qué cambia de un pago a otro y uso ese promedio para calcular cuánto te queda cada mes.</p></div>` : `
  <section class="kpis card">
    <div><small>Promedio al mes</small><b data-cuenta="nom-prom" data-v="${Math.round(prom)}">${plata(prom)}</b>${E.completos.length < 3 ? `<small>${E.completos.length ? `con ${E.completos.length} ${E.completos.length === 1 ? 'mes' : 'meses'}` : 'estimado'}</small>` : '<small>últimos 3 meses</small>'}</div>
    <div><small>Último mes</small><b>${E.completos.length ? plataCorta(E.completos.at(-1).neto) : '—'}</b>${E.variacion !== null ? `<small>${E.variacion >= 0 ? '+' : '−'}${Math.abs(Math.round(E.variacion * 100))} % vs. el anterior</small>` : ''}</div>
    <div><small>Rango</small><b>${E.completos.length ? `${plataCorta(E.minimo)} – ${plataCorta(E.maximo)}` : '—'}</b></div>
  </section>
  ${E.rodamiento3 > 0 ? `<p class="muted chico centro">De ese promedio, ≈ <b>${plata(E.rodamiento3)}</b> al mes es rodamiento: plata para la moto (gasolina, aceite, llantas), no sueldo libre.</p>` : ''}
  <section class="card"><h3>Mes a mes</h3>
    <div class="grafico">${meses.map((m) => `<div class="col ${m.completo ? '' : 'parcial'}"><small>${plataCorta(m.neto)}</small><i style="height:${Math.max(2, (m.neto / maxG) * 100).toFixed(1)}%"></i><span>${mesCorto(Number(m.per.slice(5)))}</span></div>`).join('')}</div>
    ${meses.some((m) => !m.completo) ? '<p class="muted chico">Las barras punteadas son meses que todavía no están completos.</p>' : ''}
    <p class="muted chico">Para calcular cuánto te queda uso ${A.estimar === 'minimo3' ? 'el mes más bajo de los últimos 3' : 'tu promedio'}: <b>${plata(E.estimado)}</b> al mes.</p>
  </section>
  ${nov.length ? `<section class="card"><h3>Novedades del último pago</h3><div class="alertas">${nov.map((n) => `<div class="alerta ${n.nivel}">${ic(n.nivel === 'info' ? 'info' : 'alerta')}<span>${esc(n.texto)}</span></div>`).join('')}</div>
    ${ultimo.revisado ? '' : `<button class="btn chico" data-nom-revisado="${ultimo.id}">${ic('check')} Ya lo revisé, quitar el aviso</button>`}</section>` : ''}
  ${cardHoras(D)}
  ${E.conceptos.length ? `<section class="card"><h3>Así se arma tu sueldo</h3><p class="muted chico">Promedio por pago, con los desprendibles que traen el detalle</p>
    ${dev.slice(0, 10).map((c) => `<div class="concepto"><span>${esc(c.nombre)}</span><b>${plata(c.porPago)}</b></div>`).join('')}
    ${ded.length ? `<h3 class="sub">Descuentos</h3>${ded.slice(0, 10).map((c) => `<div class="concepto"><span>${esc(c.nombre)}</span><b>−${plata(c.porPago)}</b></div>`).join('')}` : ''}
  </section>` : ''}
  <section class="card"><h3>Pagos registrados</h3><div class="lista">${docs.map((d) => `<button class="item" data-desp="${d.id}"><span class="txt"><b>${fechaBonita(d.fechaPago, { dia: true })}</b><small>${d.manual && !d.archivoId ? 'sin documento' : esc(d.archivoNombre || 'documento')}${d.deducciones ? ` · descuentos ${plataCorta(d.deducciones)}` : ''}</small></span><span class="val">${plata(d.neto)}</span></button>`).join('')}</div></section>`}
  <section class="card"><h3>Cómo te pagan</h3>
    <form id="nom-aj" class="form">
      <div class="dos"><div class="campo"><label>Frecuencia</label><select name="frecuencia">${frec.map(([v, l]) => `<option value="${v}" ${A.frecuencia === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="campo"><label>Días de pago</label><input name="dias" inputmode="numeric" value="${esc((A.dias || []).join(', '))}" placeholder="15, 30"></div></div>
      <div class="campo"><label>Para calcular cuánto te queda usar</label><select name="estimar"><option value="promedio3" ${A.estimar !== 'minimo3' ? 'selected' : ''}>El promedio de los últimos 3 meses</option><option value="minimo3" ${A.estimar === 'minimo3' ? 'selected' : ''}>El mes más bajo de los últimos 3 (más prudente)</option></select></div>
      <button class="btn">Guardar</button>
    </form>
    <h3 class="sub">Recordatorio para subirlo</h3>
    <p class="muted chico">Mientras no pueda leer tu correo, te aviso aquí en la app cuando falte un desprendible. Si además lo pones en el calendario del celular, te llega la notificación aunque no abras la app, y también al reloj.</p>
    <div class="botones"><a class="btn" target="_blank" rel="noopener" href="${esc(N.enlaceGoogleCalendar(D, urlNomina()))}">${ic('plan')} Google Calendar</a><button class="btn" data-nom-ics>${ic('descargar')} Otro calendario</button></div>
  </section>`;
}

// Horas nocturnas, dominicales y festivas: lo que debe venir en el próximo pago y lo que va de esta quincena
const enHoras = (n) => `${String(Math.round(n * 100) / 100).replace('.', ',')} h`;
const horaTurno = (t) => T.rango(T.hm(t.iniReal || t.ini), T.hm(t.finReal || t.fin));
function cardHoras(D) {
  if (!(D.turnos || []).length) return '';
  const h = hoy(), esta = H.quincenaDeFecha(h), antes = H.quincenaDeFecha(sumarDias(esta.desde, -1));
  const yaPago = (q) => D.desprendibles.some((d) => H.quincenaDe(d.fechaPago).desde === q.desde);
  const parte = (q, titulo) => {
    const hasta = q.hasta < h ? q.hasta : sumarDias(h, -1), x = H.sumar(D, q.desde, hasta), v = H.valorDe(D, x, q.desde), ts = H.turnosEntre(D, q.desde, hasta);
    return `<h3 class="sub">${titulo}</h3><p class="muted chico">Turnos ${H.nombreQuincena(q)}${q.hasta >= h ? ', hasta ayer' : ''}</p>
      ${Object.keys(H.TIPOS_HORA).filter((k) => x[k] || k === 'noct').map((k) => `<div class="concepto"><span>Horas ${H.TIPOS_HORA[k]}</span><b>${enHoras(x[k])}</b></div>`).join('')}
      ${v ? `<div class="concepto"><span>Deben pagarte por esos recargos</span><b>≈ ${plata(v)}</b></div>` : ''}
      ${ts.length ? `<details><summary>Ver los ${ts.length} turnos y corregir horas</summary><div class="lista">${ts.map((t) => `<a class="item" href="#salida/${t.id}"><span class="txt"><b>${fechaBonita(t.fecha, { dia: true })}</b><small>${horaTurno(t)}${H.festivo(t.fecha) ? ' · festivo' : ''}${t.finReal || t.iniReal ? ' · hora real' : ''}</small></span></a>`).join('')}</div></details>` : ''}`;
  };
  const ultimo = [...D.desprendibles].sort((a, b) => b.fechaPago.localeCompare(a.fechaPago))[0], r = ultimo && H.revisar(D, ultimo);
  return `<section class="card" id="card-horas"><h3>Tus horas nocturnas y dominicales</h3>
    <p class="muted chico">Domino's paga estos recargos una quincena después. Cuando llegue el desprendible los comparo solo.</p>
    ${yaPago(antes) ? '' : parte(antes, `Deben venir en el pago del ${fechaBonita(antes.pago)}`)}
    ${parte(esta, `Van para el pago del ${fechaBonita(esta.pago)}`)}
    ${r?.estado === 'sin_horario' ? `<p class="muted chico">El pago del ${fechaBonita(ultimo.fechaPago)} trae las horas ${H.nombreQuincena(r)}. No tengo tu horario completo de esos días, así que no las pude contar.</p>` : ''}
  </section>`;
}

// "¿Saliste a las 11?": se llega desde el aviso, desde Inicio o desde Nómina
function vSalida(id) {
  const D = S.get(), t = D.turnos.find((x) => x.id === id) || H.porContestar(D), volver = `<a class="volver" href="#nomina">${ic('atras')} Nómina</a>`;
  if (!t) return `${volver}<section class="card"><p class="muted">No tienes turnos por confirmar.</p></section>`;
  const fin = T.hm(t.fin), op = [15, 30, 45, 60].map((n) => { const m = (fin + n) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; });
  return `${volver}<h2 class="titulo">¿A qué hora saliste?</h2>
  <section class="card" id="salida" data-id="${t.id}"><p><b>${fechaBonita(t.fecha, { dia: true })}</b> · turno de ${T.rango(T.hm(t.ini), T.hm(t.fin))}</p>
    <button class="btn primario grande-btn" data-salio="${t.fin}">A la hora: ${T.hora12(fin)}</button>
    <div class="botones">${op.map((o) => `<button class="btn" data-salio="${o}">${T.hora12(T.hm(o))}</button>`).join('')}</div>
    <div class="dos"><div class="campo"><label for="sa-ini">Entré a las</label><input type="time" id="sa-ini" value="${esc(t.iniReal || t.ini)}"></div>
    <div class="campo"><label for="sa-fin">Salí a las</label><input type="time" id="sa-fin" value="${esc(t.finReal || t.fin)}"></div></div>
    <button class="btn" data-salio="">Guardar estas horas</button>
  </section>`;
}
montar.salida = () => $$('[data-salio]').forEach((b) => (b.onclick = () => {
  const t = S.get().turnos.find((x) => x.id === $('#salida').dataset.id), ini = $('#sa-ini').value, fin = b.dataset.salio || $('#sa-fin').value;
  if (!t || !ini || !fin) { toast('Pon las dos horas'); return; }
  const largo = (T.hm(fin) - T.hm(ini) + 1440) % 1440;
  if (!largo || largo > 14 * 60) { toast('Esas horas no me cuadran: revísalas'); return; }
  S.guardarTurno({ ...t, iniReal: ini !== t.ini ? ini : null, finReal: fin !== t.fin ? fin : null, salidaOk: true });
  toast(`Anotado: saliste a las ${T.hora12(T.hm(fin))}`);
  location.hash = '#nomina';
}));

montar.nomina = () => {
  const inp = $('#nom-archivo');
  inp.onchange = () => { const fs = [...inp.files]; inp.value = ''; subirVarios(fs); };
  $('#nom-aj').onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const dias = String(fd.get('dias')).split(/[^\d]+/).map(Number).filter((n) => n >= 1 && n <= 31);
    S.guardarAjustes({ nomina: { ...N.ajustesNomina(S.get()), frecuencia: fd.get('frecuencia'), estimar: fd.get('estimar'), dias: dias.length ? [...new Set(dias)].sort((a, b) => a - b) : [15, 30], activo: true } });
    toast('Guardado');
  };
  $$('[data-nom-manual]').forEach((b) => (b.onclick = () => hojaDesprendible({ datos: { fechaPago: hoy(), neto: 0, devengado: 0, deducciones: 0, conceptos: [], confianza: 'manual' } })));
  $$('[data-desp]').forEach((b) => (b.onclick = () => { const d = S.get().desprendibles.find((x) => x.id === b.dataset.desp); if (d) hojaDesprendible({ existente: d, datos: d }); }));
  $$('[data-nom-revisado]').forEach((b) => (b.onclick = () => { const d = S.get().desprendibles.find((x) => x.id === b.dataset.nomRevisado); if (d) S.guardarDesprendible({ ...d, revisado: true }); }));
  $$('[data-nom-ics]').forEach((b) => (b.onclick = () => {
    const blob = new Blob([N.archivoIcs(S.get(), urlNomina())], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'nexo-recordatorio-nomina.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }));
};

// Archivo de datos de Nexo (nómina, tarjetas, fijos, deudas): se suma a lo que hay, sin borrar
async function cargarDatos(texto) {
  try {
    const r = S.importarNomina(texto);
    const partes = [`${r.nuevos} ${r.nuevos === 1 ? 'pago' : 'pagos'}${r.repetidos ? ` (${r.repetidos} ya estaban)` : ''}`];
    if (r.deudas) partes.push(`${r.deudas} ${r.deudas === 1 ? 'cobro pendiente' : 'cobros pendientes'}`);
    if (r.tarjetas) partes.push(`datos de ${r.tarjetas} ${r.tarjetas === 1 ? 'tarjeta' : 'tarjetas'}`);
    if (r.fijos) partes.push(`${r.fijos} ${r.fijos === 1 ? 'gasto fijo' : 'gastos fijos'}`);
    if (r.saldos) partes.push(`${r.saldos} ${r.saldos === 1 ? 'deuda de tarjeta' : 'deudas de tarjeta'}`);
    toast('Cargado: ' + partes.join(', '), null, 6000);
    return true;
  } catch (e) { toast(e.message || 'No pude leer ese archivo'); return false; }
}
document.addEventListener('change', async (e) => {
  const inp = e.target.closest?.('[data-cargar-datos]');
  if (!inp || !inp.files[0]) return;
  const f = inp.files[0];
  inp.value = '';
  if (await cargarDatos(await f.text()) && location.hash !== '#inicio') location.hash = '#inicio';
});

async function subirVarios(files) {
  const json = files.filter((f) => /json/.test(f.type) || /\.json$/i.test(f.name));
  for (const f of json) await cargarDatos(await f.text());
  const docs = files.filter((f) => !json.includes(f));
  for (let i = 0; i < docs.length; i++) {
    const r = await subirDesprendible(docs[i], docs.length > 1 ? `${i + 1} de ${docs.length}` : '');
    if (r === 'cerrado' && i < docs.length - 1 && !confirm(`Quedan ${docs.length - 1 - i} por revisar. ¿Seguir con el siguiente?`)) break;
  }
}

async function subirDesprendible(file, cuenta = '') {
  if (!file) return;
  const esPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const esImg = /^image\//.test(file.type) || /\.(png|jpe?g|webp|heic)$/i.test(file.name);
  let datos = { fechaPago: null, neto: 0, devengado: 0, deducciones: 0, conceptos: [], confianza: 'foto' };
  const pre = cuenta ? `(${cuenta}) ` : '';
  if (esPdf) {
    toast(pre + 'Leyendo el desprendible…', null, 20000);
    try {
      const lineas = await N.lineasDePdf(await file.arrayBuffer(), (otraVez) => prompt(otraVez ? 'Esa clave no funcionó. Intenta otra (suele ser tu cédula):' : 'El PDF tiene clave (suele ser tu cédula). Escríbela; no se guarda:'));
      datos = lineas.length ? N.analizarLineas(lineas) : { ...datos, confianza: 'escaneado' };
    } catch (e) {
      toast(e.message || 'No pude leer el PDF');
      datos.confianza = 'error';
    }
  } else if (esImg) {
    const primera = !N.lectorListo();
    toast(pre + (primera ? 'Preparando el lector (solo la primera vez tarda más)…' : 'Leyendo la imagen…'), null, 90000);
    try {
      const d = await N.leerImagen(file, (k, n) => toast(`${pre}Leyendo la imagen… ${Math.round(((k - 1) / n) * 100)} %`, null, 90000));
      datos = d.neto || d.conceptos.length ? d : { ...datos, confianza: 'foto-ilegible' };
    } catch (e) {
      console.warn(e);
      datos.confianza = navigator.onLine ? 'foto-error' : 'foto-sin-red';
    }
  }
  if (datos.conceptos?.length) datos.conceptos = N.normalizarConceptos(S.get(), datos.conceptos);
  $('#toast').classList.remove('on');
  return new Promise((res) => hojaDesprendible({ datos, file, cuenta, alCerrar: res }));
}

function hojaDesprendible({ datos, file = null, existente = null, cuenta = '', alCerrar = null }) {
  const c = (datos.conceptos || []).map((x) => ({ ...x }));
  let resultado = 'cerrado';
  const sinFecha = !datos.fechaPago;
  const fechaSugerida = datos.fechaPago || N.siguientePago(S.get());
  const leido = datos.leido || {};
  const avisos = {
    alta: 'Lo leí completo y cuadra: ingresos − descuentos = neto. Revisa y guarda.',
    media: datos.crudo?.nPal && datos.crudo.nPal === datos.neto
      ? 'El neto está confirmado con el valor escrito en letras. Algunos conceptos no cuadran con los totales: si te importan, toca el valor para corregirlo.'
      : 'Encontré el neto a pagar. Revisa los demás valores.',
    baja: 'No encontré el neto a pagar. Revisa los valores y complétalos.',
    totales: `Lo leí y los totales cuadran con el neto, pero algún concepto quedó con un dígito mal leído (la suma no cuadra por ${plata(datos.descuadre || 0)}). Si te importa el detalle, toca el valor para corregirlo.`,
    foto: 'Escribe el neto que te llegó (y si quieres los ingresos y descuentos).',
    'foto-ilegible': 'No alcancé a leer la imagen. Prueba con una captura más nítida o escribe el neto a mano.',
    'foto-error': 'No pude leer la imagen. Escribe el neto a mano; la imagen igual se guarda.',
    'foto-sin-red': 'Para leer imágenes la primera vez necesito internet. Escribe el neto a mano o inténtalo con conexión.',
    escaneado: 'El PDF es una imagen escaneada, así que no tiene texto para leer. Escribe el neto a mano.',
    error: 'No pude leer el archivo. Escribe los valores a mano; el documento igual se guarda.',
    manual: 'Pago sin documento: solo el neto que te llegó es suficiente.',
  };
  const tipos = { dev: 'Ingreso', ded: 'Descuento', otro: 'Ignorar' };
  const filas = () => c.map((x, i) => `<div class="desp-con"><span>${esc(x.nombre)}</span><b data-v="${i}" title="Corregir el valor">${plata(x.valor)}</b><button type="button" class="tipo ${x.tipo}" data-i="${i}">${tipos[x.tipo]}</button></div>`).join('');
  abrirHoja(`${cabHoja(existente ? 'Pago de nómina' : `Revisar desprendible${cuenta ? ` · ${cuenta}` : ''}`)}
    ${existente ? '' : `<p class="banner">${avisos[datos.confianza] || avisos.media}${sinFecha && datos.confianza !== 'manual' ? ' No trae fecha de pago: puse la del pago siguiente al último que guardaste; cámbiala si no es.' : ''}</p>`}
    ${existente?.nota ? `<p class="banner">${esc(existente.nota)}</p>` : ''}
    <div class="campo"><label>Neto que te llegó</label><input id="dp-neto" class="monto-grande" inputmode="decimal" value="${datos.neto ? plata(datos.neto) : ''}" placeholder="$0"></div>
    <div class="dos"><div class="campo"><label>Fecha de pago</label><input id="dp-fecha" type="date" value="${fechaSugerida}"></div>
      <div class="campo"><label>Periodo desde (opcional)</label><input id="dp-desde" type="date" value="${datos.desde || ''}"></div></div>
    <div class="dos"><div class="campo"><label>Total ingresos (devengado)</label><input id="dp-dev" inputmode="decimal" value="${datos.devengado ? plata(datos.devengado) : ''}" placeholder="$0"></div>
      <div class="campo"><label>Total descuentos</label><input id="dp-ded" inputmode="decimal" value="${datos.deducciones ? plata(datos.deducciones) : ''}" placeholder="$0"></div></div>
    ${c.length ? `<div class="campo"><label>Conceptos (toca el tipo para cambiarlo)</label><div id="dp-con">${filas()}</div></div>` : ''}
    <div class="campo"><label>Nota (opcional)</label><input id="dp-nota" value="${esc(datos.nota || '')}" placeholder="Ej.: reclamo en trámite"></div>
    ${existente ? `<div class="alertas">${N.novedades(S.get(), existente).map((n) => `<div class="alerta ${n.nivel}">${ic(n.nivel === 'info' ? 'info' : 'alerta')}<span>${esc(n.texto)}</span></div>`).join('')}</div>` : ''}
    ${file || existente?.archivoId ? `<button type="button" class="btn" id="dp-ver">${ic('lista')} Ver documento</button>` : ''}
    <div class="acciones">${existente ? `<button class="btn peligro" id="dp-borrar">${ic('basura')} Borrar</button>` : ''}<button class="btn primario" id="dp-guardar">Guardar</button></div>`, (h) => {
    const g = (s) => h.querySelector(s);
    ['#dp-neto', '#dp-dev', '#dp-ded'].forEach((s) => g(s).addEventListener('blur', (e) => { const n = leerPlata(e.target.value); e.target.value = n ? plata(n) : ''; }));
    const recalcular = () => {
      const dev = sum(c.filter((x) => x.tipo === 'dev'), (x) => x.valor), ded = sum(c.filter((x) => x.tipo === 'ded'), (x) => x.valor);
      if (!leido.devTotal) g('#dp-dev').value = dev ? plata(dev) : '';
      if (!leido.dedTotal) g('#dp-ded').value = ded ? plata(ded) : '';
      if (!leido.neto && dev) g('#dp-neto').value = plata(Math.max(0, leerPlata(g('#dp-dev').value) - leerPlata(g('#dp-ded').value)));
    };
    g('#dp-con')?.addEventListener('click', (e) => {
      const bv = e.target.closest('[data-v]');
      if (bv) {
        const x = c[Number(bv.dataset.v)];
        const n = leerPlata(prompt(`Valor de "${x.nombre}":`, String(x.valor)) || '');
        if (n) { x.valor = n; g('#dp-con').innerHTML = filas(); recalcular(); }
        return;
      }
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const x = c[Number(b.dataset.i)];
      x.tipo = { dev: 'ded', ded: 'otro', otro: 'dev' }[x.tipo];
      g('#dp-con').innerHTML = filas();
      recalcular();
    });
    const ver = g('#dp-ver');
    if (ver) ver.onclick = async () => {
      if (file) { const u = URL.createObjectURL(file); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000); }
      else if (!(await abrirArchivo(existente.archivoId))) toast('El documento no está en este dispositivo');
    };
    const bb = g('#dp-borrar');
    if (bb) bb.onclick = () => {
      if (!confirm('¿Borrar este pago y su documento?')) return;
      S.borrarDesprendible(existente.id);
      if (existente.archivoId) borrarArchivo(existente.archivoId);
      cerrarHoja(); toast('Pago borrado');
    };
    g('#dp-guardar').onclick = async () => {
      const neto = leerPlata(g('#dp-neto').value);
      if (!neto) { toast('Falta el neto que te llegó'); g('#dp-neto').focus(); return; }
      const fechaPago = g('#dp-fecha').value || hoy();
      const D = S.get();
      if (!existente && D.desprendibles.some((d) => d.fechaPago === fechaPago && Math.abs(d.neto - neto) < 1) && !confirm('Ya hay un pago igual ese día. ¿Guardarlo de todas formas?')) return;
      const reg = {
        ...(existente || {}), fechaPago, desde: g('#dp-desde').value || null, neto,
        devengado: leerPlata(g('#dp-dev').value), deducciones: leerPlata(g('#dp-ded').value), conceptos: c.filter((x) => x.tipo !== 'otro' || x.valor),
        manual: existente ? existente.manual && !existente.archivoId : !file, revisado: existente?.revisado || false,
        nota: g('#dp-nota').value.trim() || undefined,
      };
      if (file) {
        const id = uid();
        try { await guardarArchivo(id, file); reg.archivoId = id; reg.archivoNombre = file.name; reg.archivoTipo = file.type; }
        catch { toast('No pude guardar el documento, pero sí los valores'); }
      }
      if (!N.ajustesNomina(D).activo) S.guardarAjustes({ nomina: { ...N.ajustesNomina(D), activo: true } });
      const guardado = S.guardarDesprendible(reg);
      resultado = 'guardado';
      cerrarHoja();
      const n = N.novedades(S.get(), guardado).length;
      toast(`${existente ? 'Pago actualizado' : 'Desprendible guardado'}${n ? ` · ${n} ${n === 1 ? 'novedad' : 'novedades'} para revisar` : ''}`);
      if (location.hash !== '#nomina') location.hash = '#nomina';
    };
  }, () => alCerrar?.(resultado));
}

// ---------- AJUSTES ----------
// ---------- semana y tiempo ----------
let semanaVista = null, diaVista = null, bloquesDia = [];
const NOMBRE_DIA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const META_TXT = (m, r) => m.unidad === 'veces' ? `${r.hecho + r.plan} de ${r.meta}` : `${String(T.horas(r.hecho + r.plan)).replace('.', ',')} de ${String(T.horas(r.meta)).replace('.', ',')} h`;

function vSemana() {
  const D = S.get();
  const h = hoy();
  if (!semanaVista) semanaVista = T.lunesDe(h);
  const P = T.planear(D, semanaVista);
  if (!diaVista || !P.fechas.includes(diaVista)) diaVista = P.fechas.includes(h) ? h : P.fechas[0];
  const pasada = P.iDesde >= 7;
  const conTurnos = P.dias.some((d) => d.bloques.some((x) => x.tipo === 'turno' && !x.antes));
  const ab = P.abasto;
  const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const nomDia = (f) => NOMBRES[new Date(f + 'T12:00').getDay()];

  // barras de la semana: un vistazo de cada día (de 12 a. m. a 12 a. m.)
  const barras = P.dias.map((d, i) => {
    const segs = d.bloques.filter((x) => x.tipo !== 'libre').map((x) => `<i class="t-${x.tipo}${x.hecho ? ' hecho' : ''}" style="top:${(x.ia / 14.4).toFixed(2)}%;height:${(((x.ib - x.ia) / 14.4)).toFixed(2)}%"></i>`).join('');
    const ahoraPct = d.fecha === h ? ((new Date().getHours() * 60 + new Date().getMinutes()) / 14.4).toFixed(2) : null;
    return `<button class="sv-dia ${d.fecha === diaVista ? 'on' : ''} ${d.fecha === h ? 'hoy' : ''} ${d.pasado ? 'pasado' : ''}" data-dia="${d.fecha}"><span class="sv-l">${NOMBRE_DIA[i]}</span><span class="sv-n">${Number(d.fecha.slice(8))}</span><span class="sv-barra">${segs}${ahoraPct ? `<b style="top:${ahoraPct}%"></b>` : ''}</span></button>`;
  }).join('');

  // el día elegido
  const dia = P.dias.find((d) => d.fecha === diaVista);
  bloquesDia = dia.bloques;
  const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  const filas = dia.bloques.map((x, k) => {
    if (x.tipo === 'sueno' && x.antes) return `<button class="item bloque t-sueno chico-b" data-b="${k}"><span class="hora"></span><i class="sw"></i><span class="txt"><b>Te levantas</b><small>${T.hora12(x.rb)}</small></span></button>`;
    if (x.tipo === 'sueno' && x.despues) return `<button class="item bloque t-sueno" data-b="${k}"><span class="hora">${T.hora12(x.ra)}</span><i class="sw"></i><span class="txt"><b>Dormir</b><small>hasta ${T.hora12(x.rb)} · ${T.duracion(x.rb - x.ra)}${x.corto ? ' · <span class="rojo">poco</span>' : ''}</small></span></button>`;
    const flexible = T.FLEXIBLES.includes(x.tipo);
    const ya = d => d.fecha < h || (d.fecha === h && x.ib <= ahoraMin);
    const paso = ya(dia) && !x.hecho && flexible;
    const tarea = x.tareaId ? D.tareas.find((t) => t.id === x.tareaId) : null;
    const nombre = ['tarea', 'evento', 'turno', 'comida', 'traslado'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo;
    let det = T.duracion(x.rb - x.ra);
    if (x.tipo === 'turno') det = T.rango(x.ra, x.rb) + (x.extra ? ' · saliste más tarde' : '');
    if (x.lleva) det += ` · lleva ${esc(x.lleva)}`;
    if (x.tipo === 'tarea' && tarea) det += ` · entrega ${fechaRelativa(tarea.entrega)}`;
    if (x.hecho) det += ' · hecho';
    else if (paso) det += ' · ¿lo hiciste?';
    const menor = ['comida', 'traslado', 'libre'].includes(x.tipo);
    return `<button class="item bloque t-${x.tipo} ${menor ? 'chico-b' : ''} ${x.hecho ? 'hecho' : ''} ${paso ? 'paso' : ''}" data-b="${k}">
      <span class="hora">${x.antes ? '' : T.hora12(x.ra)}</span><i class="sw"></i>
      <span class="txt"><b>${esc(nombre)}</b><small>${det}</small></span>
      ${flexible ? `<span class="check-redondo ${x.hecho ? 'on' : ''}">${ic('check')}</span>` : ''}</button>`;
  }).join('');

  const lineasAbasto = [
    ...ab.cortas.map((d) => `<li>El ${nomDia(d.fecha)} solo duermes <b>${T.duracion(d.noche.min)}</b> (sales tarde y madrugas).</li>`),
    ...ab.tareasFaltan.map((t) => `<li><b>${esc(t.tarea.titulo)}</b>: faltan ${T.duracion(t.falta)} que no caben antes de la entrega.</li>`),
    ...ab.metasFaltan.map((m) => `<li>${m.nombre}: ${m.unidad === 'veces' ? `faltan ${P.resumen[m.k].falta} vez(es)` : `faltan ${T.duracion(P.resumen[m.k].falta)}`} que no caben${m.k === 'picap' ? ` en tu horario bueno (${esc(P.A.picapVentana)})` : ''}.</li>`),
  ];
  const metas = T.METAS.filter((m) => P.resumen[m.k].meta > 0);

  return `
  <div class="mes-nav"><button class="icono" data-sem="-1" aria-label="Semana anterior">${ic('atras')}</button><div class="centro"><h2>${fechaBonita(P.fechas[0])} – ${fechaBonita(P.fechas[6])}</h2><small class="muted">${semanaVista === T.lunesDe(h) ? 'Esta semana' : pasada ? 'Semana pasada' : 'Próxima'} · ${P.A.modo === 'universidad' ? 'universidad' : 'vacaciones'}</small></div><button class="icono" data-sem="1" aria-label="Semana siguiente">${ic('adelante')}</button></div>

  ${!conTurnos && !pasada ? `<button class="alerta amarillo" data-horario>${ic('alerta')}<span>No tienes el horario de Domino's de esta semana. <b>Ponerlo</b> (con la foto a la vista).</span></button>` : ''}

  ${semanaVista === T.lunesDe(h) ? cardSugerencia() : ''}
  ${!pasada ? `<section class="card abasto">
    <div class="fila"><h3>${ic('reloj')} ¿Doy abasto?</h3><span class="tag ${ab.ok ? 'verde' : 'rojo'}">${ab.ok ? 'Sí' : 'No del todo'}</span></div>
    <p class="muted chico">Trabajas <b>${T.duracion(ab.trabajo)}</b> esta semana. Después de dormir, comer y lo planeado te quedan <b>${T.duracion(ab.libreMin)}</b> libres.</p>
    ${metas.length ? `<div class="metas-sem">${metas.map((m) => { const r = P.resumen[m.k]; const p = r.meta ? (r.hecho + r.plan) / r.meta : 0; const ph = r.meta ? r.hecho / r.meta : 0;
      return `<div class="ms"><div class="fila chico"><span><i class="sw t-${m.k}"></i>${m.nombre}</span><span class="${r.falta ? 'rojo' : 'muted'}">${META_TXT(m, r)}</span></div><div class="barra doble"><i style="width:${Math.min(100, p * 100).toFixed(1)}%"></i><i class="h" style="width:${Math.min(100, ph * 100).toFixed(1)}%"></i></div></div>`; }).join('')}</div>
      <p class="muted chico">La barra clara es lo planeado y la blanca lo que ya hiciste.</p>` : ''}
    ${lineasAbasto.length ? `<ul class="abasto-l">${lineasAbasto.join('')}</ul>` : ''}
  </section>` : ''}

  <section class="card sv-card"><div class="sv">${barras}</div></section>

  <section class="card dia-sem">
    <div class="fila"><h3>${diaVista === h ? 'Hoy' : esc(nomDia(diaVista).replace(/^./, (c) => c.toUpperCase()))} · ${fechaBonita(diaVista)}</h3><button class="btn chico" data-anotar-hecho>${ic('mas')} Anotar</button></div>
    <div class="lista">${filas || '<p class="muted chico">Nada este día.</p>'}</div>
    ${dia.pasado ? '<p class="muted chico">Día pasado: aquí solo sale lo fijo y lo que marcaste como hecho.</p>' : '<p class="muted chico">Toca un bloque para marcarlo hecho, saltarlo hoy o cambiar la hora de salida.</p>'}
  </section>

  <section class="card">
    <div class="fila"><h3>Tareas y entregas</h3><button class="btn chico" data-tarea-nueva>${ic('mas')} Tarea</button></div>
    ${P.tareas.length ? `<div class="lista">${P.tareas.map(({ tarea: t, total, hecho, falta, cuota, puesto, urgente }) => `<button class="item" data-tarea="${t.id}"><span class="txt"><b>${esc(t.titulo)}</b>
      ${Ps.tiene(t) ? `<small>${t.pasos.filter((x) => x.ok).length} de ${t.pasos.length} pasos${Ps.actual(t) ? ` · sigue: ${esc(Ps.actual(t).t)}` : ''}</small>` : ''}
      <small>Entrega ${fechaRelativa(t.entrega)} · ${queda(t, total, hecho) <= 0 ? 'lista para entregar' : `faltan ${T.duracion(queda(t, total, hecho))}`}${puesto ? ` · ${T.duracion(puesto)} esta semana` : ''}${falta ? ` · <span class="rojo">${T.duracion(falta)} no caben</span>` : ''}${urgente && queda(t, total, hecho) > 0 ? ' · <span class="rojo">urgente</span>' : ''}</small>
      ${barra(Ps.tiene(t) ? t.pasos.filter((x) => x.ok).length / t.pasos.length : total ? hecho / total : 0)}</span></button>`).join('')}</div>` : '<p class="muted chico">Anota trabajos, parciales o cosas por estudiar con fecha: Aria los parte en pasos y los acomoda en tus huecos antes de la entrega.</p>'}
  </section>

  <div class="botones"><button class="btn" data-horario>${ic('plan')} Horario de Domino's</button><button class="btn" data-evento>${ic('mas')} Cita o clase</button></div>
  <a class="btn ancho" href="#resumen/${semanaVista}">${ic('grafico')} Resumen de esta semana</a>
  <button class="btn ancho" data-ajustes-sem>${ic('ajustes')} Metas y horas de la semana</button>`;
}

montar.semana = () => {
  $$('[data-sem]').forEach((b) => (b.onclick = () => { semanaVista = sumarDias(semanaVista, 7 * Number(b.dataset.sem)); diaVista = null; render(); }));
  $$('[data-dia]').forEach((b) => (b.onclick = () => { diaVista = b.dataset.dia; render(); }));
  // el horario llega el domingo y es para la semana que viene: ese día no se abre la que se está acabando
  $$('[data-horario]').forEach((b) => (b.onclick = () => { const esta = T.lunesDe(hoy()); hojaHorario(semanaVista === esta && hoy() === sumarDias(esta, 6) ? sumarDias(esta, 7) : semanaVista); }));
  $$('[data-b]').forEach((b) => (b.onclick = () => hojaBloque(bloquesDia[Number(b.dataset.b)])));
  $$('[data-tarea]').forEach((b) => (b.onclick = () => hojaTarea(b.dataset.tarea)));
  $('[data-tarea-nueva]').onclick = () => formTarea();
  $('[data-evento]').onclick = () => formEvento();
  $('[data-ajustes-sem]').onclick = formAjustesSemana;
  $('[data-anotar-hecho]').onclick = () => formHecho({ fecha: diaVista });
};

// Horario de la semana: la foto arriba y un toque por día
function hojaHorario(lunes) {
  const D = S.get();
  const diasDe = (l) => [...Array(7)].map((_, i) => sumarDias(l, i));
  const turnosDe = (fs) => Object.fromEntries(fs.map((f) => [f, D.turnos.find((t) => t.fecha === f && (t.tipo || 'dominos') === 'dominos')]));
  let fechas = diasDe(lunes), actual = turnosDe(fechas), tocado = false;
  const esta = T.lunesDe(hoy()), semanas = [esta, sumarDias(esta, 7)];
  const cuenta = {};
  for (const t of D.turnos) { const k = `${t.ini}-${t.fin}`; cuenta[k] = (cuenta[k] || 0) + 1; }
  let sug = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 4);
  for (const k of ['19:00-22:00', '19:00-22:30', '19:00-23:00', '18:00-00:00']) if (sug.length < 4 && !sug.includes(k)) sug.push(k);
  const etiqueta = (k) => { const [a, b] = k.split('-'); return T.rango(T.hm(a), T.hm(b)); };
  const fila = (f, i) => {
    const t = actual[f];
    const v = t ? `${t.ini}-${t.fin}` : '';
    const otro = v && !sug.includes(v);
    return `<div class="hz-dia" data-f="${f}" data-v="${v}"><div class="hz-nom"><b>${NOMBRE_DIA[i]}</b> <span>${Number(f.slice(8))}</span></div>
      <div class="chips mini"><button type="button" class="chip ${!v ? 'on' : ''}" data-v="">Descanso</button>${sug.map((k) => `<button type="button" class="chip ${v === k ? 'on' : ''}" data-v="${k}">${etiqueta(k)}</button>`).join('')}<button type="button" class="chip ${otro ? 'on' : ''}" data-v="otro">Otro</button></div>
      <div class="hz-otro" ${otro ? '' : 'hidden'}><input type="time" step="300" class="hz-ini" value="${t?.ini || '19:00'}"><span>a</span><input type="time" step="300" class="hz-fin" value="${t?.fin || '23:00'}"></div></div>`;
  };
  abrirHoja(`${cabHoja('Horario de la semana')}
    ${semanas.includes(lunes) ? `<div class="seg">${semanas.map((l, i) => `<button type="button" data-hz-sem="${l}" class="${l === lunes ? 'on' : ''}">${i ? 'La que viene' : 'Esta semana'}<br><small>${fechaBonita(l)} – ${fechaBonita(sumarDias(l, 6))}</small></button>`).join('')}</div>` : ''}
    <p class="muted chico">${semanas.includes(lunes) ? '' : `${fechaBonita(fechas[0])} – ${fechaBonita(fechas[6])}. `}Sube la foto del horario y toca <b>Leer mi turno</b>: busco tu fila (MENDOZA, JUAN) y lleno los días. Revisa y guarda.</p>
    <div class="botones"><label class="btn">${ic('subir')} Foto del horario<input type="file" accept="image/*" id="hz-archivo" hidden></label><button type="button" class="btn primario" id="hz-leer" hidden>${ic('chispa')} Leer mi turno</button><button type="button" class="btn" id="hz-girar" hidden>Girar</button></div>
    <p class="chico" id="hz-estado" hidden></p>
    <div class="hz-img" id="hz-img" hidden><img alt="Foto del horario"></div>
    <div class="hz-lista">${fechas.map(fila).join('')}</div>
    <p class="muted chico">Si sales más tarde por extras, después tocas el turno en la semana y pones a qué hora saliste.</p>
    <div class="acciones"><button class="btn primario" id="hz-guardar">Guardar horario</button></div>`, (hj) => {
    hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
    // cambiar de semana: si ya llenaste algo (o leyó la foto), eso mismo pasa a la otra semana
    $$('[data-hz-sem]', hj).forEach((b) => (b.onclick = () => {
      const l = b.dataset.hzSem;
      if (l === fechas[0]) return;
      if (!tocado) { hojaHorario(l); return; }
      fechas = diasDe(l); actual = turnosDe(fechas);
      $$('.hz-dia', hj).forEach((d, i) => { d.dataset.f = fechas[i]; d.querySelector('.hz-nom span').textContent = Number(fechas[i].slice(8)); });
      $$('[data-hz-sem]', hj).forEach((x) => x.classList.toggle('on', x === b));
    }));
    $$('.hz-otro input', hj).forEach((x) => x.addEventListener('input', () => { tocado = true; }));
    const img = hj.querySelector('#hz-img img');
    hj.querySelector('#hz-archivo').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      img.src = URL.createObjectURL(f);
      hj.querySelector('#hz-img').hidden = false; hj.querySelector('#hz-girar').hidden = false; hj.querySelector('#hz-leer').hidden = false;
      // apenas carga la foto, empieza a leerla sola (antes había que tocar "Leer mi turno" y parecía que no pasaba nada)
      img.onload = () => { img.onload = null; hj.querySelector('#hz-leer').click(); };
      img.onerror = () => { const est = hj.querySelector('#hz-estado'); est.hidden = false; est.innerHTML = '<span class="rojo">No pude abrir esa foto.</span> Prueba con otra (JPG o PNG).'; };
    };
    // poner un turno en la fila de un día (como si lo hubieras tocado)
    const ponerDia = (d, r) => {
      const chips = $$('.chip', d);
      let v = r.descanso ? '' : `${r.ini}-${r.fin}`;
      let chip = chips.find((c) => c.dataset.v === v);
      if (!chip) { chip = chips.find((c) => c.dataset.v === 'otro'); d.querySelector('.hz-ini').value = r.ini; d.querySelector('.hz-fin').value = r.fin; }
      chip.click();
      d.classList.add('leido');
    };
    hj.querySelector('#hz-leer').onclick = async () => {
      const est = hj.querySelector('#hz-estado'), btn = hj.querySelector('#hz-leer');
      est.hidden = false; btn.disabled = true;
      const girada = (grados) => { const c = document.createElement('canvas'); const r = grados % 180 !== 0; c.width = r ? img.naturalHeight : img.naturalWidth; c.height = r ? img.naturalWidth : img.naturalHeight; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((grados * Math.PI) / 180); g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2); return c; };
      try {
        let r = null, fallo = '';
        // primero la IA (lee la tabla aunque venga girada o torcida); sin sesión o sin internet, el lector del celular
        if (Nube.estado.usuario && navigator.onLine !== false) {
          est.innerHTML = '<span class="girando"></span> Leyendo la foto con IA (tarda unos 10 a 30 segundos)…';
          try { r = await horarioConIA(img); if (!r) fallo = 'La IA no encontró tu fila (MENDOZA, JUAN) en la foto.'; }
          catch (e) { console.warn('horario IA', e); fallo = 'La IA no pudo leerla (' + (e.message || e) + ').'; }
        } else fallo = Nube.estado.usuario ? 'Sin internet no puedo usar la IA.' : 'Sin tu cuenta no puedo usar la IA (Ajustes → Celular y PC).';
        for (const [k, grados] of (r ? [] : [0, 90, 270]).entries()) {
          est.innerHTML = `<span class="girando"></span> ${esc(fallo)} ` + (k ? `Pruebo con el lector del celular y la foto girada (${k + 1} de 3)…` : N.lectorListo() ? 'Pruebo con el lector del celular…' : 'Pruebo con el lector del celular (la primera vez se descarga y tarda un poco)…');
          r = T.leerHorario(await N.palabrasDeImagen(girada(grados), 2, { largoV: 0.15 }));
          if (r) break;
        }
        if (!r) { est.innerHTML = `<span class="rojo">No encontré tu fila en la foto.</span> ${esc(fallo)} Prueba con una foto más cerca, derecha y con buena luz, o toca tus turnos a mano.`; return; }
        const filas = $$('.hz-dia', hj);
        let n = 0;
        r.dias.forEach((x, i) => { if (x && filas[i]) { ponerDia(filas[i], x); n++; } else filas[i]?.classList.add('duda'); });
        est.innerHTML = n === 7 ? `Listo: leí los 7 días de tu fila. <b>Revisa</b> que estén bien y guarda.` : `Leí ${n} de 7 días. Los que tienen borde amarillo no los pude leer: tócalos a mano.`;
        vibrar(15);
      } catch (e) {
        est.innerHTML = `<span class="rojo">No pude leer la foto</span> (${esc(e.message || e)}). Revisa la conexión: el lector se descarga la primera vez.`;
      } finally { btn.disabled = false; }
    };
    hj.querySelector('#hz-girar').onclick = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalHeight; c.height = img.naturalWidth;
      const g = c.getContext('2d');
      g.translate(c.width / 2, c.height / 2); g.rotate(Math.PI / 2); g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      img.src = c.toDataURL('image/jpeg', 0.9);
    };
    img.onclick = () => img.classList.toggle('zoom');
    $$('.hz-dia', hj).forEach((d) => {
      $$('.chip', d).forEach((c) => (c.onclick = () => {
        $$('.chip', d).forEach((x) => x.classList.remove('on')); c.classList.add('on');
        d.querySelector('.hz-otro').hidden = c.dataset.v !== 'otro';
        d.dataset.v = c.dataset.v; tocado = true;
        vibrar(8);
      }));
    });
    hj.querySelector('#hz-guardar').onclick = () => {
      const lista = [];
      for (const d of $$('.hz-dia', hj)) {
        let v = d.dataset.v;
        if (v === 'otro') v = `${d.querySelector('.hz-ini').value}-${d.querySelector('.hz-fin').value}`;
        if (!v || v === '-') continue;
        const [ini, fin] = v.split('-');
        if (!ini || !fin) continue;
        const antes = actual[d.dataset.f];
        lista.push({ fecha: d.dataset.f, ini, fin, ...(antes && antes.ini === ini && antes.fin === fin ? { finReal: antes.finReal || null, iniReal: antes.iniReal || null, salidaOk: !!antes.salidaOk } : {}) });
      }
      semanaVista = fechas[0]; diaVista = null; // para que veas la semana que quedó guardada
      S.guardarTurnosSemana(fechas, lista);
      cerrarHoja();
      toast(`Horario del ${fechaBonita(fechas[0])} al ${fechaBonita(fechas[6])}: ${lista.length} turno${lista.length === 1 ? '' : 's'}`);
    };
  });
}

// La foto del horario con la IA: devuelve lo que dice cada celda de la fila de Juan (lunes a domingo)
// y aquí se convierte a horas con la misma regla del lector del celular ("7-10" = 7 a 10 p. m., "C" = cierre).
const PROMPT_HORARIO = `Lees la foto de un horario semanal impreso de Domino's en Bogotá: una tabla con una fila por empleado y una columna por día. La foto puede venir girada 90°, inclinada o con sombras.
Busca la fila de "MENDOZA, JUAN" (puede salir como MENDOZA JUAN, MENDOZA J., etc.). Usa los encabezados de las columnas (LUN, MAR, MIE… o las fechas) para saber qué celda es qué día.
Responde SOLO con JSON, sin texto alrededor:
{"encontrada": true, "fila": "la fila tal como se lee", "dias": ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]}
donde cada uno de los 7 textos es lo que dice esa celda tal cual (por ejemplo "7-10", "7-10:30", "6-C", "DESC", "X") o "" si está vacía.
Si no encuentras la fila: {"encontrada": false}. No inventes horas que no se vean.`;
async function horarioConIA(img) {
  // la letra del horario es pequeña: la foto va más grande y nítida que las demás (hasta ~1 MB)
  const data = await fotoBase64(img, 2400, 1100000);
  // "difícil": primero Claude (lee tablas mejor) y, si no hay o falla, Gemini
  const r = await Nube.aria({ proveedor: 'auto', system: PROMPT_HORARIO, tools: [], messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: 'Lee mi fila del horario.' }] }] }, { tiempo: 90000 });
  const txt = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let j;
  try { j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)); } catch { throw new Error('la IA no devolvió la tabla'); }
  if (!j.encontrada || !Array.isArray(j.dias) || j.dias.length < 7) return null;
  const dias = j.dias.slice(0, 7).map((c) => { const s = String(c ?? '').trim(); return s ? T.turnoDeTexto(s) : { descanso: true }; });
  return dias.some(Boolean) ? { fila: j.fila || '', dias, ia: true } : null;
}

// Tocar un bloque del día
function hojaBloque(x) {
  if (!x) return;
  const D = S.get();
  const flexible = T.FLEXIBLES.includes(x.tipo);
  const nombre = ['tarea', 'evento', 'turno', 'comida', 'traslado'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo;
  const cuando = `${fechaBonita(x.fecha, { dia: true })} · ${T.rango(x.ra, x.rb)}`;
  let cuerpo = '', acciones = '';
  if (flexible && x.hecho) {
    cuerpo = '<p class="muted chico">Lo marcaste como hecho.</p>';
    acciones = '<button class="btn" data-acc="deshacer">Desmarcar</button>';
  } else if (x.paso) {
    const t = D.tareas.find((y) => y.id === x.tareaId), fin = (t?.pasos || []).filter((p) => x.cierra.includes(p.id)).map((p) => `“${esc(p.t)}”`).join(' y ');
    cuerpo = `<p class="chico">¿Terminaste ${fin}?</p><p class="muted chico">Se entrega ${fechaRelativa(t?.entrega)}. Si te falta, le busco otro rato.</p>`;
    acciones = `<button class="btn primario" data-acc="terminado">${ic('check')} Sí, lo terminé</button><button class="btn" data-acc="hecho">Avancé, pero me falta</button><button class="btn" data-acc="saltar">${ic('saltar')} Hoy no</button><button class="btn" data-acc="ver-pasos">Ver todos los pasos</button>`;
  } else if (flexible) {
    const tarea = x.tareaId ? D.tareas.find((t) => t.id === x.tareaId) : null;
    cuerpo = tarea ? `<p class="muted chico">Sesión de la tarea, que se entrega ${fechaRelativa(tarea.entrega)}.</p>` : x.tipo === 'juego' ? `<p class="muted chico">Disfrútalo sin culpa: es tiempo tuyo. Pon una alarma para las <b>${T.hora12(x.rb)}</b> y para ahí; si te pasas, lo pagas en sueño.</p>` : x.tipo === 'picap' ? '<p class="muted chico">En tu horario bueno para Picap. Si al final no sales, toca "Hoy no" y lo paso a otro día.</p>' : '';
    acciones = `${x.tipo === 'picap' ? '<button class="btn primario" data-acc="picap">Lo hice y anotar lo que gané</button>' : ''}<button class="btn ${x.tipo === 'picap' ? '' : 'primario'}" data-acc="hecho">${ic('check')} Lo hice</button><button class="btn" data-acc="saltar">${ic('saltar')} Hoy no</button>`;
  } else if (x.tipo === 'turno') {
    const t = D.turnos.find((y) => y.id === x.ref);
    cuerpo = `<p class="muted chico">Turno de ${T.rango(T.hm(t?.ini), T.hm(t?.fin))}${t?.finReal ? `; saliste a las ${T.hora12(T.hm(t.finReal))}` : ''}. Si te quedaste haciendo extras, pon a qué hora saliste y reacomodo tu sueño y lo de mañana.</p>
      <div class="campo"><label for="hb-fin">Salí a las</label><input type="time" step="300" id="hb-fin" value="${esc(t?.finReal || t?.fin || '')}"></div>`;
    acciones = '<button class="btn primario" data-acc="salida">Guardar hora de salida</button><button class="btn" data-acc="horario">Cambiar el horario</button><button class="btn peligro" data-acc="borrar-turno">Quitar este turno</button>';
  } else if (x.tipo === 'evento') {
    const e = D.eventos.find((y) => y.id === x.ref);
    cuerpo = [e?.nota, x.lleva && `Lleva ${x.lleva}.`].filter(Boolean).map((t) => `<p class="muted chico">${esc(t)}</p>`).join('');
    acciones = '<button class="btn primario" data-acc="evento">Editar</button>';
  } else if (x.tipo === 'sueno') {
    const A = T.ajustesTiempo(D);
    cuerpo = `<p class="muted chico">Duermes <b>${T.duracion(x.rb - x.ra)}</b>. Lo calculo con lo que termina antes (y ${A.relajar} min para llegar y relajarte) y lo que empieza al otro día (con ${A.preparar} min para arrancar). Tu meta es ${String(A.sueno).replace('.', ',')} h.</p>`;
    acciones = '<button class="btn" data-acc="ajustes">Cambiar las horas de sueño</button>';
  } else if (x.tipo === 'libre') {
    cuerpo = '<p class="muted chico">Rato libre. Si hiciste algo aquí (Picap, ejercicio, estudio…), anótalo para que cuente en la semana.</p>';
    acciones = '<button class="btn primario" data-acc="anotar">Anotar lo que hice</button>';
  } else {
    cuerpo = '<p class="muted chico">Se acomoda solo alrededor de lo demás.</p>';
  }
  abrirHoja(`${cabHoja(nombre)}<p class="chico">${cuando}</p>${cuerpo}<div class="acciones col">${acciones}</div>`, (hj) => {
    hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
    const hecho = (extra = {}) => S.marcarHecho({ fecha: x.fecha, a: x.ra, b: x.rb, tipo: x.tipo, tareaId: x.tareaId || null, titulo: x.titulo, ...(x.paso ? { paso: x.paso } : {}), ...extra });
    const acc = {
      terminado: () => {
        hecho();
        const t = S.get().tareas.find((y) => y.id === x.tareaId), g = t && S.guardarTarea({ ...t, pasos: t.pasos.map((p) => (x.cierra.includes(p.id) ? { ...p, ok: true } : p)) });
        cerrarHoja();
        toast(!g || Ps.actual(g) ? `Bien. Sigue: ${Ps.actual(g)?.t || ''}` : 'Terminaste todos los pasos. Cuando lo entregues, márcalo.');
      },
      'ver-pasos': () => { cerrarHoja(); setTimeout(() => hojaTarea(x.tareaId), 230); },
      hecho: () => { hecho(); cerrarHoja(); toast('Hecho'); },
      picap: () => { hecho(); cerrarHoja(); setTimeout(() => hojaMovimiento({ linea: 'picap ' }), 260); },
      saltar: () => { S.marcarHecho({ fecha: x.fecha, a: 0, b: 0, tipo: x.tipo, tareaId: x.tareaId || null, salto: true, titulo: x.titulo }); cerrarHoja(); toast('Listo, lo paso a otro día'); },
      deshacer: () => { S.quitarHecho(x.hecho); cerrarHoja(); },
      salida: () => { const t = D.turnos.find((y) => y.id === x.ref); const v = hj.querySelector('#hb-fin').value; if (t) S.guardarTurno({ ...t, finReal: v && v !== t.fin ? v : null, salidaOk: true }); cerrarHoja(); toast('Hora de salida guardada'); },
      horario: () => { cerrarHoja(); setTimeout(() => hojaHorario(T.lunesDe(x.fecha)), 230); },
      'borrar-turno': () => { if (confirm('¿Quitar este turno?')) { S.borrarTurno(x.ref); cerrarHoja(); } },
      evento: () => { cerrarHoja(); setTimeout(() => formEvento(D.eventos.find((e) => e.id === x.ref)), 230); },
      ajustes: () => { cerrarHoja(); setTimeout(formAjustesSemana, 230); },
      anotar: () => { cerrarHoja(); setTimeout(() => formHecho({ fecha: x.fecha, a: x.ra, b: Math.min(x.rb, x.ra + 120) }), 230); },
    };
    $$('[data-acc]', hj).forEach((b) => (b.onclick = () => acc[b.dataset.acc]?.()));
  });
}

function formHecho({ fecha = hoy(), a = null, b = null } = {}) {
  const D = S.get();
  const tareas = D.tareas.filter((t) => !t.hecha);
  formulario({
    titulo: 'Anotar lo que hice',
    campos: [
      { k: 'tipo', label: '¿Qué hiciste?', tipo: 'select', opciones: [...['picap', 'ejercicio', 'estudio', 'proyecto', 'juego'].map((k) => [k, T.TIPOS[k].nombre]), ...tareas.map((t) => ['tarea:' + t.id, 'Tarea: ' + t.titulo])] },
      { k: 'fecha', label: 'Día', tipo: 'fecha' },
      { k: 'ini', label: 'Desde', tipo: 'hora' },
      { k: 'fin', label: 'Hasta', tipo: 'hora' },
    ],
    valores: { fecha, ini: a != null ? T.aHM(a) : '', fin: b != null ? T.aHM(b) : '' },
    guardar: (v) => {
      const ia = T.hm(v.ini), ib = T.hm(v.fin);
      if (ia == null || ib == null) return 'Pon desde qué hora y hasta qué hora';
      const [tipo, tareaId] = v.tipo.split(':');
      const t = tareaId ? D.tareas.find((x) => x.id === tareaId) : null;
      S.marcarHecho({ fecha: v.fecha, a: ia, b: ib > ia ? ib : ib + 1440, tipo, tareaId: tareaId || null, titulo: t ? t.titulo : T.TIPOS[tipo].nombre });
      toast('Anotado');
    },
  });
}

// Lo que falta de un trabajo, en minutos (con pasos, solo cuentan los que no ha terminado)
const queda = (t, total, hecho) => Ps.pendientes(t, S.get().hechos)?.reduce((s, x) => s + x.min, 0) ?? total - hecho;
const cuandoSigue = (id) => { const x = primera(S.get(), id); return x ? `${x.fecha === hoy() ? 'hoy' : x.fecha === sumarDias(hoy(), 1) ? 'mañana' : fechaBonita(x.fecha, { dia: true })}, ${T.rango(x.a, x.b)}` : ''; };

// Un trabajo con sus pasos: un toque en cada uno cuando lo termina
function hojaTarea(id) {
  const t = S.get().tareas.find((x) => x.id === id);
  if (!t) return;
  const con = Ps.tiene(t), falta = con ? queda(t) : 0, listo = con && !Ps.actual(t), sig = listo ? '' : cuandoSigue(id);
  abrirHoja(`${cabHoja(t.titulo)}<p class="chico">Se entrega ${fechaRelativa(t.entrega)}${falta ? ` · faltan ${T.duracion(falta)}` : ''}${sig ? `<br>Próximo rato: <b>${esc(sig)}</b>` : ''}</p>
    ${t.nota ? `<p class="muted chico">${esc(t.nota)}</p>` : ''}
    ${con ? `<div class="lista">${t.pasos.map((p) => `<button class="item paso" data-paso="${esc(p.id)}" aria-pressed="${!!p.ok}"><span class="check-redondo ${p.ok ? 'on' : ''}">${ic('check')}</span><span class="txt"><b>${esc(p.t)}</b><small>${T.duracion(p.h * 60)}</small></span></button>`).join('')}</div>` : '<p class="muted chico">Todavía no está partido en pasos.</p>'}
    <div class="acciones col">${con ? '' : `<button class="btn primario" data-ht="pasos">${ic('chispa')} Partir en pasos</button>`}<button class="btn ${listo ? 'primario' : ''}" data-ht="entregue">${ic('check')} Ya lo entregué</button>${con ? '<button class="btn" data-ht="pasos">Cambiar los pasos</button>' : ''}<button class="btn" data-ht="editar">Cambiar fecha o nombre</button></div>`, (h) => {
    h.querySelector('[data-cerrar]').onclick = cerrarHoja;
    $$('[data-paso]', h).forEach((b) => (b.onclick = () => {
      const y = S.get().tareas.find((x) => x.id === id);
      const g = S.guardarTarea({ ...y, pasos: y.pasos.map((p) => (p.id === b.dataset.paso ? { ...p, ok: !p.ok } : p)) });
      vibrar(15); hojaTarea(id);
      if (!Ps.actual(g)) toast('Terminaste todos los pasos. Cuando lo entregues, márcalo.');
    }));
    const otra = (f) => { cerrarHoja(); setTimeout(f, 230); };
    h.querySelectorAll('[data-ht]').forEach((b) => (b.onclick = () => ({
      pasos: () => otra(() => hojaPasos(S.get().tareas.find((x) => x.id === id))),
      editar: () => otra(() => formTarea(S.get().tareas.find((x) => x.id === id))),
      entregue: () => { const y = S.get().tareas.find((x) => x.id === id); S.guardarTarea({ ...y, hecha: true }); cerrarHoja(); toast('Entregado. ¡Bien!', () => S.guardarTarea({ ...y, hecha: false })); },
    })[b.dataset.ht]()));
  });
}

// Los pasos para revisar y cambiar. Si no tiene, Aria los propone (A.partir).
function hojaPasos(t) {
  if (!t) return;
  const fila = (p = {}) => `<div class="fila-paso" data-id="${esc(p.id || '')}" data-ok="${p.ok ? 1 : ''}"><input class="fp-t" maxlength="70" placeholder="¿Qué hay que hacer?" value="${esc(p.t || '')}" aria-label="Paso"><input class="fp-h" type="number" step="0.5" min="0.5" max="12" inputmode="decimal" value="${esc(p.h || 1)}" aria-label="Horas"><span>h</span><button type="button" class="icono" data-quitar aria-label="Quitar">${ic('cerrar')}</button></div>`;
  abrirHoja(`${cabHoja('Pasos')}<p class="chico"><b>${esc(t.titulo)}</b>, para ${fechaRelativa(t.entrega).replace(/^en /, 'dentro de ')}</p><p class="muted chico" id="fp-estado"></p>
    <div id="fp-lista"></div><div class="fila"><button type="button" class="btn chico" id="fp-mas">${ic('mas')} Agregar paso</button><span class="muted chico" id="fp-total"></span></div>
    <div class="acciones"><button type="button" class="btn" id="fp-otros">${ic('chispa')} Proponer otros</button><button type="button" class="btn primario" id="fp-guardar">Así está bien</button></div>`, (h) => {
    const q = (s) => h.querySelector(s), lista = q('#fp-lista'), est = q('#fp-estado');
    const filas = () => $$('.fila-paso', h).map((f) => ({ id: f.dataset.id || uid(), t: f.querySelector('.fp-t').value.replace(/\s+/g, ' ').trim(), h: Math.max(0.5, Math.min(12, Number(f.querySelector('.fp-h').value) || 1)), ok: !!f.dataset.ok })).filter((x) => x.t);
    const total = () => { const n = Ps.suma(filas()); q('#fp-total').textContent = n ? `${T.duracion(n * 60)} en total` : ''; };
    const poner = (ps) => { lista.innerHTML = ps.map(fila).join(''); total(); };
    const proponer = async () => {
      est.textContent = 'Aria está pensando los pasos…'; q('#fp-otros').disabled = q('#fp-guardar').disabled = true;
      const r = await A.partir(t);
      if (!h.isConnected) return;
      poner(r.pasos); q('#fp-otros').disabled = q('#fp-guardar').disabled = false;
      est.textContent = r.ia ? 'Esto te propongo. Cambia lo que quieras.' : 'Estos son los pasos de siempre (ahora no pude pensarlos para este trabajo). Cambia lo que quieras.';
    };
    lista.addEventListener('input', total);
    lista.addEventListener('click', (e) => { if (e.target.closest('[data-quitar]')) { e.target.closest('.fila-paso').remove(); total(); } });
    q('[data-cerrar]').onclick = cerrarHoja;
    q('#fp-mas').onclick = () => { lista.insertAdjacentHTML('beforeend', fila()); lista.lastElementChild.querySelector('.fp-t').focus(); total(); };
    q('#fp-otros').onclick = proponer;
    q('#fp-guardar').onclick = () => {
      const pasos = filas(), y = S.get().tareas.find((x) => x.id === t.id);
      if (!y) return cerrarHoja();
      if (pasos.length === 1) return toast('Deja al menos 2 pasos, o quítalos todos');
      S.guardarTarea({ ...y, pasos, horas: pasos.length ? Ps.suma(pasos) : y.horas });
      cerrarHoja();
      const c = cuandoSigue(t.id);
      toast(c ? `Listo. Empiezas ${c}` : 'Listo', null, 5000);
    };
    if (Ps.tiene(t)) { poner(t.pasos); est.textContent = 'Cambia los nombres o las horas.'; } else proponer();
  });
}

function formTarea(t = null) {
  formulario({
    titulo: t ? 'Tarea' : 'Tarea nueva',
    campos: [
      { k: 'titulo', label: '¿Qué es?', ph: 'Informe de actuadores, estudiar cálculo…' },
      { k: 'entrega', label: 'Fecha de entrega', tipo: 'fecha' },
      { k: 'desde', label: 'No empezar antes de', tipo: 'fecha', ayuda: 'Por si depende de algo que todavía no sale.' },
      { k: 'dificultad', label: 'Dificultad', tipo: 'select', opciones: [[1, 'Fácil (≈ 2 h)'], [2, 'Media (≈ 5 h)'], [3, 'Difícil (≈ 10 h)']], def: 2 },
      { k: 'horas', label: 'Horas que crees que toma', tipo: 'numero', step: 0.5, min: 0, ayuda: 'Si lo dejas vacío, uso las de la dificultad.' },
      { k: 'nota', label: 'Nota', ph: 'Opcional' },
      ...(t ? [{ k: 'hecha', label: 'Ya la entregué', tipo: 'check' }] : []),
    ],
    valores: t || { entrega: sumarDias(hoy(), 7), dificultad: 2 },
    borrar: t ? () => S.borrarTarea(t.id) : null,
    guardar: (v) => {
      if (!v.titulo) return 'Ponle un nombre';
      const cambio = Ps.tiene(t) && v.horas && v.horas !== t.horas; // más o menos horas: se reparten entre los mismos pasos
      const g = S.guardarTarea({ ...v, dificultad: Number(v.dificultad) || 2, horas: v.horas || null, ...(cambio ? { pasos: Ps.limpiar(t.pasos, { horas: v.horas, antes: t.pasos }) } : {}) });
      toast(t ? 'Tarea guardada' : 'Tarea anotada');
      if (!t) setTimeout(() => hojaPasos(g), 260);
    },
  });
}

function formEvento(e = null) {
  formulario({
    titulo: e ? 'Cita o clase' : 'Cita o clase nueva',
    campos: [
      { k: 'titulo', label: '¿Qué es?', ph: 'Clase de cálculo, médico, partido…' },
      { k: 'fecha', label: 'Día', tipo: 'fecha' },
      { k: 'ini', label: 'Desde', tipo: 'hora' },
      { k: 'fin', label: 'Hasta', tipo: 'hora' },
      { k: 'nota', label: 'Nota', ph: 'Opcional' },
      { k: 'semanal', label: 'Se repite cada semana ese día', tipo: 'check' },
      { k: 'clase', label: 'Es una clase de la universidad', tipo: 'check', ayuda: 'Cuenta el viaje y no sale en los festivos.' },
      { k: 'lleva', label: 'Qué tienes que llevar', ph: 'bata, calculadora…', ayuda: 'Te lo recuerdo la noche antes y al salir.' },
      { k: 'hasta', label: 'Último día (si se repite)', tipo: 'fecha', vacia: true, ayuda: 'Por ejemplo, cuando acaba el semestre.' },
    ],
    valores: e || { fecha: diaVista || hoy(), ini: '14:00', fin: '16:00' },
    borrar: e ? () => S.borrarEvento(e.id) : null,
    guardar: (v) => {
      if (!v.titulo) return 'Ponle un nombre';
      if (T.hm(v.ini) == null || T.hm(v.fin) == null) return 'Pon la hora';
      S.guardarEvento(v);
      toast('Guardado');
    },
  });
}

function formAjustesSemana() {
  const A = T.ajustesTiempo(S.get());
  formulario({
    titulo: 'Metas y horas de la semana',
    campos: [
      { k: 'modo', label: 'Ahora estás en', tipo: 'select', opciones: [['vacaciones', 'Vacaciones'], ['universidad', 'Universidad']], ayuda: 'Al cambiarlo te propongo metas para ese modo. Cuando empiezan o se acaban tus clases, Aria lo cambia sola.' },
      { html: '<h4 class="sep">Metas por semana</h4>' },
      { k: 'picap', label: 'Picap (horas)', tipo: 'numero', step: 0.5, min: 0 },
      { k: 'picapVentana', label: 'Horas buenas para Picap', ph: '06:00-10:00', ayuda: 'Puedes poner varias: 06:00-10:00, 17:00-19:00' },
      { k: 'ejercicio', label: 'Ejercicio (veces)', tipo: 'numero', step: 1, min: 0 },
      { k: 'ejercicioMin', label: 'Minutos por sesión', tipo: 'numero', step: 5, min: 15 },
      { k: 'ejercicioHora', label: 'Ejercicio mejor en la', tipo: 'select', opciones: [['manana', 'Mañana (después de Picap)'], ['tarde', 'Tarde (antes del turno)']] },
      { k: 'estudio', label: 'Estudio (horas)', tipo: 'numero', step: 0.5, min: 0, ayuda: 'Para el próximo semestre o lo que quieras aprender. Las tareas con fecha van aparte.' },
      { k: 'proyecto', label: 'Proyecto (horas)', tipo: 'numero', step: 0.5, min: 0 },
      { k: 'juego', label: 'Juegos y series (horas)', tipo: 'numero', step: 0.5, min: 0 },
      { html: '<h4 class="sep">Sueño y traslados</h4>' },
      { k: 'sueno', label: 'Horas de sueño', tipo: 'numero', step: 0.5, min: 4, max: 10 },
      { k: 'dormir', label: 'Hora de dormir los días sin turno', tipo: 'hora', ayuda: 'La medianoche son las 12:00 a. m.' },
      { k: 'traslado', label: 'Minutos para ir o volver del trabajo', tipo: 'numero', step: 5, min: 0 },
      { k: 'trasladoU', label: 'Minutos para ir o volver de la universidad', tipo: 'numero', step: 5, min: 0 },
      { k: 'relajar', label: 'Minutos entre llegar y dormir', tipo: 'numero', step: 5, min: 0 },
      { k: 'preparar', label: 'Minutos para levantarte y arrancar', tipo: 'numero', step: 5, min: 0 },
    ],
    valores: { ...A, ...A.metas },
    guardar: (v) => {
      const metas = { picap: v.picap ?? 0, ejercicio: v.ejercicio ?? 0, estudio: v.estudio ?? 0, proyecto: v.proyecto ?? 0, juego: v.juego ?? 0 };
      const { picap, ejercicio, estudio, proyecto, juego, ...resto } = v;
      for (const k of ['sueno', 'traslado', 'trasladoU', 'relajar', 'preparar', 'ejercicioMin']) if (resto[k] == null) delete resto[k];
      if (resto.dormir) { const m = T.horaDormir(resto.dormir) % 1440; resto.dormir = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; } // 12 del día → medianoche
      S.guardarAjustes({ tiempo: { ...(S.get().ajustes.tiempo || {}), ...resto, metas } });
      toast('Semana reacomodada');
    },
  });
  const sel = $('.hoja [name=modo]');
  if (sel) sel.onchange = () => { for (const [k, n] of Object.entries(metasDe(S.get(), sel.value))) { const i = $(`.hoja [name=${k}]`); if (i) i.value = n; } };
}

// El color de la app: los de la lista o cualquiera con el selector
function vColores() {
  const t = S.get().ajustes.tema || '';
  const propio = esColor(t) && !TEMAS.some(([v]) => v === t);
  return `<section class="card" id="colores"><h3>${ic('color')} Color de Aria</h3>
    <div class="temas">${TEMAS.map(([v, n, c]) => `<button type="button" class="tema${v === t ? ' on' : ''}" data-tema="${v}" aria-pressed="${v === t}" style="--c:${c}"><i></i><span>${n}</span></button>`).join('')}
      <label class="tema${propio ? ' on' : ''}" style="--c:${propio ? t : 'conic-gradient(#ff7a7a,#ffd166,#7ae582,#5aa9ff,#b98cff,#ff7a7a)'}"><i></i><span>Otro</span><input type="color" id="tema-otro" value="${esColor(t) ? t : '#ffb547'}"></label></div>
    <p class="muted chico">Cambia en todos tus dispositivos. El rojo de vencido y el amarillo de ojo se quedan igual para que no se confundan.</p></section>`;
}
function montarColores() {
  const poner = (t) => { S.guardarAjustes({ tema: t }); ponerTema(t); };
  $$('[data-tema]').forEach((b) => { b.onclick = () => { poner(b.dataset.tema); vibrar(); render(); }; });
  const o = $('#tema-otro');
  if (o) { o.oninput = () => ponerTema(o.value); o.onchange = () => { poner(o.value); render(); }; }
}

function vAjustes() {
  const D = S.get();
  const n = D.movimientos.length;
  return `
  <a class="volver" href="#plan">${ic('atras')} Plan</a>
  <h2 class="titulo">Ajustes</h2>
  <form class="card form" id="aj-form">
    <div class="campo"><label>¿Cómo te llamo?</label><input name="nombre" value="${esc(D.ajustes.nombre || '')}" placeholder="Tu nombre"></div>
    <div class="campo"><label>Avisarme cuando una categoría llegue al</label><select name="alertaPct">${[60, 70, 75, 80, 85, 90].map((p) => `<option value="${p}" ${Number(D.ajustes.alertaPct || 80) === p ? 'selected' : ''}>${p} %</option>`).join('')}</select></div>
    <button class="btn primario">Guardar</button>
  </form>
  ${vColores()}
  ${vNube()}
  ${vAriaAjustes()}
  ${vAvisos()}
  ${vRelojAria()}
  ${vUbicacion()}
  <a class="card enlace fila" href="#reportes"><span>${ic('alerta')} <b>Reportes a Claude</b></span><span class="chico muted">${Rp.pendientes().length ? `${Rp.pendientes().length} en cola` : 'ver'} ›</span></a>
  <a class="card enlace fila" href="#correo"><span>${ic('enviar')} <b>Correo (Gmail)</b></span><span class="chico muted">${S.get().ajustes.correo ? 'encendido' : 'configurar'} ›</span></a>
  <section class="card"><h3>Respaldo</h3>
    <p class="muted chico">Tu PC guarda solo una copia cada día en D:\\Copias de Aria (las últimas 30). Si algo se daña, cárgala aquí.</p>
    <p class="muted chico">En este dispositivo: ${n} movimientos, ${D.tarjetas.length} tarjetas. Los PDF y fotos de nómina se quedan en el dispositivo donde los subiste (los valores sí viajan).</p>
    <div class="botones"><button class="btn" id="exp">${ic('descargar')} Descargar respaldo</button><label class="btn">${ic('subir')} Cargar respaldo<input type="file" id="imp" accept="application/json,.json" hidden></label></div>
    <label class="btn ancho">${ic('subir')} Cargar mis datos (se suman, no borra nada)<input type="file" accept=".json,application/json" data-cargar-datos hidden></label>
  </section>
  <section class="card"><h3>Atajo para anotar</h3><p class="muted chico">Abre <code>${esc(location.origin + location.pathname)}#nuevo?t=25k almuerzo</code> y queda listo para guardar. Sirve para atajos del celular y, más adelante, para el reloj.</p></section>
  <button class="btn peligro ancho" id="borrar-todo">${ic('basura')} Borrar todos los datos</button>
  <p class="muted chico centro">Aria · versión ${Rp.VERSION_APP}</p>`;
}

// Lo que Aria propone para la agenda: una cosa a la vez, y no cambia nada hasta que Juan diga que sí
function cardSugerencia() {
  const s = A.sugerencia();
  if (!s) return '';
  return `<section class="card sugerencia" data-clave="${esc(s.clave)}"><h3><i class="orbe-mini"></i> Aria te propone</h3><p>${esc(s.texto)}</p>
    <div class="botones">${s.si ? `<button class="btn primario" data-sug="si">${esc(s.si)}</button>` : '<a class="btn" href="#semana">Ver semana</a>'}<button class="btn" data-sug="no">${s.si ? 'No' : 'Entendido'}</button></div></section>`;
}
view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sug]');
  if (!b) return;
  const s = A.sugerencia();
  if (!s || s.clave !== b.closest('.sugerencia').dataset.clave) { render(); return; } // cambió mientras la leías
  if (b.dataset.sug === 'si') { const acc = A.aceptarSugerencia(s); render(); toast(s.hecho, () => { A.deshacer(acc); render(); }); }
  else { A.noSugerir(s.clave); render(); }
});

// Aria en el reloj (app de Wear OS en /reloj): el reloj muestra un código de 6 números y aquí se escribe
let relojesVinculados = null;
function vRelojAria() {
  if (!Nube.configurada() || !Nube.estado.usuario) return '';
  const rs = relojesVinculados;
  const cuando = (f) => (f ? new Date(f).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'nunca');
  return `<section class="card" id="reloj-aria"><h3>${ic('reloj')} Aria en el reloj, el widget y Telegram</h3>
    <p class="muted chico">Con la app de Aria en tu Galaxy Watch le hablas desde la muñeca, y con el widget ves tu plata y tu turno en la pantalla de inicio del celular. Por Telegram le escribes o le mandas notas de voz. Para vincular uno, ábrelo y escribe aquí el código de 6 números que te muestra.</p>
    <form class="form fila" id="reloj-form"><input name="codigo" inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" placeholder="000000" autocomplete="one-time-code" required style="flex:1;letter-spacing:.2em;text-align:center"><button class="btn primario">Vincular</button></form>
    ${rs === null ? '<p class="muted chico">Buscando relojes…</p>' : rs.length ? `<div class="lista">${rs.map((r) => `<div class="item"><span class="txt"><b>${esc(r.nombre)}</b><small>Vinculado ${cuando(r.vinculado)} · último uso ${cuando(r.ultimo)}</small></span><button class="btn chico" data-quitar-reloj="${r.id}">Quitar</button></div>`).join('')}</div>` : '<p class="muted chico">Nada vinculado todavía.</p>'}
  </section>`;
}
function montarRelojAria() {
  const f = $('#reloj-form');
  if (!f) return;
  const repintar = () => { if (ruta().r === 'ajustes' && !document.activeElement?.matches('input, textarea')) render(); };
  if (relojesVinculados === null) Nube.relojes().then((rs) => { relojesVinculados = rs; repintar(); }).catch(() => { relojesVinculados = []; repintar(); });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    try { const nombre = await Nube.vincularReloj(f.codigo.value); toast(`Listo: ${nombre} quedó vinculado`); vibrar(20); relojesVinculados = await Nube.relojes(); render(); }
    catch (er) { toast(er.message || String(er), null, 6000); b.disabled = false; }
  };
  $$('[data-quitar-reloj]').forEach((b) => { b.onclick = async () => {
    if (!confirm('¿Quitar este reloj? Dejará de poder hablar con Aria hasta que lo vincules otra vez.')) return;
    try { await Nube.quitarReloj(Number(b.dataset.quitarReloj)); relojesVinculados = await Nube.relojes(); toast('Reloj quitado'); render(); } catch (er) { toast(er.message || String(er), null, 6000); }
  }; });
}

// Ubicación (GPS): Aria sabe dónde estás, el clima es el de tu sitio y las rutas salen de donde estás
function vUbicacion() {
  if (!U.disponible()) return '';
  const on = !!S.get().ajustes.gps, u = U.ultima();
  return `<section class="card" id="gps"><h3>${ic('moto')} Ubicación (GPS)</h3>
    <p class="muted chico">${on ? 'Encendida' : 'Apagada'}. Con el GPS, Aria sabe dónde estás, el clima es el de tu sitio y las rutas de domicilios salen desde donde estás. Funciona mientras la app está abierta (una app web no puede seguirte con la app cerrada). La posición se queda en tu celular; la dirección aproximada se consulta en OpenStreetMap.</p>
    ${on && u ? `<p class="chico">Última: <b>${esc(U.texto(u))}</b></p>` : ''}
    <div class="botones">${on ? '<button class="btn" data-gps="no">Apagar</button>' : '<button class="btn primario" data-gps="si">Encender GPS</button>'}</div></section>`;
}

function vNube() {
  if (!Nube.configurada()) return '';
  const e = Nube.estado;
  if (e.usuario) {
    const u = Nube.ultimaVez();
    return `<section class="card" id="nube"><h3>Celular y PC</h3>
    <p class="muted chico">Conectado como <b>${esc(e.correo)}</b>. Lo que anotes aquí aparece en tus otros dispositivos.</p>
    <p class="chico ${e.error ? 'rojo' : 'muted'}">${e.ocupado ? 'Sincronizando…' : e.error ? esc(e.error) : u ? 'Al día · ' + new Date(u).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }) : ''}</p>
    <div class="botones"><button class="btn" id="nube-ya">${ic('subir')} Sincronizar ahora</button><button class="btn" id="nube-salir">Cerrar sesión</button></div></section>`;
  }
  return `<section class="card" id="nube"><h3>Celular y PC</h3>
    <p class="muted chico">Entra con tu cuenta de Aria y tus datos quedan iguales en todos tus dispositivos.</p>
    <form class="form" id="nube-form">
      <div class="campo"><label>Correo</label><input name="correo" type="email" autocomplete="username" required></div>
      <div class="campo"><label>Contraseña</label><input name="clave" type="password" autocomplete="current-password" required></div>
      ${e.error ? `<p class="chico rojo">${esc(e.error)}</p>` : ''}
      <button class="btn primario">Entrar</button>
    </form></section>`;
}
function vAvisos() {
  if (!Nube.configurada() || !Nube.estado.usuario) return '';
  const prox = T.avisosTodos(S.get()).slice(0, 6);
  const dia = (f) => fechaBonita(f, { dia: true });
  return `<section class="card" id="avisos"><h3>Avisos al celular</h3>
    <p class="muted chico">Te aviso 3 días antes y el día de pagar cada tarjeta, la noche antes y el día de cada gasto fijo, en la quincena (cuánto guardar y a quién cobrarle) y a las 8 p. m. si no anotaste nada ese día.</p>
    <p class="chico" id="av-estado">Revisando…</p>
    <div class="botones"><button class="btn primario" id="av-on" hidden>Activar en este dispositivo</button><button class="btn" id="av-probar" hidden>Enviar uno de prueba</button><button class="btn" id="av-off" hidden>Apagar aquí</button></div>
    ${prox.length ? `<p class="muted chico">Próximos:</p><div class="lista">${prox.map((a) => `<div class="item"><span class="txt"><b>${esc(a.titulo)}</b><small>${dia(a.fecha)} · ${a.turno === 'hora' ? T.hora12(T.hm(a.hora)) : a.turno === 'noche' ? '8 p. m.' : '7 a. m.'} · ${esc(a.texto)}</small></span></div>`).join('')}</div>` : ''}
  </section>`;
}
// al entrar o salir de la cuenta se vuelve a pintar lo que depende de ella (Ajustes y el reloj automático de Salud)
let conCuenta = !!Nube.estado.usuario;
Nube.alEstado(() => {
  const r = ruta().r, ahora = !!Nube.estado.usuario;
  if (r === 'ajustes' && !document.querySelector('#nube-form input:focus')) render();
  else if (r === 'salud' && ahora !== conCuenta) render();
  else if (r === 'reportes' && ahora !== conCuenta) render();
  conCuenta = ahora;
});

const FRASE_PRUEBA = 'Buenas noches. Mañana trabajas de siete a diez de la noche, y se ve lluvia desde las tres de la tarde. Yo que tú, llevaría el impermeable.';
montar.ajustes = () => {
  montarColores();
  montarRelojAria();
  const ap = $('#aria-pers');
  if (ap) ap.onsubmit = (e) => { e.preventDefault(); S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), personalidad: new FormData(ap).get('personalidad').trim() } }); toast('Listo: Aria lo tendrá en cuenta desde la próxima conversación'); };
  const vs = $('#aria-voz-sel');
  if (vs) {
    const llenar = () => { const g = A.vozGuardada(); vs.innerHTML = '<option value="">Automática (la más natural)</option>' + A.voces().map((v) => `<option value="${esc(v.name)}" ${v.name === g ? 'selected' : ''}>${esc(v.name)} · ${esc(v.lang)}</option>`).join(''); };
    llenar();
    if (window.speechSynthesis && !A.voces().length) speechSynthesis.addEventListener('voiceschanged', llenar, { once: true });
    vs.onchange = () => { A.elegirVozNombre(vs.value); A.hablar('Hola. Así sonaré de ahora en adelante.', { soloCelular: true }); };
    $('#aria-voz-probar').onclick = () => A.hablar(FRASE_PRUEBA, { soloCelular: true });
  }
  // saldo de Gemini, Claude y ElevenLabs
  const sc = $('#saldo-ia-cuerpo');
  if (sc) {
    const cargar = (f) => Nube.saldo(f).then((r) => { sc.innerHTML = vSaldo(r); }).catch((e) => { sc.innerHTML = vSaldo({ error: e.message }); });
    cargar(false);
    $('#recarga-claude').onsubmit = (e) => { e.preventDefault(); const v = Number($('#recarga-usd').value); if (!(v > 0)) return; S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), recarga: v } }); toast('Guardado'); cargar(false); };
    $('#saldo-ia-act').onclick = () => { sc.innerHTML = vSaldo(null); cargar(true); };
  }
  // voces de ElevenLabs (las de tu cuenta)
  const es = $('#aria-eleven-sel'), nota = $('#aria-eleven-nota');
  if (es) {
    const avisar = (t) => { nota.textContent = t; nota.hidden = !t; };
    A.vocesEleven().then(({ voces, porDefecto }) => {
      const g = S.get().ajustes.aria?.vozEleven || porDefecto;
      const desc = (v) => [v.rasgos?.gender === 'female' ? 'mujer' : v.rasgos?.gender === 'male' ? 'hombre' : '', v.rasgos?.accent || '', ['cloned', 'generated', 'professional'].includes(v.tipo) ? 'tuya' : ''].filter(Boolean).join(', ');
      es.innerHTML = voces.map((v) => `<option value="${esc(v.id)}" ${v.id === g ? 'selected' : ''}>${esc(v.nombre)}${desc(v) ? ` · ${esc(desc(v))}` : ''}</option>`).join('') || '<option value="">Tu cuenta no tiene voces</option>';
      avisar('');
    }).catch((e) => { es.innerHTML = '<option value="">Sin voces</option>'; avisar(e.message); });
    const probar = () => A.hablar(FRASE_PRUEBA, { vozEleven: es.value || undefined, alFallar: (e) => toast('ElevenLabs: ' + e.message) });
    es.onchange = () => { S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), vozEleven: es.value } }); probar(); };
    $('#aria-eleven-probar').onclick = probar;
  }
  $('#aria-aj')?.addEventListener('click', (e) => {
    const cb = e.target.closest('[data-cerebro]');
    if (cb) { S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), cerebro: cb.dataset.cerebro } }); render(); return; }
    const mb = e.target.closest('[data-motor]');
    if (mb) { S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), motorVoz: mb.dataset.motor } }); render(); return; }
    const db = e.target.closest('[data-dictado]');
    if (db) { S.guardarAjustes({ aria: { ...(S.get().ajustes.aria || {}), dictado: db.dataset.dictado } }); render(); return; }
    const o = e.target.closest('[data-olvidar]'), q = e.target.closest('[data-quitar-rec]');
    if (o) { const m = A.olvidar(o.dataset.olvidar); if (m) toast('Aria lo olvidó', () => A.desolvidar(m)); }
    if (q) { const r = S.get().recordatorios.find((x) => x.id === q.dataset.quitarRec); S.borrarRecordatorio(r.id); toast('Recordatorio quitado', () => S.guardarRecordatorio(r)); }
  });
  const nf = $('#nube-form');
  if (nf) nf.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(nf);
    const b = nf.querySelector('button');
    b.disabled = true; b.textContent = 'Entrando…';
    try { await Nube.entrar(fd.get('correo'), fd.get('clave')); toast('Listo: tus datos ya están en la nube'); }
    catch (err) { Nube.estado.error = err.message || 'No se pudo entrar'; render(); }
  };
  if ($('#nube-ya')) $('#nube-ya').onclick = () => Nube.sincronizar();
  if ($('#avisos')) {
    const est = $('#av-estado'), on = $('#av-on'), pr = $('#av-probar'), off = $('#av-off');
    // el último error se queda escrito debajo del estado (no solo un mensaje que se va)
    let falla = '';
    const pintar = async () => {
      if (!Nube.avisosSoportados()) { est.textContent = 'Este navegador no permite avisos. Abre Aria instalada desde Chrome.'; return; }
      let activos = false;
      try { activos = await Nube.avisosActivos(); } catch (e) { falla = e.message || String(e); }
      const base = activos ? 'Activos en este dispositivo.' : Notification.permission === 'denied' ? 'Bloqueados: actívalos en los ajustes del navegador para Aria.' : 'Apagados en este dispositivo.';
      est.innerHTML = esc(base) + (falla ? `<br><span class="rojo">Falló: ${esc(falla)}</span>` : '');
      on.hidden = activos; pr.hidden = !activos; off.hidden = !activos;
    };
    pintar();
    on.onclick = async () => { on.disabled = true; on.textContent = 'Activando…'; falla = ''; try { await Nube.activarAvisos(); toast('Avisos activados'); } catch (e) { falla = e.message || String(e) || 'No se pudo activar'; } on.disabled = false; on.textContent = 'Activar en este dispositivo'; pintar(); };
    pr.onclick = async () => { pr.disabled = true; falla = ''; try { await Nube.probarAviso(); toast('Enviado: debe llegarte en unos segundos'); } catch (e) { falla = 'No se pudo enviar: ' + (e.message || e); } pr.disabled = false; pintar(); };
    off.onclick = async () => { falla = ''; await Nube.desactivarAvisos(); toast('Avisos apagados aquí'); pintar(); };
  }
  if ($('#nube-salir')) $('#nube-salir').onclick = () => { if (confirm('¿Cerrar sesión? Tus datos se quedan en este dispositivo, pero ya no se sincronizan.')) Nube.salir(); };
  $('#aj-form').onsubmit = (e) => { e.preventDefault(); const fd = new FormData(e.target); S.guardarAjustes({ nombre: fd.get('nombre').trim(), alertaPct: Number(fd.get('alertaPct')) }); toast('Guardado'); };
  $('#exp').onclick = () => {
    const blob = new Blob([S.exportar()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexo-respaldo-${hoy()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#imp').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    const texto = await file.text();
    let j = null;
    try { j = JSON.parse(texto); } catch { toast('Ese archivo no es de Aria'); return; }
    if (j?.app === 'nexo' && ['datos', 'nomina'].includes(j.tipo)) { cargarDatos(texto); return; }
    if (!confirm('Esto reemplaza todos los datos de este dispositivo por los del respaldo. ¿Seguir?')) return;
    try { S.importar(texto); toast('Respaldo cargado'); } catch (err) { toast(err.message || 'No se pudo leer el archivo'); }
  };
  $('#borrar-todo').onclick = () => {
    if (confirm('¿Borrar TODO (tarjetas, movimientos, deudas)? No se puede deshacer si no tienes respaldo.') && confirm('¿Seguro seguro?')) { S.borrarTodo(); borrarArchivos(); toast('Datos borrados'); location.hash = '#inicio'; }
  };
};

montar.deuda = (id) => {
  const fm = $('#abono-form');
  if (!fm) return;
  const inp = $('#abono-monto');
  inp.addEventListener('blur', () => { const n = leerPlata(inp.value); inp.value = n ? plata(n) : ''; });
  $$('[data-todo]').forEach((b) => (b.onclick = () => { inp.value = plata(Number(b.dataset.todo)); }));
  let bol = null;
  $$('[data-abono-bol]').forEach((b) => (b.onclick = () => { bol = b.dataset.abonoBol; $$('[data-abono-bol]').forEach((x) => x.classList.toggle('on', x === b)); }));
  fm.onsubmit = (e) => {
    e.preventDefault();
    const n = leerPlata(inp.value);
    if (!n) { toast('Falta el valor'); return; }
    if (!bol) { toast('Elige el bolsillo: Efectivo, Nequi o Cuenta BBVA'); return; }
    const a = S.abonar(id, n, hoy(), '', bol);
    toast(`Abono de ${plata(n)} anotado`, () => S.quitarAbono(id, a.id));
  };
};

montar.plan = () => {
  const D = S.get();
  const meta = (id) => (D.metas || []).find((m) => m.id === id);
  $$('[data-nueva-meta]').forEach((b) => (b.onclick = () => formMeta()));
  $$('[data-editar-meta]').forEach((b) => (b.onclick = () => formMeta(meta(b.dataset.editarMeta))));
  $$('[data-aportar]').forEach((b) => (b.onclick = () => formAporte(meta(b.dataset.aportar), 1)));
  $$('[data-sacar]').forEach((b) => (b.onclick = () => formAporte(meta(b.dataset.sacar), -1)));
  $$('[data-quitar-aporte]').forEach((b) => (b.onclick = () => {
    const [mid, aid] = b.dataset.quitarAporte.split('|');
    const a = meta(mid)?.aportes.find((x) => x.id === aid);
    if (a && confirm(`¿Quitar ${plata(a.monto)} del ${fechaBonita(a.fecha)}?`)) S.quitarAporte(mid, aid);
  }));
  $$('[data-presu]').forEach((i) => i.addEventListener('change', () => { const n = leerPlata(i.value); S.guardarPresupuesto(i.dataset.presu, n); }));
  const deseo = (id) => (D.deseos || []).find((x) => x.id === id);
  $$('[data-nuevo-deseo]').forEach((b) => (b.onclick = () => formDeseo()));
  $$('[data-editar-deseo]').forEach((b) => (b.onclick = () => formDeseo(deseo(b.dataset.editarDeseo))));
  $$('[data-comprado-deseo]').forEach((b) => (b.onclick = () => {
    const d = deseo(b.dataset.compradoDeseo);
    if (!d) return;
    S.guardarDeseo({ ...d, comprado: hoy() });
    // de una vez queda listo el gasto para anotarlo (se puede cancelar)
    hojaMovimiento({ linea: `${d.precio ? Math.round(d.precio) + ' ' : ''}${d.nombre}` });
    toast(`${d.nombre}: comprado`, () => S.guardarDeseo({ ...d, comprado: null }));
  }));
};

// ---------- clics globales ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mes],[data-filtro],[data-nuevo],[data-mov],[data-nueva-tarjeta],[data-editar-tc],[data-pagar-tc],[data-previa],[data-cuadrar-tc],[data-borrar-tc],[data-quitar-pago],[data-nueva-deuda],[data-pest],[data-editar-deuda],[data-quitar-abono],[data-nuevo-fijo],[data-editar-fijo],[data-hecho],[data-pagar-fijo],[data-mis-tarjetas],[data-aplicar-plan],[data-mover-plata],[data-cuadrar-plata],[data-traslado],[data-cerrar]');
  if (!b) return;
  const D = S.get();
  const d = b.dataset;
  if (d.cerrar !== undefined) return cerrarHoja();
  if (d.mes) { mesVista = moverPeriodo(mesVista, Number(d.mes)); render(); }
  else if (d.filtro) { filtroMov = d.filtro; render(); }
  else if (d.nuevo !== undefined) hojaMovimiento();
  else if (d.mov) { const m = D.movimientos.find((x) => x.id === d.mov); if (m) hojaMovimiento({ mov: m }); }
  else if (d.moverPlata !== undefined) formTraslado();
  else if (d.traslado) { const t = (D.traslados || []).find((x) => x.id === d.traslado); if (t && confirm(`¿Quitar el movimiento de ${plata(t.monto)} de ${S.bolsillo(t.desde)?.corto} a ${S.bolsillo(t.hacia)?.corto}?`)) { S.borrarTraslado(t.id); toast('Quitado', () => S.guardarTraslado(t)); } }
  else if (d.cuadrarPlata !== undefined) formCuadrarPlata();
  else if (d.misTarjetas !== undefined) { S.cargarMisTarjetas(); toast('Listo: ahora completa los datos de cada una'); }
  else if (d.aplicarPlan !== undefined) { const p = F.planUso(D); if (p) { F.aplicarPlanUso(D, p); S.guardar(); toast('Plan aplicado: al anotar se elige la tarjeta sola'); } }
  else if (d.nuevaTarjeta !== undefined) formTarjeta();
  else if (d.editarTc) formTarjeta(D.tarjetas.find((t) => t.id === d.editarTc));
  else if (d.pagarTc) formPagoTarjeta(D.tarjetas.find((t) => t.id === d.pagarTc));
  else if (d.previa) formPrevia(D.tarjetas.find((t) => t.id === d.previa));
  else if (d.cuadrarTc) formCuadrar(D.tarjetas.find((t) => t.id === d.cuadrarTc));
  else if (d.borrarTc) { const t = D.tarjetas.find((x) => x.id === d.borrarTc); if (confirm(`¿Borrar ${t.nombre}? Las compras quedan como pagadas desde la cuenta.`)) { S.borrarTarjeta(t.id); location.hash = '#tarjetas'; } }
  else if (d.quitarPago) { const p = D.pagosTarjeta.find((x) => x.id === d.quitarPago); S.borrarPagoTarjeta(d.quitarPago); toast('Pago quitado', () => S.pagarTarjeta(p)); }
  else if (d.nuevaDeuda !== undefined) formDeuda();
  else if (d.pest) { pestañaDeuda = d.pest; render(); }
  else if (d.editarDeuda) formDeuda(D.deudas.find((x) => x.id === d.editarDeuda));
  else if (d.quitarAbono) { const { id } = ruta(); const dd = D.deudas.find((x) => x.id === id); const a = dd?.abonos.find((x) => x.id === d.quitarAbono); S.quitarAbono(id, d.quitarAbono); toast('Abono quitado', () => { dd.abonos.push(a); S.guardar(); }); }
  else if (d.nuevoFijo) formFijo(null, d.nuevoFijo);
  else if (d.editarFijo) formFijo(D.fijos.find((x) => x.id === d.editarFijo));
  else if (d.hecho) { const per = hoy().slice(0, 7); const on = (D.fijosHechos[per] || []).includes(d.hecho); S.marcarFijo(d.hecho, per, !on); }
  else if (d.pagarFijo) { const per = hoy().slice(0, 7); const f = D.fijos.find((x) => x.id === d.pagarFijo); S.marcarFijo(d.pagarFijo, per, true); toast(`${f.nombre} marcado como pagado`, () => S.marcarFijo(d.pagarFijo, per, false)); }
});

$('#fab').onclick = () => hojaMovimiento();


// ---------- Aria ----------
// El orbe vive siempre en el centro de la galaxia (#nucleo). En #aria crece y sube al centro de la
// pantalla (modo voz, con subtítulos); en #chat se queda abajo y la conversación va en burbujas.
let ariaEstado = 'reposo', ariaOcupada = false, ariaPulso = 0, ariaOrbe = null;
const ARIA_ESTADOS = { reposo: 'En línea', escuchando: 'Te escucho', pensando: 'Procesando', haciendo: 'Ejecutando', hablando: 'Hablando' };
let ariaReloj = null;
const ARIA_SUG = ['¿Qué tenemos para hoy?', '¿Cómo voy de plata?', '¿Llevo impermeable?', 'Recuérdame '];

// Dictado con IA: pasa el audio a texto sabiendo las palabras de Juan (así no escribe "nú" o "pica")
const modoDictado = () => S.get().ajustes.aria?.dictado || (Nube.estado.usuario ? 'ia' : 'celular');
ponerModo(() => (Nube.estado.usuario && navigator.onLine !== false ? modoDictado() : 'celular'));
ponerTranscriptor(async (wav) => {
  const D = S.get();
  const palabras = new Set(['Aria', 'Daviplata', 'Nequi', 'Nu', 'Picap', "Domino's", 'Rappi', 'DiDi', 'Mercado Libre', 'Kennedy', 'Bogotá', 'univex', 'Gmail', 'mil', 'lucas', 'palos']);
  for (const t of D.tarjetas || []) [t.nombre, t.banco, ...String(t.alias || '').split(',')].forEach((x) => x && x.trim() && palabras.add(x.trim()));
  for (const d of D.deudas || []) if (d.persona) palabras.add(d.persona);
  // primero ElevenLabs, que contesta en medio segundo; Gemini queda de respaldo
  try { return await Nube.oir(wav, [...palabras].filter((p) => !/^(mil|lucas|palos)$/.test(p)).concat('Discord', 'YouTube', 'WhatsApp', 'Spotify', 'PhoneBox')); }
  catch (e) { console.warn('oír', e?.message || e); }
  const system = `Transcribes notas de voz de Juan, un joven de Bogotá (Colombia), para su asistente Aria. Escribe exactamente lo que dice, en español de Colombia, con puntuación normal.
${reglasDictado([...palabras])}`;
  const r = await Nube.aria({ proveedor: 'gemini', system, tools: [], messages: [{ role: 'user', content: [{ type: 'audio', source: { type: 'base64', media_type: 'audio/wav', data: wav } }, { type: 'text', text: 'Transcribe esta nota de voz.' }] }] }, { tiempo: 30000 });
  const t = r.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').replace(/^["“]|["”]$/g, '').trim();
  if (/^\[?nada\]?\.?$/i.test(t)) return '';
  // si escribió más de lo que se alcanza a decir en ese tiempo, se lo inventó: mejor que Juan repita
  const b = Uint8Array.from(atob(wav), (x) => x.charCodeAt(0));
  if (t && dudoso(t, msDeVoz(new Int16Array(b.buffer, 44, (b.length - 44) >> 1), 16000))) { console.warn('dictado dudoso', t.length); return ''; }
  return t;
});

function burbujaAria(it, k) {
  const desde = it.ap && it.ap !== A.APARATO ? `<small class="msg-por">Desde ${esc(APARATOS[it.ap] || 'otro aparato')}</small>` : '';
  if (it.de === 'yo') return `<div class="msg yo">${esc(it.texto)}${desde}</div>`;
  if (it.de === 'aria') return `<div class="msg ella">${esc(it.texto).replace(/\n/g, '<br>')}${it.por ? `<small class="msg-por">${esc(A.NOMBRE_IA[it.por] || it.por)}</small>` : ''}</div>`;
  if (it.de === 'error') return `<div class="msg error">${ic('alerta')} ${esc(it.texto)}${it.reintentar ? ` <button class="btn chico" data-aria-reintentar="${esc(it.reintentar)}">Reintentar</button>` : ''}</div>`;
  const a = it.accion;
  if (!a) { const [t, ...d] = String(it.texto || '').split(': '); return `<div class="msg accion"><span class="acc-ic">${ic('check')}</span><span class="txt"><b>${esc(t)}</b><small>${esc(d.join(': '))}</small></span></div>`; } // lo hizo desde otro aparato
  const icono = { movimiento: 'rayo', recordatorio: 'reloj', tarea: 'reloj', evento: 'reloj', agenda: 'reloj', whatsapp: 'whatsapp', memoria: 'check', deseo: 'bolsa', mapa: 'moto', moto: 'moto', abono: 'check', pagoTarjeta: 'tarjeta', deuda: 'personas', traslado: 'billetera', ajustes: 'billetera' }[a.tipo] || 'check';
  const botones = a.tipo === 'abrir' ? (/^https:/.test(a.url) ? `<a class="btn chico primario" href="${esc(a.url)}" target="_blank" rel="noopener">Ver página</a>` : `<a class="btn chico primario" href="${esc(a.url)}">Revisar</a>`) : a.tipo === 'mapa' ? `<a class="btn chico primario" href="${esc(a.url)}" target="_blank" rel="noopener">Abrir Maps</a>` : a.tipo === 'whatsapp'
    ? `<a class="btn chico primario" href="${esc(a.url)}" target="_blank" rel="noopener">Abrir WhatsApp</a>`
    : a.deshecho ? '<span class="chico muted">Deshecho</span>'
    : ['movimiento', 'recordatorio', 'tarea', 'evento', 'abono', 'pagoTarjeta', 'deuda', 'traslado', 'ajustes', 'agenda', 'moto'].includes(a.tipo) || (a.tipo === 'deseo' && a.id) ? `<button class="btn chico" data-aria-deshacer="${it.id || k}">Deshacer</button>` : a.tipo === 'deseo' ? '<a class="btn chico" href="#plan">Ver lista</a>' : '';
  return `<div class="msg accion ${a.deshecho ? 'off' : ''}"><span class="acc-ic">${ic(icono)}</span><span class="txt"><b>${esc(a.titulo)}</b><small>${esc(a.detalle || '')}</small></span>${botones}</div>`;
}

const hudLinea = () => `<div class="hud-linea"><b>ARIA</b><i></i><span id="aria-estado">${ARIA_ESTADOS[ariaEstado]}</span><i></i><span>${A.CEREBROS[A.cerebro()]}</span></div>`;

// La pantalla del orbe: el orbe grande (es el mismo del centro, que sube), datos alrededor y subtítulos
function vAria() {
  const items = A.vista();
  const D = S.get();
  const caja = F.cajaHoy(D);
  let sigue = '—';
  try {
    if ((D.turnos || []).length || (D.tareas || []).length) {
      const a = T.ahora(D), x = a.actual || a.siguientes[0];
      if (x) sigue = `${(['tarea', 'evento', 'turno'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo)} · ${T.hora12(x.ia)}`;
    }
  } catch {}
  const hora = T.hora12(new Date().getHours() * 60 + new Date().getMinutes());
  // solo lo último que hablaron: desde tu último mensaje
  let desde = -1;
  items.forEach((it, k) => { if (it.de === 'yo') desde = k; });
  const ultimos = desde >= 0 ? items.slice(desde).map((it, j) => burbujaAria(it, desde + j)).join('') : `<div class="msg ella">${esc(A.saludo())}</div>`;
  return `<section class="aria-vista">
    <div class="hud">
      <i class="esq a"></i><i class="esq b"></i><i class="esq c"></i><i class="esq d"></i>
      <div class="hud-dato i1"><small>Hora</small><b id="hud-hora">${hora}</b></div>
      <div class="hud-dato d1"><small id="hud-lugar">${esc(U.lugarActual().nombre)}</small><b id="hud-clima">…</b></div>
      <div class="hud-dato i2"><small>Disponible</small><b>${caja !== null ? plata(caja) : '—'}</b></div>
      <div class="hud-dato d2"><small>Sigue</small><b>${esc(sigue)}</b></div>
    </div>
    ${hudLinea()}
    <div class="subtitulos" id="aria-sub" aria-live="polite">${ultimos}</div>
    <div class="aria-sug" id="aria-sug" ${desde >= 0 ? 'hidden' : ''}>${ARIA_SUG.map((t) => `<button class="chip" data-aria-sug="${esc(t)}">${esc(t.trim())}${t.endsWith(' ') ? '…' : ''}</button>`).join('')}</div>
    <div class="aria-botones">
      <button class="btn chico" id="aria-voz" aria-label="Voz de Aria">${ic(A.vozActiva() ? 'volumen' : 'silencio')} ${A.vozActiva() ? 'Con voz' : 'Sin voz'}</button>
      <a class="btn chico" href="#chat">${ic('lista')} Ver el chat</a>
    </div>
  </section>`;
}

// La pestaña del chat: toda la conversación del día en burbujas
function vChat() {
  const items = A.vista();
  const vacio = !items.length;
  return `<section class="chat-vista">
    <div class="chat-cab">
      <button class="icono" id="aria-voz" aria-label="Voz de Aria" title="Que Aria hable">${ic(A.vozActiva() ? 'volumen' : 'silencio')}</button>
      ${hudLinea()}
      <button class="icono" id="aria-nueva" aria-label="Nueva conversación" title="Nueva conversación">${ic('nuevo')}</button>
    </div>
    <div class="aria-chat" id="aria-chat">
      <div class="msg ella">${esc(A.saludo())}</div>
      ${items.map(burbujaAria).join('')}
    </div>
    <div class="aria-sug" id="aria-sug" ${vacio ? '' : 'hidden'}>${ARIA_SUG.map((t) => `<button class="chip" data-aria-sug="${esc(t)}">${esc(t.trim())}${t.endsWith(' ') ? '…' : ''}</button>`).join('')}</div>
  </section>
  <form class="aria-barra" id="aria-form" autocomplete="off">
    ${vozDisponible ? `<button type="button" class="mic" id="aria-mic" aria-label="Hablarle a Aria">${ic('mic')}</button>` : ''}
    <input id="aria-txt" placeholder="Escríbele a Aria…" enterkeyhint="send">
    <button class="enviar" aria-label="Enviar">${ic('enviar')}</button>
  </form>`;
}

function ariaPoner(estado) {
  ariaEstado = estado;
  const el = $('#aria-estado');
  if (el) el.textContent = ARIA_ESTADOS[estado] || '';
  document.body.dataset.aria = estado;
  avisarPanel();
}
const ariaZona = () => $('#aria-chat') || $('#aria-sub');
function ariaAbajo() {
  const z = ariaZona();
  if (z?.id === 'aria-sub') { z.scrollTop = z.scrollHeight; return; }
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: sinMovimiento ? 'auto' : 'smooth' }));
}
function ariaAgregar(html) {
  const c = ariaZona();
  if (!c) return;
  c.insertAdjacentHTML('beforeend', html);
  c.lastElementChild.classList.add('nuevo');
  $('#aria-sug')?.setAttribute('hidden', '');
  ariaAbajo();
}

async function ariaEnviar(texto, { porVoz = false } = {}) {
  texto = String(texto || '').trim();
  if (!texto || ariaOcupada) return;
  ariaOcupada = true;
  A.callar();
  const r = ruta().r;
  if (!CON_CHARLA.includes(r)) { location.hash = '#aria'; await new Promise((ok) => setTimeout(ok, 450)); }
  const sub = $('#aria-sub');
  if (sub) sub.innerHTML = ''; // en la pantalla del orbe solo se ve lo último
  ariaAgregar(burbujaAria({ de: 'yo', texto }));
  const ESC = '<div class="msg ella escribiendo" id="aria-esc"><i></i><i></i><i></i></div>';
  ariaAgregar(ESC);
  const dichos = []; let privado = false;
  await A.enviar(texto, {
    alEstado: (e) => ariaPoner(e),
    alPaso: (it) => {
      $('#aria-esc')?.remove();
      const k = A.vista().indexOf(it);
      ariaAgregar(burbujaAria(it, k));
      if (it.de === 'aria') escribirAria(ariaZona()?.lastElementChild, it.texto);
      if (it.de === 'aria') { dichos.push(it.texto); privado ||= !!it.privado; }
      if (it.de === 'accion' || it.de === 'error') vibrar(20);
      ariaAgregar(ESC);
    },
  });
  $('#aria-esc')?.remove();
  ariaOcupada = false;
  refrescarUso(12000, 5000); // ya con lo que gastó esta respuesta y su audio
  if (dichos.length && (porVoz || A.vozActiva())) {
    A.hablar(dichos.join(' '), { soloCelular: privado, alEmpezar: () => ariaPoner('hablando'), alTerminar: () => ariaPoner('reposo') });
  } else ariaPoner('reposo');
}

// Saliste de Aria y del chat: se calla y deja de escuchar (el orbe sigue vivo en el centro)
function ariaSalir() { clearInterval(ariaReloj); A.callar(); cancelar(); if (ariaEstado !== 'reposo' && !ariaOcupada) ariaPoner('reposo'); }
function ariaMicApagar() { $('#dock-mic')?.classList.remove('on'); }

// Escuchar con el micrófono; lo que vas diciendo se ve mientras hablas
function ariaEscuchar({ alParcial, alAviso, alFin, alTerminar, boton, mic }) {
  if (ariaEstado === 'escuchando') { detener(); return; }
  A.callar();
  boton?.classList.add('on'); ariaPoner('escuchando');
  escuchar({
    mic,
    alParcial: (t) => { alParcial?.(t); ariaPulso = Math.min(0.6, ariaPulso + 0.15); },
    alAviso: (t) => { alAviso?.(t); ariaPulso = Math.min(0.6, ariaPulso + 0.15); },
    alFinal: (t) => alFin(t),
    alError: (c) => {
      if (c === 'no-speech' || c === 'aborted') return;
      toast(mensajeError(c));
      if (c === 'no-entendi' && enWidgetPC) A.hablar(mensajeError(c), { alEmpezar: () => ariaPoner('hablando'), alTerminar: () => ariaPoner('reposo') }); // ahí no se ve la pantalla
    },
    alTerminar: () => { boton?.classList.remove('on'); if (ariaEstado === 'escuchando') ariaPoner('reposo'); alTerminar?.(); },
  });
}
function ariaEscucharOrbe(mic) {
  if (!vozDisponible) { location.hash = '#chat'; toast('Este navegador no deja usar el micrófono: escríbele'); return; }
  const sub = $('#aria-sub');
  if (ruta().r === 'inicio') scrollTo({ top: 0, behavior: sinMovimiento ? 'auto' : 'smooth' }); // para que veas lo que te contesta
  ariaEscuchar({
    mic,
    boton: $('#dock-mic'),
    alParcial: (t) => { if (sub) { sub.innerHTML = `<div class="msg yo">${esc(t)}</div>`; $('#aria-sug')?.setAttribute('hidden', ''); } },
    alAviso: (t) => { if (sub) { sub.innerHTML = `<div class="msg aviso-voz">${esc(t)}</div>`; $('#aria-sug')?.setAttribute('hidden', ''); } },
    alFin: (t) => ariaEnviar(t, { porVoz: true }),
    alTerminar: () => $('#aria-sub .aviso-voz')?.remove(),
  });
}

// El texto de Aria aparece letra por letra, como en una consola
function escribirAria(el, texto) {
  if (!el || sinMovimiento) return;
  const lleno = el.innerHTML; // la burbuja ya armada (con la etiqueta de quién contestó)
  el.textContent = ''; el.classList.add('tecleando');
  let k = 0; const paso = Math.max(1, Math.round(texto.length / 90));
  const t = setInterval(() => {
    k += paso;
    if (k >= texto.length || !el.isConnected) { clearInterval(t); el.innerHTML = lleno; el.classList.remove('tecleando'); ariaAbajo(); return; }
    el.textContent = texto.slice(0, k);
  }, 16);
}
// Datos del panel: hora, clima de donde estás (o Kennedy; se guarda 20 min), plata y lo que sigue
async function hudClima() {
  const el = $('#hud-clima');
  if (!el) return;
  try {
    // el clima de donde está (GPS de las últimas 3 h) o de Kennedy; se guarda 20 min por sitio
    const L = U.lugarActual(), sitio = `${L.lat.toFixed(2)},${L.lon.toFixed(2)}`;
    const lugarEl = $('#hud-lugar');
    if (lugarEl) lugarEl.textContent = L.nombre;
    let c = JSON.parse(sessionStorage.getItem('aria.clima') || 'null');
    if (!c || c.sitio !== sitio || Date.now() - c.t > 20 * 60000) {
      const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${L.lat}&longitude=${L.lon}&current=temperature_2m,precipitation_probability&hourly=precipitation_probability&timezone=America%2FBogota&forecast_days=1`).then((r) => r.json());
      const h = new Date().getHours();
      const lluvia = Math.max(...(w.hourly?.precipitation_probability || []).slice(h, h + 6));
      c = { t: Date.now(), sitio, temp: Math.round(w.current.temperature_2m), lluvia };
      sessionStorage.setItem('aria.clima', JSON.stringify(c));
    }
    el.textContent = `${c.temp}° · lluvia ${c.lluvia} %`;
  } catch { el.textContent = 'sin señal'; }
}
function hudHora() { const el = $('#hud-hora'); if (el) el.textContent = T.hora12(new Date().getHours() * 60 + new Date().getMinutes()); }

// El orbe: una esfera de partículas doradas con filamentos que giran alrededor (como chispas), que
// respira, gira y se deforma según lo que Aria esté haciendo.
// Pequeño (en el centro del dial) se dibuja sencillo; grande (en #aria) trae el panel con marcas y radar.
function orbeAria(canvas) {
  const ctx = canvas.getContext('2d');
  const N = 220, pts = [];
  for (let i = 0; i < N; i++) { // esfera de Fibonacci
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  let rot = 0, energia = 0, ultimo = performance.now();
  const VEL = { reposo: 0.25, escuchando: 0.6, pensando: 1.8, haciendo: 2.2, hablando: 0.7 };
  const ENE = { reposo: 0.05, escuchando: 0.22, pensando: 0.12, haciendo: 0.16, hablando: 0.2 };
  // dos colores por estado: de arriba a abajo de la esfera
  const COL0 = {
    reposo: [[255, 200, 90], [255, 110, 20]],
    escuchando: [[255, 240, 180], [255, 170, 40]],
    pensando: [[255, 140, 0], [255, 60, 0]],
    haciendo: [[255, 210, 120], [255, 90, 30]],
    hablando: [[255, 230, 160], [255, 140, 40]],
  };
  let COL = COL0, chispa = [255, 240, 205];
  alCambiarTema(() => { COL = Object.fromEntries(Object.entries(COL0).map(([k, v]) => [k, v.map(tono)])); chispa = tono([255, 240, 205]); });
  const c1 = [...COL.reposo[0]], c2 = [...COL.reposo[1]];
  // filamentos: arcos de elipse inclinados que dan vueltas, con una chispa en la punta
  const FIL = Array.from({ length: 10 }, (_, k) => ({
    inc: (k / 10) * Math.PI + Math.random() * 0.3, rx: 1.0 + Math.random() * 0.55, ry: 0.22 + Math.random() * 0.5,
    vel: (0.35 + Math.random() * 0.9) * (k % 2 ? 1 : -1), fase: Math.random() * 6.3, largo: 1.1 + Math.random() * 2.0, claro: k % 3 === 0,
  }));
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    if (document.hidden) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const chico = w < 150;
    if (chico && ahora - ultimo < 30) return; // pequeño: ~33 fps basta
    const dt = Math.min(0.05, (ahora - ultimo) / 1000); ultimo = ahora;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const st = ariaEstado;
    const [o1, o2] = COL[st] || COL.reposo;
    for (let k = 0; k < 3; k++) { c1[k] += (o1[k] - c1[k]) * Math.min(1, dt * 4); c2[k] += (o2[k] - c2[k]) * Math.min(1, dt * 4); }
    const habla = st === 'hablando' ? 0.5 + 0.5 * Math.sin(ahora / 90) * Math.sin(ahora / 230) : 0;
    energia += ((ENE[st] || 0.05) + ariaPulso + habla * 0.15 - energia) * Math.min(1, dt * 5);
    ariaPulso *= 0.92;
    rot += (VEL[st] || 0.3) * dt;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * (chico ? 0.27 : 0.22) * (1 + 0.04 * Math.sin(ahora / 900) + energia * 0.25);
    // halo de colores
    const g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.9);
    g.addColorStop(0, rgba(c1, 0.22 + energia * 0.4));
    g.addColorStop(0.5, rgba(c2, 0.10 + energia * 0.15));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.9, 0, 7); ctx.fill();
    if (!chico) {
      // panel: marcas como de reloj, arcos segmentados y radar
      const Rh = Math.min(w, h) * 0.46;
      ctx.save(); ctx.translate(cx, cy);
      ctx.rotate(-rot * 0.15);
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2, largo = k % 6 === 0 ? 8 : 3;
        ctx.strokeStyle = rgba(k % 12 < 6 ? c1 : c2, (k % 6 === 0 ? 0.45 : 0.18) + energia * 0.3);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * Rh, Math.sin(a) * Rh); ctx.lineTo(Math.cos(a) * (Rh - largo), Math.sin(a) * (Rh - largo)); ctx.stroke();
      }
      ctx.rotate(rot * 0.15 + rot * 0.5);
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = rgba(k === 1 ? c2 : c1, 0.3 + energia * 0.5);
        ctx.beginPath(); ctx.arc(0, 0, Rh * 0.88, k * 2.094, k * 2.094 + 1.2 + energia * 0.8); ctx.stroke();
      }
      ctx.rotate(-rot * 1.2);
      ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
      ctx.strokeStyle = rgba(c2, 0.25 + energia * 0.3);
      ctx.beginPath(); ctx.arc(0, 0, Rh * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      if (st === 'pensando' || st === 'haciendo' || st === 'escuchando') { // barrido de radar
        const ang = ahora / (st === 'escuchando' ? 600 : 300);
        const gr = ctx.createConicGradient ? ctx.createConicGradient(ang - 0.9, 0, 0) : null;
        if (gr) { gr.addColorStop(0, rgba(c1, 0)); gr.addColorStop(0.14, rgba(c1, 0.22)); gr.addColorStop(0.15, rgba(c1, 0)); ctx.rotate(rot * 0.65); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, Rh * 0.86, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
    }
    // filamentos (con brillo sumado, como luz)
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(cx, cy);
    const tf = ahora / 1000, crece = 1 + energia * 0.35;
    for (let k = 0; k < (chico ? 6 : FIL.length); k++) {
      const f = FIL[k], a0 = f.fase + tf * f.vel * (1 + energia * 2.5), ex = R * f.rx * crece, ey = R * f.ry * crece;
      ctx.save(); ctx.rotate(f.inc + tf * 0.07 * f.vel);
      ctx.lineWidth = chico ? 0.9 : 1.2;
      for (let q = 0; q < 4; q++) { // la cola se desvanece
        ctx.strokeStyle = rgba(f.claro ? c1 : c2, (0.05 + 0.07 * q) * (1 + energia * 3));
        ctx.beginPath(); ctx.ellipse(0, 0, ex, ey, 0, a0 + (f.largo * q) / 4, a0 + (f.largo * (q + 1)) / 4); ctx.stroke();
      }
      const fin = a0 + f.largo;
      ctx.fillStyle = rgba(chispa, 0.55 + energia * 0.45);
      ctx.beginPath(); ctx.arc(Math.cos(fin) * ex, Math.sin(fin) * ey, chico ? 1 : 1.7, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // anillos
    ctx.lineWidth = chico ? 1.2 : 1;
    for (let k = 0; k < 2; k++) {
      ctx.strokeStyle = rgba(k ? c2 : c1, 0.22 + energia * 0.4 - k * 0.04);
      ctx.beginPath();
      const a0 = rot * (k ? -1.3 : 1.7) + k * 2;
      ctx.arc(cx, cy, R * (1.32 + k * 0.16), a0, a0 + (st === 'pensando' || st === 'haciendo' ? 4.2 : 1.6 + energia * 3));
      ctx.stroke();
    }
    // puntos: el color va de c1 (arriba) a c2 (abajo)
    const cr = Math.cos(rot), sr = Math.sin(rot), inc = 0.35, ci = Math.cos(inc), si = Math.sin(inc);
    const t = ahora / 1000;
    const tam = chico ? 0.55 : 1;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x0, y0, z0] of pts) {
      const x1 = x0 * cr + z0 * sr, z1 = -x0 * sr + z0 * cr;
      const y2 = y0 * ci - z1 * si, z2 = y0 * si + z1 * ci;
      const onda = 1 + energia * 0.55 * Math.sin(4 * y0 + 3 * x0 + t * (st === 'hablando' ? 9 : 3));
      const p = 1.9 / (2.6 - z2);
      const sx = cx + x1 * R * onda * p, sy = cy + y2 * R * onda * p;
      const a = 0.25 + 0.75 * ((z2 + 1) / 2);
      const m = (y2 + 1) / 2;
      ctx.fillStyle = `rgba(${(c1[0] + (c2[0] - c1[0]) * m) | 0},${(c1[1] + (c2[1] - c1[1]) * m) | 0},${(c1[2] + (c2[2] - c1[2]) * m) | 0},${a})`;
      ctx.beginPath(); ctx.arc(sx, sy, (0.7 + (z2 + 1) * 0.9) * (1 + energia) * tam, 0, 7); ctx.fill();
    }
    ctx.restore();
    // núcleo
    const n = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.5);
    n.addColorStop(0, `rgba(255,255,255,${0.55 + energia})`); n.addColorStop(0.4, rgba(c1, 0.35 + energia * 0.4)); n.addColorStop(1, rgba(c2, 0));
    ctx.fillStyle = n; ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, 7); ctx.fill();
  }
  requestAnimationFrame(cuadro);
}

// El orbe arranca una sola vez y no se apaga nunca
ariaOrbe = orbeAria($('#orbe'));
$('#nucleo').addEventListener('click', (e) => {
  ariaPulso = 0.5;
  if (!['aria', 'inicio', 'tablero'].includes(ruta().r)) return; // te lleva a Aria
  e.preventDefault();
  if (ariaEstado === 'hablando') { A.callar(); ariaPoner('reposo'); return; }
  ariaEscucharOrbe(); // en la pantalla de Aria: tocar el orbe es hablarle
});
$('#dock-mic').addEventListener('click', () => {
  if (ariaEstado === 'hablando') { A.callar(); ariaPoner('reposo'); }
  ariaEscucharOrbe();
});

// lo que comparten la pantalla del orbe y el chat
function montarAriaComun() {
  ariaPoner(ariaEstado);
  const voz = $('#aria-voz');
  if (voz) voz.onclick = () => {
    const on = !A.vozActiva(); A.ponerVoz(on); if (!on) A.callar();
    voz.innerHTML = voz.classList.contains('icono') ? ic(on ? 'volumen' : 'silencio') : `${ic(on ? 'volumen' : 'silencio')} ${on ? 'Con voz' : 'Sin voz'}`;
    toast(on ? 'Aria te contesta en voz alta' : 'Aria solo escribe (si le hablas con el micrófono, igual te contesta en voz)');
  };
  const zona = ariaZona();
  if (zona) zona.onclick = (e) => {
    const re = e.target.closest('[data-aria-reintentar]');
    if (re) { re.remove(); ariaEnviar(re.dataset.ariaReintentar); return; }
    const b = e.target.closest('[data-aria-deshacer]');
    if (!b) return;
    const it = A.vista().find((x) => x.id === b.dataset.ariaDeshacer);
    if (!it?.accion || it.accion.deshecho) return;
    A.deshacer(it.accion);
    b.closest('.msg').outerHTML = burbujaAria(it);
    toast('Deshecho');
  };
  const sug = $('#aria-sug');
  if (sug) sug.onclick = (e) => {
    const b = e.target.closest('[data-aria-sug]');
    if (!b) return;
    const t = b.dataset.ariaSug;
    if (t.endsWith(' ')) { if (ruta().r !== 'chat') location.hash = '#chat'; setTimeout(() => { const i = $('#aria-txt'); if (i) { i.value = t; i.focus(); } }, 500); }
    else ariaEnviar(t);
  };
}

montar.aria = () => {
  montarAriaComun();
  clearInterval(ariaReloj); ariaReloj = setInterval(hudHora, 15000); hudClima();
  ariaAbajo();
  // el acceso directo "Hablar con Aria" (mantener presionado el ícono): abre escuchando
  if (ruta().q.get('hablar')) { history.replaceState(null, '', '#aria'); setTimeout(() => { if (ariaEstado === 'reposo') ariaEscucharOrbe(); }, 350); }
};

montar.chat = () => {
  montarAriaComun();
  ariaAbajo();
  const txt = $('#aria-txt');
  $('#aria-form').onsubmit = (e) => { e.preventDefault(); const t = txt.value; txt.value = ''; ariaEnviar(t); };
  $('#aria-nueva').onclick = () => { if (ariaOcupada) return; A.reiniciar(); A.callar(); render(); toast('Conversación nueva'); };
  const mic = $('#aria-mic');
  if (mic) mic.onclick = () => ariaEscuchar({
    boton: mic,
    alParcial: (t) => { txt.value = t; },
    alAviso: (t) => { txt.value = ''; txt.placeholder = t; },
    alFin: (t) => { txt.value = ''; ariaEnviar(t, { porVoz: true }); },
    alTerminar: () => { txt.placeholder = 'Escríbele a Aria…'; },
  });
};

// ---------- el widget del PC (#tablero): una ventana aparte con todo a la vista ----------
function vTablero() {
  const items = A.vista();
  let desde = -1;
  items.forEach((it, k) => { if (it.de === 'yo') desde = k; });
  return `<section class="tablero">
    <div class="tab-cab">
      <div class="tab-hora"><b id="hud-hora">${T.hora12(new Date().getHours() * 60 + new Date().getMinutes())}</b><small><span id="tab-fecha"></span> · <span id="hud-lugar">${esc(U.lugarActual().nombre)}</span> · <span id="hud-clima">…</span></small></div>
      <button class="icono" id="aria-voz" aria-label="Voz de Aria" title="Que Aria hable">${ic(A.vozActiva() ? 'volumen' : 'silencio')}</button>
      <a class="btn chico" href="#inicio">Abrir Aria</a>
    </div>
    <div class="tab-aria">
      <small id="aria-estado">${ARIA_ESTADOS[ariaEstado]}</small>
      <div class="subtitulos" id="aria-sub" aria-live="polite">${desde >= 0 ? items.slice(desde).map((it, j) => burbujaAria(it, desde + j)).join('') : `<div class="msg ella">${esc(A.saludo())}</div>`}</div>
      <form class="tab-form" id="aria-form" autocomplete="off"><input id="aria-txt" placeholder="Toca el orbe y háblale, o escríbele" enterkeyhint="send"><button class="btn primario" aria-label="Enviar">${ic('enviar')}</button></form>
    </div>
    <div class="tab-datos" id="tab-datos"></div>
  </section>`;
}
// El widget del PC le pasa lo que se ve a su programa, y este al panel de PhoneBox
let panelT = 0;
// La dirección de red de este PC, para que Aria lo pueda prender desde el celular (una vez, ya con todo sincronizado)
async function guardarRedPC() {
  if (!enWidgetPC || !Nube.estado.usuario) return;
  const r = await pedirPC('red');
  if (!r.mac || r.mac === S.get().ajustes.pc?.mac) return;
  await Nube.sincronizar();
  if (r.mac !== S.get().ajustes.pc?.mac) S.guardarAjustes({ pc: { mac: r.mac } });
}
function avisarPanel() {
  if (!enWidgetPC || ruta().r !== 'tablero') return;
  clearTimeout(panelT);
  panelT = setTimeout(() => {
    const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(n).trim();
    const v = A.vista(), yo = v.map((x) => x.de).lastIndexOf('yo');
    const resp = v.slice(yo + 1).filter((x) => x.de === 'aria').map((x) => x.texto).join(' ');
    try { window.chrome.webview.postMessage({ ...Tab.datosPanel(S.get()), uso: Uso.partesUso(usoAhora()), entro: !!Nube.estado.usuario, estado: ariaEstado, dijo: yo >= 0 ? v[yo].texto.slice(0, 200) : '', resp: resp.slice(0, 500), p1: c('--p1'), p2: c('--p2') }); } catch (e) { console.error('panel', e); }
  }, 120);
}
// El botón del panel (o el de la bandeja de Windows): escuchar, o callarse si está hablando
if (enWidgetPC) {
  Nube.alEstado(() => Nube.atenderOrdenes('pc', atenderPC)); // lo que Juan le pide al PC desde el reloj o el celular
  // la IA del PC (Ollama): en su propia fila, para que "abre YouTube" no espere a los correos
  Nube.alEstado(() => Nube.atenderOrdenes('ia', ({ sistema = '', texto = '', formato = null }) => pedirPC('ia', { sistema, texto, formato }, 110000)));
  document.documentElement.classList.add('widget-pc');
  let aquiT = 0;
  const aqui = () => { if (Nube.estado.usuario && Date.now() - aquiT > 50000) { aquiT = Date.now(); Nube.aquiEstoy('pc').catch(() => {}); } }; // el PC está prendido
  Nube.alEstado(aqui); setInterval(aqui, 60000);
  // Control.cs lo llama justo antes de apagar. Si medio minuto después el PC sigue vivo, algo no lo dejó cerrar: vuelve a dar señales
  window.ariaAdios = () => { aquiT = Date.now(); setTimeout(() => { aquiT = 0; aqui(); }, 30000); Nube.meApago().catch(() => {}); };
  window.ariaHablar = (mic) => { // mic: parte del nombre del micrófono (el del celular del PhoneBox)
    if (ruta().r !== 'tablero') return;
    if (ariaEstado === 'hablando') { A.callar(); ariaPoner('reposo'); return; }
    if (ariaOcupada) return;
    if (mic !== '@celular') { ariaEscucharOrbe(mic); return; }
    // el PhoneBox está sin cable: su micrófono no llega al PC, así que escucha y contesta él mismo
    Nube.mandarOrden('casa', { tipo: 'escuchar' }).then((r) => { if (r.nadie || r.error) ariaEscucharOrbe(); }).catch(() => ariaEscucharOrbe());
  };
  // El programa del PC avisa cuando Juan llega por la mañana (Presencia.cs): Aria lo saluda sin que le hable, una vez al día
  window.ariaSaludar = async () => {
    const libre = () => Nube.estado.usuario && ruta().r === 'tablero' && ariaEstado === 'reposo' && !ariaOcupada && esManana();
    if (!libre() || localStorage.getItem('nexo.saludo') === hoy()) return;
    localStorage.setItem('nexo.saludo', hoy());
    const max = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => setTimeout(ok, ms))]);
    await max(Nube.sincronizar(), 10000); // lo de anoche y lo que ya habló con el reloj
    const [clima] = await Promise.all([pedirClima(U.lugarActual()).catch(() => null), max(A.juntarCharla(), 4000), max(traerDelReloj(true, true), 6000)]);
    if (!libre() || A.yaSaludo()) return;
    const it = A.decirSola(saludoManana(S.get(), { clima })), sub = $('#aria-sub');
    if (sub) sub.innerHTML = '';
    ariaAgregar(burbujaAria(it, A.vista().indexOf(it)));
    if (A.vozActiva()) A.hablar(it.texto, { alEmpezar: () => ariaPoner('hablando'), alTerminar: () => ariaPoner('reposo') });
  };
  // para entrar a la cuenta el widget deja abrir Ajustes; al entrar vuelve solo
  let entro = null;
  Nube.alEstado(() => { const u = Nube.estado.usuario; if (u && entro === null && ruta().r === 'ajustes') location.hash = '#tablero'; if (u) entro = u; if (ruta().r === 'tablero') pintarTablero(); });
}
const cardEntrar = () => (enWidgetPC && !Nube.estado.usuario ? `<section class="card"><h3>Entra a tu cuenta</h3><p class="muted chico">Este widget es aparte de Chrome: entra una sola vez para ver tus datos y hablarle.</p><a class="btn primario" href="#ajustes">Entrar</a></section>` : '');
function pintarTablero() {
  const el = $('#tab-datos');
  if (!el) return;
  avisarPanel();
  ponerTema(S.get().ajustes.tema);
  el.innerHTML = cardEntrar() + Tab.htmlDatos(S.get(), cardSugerencia() + Bv.cardInicio(porAnotar()) + ExV.cardInicio(S.get(), extractos.filas) + Co.cardInicio(cobrosRaros()) + vCorreoInicio() + vReportesInicio());
  $('#tab-fecha').textContent = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}
montar.tablero = () => {
  montarAriaComun(); pintarTablero(); ariaAbajo(); hudClima();
  const txt = $('#aria-txt');
  $('#aria-form').onsubmit = (e) => { e.preventDefault(); const t = txt.value; txt.value = ''; ariaEnviar(t); };
  clearInterval(ariaReloj);
  let n = 0;
  ariaReloj = setInterval(() => { // siempre está abierto: se pone al día solo
    hudHora();
    if (++n % 4 === 0) pintarTablero();                                  // cada minuto: lo que sigue
    if (n % 8 === 0) { Nube.sincronizar(); traerCorreo(); traerReportes(); } // cada 2 minutos: lo del celular
    if (n % 80 === 0) hudClima();
    if (n === 2 || n % 240 === 0) guardarRedPC().catch(() => {});
    if (n % 240 === 0) navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); // cada hora: versión nueva
  }, 15000);
};
// Las páginas se abren en otra ventana: el widget no se va de donde está
document.addEventListener('click', (e) => {
  if (ruta().r !== 'tablero') return;
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.id === 'nucleo') return;
  if (enWidgetPC && !Nube.estado.usuario && a.getAttribute('href') === '#ajustes') return; // entrar a la cuenta
  e.preventDefault(); e.stopPropagation();
  window.open('./' + a.getAttribute('href'), 'aria-app');
}, true);
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && ruta().r === 'tablero' && !ariaOcupada && ariaEstado === 'reposo' && !$('#aria-txt')?.value) location.reload(); });
}
// Hablaste con Aria en otro aparato: se repinta solo la charla
A.alCambiarCharla(() => {
  const z = ariaZona();
  if (ariaOcupada || !z) return;
  const items = A.vista(), yo = items.map((x) => x.de).lastIndexOf('yo');
  if (z.id === 'aria-sub') z.innerHTML = yo >= 0 ? items.slice(yo).map((it, j) => burbujaAria(it, yo + j)).join('') : `<div class="msg ella">${esc(A.saludo())}</div>`;
  else {
    const abajo = window.innerHeight + window.scrollY > document.body.scrollHeight - 120;
    z.innerHTML = `<div class="msg ella">${esc(A.saludo())}</div>${items.map(burbujaAria).join('')}`;
    if (!abajo) return;
  }
  ariaAbajo(); avisarPanel();
});
window.addEventListener('storage', (e) => { // hablaste con Aria en la otra ventana
  if (e.key === A.LLAVE_CHARLA && ruta().r === 'tablero' && !ariaOcupada && !$('#aria-txt')?.value) pintar(false);
});

// Saldo de cada servicio. Google y Anthropic no dicen por API cuánto queda: se muestra lo usado hoy;
// ElevenLabs sí dice cuántos caracteres quedan este mes (unos 1.000 caracteres = 1 minuto de voz).
const dolares = (micro) => `US$${((micro || 0) / 1e6).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: (micro || 0) < 1e5 ? 4 : 2 })}`;
function vSaldo(r) {
  const l = Nube.usoLocal();
  const n = (x) => Number(x || 0).toLocaleString('es-CO');
  const fila = (nombre, txt, extra = '') => `<div class="item"><span class="txt"><b>${nombre}</b><small>${txt}</small>${extra}</span></div>`;
  if (r?.error) return `<p class="muted chico">${esc(r.error)}</p>`;
  const ia = r?.ia || {}, vz = r?.voz || {};
  const tope = ia.tope || l.tope || 300, hoyN = ia.hoy ?? l.hoy ?? 0;
  const gem = ia.error ? esc(ia.error) : ia.gemini === false ? 'Sin clave' : `Hoy desde este celular: ${n(l.gemini?.msj)} mensajes, ${n(l.gemini?.tok)} tokens. Es gratis con un límite diario que Google no informa: si se llena, Aria te avisa y se renueva a las 3 a. m.`;
  const cla = ia.error ? '' : ia.claude ? `Quedan <b>${Uso.dolar(Uso.estadoUso(Uso.datosUso(r, S.get().ajustes.aria?.recarga)).claude?.queda)}</b> de ${Uso.dolar(Number(S.get().ajustes.aria?.recarga) || 5)}. Este mes van ${dolares(ia.gasto?.mes)} con todos tus aparatos.${ia.sinSaldo ? ' <b>Claude dice que no hay saldo.</b>' : ''} Hoy desde aquí: ${n(l.claude?.msj)} mensajes. Es la cuenta que lleva la app; la exacta está en platform.claude.com.` : r ? 'Sin clave todavía: cuando la pongas en Supabase, aquí verás lo que gasta.' : '…';
  let voz = '…', barraVoz = '';
  if (vz.error) voz = esc(vz.error);
  else if (vz.limite) {
    const queda = Math.max(0, vz.limite - vz.usados), hv = Uso.estadoUso(Uso.datosUso(r)).hoy;
    const renueva = vz.renueva ? ` Se renueva el ${fechaBonita(new Date(vz.renueva * 1000 - 5 * 3600e3).toISOString().slice(0, 10))}.` : '';
    voz = queda < 200 ? `<b>Se acabó por este mes:</b> quedan ${n(queda)} de ${n(vz.limite)} caracteres y una frase gasta más de 100. Mientras tanto habla la voz del celular.${renueva}`
      : `Quedan ${n(queda)} de ${n(vz.limite)} créditos (unos ${n(Math.round(queda / 20) / 10)} min de voz).${renueva} Hoy van ${n(hv?.va)} de los ${n(hv?.cuota)} que te tocan hoy; lo que no gastes se reparte entre los otros días.`;
    barraVoz = barra(queda / vz.limite, queda / vz.limite < 0.15 ? 'var(--amarillo)' : '');
  }
  return `<div class="lista">
    ${fila('Gemini', r ? gem : '…')}
    ${fila('Claude', cla)}
    ${fila('ElevenLabs (voz)', voz, barraVoz)}
    ${fila('Aria en la nube', `${n(hoyN)} de ${n(tope)} mensajes hoy (tope de la app para que un error no gaste de más)`, barra(hoyN / tope))}
  </div>`;
}

function vAriaAjustes() {
  const D = S.get();
  const mem = D.memoria || [];
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha >= hoy()).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const u = A.uso();
  const cer = A.cerebro();
  const motor = A.motorVoz();
  return `<section class="card" id="aria-aj"><h3>${ic('chispa')} Aria</h3>
    <div class="campo"><label>Cerebro</label><div class="seg">${[['auto', 'Auto'], ['basico', 'Básico'], ['gemini', 'Gemini'], ['claude', 'Claude']].map(([k, l]) => `<button type="button" data-cerebro="${k}" class="${cer === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="muted chico">${({
      auto: 'Usa lo mejor de cada uno para gastar lo menos posible. Lo fácil (gastos, tu día, clima, recordatorios) lo hace el básico, gratis y al instante. Lo demás lo contesta Claude Haiku, que es rápido y barato; si no hay clave o se acaba el saldo, sigue Gemini gratis. Debajo de cada respuesta ves quién contestó.',
      basico: 'Gratis y en el celular: entiende órdenes cortas (gastos, tu día, clima, recordatorios, WhatsApp y plata).',
      gemini: 'Conversa de todo, gratis con un límite diario de Google. Necesita la clave gratis de Gemini en Supabase. Ojo: en el plan gratis Google usa lo que le mandas para mejorar sus productos.',
      claude: 'Conversa de todo y es la más lista. Necesita la clave de la API de Claude en Supabase (se paga aparte, por uso). Tus datos no se usan para entrenar.',
    })[cer]}</p></div>
    <div class="campo"><label>Voz</label><div class="seg">${[['celular', 'Del celular'], ['eleven', 'ElevenLabs']].map(([k, l]) => `<button type="button" data-motor="${k}" class="${motor === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="muted chico">${motor === 'eleven'
      ? `Voz de estudio, mucho más natural. Necesita tu clave de ElevenLabs en Supabase (el plan gratis trae unos 10 minutos de voz al mes). ${A.sinEleven() ? `<b>Hace un rato un audio no cupo:</b> ${esc(A.sinEleven().motivo || '')} Lo que no quepa lo dice la voz del celular; en 20 minutos se intenta otra vez.` : 'Si se acaban los créditos o no hay internet, habla la voz del celular.'}`
      : 'Gratis y sin internet. Las que dicen "Natural", "Online" o "Google" suenan menos robóticas. En el PC, Edge trae las mejores.'}</p>
    ${motor === 'eleven' ? `<div class="fila-voz"><select id="aria-eleven-sel"><option value="">Cargando voces…</option></select><button type="button" class="btn chico" id="aria-eleven-probar">${ic('volumen')} Probar</button></div>
    <p class="muted chico" id="aria-eleven-nota" hidden></p>
    <label class="chico muted">Voz del celular (de respaldo)</label>` : ''}
    <div class="fila-voz"><select id="aria-voz-sel"><option value="">Automática (la más natural)</option></select><button type="button" class="btn chico" id="aria-voz-probar">${ic('volumen')} Probar</button></div></div>
    <div class="campo"><label>Cuando le hablas (dictado)</label><div class="seg">${[['ia', 'Con IA'], ['celular', 'Del celular']].map(([k, l]) => `<button type="button" data-dictado="${k}" class="${modoDictado() === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="muted chico">${modoDictado() === 'ia'
      ? 'Más preciso: graba lo que dices, corta solo cuando te callas y Gemini lo pasa a texto conociendo tus palabras (tus tarjetas, Picap, Domino\'s, los nombres de tu gente). Tarda 1 o 2 segundos más. Si falla, usa el del celular.'
      : 'Al instante y vas viendo lo que dices, pero a veces entiende mal las palabras y corta si haces una pausa.'}</p></div>
    <form class="form" id="aria-pers">
      <div class="campo"><label>Cómo quieres que sea (personalidad)</label><textarea name="personalidad" rows="3" placeholder="Ej.: más seria, que me hable de usted, que me eche más chistes, que me regañe si no duermo…">${esc(D.ajustes.aria?.personalidad || '')}</textarea></div>
      <button class="btn">Guardar personalidad</button>
      <p class="muted chico">Se aplica desde la próxima conversación.</p>
    </form>
    <p class="muted chico">Lo que sabe de ti (${mem.length}):</p>
    ${(() => {
      const item = (m) => `<div class="item"><span class="txt"><small>${esc(m.texto)}</small></span><button class="icono" data-olvidar="${m.id}" aria-label="Olvidar">${ic('basura')}</button></div>`;
      const dichos = mem.filter((m) => m.origen !== 'auto'), aprendidos = mem.filter((m) => m.origen === 'auto').sort((a, b) => (b.creado || 0) - (a.creado || 0));
      if (!mem.length) return '<p class="vacio-mini">Nada todavía. Cuéntale cosas: ella aprende sola de lo que hablan (una vez al día) y tú borras lo que no te guste.</p>';
      return `${dichos.length ? `<p class="chico">Me lo dijiste (${dichos.length})</p><div class="lista">${dichos.map(item).join('')}</div>` : ''}
        ${aprendidos.length ? `<p class="chico">Lo aprendí (${aprendidos.length})</p><div class="lista">${aprendidos.map(item).join('')}</div>` : ''}`;
    })()}
    ${recs.length ? `<p class="muted chico">Recordatorios pendientes:</p><div class="lista">${recs.map((r) => `<div class="item"><span class="txt"><b>${esc(r.texto)}</b><small>${fechaBonita(r.fecha, { dia: true })} · ${T.hora12(T.hm(r.hora))}</small></span><button class="icono" data-quitar-rec="${r.id}" aria-label="Quitar">${ic('basura')}</button></div>`).join('')}</div>` : ''}
    <p class="muted chico">Esta conversación: ${(u.entrada + u.cache).toLocaleString('es-CO')} tokens leídos (${u.cache.toLocaleString('es-CO')} de caché) y ${u.salida.toLocaleString('es-CO')} escritos.</p>
  </section>
  <section class="card" id="saldo-ia"><h3>${ic('chispa')} Saldo de IA y voz</h3><div id="saldo-ia-cuerpo">${vSaldo(null)}</div>
    <form class="form" id="recarga-claude"><div class="campo"><label for="recarga-usd">Cuánto has recargado en Claude, en total (dólares)</label><div class="fila-voz"><input id="recarga-usd" type="number" min="1" step="0.01" inputmode="decimal" value="${Number(D.ajustes.aria?.recarga) || 5}"><button class="btn chico">Guardar</button></div></div></form>
    <div class="botones"><button class="btn chico" id="saldo-ia-act">Actualizar</button></div></section>`;
}

// =====================================================================
// Domicilios (Domino's): foto de la pantalla → pedidos → ruta en Waze
// =====================================================================
const minTxt = (m) => (m == null ? '—' : m < 1 ? 'menos de 1 min' : `${Math.round(m)} min`);
const telBonito = (t) => (t && t.length === 10 ? `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}` : t || '');
let domLeyendo = false;

function vDomicilios() {
  const d = Dm.cargar();
  const s = d.actual;
  const tienda = Dm.ubicar(d.tienda);
  const st7 = Dm.estadisticas(d, sumarDias(hoy(), -6));
  const st30 = Dm.estadisticas(d, sumarDias(hoy(), -29));

  const cardTienda = `<section class="card">
    <h3>${ic('inicio')} Tu tienda</h3>
    <form class="fila-voz" id="dm-tienda"><input name="tienda" placeholder="Ej.: Calle 38 Sur # 78-20" value="${esc(d.tienda)}" autocomplete="off"><button class="btn">Guardar</button></form>
    <p class="muted chico">${d.tienda ? (tienda ? `La ubico en la Calle ${Math.abs(Math.round(tienda.y))}${tienda.y < 0 ? ' Sur' : ''} con Carrera ${Math.round(tienda.x)}. Desde aquí ordeno las rutas.` : '<span class="rojo">No entiendo esa dirección.</span> Escríbela como "Calle 38 Sur # 78-20".') : 'Escribe la dirección de la tienda de donde sales: desde ahí ordeno los pedidos de la más cerca a la más lejos.'}</p>
  </section>`;

  if (s) {
    const sig = s.pedidos.find((p) => !p.entregado);
    let desde = s.desdeGps ? s.origen || null : tienda;
    const filas = s.pedidos.map((p, i) => {
      const dist = p.pos && desde ? Dm.km(Dm.distancia(desde, p.pos)) : null;
      if (p.pos) desde = p.pos;
      const c = Dm.cliente(d, p);
      const tip = Dm.esperaTipica(d, p);
      const es = p === sig;
      const estado = p.entregado ? `entregado${p.llegada ? ` · bajaron en ${minTxt((p.entregado - p.llegada) / 60000)}` : ''}` : p.llegada ? `llegaste ${new Date(p.llegada).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })} · esperando` : dist != null ? `a ${dist.toLocaleString('es-CO', { maximumFractionDigits: 1 })} km${i ? ' del anterior' : s.desdeGps ? ' de donde estabas' : ' de la tienda'}` : 'no la pude ubicar: va al final';
      return `<div class="pedido ${es ? 'sig' : ''} ${p.entregado ? 'listo' : ''}">
        <div class="ped-cab"><span class="ped-n">${i + 1}</span><div class="txt"><b>${esc(p.dir || 'Sin dirección')}</b>
          <small>${p.num ? `Orden ${esc(p.num)} · ` : ''}${p.tel ? telBonito(p.tel) : 'sin celular'}${p.detalle ? ' · ' + esc(p.detalle) : ''}</small>
          <small class="${p.entregado ? 'verde' : ''}">${estado}</small></div></div>
        ${c?.dificil || c?.notas ? `<p class="ped-nota ${c.dificil ? 'rojo' : ''}">${ic('alerta')} ${c.dificil ? 'Cliente difícil. ' : ''}${esc(c.notas || '')}</p>` : ''}
        ${!p.entregado && tip ? `<p class="ped-tip">${ic('reloj')} Suele tardar <b>${minTxt(tip.min)}</b> en bajar (${tip.veces} ${tip.veces === 1 ? 'vez' : 'veces'}): llámalo cuando te falten ${minTxt(tip.min)}.</p>` : ''}
        ${p.entregado ? '' : `<div class="ped-botones">
          ${p.dir ? `<a class="btn ${es ? 'primario' : ''}" href="${Dm.enlaceWaze(p.dir)}" target="_blank" rel="noopener">${ic('moto')} Waze</a>` : ''}
          ${p.tel ? `<a class="btn" href="tel:${esc(p.tel)}">${ic('telefono')} Llamar</a>` : ''}
          ${es && s.inicio ? (p.llegada ? `<button class="btn primario" data-entregado="${p.id}">${ic('check')} Entregado</button>` : `<button class="btn" data-llegue="${p.id}">Llegué</button>`) : ''}
          <button class="icono" data-dm-nota="${p.id}" aria-label="Nota del cliente">${ic('editar')}</button></div>`}
      </div>`;
    }).join('');
    const hechos = s.pedidos.filter((p) => p.entregado).length;
    return `
    <div class="titulo-fila"><h1 class="titulo">Domicilios</h1><span class="tag">${hechos}/${s.pedidos.length}</span></div>
    ${!s.inicio ? `<button class="btn primario ancho grande-b" data-dm-sali>${ic('moto')} Salí de la tienda</button><p class="muted chico centro">Marca cuando salgas: así mido cuánto te demoras por pedido.</p>` : ''}
    ${sig?.tel && s.inicio ? `<a class="btn primario ancho grande-b" href="tel:${esc(sig.tel)}">${ic('telefono')} Llamar al ${s.pedidos.indexOf(sig) + 1} · ${telBonito(sig.tel)}</a>` : ''}
    <section class="card"><h3>${ic('lista')} Ruta: de la más cerca a la más lejos</h3>${filas}
      <div class="botones"><a class="btn" href="${Dm.enlaceMapsRuta(s.desdeGps ? '' : d.tienda, s.pedidos.filter((p) => !p.entregado))}" target="_blank" rel="noopener">Toda la ruta en Google Maps</a><button class="btn" data-dm-editar>${ic('editar')} Cambiar pedidos</button></div>
      <p class="muted chico">Waze solo deja una parada a la vez: toca Waze en cada pedido. Google Maps sí abre toda la ruta.</p>
    </section>
    <button class="btn ancho" data-dm-fin>${hechos === s.pedidos.length ? `${ic('check')} Terminar y volver a la tienda` : 'Terminar salida'}</button>`;
  }

  return `
  <div class="titulo-fila"><h1 class="titulo">Domicilios</h1></div>
  <section class="card dm-nueva">
    <h3>${ic('moto')} Nueva salida</h3>
    <p class="muted chico">Tómale foto a la pantalla con las comandas: saco las direcciones, el número de cada orden y el celular del cliente, y te armo la ruta de la más cerca a la más lejos.</p>
    <div class="botones"><label class="btn primario">${ic('subir')} Tomar foto<input type="file" accept="image/*" capture="environment" data-dm-foto hidden></label><label class="btn">Elegir foto<input type="file" accept="image/*" data-dm-foto hidden></label></div>
    <div class="botones">${vozDisponible ? `<button class="btn" data-dm-voz>${ic('mic')} Dictar direcciones</button>` : ''}<button class="btn" data-dm-mano>${ic('editar')} Escribir a mano</button></div>
    <p class="muted chico">Por voz di, por ejemplo: "carrera 114 A 151 D guion 09, y calle 145 A 143 12". También puedes decirle a Aria "voy para…" con las direcciones.</p>
    <p class="chico" id="dm-estado" ${domLeyendo ? '' : 'hidden'}>${domLeyendo ? 'Leyendo la foto…' : ''}</p>
  </section>
  ${cardTienda}
  ${st30.pedidos ? `<section class="card"><h3>${ic('grafico')} Cómo te va</h3>
    <div class="kpis"><div><small>Pedidos (7 días)</small><b>${st7.pedidos}</b></div><div><small>Min por pedido</small><b>${st7.pedidos ? Math.round(st7.minPorPedido) : '—'}</b></div>
    <div><small>Espera promedio</small><b>${st7.pedidos ? minTxt(st7.esperaProm) : '—'}</b></div><div><small>Esperando (total)</small><b>${minTxt(st7.esperaTotal)}</b></div></div>
    <p class="muted chico">En 30 días: ${st30.pedidos} pedidos en ${st30.salidas} salidas, ${Math.round(st30.minPorPedido)} min por pedido y ${minTxt(st30.esperaTotal)} esperando a que bajen.</p>
    ${st30.zonas.length ? `<p class="chico"><b>Zonas con más pedidos</b></p><div class="lista">${st30.zonas.map((z) => `<div class="item"><span class="txt"><b>${esc(z.nombre)}</b><small>${z.pedidos} pedidos · esperas ${minTxt(z.espera / z.pedidos)} en promedio</small></span></div>`).join('')}</div>` : ''}
    ${st30.lentos.length ? `<p class="chico"><b>Los que más se demoran en bajar</b> (llámalos antes)</p><div class="lista">${st30.lentos.map((c) => `<div class="item"><span class="txt"><b>${esc(c.dir || telBonito(c.tel))}</b><small>${minTxt(c.mediana)} · ${c.esperas.length} pedidos${c.dificil ? ' · <span class="rojo">difícil</span>' : ''}${c.notas ? ' · ' + esc(c.notas) : ''}</small></span></div>`).join('')}</div>` : ''}
  </section>` : ''}
  ${d.salidas.length ? `<section class="card"><h3>Historial</h3><div class="lista">${d.salidas.slice(0, 8).map((x) => { const n = x.pedidos.filter((p) => p.entregado).length; const min = x.inicio && x.fin ? Math.round((x.fin - x.inicio) / 60000) : null;
    return `<div class="item"><span class="txt"><b>${fechaBonita(x.fecha, { dia: true })} · ${n} ${n === 1 ? 'pedido' : 'pedidos'}</b><small>${min != null ? `${min} min la salida` : ''}${x.pedidos.map((p) => p.espera).filter((e) => e != null).length ? ` · esperaste ${minTxt(sum(x.pedidos, (p) => p.espera || 0))}` : ''}</small></span></div>`; }).join('')}</div></section>` : ''}
  <p class="muted chico centro">Las direcciones y los celulares de los clientes se quedan solo en este celular.</p>`;
}

// Dictar direcciones: escucha una vez y devuelve los pedidos que entendió
function dictarPedidos(estado, boton, alListo) {
  if (escuchando()) { detener(); return; }
  estado.hidden = false; estado.textContent = 'Te escucho… di las direcciones (y el celular si quieres).';
  boton?.classList.add('oyendo');
  escuchar({
    alParcial: (t) => { estado.textContent = t; },
    alAviso: (t) => { estado.textContent = t; },
    alFinal: (t) => {
      const ps = Dm.pedidosDeTexto(t);
      estado.innerHTML = ps.length ? `Entendí ${ps.length} ${ps.length === 1 ? 'dirección' : 'direcciones'}: <i>${esc(t)}</i>` : `<span class="amarillo">No entendí direcciones en:</span> <i>${esc(t)}</i>. Di por ejemplo "carrera 114 A 151 D guion 09".`;
      if (ps.length) { vibrar(15); alListo(ps, t); }
    },
    alError: (code) => { estado.textContent = mensajeError(code); },
    alTerminar: () => boton?.classList.remove('oyendo'),
  });
}

// La foto de las comandas: primero con la IA (Gemini lee hasta los tiquetes arrugados y girados);
// si no hay sesión o internet, con el lector del celular probando la foto derecha y girada.
const PROMPT_COMANDAS = `Lees fotos de comandas de domicilios de Domino's en Bogotá: tiquetes impresos (a veces arrugados o girados) o fotos de la pantalla del sistema.
Responde SOLO con JSON, sin explicaciones: {"pedidos":[{"num":"486601","dir":"Carrera 114A # 151D-09","detalle":"Apto / casa","tel":"3181437062","nombre":"Natalia"}]}
Reglas:
- Un elemento por cada orden de domicilio que tenga dirección. Si es una lista, inclúyelas todas, en el orden en que aparecen.
- num: el número de la orden (en el tiquete va con "#", en pantalla al inicio de la fila o como "D913"). Solo dígitos.
- dir: Domino's escribe la dirección sin "#": "CARRERA 114A 151D -09" es "Carrera 114A # 151D-09"; "CALLE 145A 143 12 00" es "Calle 145A # 143-12"; "CARRERA 108 A 143 13" es "Carrera 108A # 143-13". Escríbela así: vía, número, "#", cruce, "-", placa. Conserva Sur o Este si aparecen.
- detalle: lo que va después de la dirección ("#CASA", "#4 PISO", "Ap to 3 PISO", conjunto, torre, apto) y las instrucciones de reparto cortas. Sin precios ni códigos de DiDi.
- tel: celular de 10 dígitos sin espacios ("(316) 498-54-52" es "3164985452"). Si no hay, "".
- nombre: el nombre del cliente si aparece; si no, "".
- Si la dirección está cortada en la foto ("CARRERA 128 1..."), ponla como se ve con "…" al final. No inventes nada.`;
async function fotoBase64(f, lado = 1600, maximo = 450000) {
  if (f instanceof HTMLImageElement && !f.complete) await f.decode().catch(() => {});
  const img = await createImageBitmap(f);
  const s = Math.min(1, lado / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let q = 0.88, url = c.toDataURL('image/jpeg', q);
  while (url.length > maximo && q > 0.4) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
  return url.split(',')[1];
}
async function comandasConIA(f) {
  const data = await fotoBase64(f);
  const r = await Nube.aria({ proveedor: 'auto', system: PROMPT_COMANDAS, tools: [], messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: 'Lee las comandas de esta foto.' }] }] });
  const txt = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  return (j.pedidos || []).map((p) => ({ id: uid(), num: String(p.num || '').replace(/\D/g, ''), dir: Dm.dirBonita(p.dir || ''), detalle: String(p.detalle || '').trim(), tel: Dm.telDe(p.tel) || '', nombre: String(p.nombre || '').trim() })).filter((p) => p.dir || p.tel);
}
async function comandasLocal(f, est) {
  const img = await createImageBitmap(f);
  const girada = (g) => { const c = document.createElement('canvas'); const r = g % 180 !== 0; c.width = r ? img.height : img.width; c.height = r ? img.width : img.height; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate((g * Math.PI) / 180); x.drawImage(img, -img.width / 2, -img.height / 2); return c; };
  let mejor = [], puntos = -1;
  for (const [k, g] of [0, 90, 270].entries()) {
    if (k) est.textContent = `Pruebo con la foto girada (${k + 1} de 3)…`;
    const ps = Dm.extraerPedidos(await N.textoDeImagen(girada(g), 2));
    const p = ps.filter((x) => Dm.ubicar(x.dir)).length * 2 + ps.length;
    if (p > puntos) { mejor = ps; puntos = p; }
    if (ps.some((x) => Dm.ubicar(x.dir))) break;
  }
  return mejor;
}

// Revisar o escribir los pedidos antes de armar la ruta
function hojaPedidos(pedidos, { editar = false } = {}) {
  const fila = (p, i) => `<div class="ped-form" data-id="${p.id}"><div class="fila"><b class="ped-n">${i + 1}</b><input class="pf-num" placeholder="N.º orden" value="${esc(p.num)}" inputmode="numeric"><input class="pf-tel" placeholder="Celular" value="${esc(p.tel)}" inputmode="tel"><button type="button" class="icono" data-quitar aria-label="Quitar">${ic('cerrar')}</button></div>
    <input class="pf-dir" placeholder="Dirección: Calle 38 Sur # 72F-15" value="${esc(p.dir)}"><input class="pf-det" placeholder="Torre, apto, conjunto… (opcional)" value="${esc(p.detalle)}">
    <small class="pf-ok muted"></small></div>`;
  const lista = pedidos.length ? pedidos : [{ id: uid(), num: '', dir: '', detalle: '', tel: '' }];
  abrirHoja(`${cabHoja(editar ? 'Cambiar pedidos' : pedidos.length ? `Leí ${pedidos.length} ${pedidos.length === 1 ? 'pedido' : 'pedidos'}` : 'Pedidos')}
    ${pedidos.length && !editar ? '<p class="muted chico">Revisa que las direcciones y los celulares estén bien (el lector a veces confunde números). Luego armo la ruta.</p>' : ''}
    <div class="ped-lista">${lista.map(fila).join('')}</div>
    <div class="botones"><button type="button" class="btn" data-otro>${ic('mas')} Otro pedido</button>${vozDisponible ? `<button type="button" class="btn" data-dictar>${ic('mic')} Dictar</button>` : ''}</div>
    <p class="chico muted" id="pf-voz" hidden></p>
    <div class="acciones"><button class="btn primario" data-armar>${ic('moto')} Armar la ruta</button></div>`, (hj) => {
    hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
    const revisar = () => $$('.ped-form', hj).forEach((f, i) => {
      f.querySelector('.ped-n').textContent = i + 1;
      const dir = f.querySelector('.pf-dir').value, ok = f.querySelector('.pf-ok');
      const pos = Dm.ubicar(dir), c = Dm.cliente(Dm.cargar(), { dir, tel: Dm.telDe(f.querySelector('.pf-tel').value) });
      ok.innerHTML = !dir ? '' : pos ? `Ubicada ✓${c ? ` · ya le has llevado ${c.pedidos || 1} ${c.pedidos === 1 ? 'vez' : 'veces'}${c.dificil ? ' · <span class="rojo">difícil</span>' : ''}` : ''}` : '<span class="amarillo">No la ubico en el mapa: irá al final (Waze sí la busca)</span>';
    });
    const atar = () => { $$('[data-quitar]', hj).forEach((b) => (b.onclick = () => { b.closest('.ped-form').remove(); revisar(); })); $$('input', hj).forEach((x) => (x.oninput = revisar)); };
    hj.querySelector('[data-otro]').onclick = () => {
      const n = $$('.ped-form', hj).length;
      hj.querySelector('.ped-lista').insertAdjacentHTML('beforeend', fila({ id: uid(), num: '', dir: '', detalle: '', tel: '' }, n));
      atar(); revisar(); $$('.pf-dir', hj).pop().focus();
    };
    // dictar: cada dirección que digas queda como un pedido más (si la primera fila está vacía, la usa)
    const bDict = hj.querySelector('[data-dictar]');
    if (bDict) bDict.onclick = () => dictarPedidos(hj.querySelector('#pf-voz'), bDict, (ps) => {
      const vacias = $$('.ped-form', hj).filter((f) => !f.querySelector('.pf-dir').value && !f.querySelector('.pf-tel').value);
      vacias.forEach((f) => f.remove());
      const n = $$('.ped-form', hj).length;
      hj.querySelector('.ped-lista').insertAdjacentHTML('beforeend', ps.map((p, i) => fila(p, n + i)).join(''));
      atar(); revisar();
    });
    hj.querySelector('[data-armar]').onclick = () => {
      const ps = $$('.ped-form', hj).map((f) => ({ id: f.dataset.id, num: f.querySelector('.pf-num').value.trim(), tel: Dm.telDe(f.querySelector('.pf-tel').value) || f.querySelector('.pf-tel').value.replace(/\D/g, ''), dir: Dm.dirBonita(f.querySelector('.pf-dir').value), detalle: f.querySelector('.pf-det').value.trim() })).filter((p) => p.dir || p.tel);
      if (!ps.length) { toast('Pon al menos una dirección'); return; }
      const d = Dm.cargar();
      const antes = d.actual;
      const s = Dm.nuevaSalida(d, ps, U.posReciente());
      if (editar && antes) { // conserva lo que ya hiciste en esa salida
        s.inicio = antes.inicio; s.creada = antes.creada;
        for (const p of s.pedidos) { const v = antes.pedidos.find((x) => x.id === p.id); if (v) { p.llegada = v.llegada; p.entregado = v.entregado; } }
        Dm.guardar(d);
      }
      cerrarHoja(); vibrar(15);
      if (ruta().r !== 'domicilios') location.hash = '#domicilios'; else render();
      toast(`Ruta lista: ${s.pedidos.length} ${s.pedidos.length === 1 ? 'pedido' : 'pedidos'}`);
    };
    atar(); revisar();
  });
}

function hojaNotaCliente(p) {
  const d = Dm.cargar();
  const c = Dm.cliente(d, p);
  abrirHoja(`${cabHoja('Nota del cliente')}
    <p class="chico">${esc(p.dir)}${p.tel ? ' · ' + telBonito(p.tel) : ''}</p>
    <div class="campo"><label>Nota (sale la próxima vez que llegue esta dirección o este celular)</label><textarea id="dm-nota" rows="3" placeholder="Ej.: portería lenta, dejar en recepción, timbre no sirve">${esc(c?.notas || '')}</textarea></div>
    <label class="check"><input type="checkbox" id="dm-dificil" ${c?.dificil ? 'checked' : ''}> <span>Cliente difícil</span></label>
    <div class="acciones"><button class="btn primario" id="dm-guardar-nota">Guardar</button></div>`, (hj) => {
    hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
    hj.querySelector('#dm-guardar-nota').onclick = () => {
      Dm.anotarCliente(d, p, { notas: hj.querySelector('#dm-nota').value.trim(), dificil: hj.querySelector('#dm-dificil').checked });
      Dm.guardar(d); cerrarHoja(); render(); toast('Nota guardada');
    };
  });
}

montar.domicilios = () => {
  const d = Dm.cargar();
  $('#dm-tienda')?.addEventListener('submit', (e) => { e.preventDefault(); d.tienda = e.target.tienda.value.trim(); Dm.guardar(d); render(); toast(Dm.ubicar(d.tienda) ? 'Tienda guardada' : 'No la entiendo: revisa la dirección'); });
  $$('[data-dm-foto]').forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    const est = $('#dm-estado');
    domLeyendo = true; est.hidden = false;
    try {
      let ps = [], aviso = '';
      if (Nube.estado.usuario && navigator.onLine !== false) {
        est.textContent = 'Leyendo la foto con IA…';
        try { ps = await comandasConIA(f); } catch (e) { aviso = e.message || String(e); }
      }
      if (!ps.length) {
        est.textContent = N.lectorListo() ? 'Leyendo la foto en el celular…' : 'Preparando el lector del celular (la primera vez tarda un poco)…';
        ps = await comandasLocal(f, est);
      }
      domLeyendo = false; est.hidden = true;
      if (!ps.length) toast(`No encontré direcciones en la foto: díctalas o escríbelas${aviso ? ` (la IA: ${aviso})` : ''}`, null, 6000);
      hojaPedidos(ps);
    } catch (e) {
      domLeyendo = false;
      est.innerHTML = `<span class="rojo">No pude leer la foto</span> (${esc(e.message || e)}).`;
    }
  }));
  $('[data-dm-mano]')?.addEventListener('click', () => hojaPedidos([]));
  $('[data-dm-voz]')?.addEventListener('click', (e) => dictarPedidos($('#dm-estado'), e.currentTarget, (ps) => hojaPedidos(ps)));
  $('[data-dm-sali]')?.addEventListener('click', () => { d.actual.inicio = Date.now(); Dm.guardar(d); vibrar(15); render(); });
  $$('[data-llegue]').forEach((b) => (b.onclick = () => { const p = d.actual.pedidos.find((x) => x.id === b.dataset.llegue); p.llegada = Date.now(); Dm.guardar(d); vibrar(10); render(); }));
  $$('[data-entregado]').forEach((b) => (b.onclick = () => {
    const p = d.actual.pedidos.find((x) => x.id === b.dataset.entregado); p.entregado = Date.now(); Dm.guardar(d); vibrar(20); render();
    const sig = d.actual.pedidos.find((x) => !x.entregado);
    toast(sig ? `Entregado. Sigue el ${d.actual.pedidos.indexOf(sig) + 1}` : '¡Todos entregados!');
  }));
  $$('[data-dm-nota]').forEach((b) => (b.onclick = () => hojaNotaCliente(d.actual.pedidos.find((x) => x.id === b.dataset.dmNota))));
  $('[data-dm-editar]')?.addEventListener('click', () => hojaPedidos(d.actual.pedidos, { editar: true }));
  $('[data-dm-fin]')?.addEventListener('click', () => {
    const faltan = d.actual.pedidos.filter((p) => !p.entregado).length;
    if (faltan && !confirm(`Faltan ${faltan} por entregar. ¿Terminar igual?`)) return;
    if (!d.actual.inicio) d.actual.inicio = d.actual.creada;
    Dm.terminarSalida(d); render(); toast('Salida guardada');
  });
};

// Reloj automático: Samsung Health → Health Connect → app HC Webhook → Supabase → Aria (sin tocar nada)
function vRelojAuto() {
  const on = !!S.get().ajustes.relojAuto;
  if (!Nube.estado.usuario) return `<section class="card"><h3>${ic('reloj')} Reloj automático</h3><p class="muted chico">Para que los datos del reloj lleguen solos, primero entra con tu cuenta en Ajustes → Celular y PC.</p></section>`;
  if (!on) return `<section class="card"><h3>${ic('reloj')} Reloj automático</h3>
    <p class="muted chico">Que el sueño, el pulso, el oxígeno y los pasos lleguen solos, sin descargar archivos. Se usa la app gratis <b>HC Webhook</b>, que lee Health Connect (adonde Samsung Health ya manda los datos del reloj) y se los pasa a Aria varias veces al día. Lo que no pasa por Health Connect es el estrés y el puntaje de sueño de Samsung: esos siguen con la descarga de abajo.</p>
    <button class="btn primario ancho" data-reloj="activar">${ic('reloj')} Configurar</button></section>`;
  const t = Nube.relojTraido();
  const hace = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `hace ${m} min` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
  const estadoTxt = t?.ultimo ? `Último envío del celular: <b>${hace(t.ultimo)}</b>.` : 'Todavía no ha llegado nada del celular.';
  return `<section class="card" id="reloj-auto"><div class="fila"><h3>${ic('reloj')} Reloj automático</h3><span class="tag ${t?.ultimo && Date.now() - Date.parse(t.ultimo) < 864e5 ? '' : 'amarillo'}">${t?.ultimo ? 'encendido' : 'esperando'}</span></div>
    <p class="chico">${estadoTxt}</p>
    <details ${t?.ultimo ? '' : 'open'}><summary class="chico">Cómo dejarlo andando (una sola vez)</summary>
    <ol class="chico pasos-reloj">
      <li>En <b>Samsung Health</b> → menú → <b>Ajustes</b> → <b>Health Connect</b>: deja que comparta sueño, frecuencia cardiaca, oxígeno y pasos.</li>
      <li>Instala <b>HC Webhook</b> de la Play Store y ábrela. Toca <b>Grant Permissions</b> y acepta sueño, frecuencia cardiaca, frecuencia en reposo, saturación de oxígeno y pasos.</li>
      <li>En <b>Webhooks</b> agrega esta dirección:<div class="copiar"><code>${esc(Nube.URL_SALUD)}</code><button class="btn chico" data-copiar="${esc(Nube.URL_SALUD)}">Copiar</button></div></li>
      <li>En ese mismo webhook agrega un encabezado (header): nombre <code>x-aria-clave</code> y valor:<div class="copiar"><code id="reloj-clave">cargando…</code><button class="btn chico" data-copiar-clave>Copiar</button></div></li>
      <li>Elige los tipos de datos del paso 2 y como modo <b>Interval</b> cada <b>60 minutos</b> (o <b>Scheduled</b> con 7:00, 13:00 y 21:00). Toca <b>Save</b> y luego <b>Sync Now</b> para probar.</li>
      <li>En Ajustes del celular → Apps → HC Webhook → Batería: ponla en <b>Sin restricciones</b> para que Android no la duerma.</li>
    </ol></details>
    <p class="muted chico">La clave solo sirve para guardar datos de salud en tu cuenta; nadie puede leer nada con ella. Aria trae lo nuevo al abrir la app.</p>
    <div class="botones"><button class="btn primario" data-reloj="traer">Traer ahora</button><button class="btn" data-reloj="nueva">Cambiar clave</button><button class="btn" data-reloj="apagar">Apagar</button></div>
  </section>`;
}

// Trae lo que mandó HC Webhook (al abrir la app y cada 20 min con la app a la vista)
let relojOcupado = false;
async function traerDelReloj(forzar = false, callado = false) {
  if (!S.get().ajustes.relojAuto || relojOcupado || !Nube.estado.usuario) return;
  const t = Nube.relojTraido();
  if (!forzar && t && Date.now() - t.t < 20 * 60000) return;
  relojOcupado = true;
  try {
    const filas = await Nube.traerReloj(8);
    const r = filas?.length ? Sa.desdeWebhook(filas, sumarDias(hoy(), -7)) : { noches: [], vitales: [] };
    if (r.noches.length || r.vitales.length) S.guardarSalud(r);
    if (forzar && !callado) toast(filas?.length ? `Listo: ${r.noches.length} ${r.noches.length === 1 ? 'noche' : 'noches'} y ${r.vitales.length} ${r.vitales.length === 1 ? 'día' : 'días'} del reloj` : 'Todavía no ha llegado nada del celular (revisa HC Webhook → Sync Now)', null, 5000);
    if (ruta().r === 'salud') render();
  } catch (e) { if (forzar && !callado) toast('Reloj: ' + (e.message || e), null, 6000); }
  relojOcupado = false;
}

// =====================================================================
// Salud: sueño y signos vitales del reloj
// =====================================================================
function vSalud() {
  const D = S.get();
  const n = Sa.ultimaNoche(D);
  const r = Sa.resumenSueno(D, n?.fecha || hoy(), 7);
  const meta = r.meta;
  const ultimo = Sa.ultimoDato(D);
  const viejo = ultimo && diasEntre(ultimo, hoy()) > 2;
  const h = (m) => T.duracion(Math.round(m));
  // lo que el plan tenía para esa noche
  let plan = null;
  if (n) { const P = T.planear(D, T.lunesDe(sumarDias(n.fecha, -1))); plan = P.dias.find((x) => x.fecha === sumarDias(n.fecha, -1))?.noche || null; }
  const etapas = n && n.profundo + n.rem + n.ligero ? [['profundo', 'Profundo', n.profundo], ['rem', 'REM', n.rem], ['ligero', 'Ligero', n.ligero], ['despierto', 'Despierto', n.despierto]] : null;
  const totalEt = etapas ? sum(etapas, (e) => e[2]) : 0;
  const dias7 = [...Array(7)].map((_, i) => sumarDias(n?.fecha || hoy(), i - 6));
  const maxMin = Math.max(meta + 60, ...dias7.map((f) => D.noches?.find((x) => x.fecha === f)?.min || 0));
  const vit = [...(D.vitales || [])].filter((v) => v.fecha >= sumarDias(hoy(), -7)).sort((a, b) => b.fecha.localeCompare(a.fecha));

  return `
  <div class="titulo-fila"><h1 class="titulo">Salud</h1>${ultimo ? `<span class="tag ${viejo ? 'amarillo' : ''}">datos al ${fechaBonita(ultimo)}</span>` : ''}</div>

  ${n ? `<section class="card noche">
    <div class="fila"><h3>${ic('reloj')} ${n.fecha === hoy() ? 'Anoche' : `Noche al ${fechaBonita(n.fecha, { dia: true })}`}</h3>${n.score ? `<span class="tag">puntaje ${n.score}</span>` : ''}</div>
    <div class="cifra ${n.min < meta - 30 ? 'amarillo' : ''}">${h(n.min)}</div>
    <p class="muted chico">De ${T.hora12(Sa.minDe(n.ini))} a ${T.hora12(Sa.minDe(n.fin))} · tu meta es ${h(meta)}${plan ? ` · el plan tenía ${h(plan.min)} (${T.hora12(plan.a < 0 ? plan.a + 1440 : plan.a % 1440)} a ${T.hora12(plan.b % 1440)})` : ''}${n.siestaMin ? ` · siesta de ${h(n.siestaMin)}` : ''}</p>
    ${etapas ? `<div class="etapas">${etapas.map(([k, l, m]) => `<i class="et-${k}" style="flex:${m}"></i>`).join('')}</div>
    <div class="etapas-l">${etapas.map(([k, l, m]) => `<span><i class="et-${k}"></i>${l} ${h(m)} (${Math.round((m / totalEt) * 100)} %)</span>`).join('')}</div>` : ''}
  </section>` : ''}

  ${!r.vacio ? `<section class="card">
    <div class="fila"><h3>${ic('grafico')} Últimos 7 días</h3><span class="chico muted">promedio ${h(r.prom)}</span></div>
    <div class="sueno-barras">${dias7.map((f) => { const x = D.noches?.find((y) => y.fecha === f); return `<div><span class="sb"><i class="${x && x.min < meta - 30 ? 'corta' : ''}" style="height:${x ? ((x.min / maxMin) * 100).toFixed(1) : 0}%"></i><b style="bottom:${((meta / maxMin) * 100).toFixed(1)}%"></b></span><small>${NOMBRE_DIA[(new Date(f + 'T12:00').getDay() + 6) % 7]}</small><small>${x ? T.horas(x.min) : '—'}</small></div>`; }).join('')}</div>
    <div class="kpis">
      <div><small>Noches cortas</small><b class="${r.cortas ? 'amarillo' : ''}">${r.cortas} de ${r.ns.length}</b></div>
      <div><small>Te faltó dormir</small><b>${h(r.deuda)}</b></div>
      <div><small>Te levantas</small><b>${T.hora12(r.despierta.mediana)}</b><small>±${Math.round(r.despierta.varia)} min</small></div>
      <div><small>Te acuestas</small><b>${T.hora12((r.acuesta.mediana + 1440) % 1440)}</b><small>±${Math.round(r.acuesta.varia)} min</small></div>
    </div>
    <p class="muted chico">${r.despierta.varia <= 30 ? 'Tu hora de levantarte es pareja: muy bien, eso es lo que más ayuda al sueño.' : r.despierta.varia <= 60 ? 'Tu hora de levantarte varía un poco. Intenta que sea la misma todos los días (incluso cuando descansas).' : `Te levantas a horas muy distintas. Lo que más ayuda es fijar una hora para levantarte, ${T.hora12(r.despierta.mediana)} por ejemplo, y acomodar lo demás.`}${r.profundoPct != null ? ` Sueño profundo: ${Math.round(r.profundoPct * 100)} % (lo normal es 13–23 %).` : ''}</p>
  </section>` : ''}

  ${vit.length ? `<section class="card"><h3>${ic('rayo')} Signos vitales</h3>
    <div class="kpis">
      <div><small>Pulso en reposo</small><b>${r.fcMin != null ? Math.round(r.fcMin) + ' lpm' : '—'}</b></div>
      <div><small>Estrés</small><b class="${r.estres >= 50 ? 'amarillo' : ''}">${r.estres != null ? Math.round(r.estres) + '/100' : '—'}</b></div>
      <div><small>Oxígeno</small><b>${r.spo2 != null ? Math.round(r.spo2) + ' %' : '—'}</b></div>
      <div><small>Pasos al día</small><b>${r.pasos != null ? Math.round(r.pasos).toLocaleString('es-CO') : '—'}</b></div>
    </div>
    <div class="lista">${vit.slice(0, 7).map((v) => `<div class="item"><span class="txt"><b>${fechaBonita(v.fecha, { dia: true })}</b><small>${[v.fc ? `pulso ${Math.round(v.fc)} (mín ${v.fcMin ?? '—'}, máx ${v.fcMax ?? '—'})` : '', v.estres != null ? `estrés ${Math.round(v.estres)}` : '', v.spo2 != null ? `oxígeno ${Math.round(v.spo2)} %${v.spo2Min ? ` (mín ${v.spo2Min})` : ''}` : '', v.pasos ? `${v.pasos.toLocaleString('es-CO')} pasos` : ''].filter(Boolean).join(' · ')}</small></span></div>`).join('')}</div>
    <p class="muted chico">Es lo que mide el reloj; no reemplaza a un médico.</p>
  </section>` : ''}

  ${vRelojAuto()}

  <section class="card">
    <h3>${ic('subir')} ${ultimo ? 'Actualizar' : 'Traer'} los datos del reloj</h3>
    <ol class="chico pasos-reloj">
      <li>En el celular abre <b>Samsung Health</b> → los tres puntos o el menú → <b>Ajustes</b>.</li>
      <li>Toca <b>Descargar datos personales</b> → <b>Descargar</b> (te pide la cuenta de Samsung).</li>
      <li>Cuando termine, toca abajo y elige <b>todos los archivos .csv</b> de la carpeta <i>Download/Samsung Health</i> (o el .zip si salió así).</li>
    </ol>
    <label class="btn primario ancho">${ic('subir')} Subir archivos del reloj<input type="file" multiple accept=".csv,.zip,text/csv,application/zip,application/x-zip-compressed" data-salud hidden></label>
    <p class="chico" id="salud-estado" hidden></p>
    <p class="muted chico">Se guarda solo un resumen por día (sueño, pulso, estrés, oxígeno y pasos), sincronizado a tu cuenta. Sirve para traer meses de una vez o el estrés y el puntaje, que no llegan solos.</p>
  </section>`;
}
montar.salud = () => {
  const ck = $('#reloj-clave');
  let clave = '';
  if (ck) Nube.claveReloj().then((c) => { clave = c; ck.textContent = c; }).catch((e) => { ck.textContent = e.message; });
  const copiar = (txt) => navigator.clipboard?.writeText(txt).then(() => toast('Copiado'), () => toast('No pude copiar: mantén presionado el texto'));
  document.querySelectorAll('[data-copiar]').forEach((cp) => { cp.onclick = () => copiar(cp.dataset.copiar); });
  const cc = $('[data-copiar-clave]');
  if (cc) cc.onclick = () => clave && copiar(clave);
  document.querySelectorAll('[data-reloj]').forEach((b) => { b.onclick = async () => {
    const q = b.dataset.reloj;
    b.disabled = true;
    try {
      if (q === 'activar') { await Nube.claveReloj(); S.guardarAjustes({ relojAuto: true }); }
      else if (q === 'nueva') { if (!confirm('¿Cambiar la clave? Tendrás que pegar la nueva en HC Webhook.')) { b.disabled = false; return; } clave = await Nube.claveReloj(true); toast('Clave nueva: pégala en HC Webhook'); }
      else if (q === 'apagar') { S.guardarAjustes({ relojAuto: false }); toast('Reloj automático apagado (desinstala HC Webhook si ya no lo usas)'); }
      else if (q === 'traer') { await traerDelReloj(true); }
    } catch (err) { toast(err.message || String(err), null, 6000); }
    render();
  }; });
  $('[data-salud]').onchange = async (e) => {
    const fs = [...e.target.files];
    if (!fs.length) return;
    const est = $('#salud-estado');
    est.hidden = false; est.textContent = `Leyendo ${fs.length} ${fs.length === 1 ? 'archivo' : 'archivos'}…`;
    try {
      const r = await Sa.leerArchivos(fs);
      if (!r.noches.length && !r.vitales.length) { est.innerHTML = `<span class="rojo">No encontré datos de sueño ni de pulso</span> en ${r.leidos ? `los ${r.leidos} archivos que reconocí` : 'esos archivos'}. Elige los .csv de Samsung Health (los que empiezan por "com.samsung").`; return; }
      S.guardarSalud(r);
      toast(`Listo: ${r.noches.length} noches y ${r.vitales.length} días de signos vitales`);
      render();
    } catch (err) { est.innerHTML = `<span class="rojo">No pude leerlos</span> (${esc(err.message || err)}).`; }
  };
};

// =====================================================================
// Correo (Gmail): un script de Google en la cuenta de Juan manda lo nuevo a Aria cada 15 minutos; aquí se ve
// lo importante, los extractos y facturas, y lo que se botó (con "Recuperar").
// =====================================================================
const LLAVE_CORREO = 'nexo.correo';
const correo = { filas: null, cuentas: null, facturas: [], llave: null, script: '', error: '', cargando: false, t: 0 };
const MODOS_CORREO = { botar: 'Botar la basura', ensayo: 'Solo marcar', avisar: 'Solo avisar' };
const correoGuardado = () => { try { return JSON.parse(localStorage.getItem(LLAVE_CORREO)) || null; } catch { return null; } };
const copiarTexto = (txt) => navigator.clipboard?.writeText(txt).then(() => toast('Copiado'), () => toast('No pude copiar: mantén presionado el texto'));
const haceRato = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
const nombreRemitente = (de) => String(de || '').replace(/<[^>]*>/, '').replace(/"/g, '').trim() || String(de || '');

async function traerCorreo(forzar = false) {
  if (!S.get().ajustes.correo || !Nube.estado.usuario || correo.cargando) return;
  if (!forzar && Date.now() - correo.t < 5 * 60000) return;
  correo.cargando = true;
  const antes = correoGuardado()?.noLeidos || 0, porAntes = porAnotar().length;
  try {
    const [filas, cuentas, facs] = await Promise.all([Nube.traerCorreos(), Nube.correoCuentas(), Nube.traerFacturas().catch(() => null)]);
    if (facs) correo.facturas = facs;
    if (cuentas) correo.cuentas = cuentas;
    if (filas) {
      correo.filas = filas; correo.t = Date.now();
      const nl = filas.filter((f) => f.accion === 'importante' && !f.leido);
      localStorage.setItem(LLAVE_CORREO, JSON.stringify({ t: Date.now(), noLeidos: nl.length, ultimo: nl[0]?.resumen || nl[0]?.asunto || '' }));
    }
    correo.error = '';
  } catch (e) { correo.error = e.message || String(e); }
  correo.cargando = false;
  await traerMovs();
  await traerExtractos();
  marcarCorreoArriba();
  const r = ruta().r;
  if (r === 'correo') render();
  else if (r === 'inicio' && ((correoGuardado()?.noLeidos || 0) !== antes || porAnotar().length !== porAntes) && !document.activeElement?.matches('input, textarea')) render();
}

// El sobre de arriba (siempre a la vista): con un número si hay correos importantes sin leer
function marcarCorreoArriba() {
  const el = document.getElementById('top-correo');
  if (!el) return;
  const on = !!S.get().ajustes.correo && !!Nube.estado.usuario;
  el.hidden = !on;
  const n = on ? correoGuardado()?.noLeidos || 0 : 0;
  const p = el.querySelector('.punto');
  p.hidden = !n; p.textContent = n > 9 ? '9+' : String(n);
  el.setAttribute('aria-label', n ? `Correo: ${n} importantes sin leer` : 'Correo');
}

function vCorreoInicio() {
  if (!S.get().ajustes.correo) return '';
  const g = correoGuardado();
  if (!g?.noLeidos) return '';
  return `<a class="card enlace" href="#correo"><div class="fila"><h3>${ic('enviar')} Correo</h3><span class="tag amarillo">${g.noLeidos} ${g.noLeidos === 1 ? 'importante' : 'importantes'}</span></div>
    <p class="chico">${esc(g.ultimo)}</p></a>`;
}

function vCorreo() {
  const D = S.get();
  const on = !!D.ajustes.correo;
  const ll = correo.llave;
  const cuentas = correo.cuentas || [];
  const porCuenta = Object.fromEntries(cuentas.map((c) => [c.cuenta, c]));
  const varias = cuentas.length > 1;
  const vivo = ll?.ultimo && Date.now() - Date.parse(ll.ultimo) < 3 * 3600e3;
  const cab = `<div class="titulo-fila"><h1 class="titulo">Correo</h1>${on && ll ? `<span class="tag ${vivo ? '' : 'amarillo'}">${vivo ? 'encendido' : 'esperando'}</span>` : ''}</div>`;
  if (!Nube.estado.usuario) return `${cab}<section class="card"><p class="muted chico">Para que Aria revise tu correo, primero entra con tu cuenta en <a href="#ajustes">Ajustes → Celular y PC</a>.</p></section>`;
  if (!on) return `${cab}<section class="card"><h3>${ic('enviar')} Que Aria revise tu Gmail</h3>
    <p class="chico">Cada 15 minutos Aria mira lo nuevo de tu bandeja de entrada y:</p>
    <ul class="chico"><li><b>Te avisa al celular</b> de lo importante: personas, universidad, trabajo, citas, alertas de tus cuentas.</li>
    <li><b>Lee los extractos y facturas</b>: total, pago mínimo y fecha límite, y los compara con lo que la app tiene de tus tarjetas.</li>
    <li><b>Bota a la papelera</b> la publicidad y los boletines. Gmail los guarda 30 días y aquí los puedes recuperar con un toque.</li></ul>
    <p class="muted chico">Funciona con un script de Google que instalas una vez en tu propia cuenta (desde el PC es más fácil). Nunca bota correos de personas a las que les has escrito, con PDF adjunto, de plata, citas, estudio o seguridad.</p>
    <button class="btn primario ancho" data-correo="activar">${ic('enviar')} Configurar</button></section>`;

  const fs = correo.filas;
  const cuando = (f) => (f.fecha ? fechaRelativa(f.fecha.slice(0, 10)) : '');
  const enGmail = (f) => `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(f.id)}`;
  const fila = (f, extra = '') => `<div class="item correo ${f.leido ? '' : 'nuevo'}">
    <a class="txt" href="${enGmail(f)}" target="_blank" rel="noopener"><b>${varias && porCuenta[f.cuenta] ? `<span class="tag cuenta">${esc(porCuenta[f.cuenta].nombre || f.cuenta)}</span> ` : ''}${esc(f.dato?.quien || nombreRemitente(f.de))}</b><small>${esc(f.asunto || '')}</small>${f.resumen ? `<small class="res">${esc(f.resumen)}</small>` : ''}</a>
    <span class="val"><small>${cuando(f)}</small>${extra}</span></div>`;
  let cuerpo = '';
  if (correo.error) cuerpo += `<p class="alerta amarillo">${ic('alerta')}<span>${esc(correo.error)}</span></p>`;
  cuerpo += ExV.lista(D, extractos.filas);
  if (!fs) cuerpo += `<section class="card"><p class="muted chico">${correo.cargando || !correo.error ? 'Cargando lo que Aria vio en tu correo…' : 'No pude traer el correo.'}</p></section>`;
  else {
    const imp = fs.filter((f) => f.tipo === 'importante' && f.accion === 'importante');
    const facturas = fs.filter((f) => f.tipo === 'extracto' || f.tipo === 'factura');
    const botados = fs.filter((f) => ['papelera', 'recuperar', 'recuperado', 'marcar'].includes(f.accion));
    const otros = fs.length - imp.length - facturas.length - botados.length;
    const comparar = (f) => {
      const d = f.dato || {};
      const t = f.tipo === 'extracto' && d.quien && porCuenta[f.cuenta]?.propia !== false ? A.buscarTarjeta(D, d.quien) : null;
      const datos = [d.total ? `Total <b>${plata(d.total)}</b>` : '', d.minimo ? `mínimo ${plata(d.minimo)}` : '', d.limite ? `paga antes del <b>${fechaBonita(d.limite)}</b>` : ''].filter(Boolean).join(' · ');
      let cmp = '';
      if (t && d.total && d.limite) {
        const e = F.extracto(D, t, d.limite.slice(0, 7));
        const app = Math.round(e.total), dif = d.total - app;
        cmp = Math.abs(dif) < 1000 ? `<small class="verde">Cuadra con la app (${plata(app)}).</small>` : `<small class="amarillo">La app esperaba ${plata(app)} para ese pago (${dif > 0 ? 'el banco cobra' : 'el banco cobra menos:'} ${plata(Math.abs(dif))}${dif > 0 ? ' más' : ''}). <a href="#tarjeta/${t.id}">Ver la ${esc(t.nombre)}</a></small>`;
      }
      const nota = correo.facturas.find((x) => x.id === f.id)?.nota;
      if (nota) cmp = `<small class="${/^Igual/.test(nota) ? 'verde' : 'amarillo'}">${esc(nota)}</small>`;
      return datos || cmp ? `<div class="correo-cuenta">${datos ? `<small>${datos}</small>` : ''}${cmp}</div>` : '';
    };
    cuerpo += imp.length ? `<section class="card"><h3>${ic('estrella')} Importantes</h3><div class="lista">${imp.slice(0, 30).map((f) => fila(f)).join('')}</div></section>` : `<section class="card"><h3>${ic('estrella')} Importantes</h3><p class="muted chico">Nada importante por ahora.</p></section>`;
    if (facturas.length) cuerpo += `<section class="card"><h3>${ic('tarjeta')} Extractos y facturas</h3><div class="lista">${facturas.slice(0, 20).map((f) => fila(f) + comparar(f)).join('')}</div></section>`;
    const estadoBotado = (f) => (f.accion === 'recuperar' ? '<small>volviendo…</small>' : f.accion === 'recuperado' ? '<small class="verde">recuperado</small>' : f.accion === 'marcar' ? '<small>solo marcado</small>'
      : Date.now() - Date.parse(f.fecha || 0) < 29 * 864e5 ? `<button class="btn chico" data-recuperar="${esc(f.id)}">Recuperar</button>` : '');
    if (botados.length) cuerpo += `<section class="card"><details><summary><h3 class="en-linea">${ic('basura')} Botados (${botados.length})</h3></summary>
      <p class="muted chico">Publicidad, boletines y avisos viejos (inicios de sesión, envíos exitosos, compras en camino) que Aria mandó a la papelera. Si algo no debía irse, toca <b>Recuperar</b> y vuelve a tu bandeja en máximo 15 minutos.</p>
      <div class="lista">${botados.slice(0, 80).map((f) => fila(f, estadoBotado(f))).join('')}</div></details></section>`;
    cuerpo += `<p class="muted chico centro">Los últimos ${fs.length} correos que revisé${otros > 0 ? ` · ${otros} normales se quedaron en tu bandeja` : ''}.</p>`;
  }
  const tarjetaCuenta = (c) => `<div class="cuenta-correo" data-cuenta="${esc(c.cuenta)}">
      <div class="fila"><input class="cc-nombre" value="${esc(c.nombre || '')}" placeholder="Nombre: Personal, Universidad, Mamá…" maxlength="30"><span class="tag ${c.ultimo && Date.now() - Date.parse(c.ultimo) < 3 * 3600e3 ? '' : 'amarillo'}">${c.ultimo ? haceRato(c.ultimo) : 'sin revisar'}</span>${(c.version || 1) < 2 ? '<span class="tag amarillo">script viejo</span>' : ''}</div>
      <small class="muted">${esc(c.cuenta)}</small>
      <div class="chips mini">${Object.entries(MODOS_CORREO).map(([k, v]) => `<button class="chip ${c.modo === k ? 'on' : ''}" data-cc-modo="${k}">${v}</button>`).join('')}</div>
      <label class="chico cc-propia"><input type="checkbox" ${c.propia !== false ? 'checked' : ''} data-cc-propia> Es mía (comparar sus extractos con mis tarjetas)</label>
      <button class="btn chico" data-cc-quitar>Quitar de la lista</button>
    </div>`;
  cuerpo += `<section class="card" id="correo-config"><h3>${ic('ajustes')} Configuración</h3>
    <p class="chico">${ll?.ultimo ? `Última revisión: <b>${haceRato(ll.ultimo)}</b>.` : 'Todavía no ha llegado nada de tu Gmail.'}</p>
    ${cuentas.length ? `<h4 class="sub">Tus cuentas</h4>${cuentas.map(tarjetaCuenta).join('')}
    <p class="muted chico"><b>Botar la basura</b>: la publicidad va a la papelera (se recupera aquí). <b>Solo marcar</b>: le pone la etiqueta Aria/Basura y no bota nada. <b>Solo avisar</b>: no toca nada, solo te avisa lo importante (lo mejor para el correo de otra persona). Las cuentas nuevas empiezan en Solo avisar.</p>
    ${cuentas.some((c) => (c.version || 1) < 2) ? `<p class="chico"><b>Script viejo</b>: entra a script.google.com con esa cuenta, abre tu proyecto, borra todo el código, pega el nuevo y guarda con Ctrl + S. No hay que ejecutar nada.</p><div class="botones"><button class="btn chico" data-correo="script">Copiar el script</button></div>` : ''}` : ''}
    <details ${ll?.ultimo ? '' : 'open'}><summary class="chico">${cuentas.length ? 'Agregar otra cuenta (o reinstalar)' : 'Cómo instalarlo (una sola vez, mejor desde el PC)'}</summary>
    <p class="chico muted">Se hace una vez en cada Gmail que quieras que Aria revise, entrando con esa cuenta. Usa la misma clave en todas. Si es el correo de otra persona (tu mamá), pídele permiso: Aria leerá sus correos y te avisará a ti.</p>
    <ol class="chico pasos-reloj">
      <li>Abre <b>script.google.com</b> con tu cuenta de Gmail y toca <b>Nuevo proyecto</b>.</li>
      <li>Borra lo que trae, pega el script y guarda (Ctrl + S):<div class="botones"><button class="btn chico" data-correo="script">Copiar el script</button><a class="btn chico" href="${esc(Nube.URL_SCRIPT_CORREO)}" target="_blank" rel="noopener">Verlo</a></div></li>
      <li>En el engranaje (<b>Configuración del proyecto</b>) → <b>Propiedades del script</b> → <b>Agregar</b>: propiedad <code>ARIA_CLAVE</code> y valor:<div class="copiar"><code id="correo-clave">cargando…</code><button class="btn chico" data-correo="clave">Copiar</button></div></li>
      <li>Vuelve al editor (<b>&lt; &gt;</b>), arriba elige la función <b>instalar</b> y toca <b>Ejecutar</b>. Google te pide permiso para tu Gmail: acéptalo. Si dice "Google no verificó esta app", toca <b>Configuración avanzada</b> → <b>Ir a… (no seguro)</b>: la app es tuya.</li>
    </ol></details>
    <p class="muted chico">A la IA (Gemini) solo le llega el remitente, el asunto, los nombres de los adjuntos y el inicio del texto. Los PDF de tus extractos no van a ninguna IA de internet: los lee tu PC y después se borran de la nube. La clave solo sirve para mandarle correos a Aria; no da acceso a tu Gmail.</p>
    <div class="botones"><button class="btn primario" data-correo="traer">Actualizar</button><button class="btn" data-correo="nueva">Cambiar clave</button><button class="btn" data-correo="apagar">Apagar</button></div>
  </section>`;
  return cab + cuerpo;
}

// ---------- extractos en PDF ----------
const extractos = { filas: null, t: 0, leyendo: false, tarde: {}, probadas: {} };
async function traerExtractos() {
  extractos.t = Date.now();
  const cuantos = () => (extractos.filas || []).filter((f) => !f.cerrado && f.estado === 'leido').length, antes = cuantos();
  try { extractos.filas = (await Nube.traerExtractos()) || extractos.filas; } catch (e) { console.error('extractos', e); }
  if (enWidgetPC) { leerExtractos().then(avisarCobros).catch((e) => { console.error('extractos', e); }); leerDescargas().catch((e) => console.error('descargas', e)); }
  const r = ruta().r;
  if (r === 'extracto' || r === 'cobros' || r === 'correo' || (r === 'inicio' && cuantos() !== antes && !document.activeElement?.matches('input, textarea'))) render();
}
// Vacaciones ↔ universidad, según las clases de la agenda. Solo con lo recién bajado de la nube: los ajustes viajan juntos y uno viejo taparía los nuevos.
function revisarModo() {
  if (Nube.estado.ocupado || !Nube.estado.usuario || !S.tieneDatos() || Nube.ultimaVez() < Math.max(ABRIO, Date.now() - 1800000)) return;
  const c = cambioDeModo(S.get(), hoy());
  if (!c) return;
  S.guardarAjustes(c.ajustes);
  if (!c.a) return;
  toast(c.a === 'universidad' ? 'Empezaron tus clases: tu semana ya está en modo universidad' : 'Se acabaron las clases: volviste a modo vacaciones');
  if (ruta().r === 'semana' && !document.querySelector('.hoja-fondo')) render();
}
Nube.alEstado(() => { setTimeout(() => { try { revisarModo(); } catch (e) { console.error('modo', e); } }, 0); });
// Solo en el programa del PC: la copia de los datos en su disco. Cada 6 horas, siempre con lo recién sincronizado; la del mismo día se reemplaza.
let copiando = false;
const ABRIO = Date.now();
async function copiaDelPC() {
  if (copiando || Nube.estado.ocupado || !Nube.estado.usuario || !S.tieneDatos() || Nube.ultimaVez() < Math.max(ABRIO, Date.now() - 1800000)) return; // que ya haya bajado lo de la nube desde que abrió
  const u = Number(localStorage.getItem('nexo.copia')) || 0;
  if (Date.now() - u < 6 * 3600000 && iso(new Date(u)) === hoy()) return;
  copiando = true;
  try { if (await guardarCopia(S.exportar())) localStorage.setItem('nexo.copia', String(Date.now())); } finally { copiando = false; }
}
if (enWidgetPC) Nube.alEstado(() => { copiaDelPC().catch((e) => console.error('copia', e)); }); // apenas termina de sincronizar
// Solo en el programa del PC: abre los PDF que llegaron, los lee y los borra de la nube. Si la IA está apagada (modo juego), esperan.
async function leerExtractos() {
  const porLeer = (extractos.filas || []).filter((f) => (f.estado === 'nuevo' || f.estado === 'clave') && !(extractos.tarde[f.id] > Date.now()));
  if (extractos.leyendo || !porLeer.length) return;
  extractos.leyendo = true;
  try {
    const claves = await clavesPdf(), van = claves.length + '|' + claves[0];
    for (const f of porLeer) {
      if (f.estado === 'clave' && extractos.probadas[f.id] === van) continue; // con esas ya se intentó
      extractos.tarde[f.id] = Date.now() + 10 * 60000;
      const pdf = await Nube.pdfExtracto(f.id);
      if (!pdf) continue;
      const r = await Ex.procesar({ ...f, pdf }, { lineas: N.lineasDePdf, claves, nombre: S.get().ajustes.nombre, pensar: (o) => pedirPC('ia', o, 110000) });
      if (!r) continue;
      await Nube.guardarExtracto(f.id, r);
      Object.assign(f, r, { pdf: undefined });
      if (r.estado === 'clave') { extractos.probadas[f.id] = van; delete extractos.tarde[f.id]; faltaClave(); continue; }
      if (r.estado !== 'leido' || r.datos.otro) continue;
      await Nube.sincronizar();
      const D = S.get(), nuevo = Date.now() - Date.parse(f.fecha || 0) < 10 * 864e5, a = ExV.aviso(D, f);
      if (a && (nuevo || ExV.esMio(D, f) === null || ExV.revisar(D, f)?.c.faltan.length)) await Nube.avisarExtracto(f.id, a);
    }
  } finally { extractos.leyendo = false; }
}
// ---------- cámaras de la casa ----------
montar.camara = (id) => {
  if (id) { Cam.pedir({ ver: id }); history.replaceState(null, '', '#camara'); pintar.ultimoId = undefined; }
  const guardado = () => S.get().ajustes.camaras || {}; // { estudio: { giro: 90, ocultos: [5] } }, igual en todos los aparatos
  const poner = (n, x) => { const c = guardado(), k = n.toLowerCase(); S.guardarAjustes({ camaras: { ...c, [k]: { ...c[k], ...x } } }); };
  Cam.montar(view, { pedir: Nube.pedirCamara, toast, giro: (n) => guardado()[n.toLowerCase()]?.giro, girar: (n, giro) => poner(n, { giro }),
    ocultos: (n) => guardado()[n.toLowerCase()]?.ocultos, ocultar: (n, ocultos) => poner(n, { ocultos }) });
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Cam.soltar(); else if (ruta().r === 'camara') montar.camara(); });

// ---------- cobros raros ----------
const cobrosRaros = () => Co.cobrosRaros(S.get(), extractos.filas);
const LLAVE_COBROS = 'nexo.cobros';
/** Solo en el PC, que es el que lee los extractos: así el aviso llega una sola vez. */
async function avisarCobros() {
  if (!Nube.estado.usuario || Nube.ultimaVez() < ABRIO) return; // con lo que Juan ya contestó en el celular
  let ya = []; try { ya = JSON.parse(localStorage.getItem(LLAVE_COBROS)) || []; } catch { /* vacío */ }
  const xs = cobrosRaros(), a = Co.avisoCobros(xs, ya);
  if (!a) return;
  localStorage.setItem(LLAVE_COBROS, JSON.stringify([...ya, ...xs.map((x) => x.id)].slice(-200)));
  await Nube.avisarme(a);
}
const vCobros = () => (extractos.filas || !Nube.estado.usuario ? Co.html(cobrosRaros(), !!extractos.filas?.length) : `<a class="volver" href="#correo">${ic('atras')} Correo</a><p class="muted centro">Cargando…</p>`);
montar.cobros = () => {
  if (Date.now() - extractos.t > 30000) traerExtractos();
  $$('[data-cobro]').forEach((b) => { b.onclick = () => {
    const x = cobrosRaros().find((y) => y.id === b.dataset.id), antes = S.get().ajustes.cobrosVistos || {};
    if (!x) return render();
    S.guardarAjustes({ cobrosVistos: { ...antes, [x.id]: hoy() } });
    const rec = b.dataset.cobro === 'reclamar' ? S.guardarRecordatorio({ texto: Co.pendiente(x), fecha: sumarDias(hoy(), 1), hora: '10:00' }) : null;
    Nube.sincronizar();
    toast(rec ? 'Listo, te lo recuerdo mañana a las 10 a. m.' : 'Listo, no te vuelvo a preguntar', () => { S.guardarAjustes({ cobrosVistos: antes }); if (rec) S.borrarRecordatorio(rec.id); render(); }, 5000);
    render();
  }; });
};
// ---- "¿Anoto esto?": lo que avisaron los bancos por correo (bancos.js). Nada se guarda sin un toque ----
const movs = { filas: null, t: 0 };
const porAnotar = () => (movs.filas?.length ? Ba.pendientes(S.get(), movs.filas) : []);
async function traerMovs() {
  if (!Nube.estado.usuario) return;
  movs.t = Date.now();
  const antes = JSON.stringify(movs.filas);
  try { movs.filas = (await Nube.traerMovs()) || movs.filas; } catch (e) { console.error('movimientos del correo', e); movs.filas ||= []; }
  if (ruta().r === 'movs' && JSON.stringify(movs.filas) !== antes) render();
}
const vMovs = () => (movs.filas || !Nube.estado.usuario ? Bv.html(porAnotar()) : `<a class="volver" href="#inicio">Inicio</a><p class="muted centro">Cargando…</p>`);
/** Estos correos ya no se preguntan más (los de más de 40 días se olvidan: ya no salen). Devuelve cómo deshacerlo. */
function verMovs(ids) {
  const antes = S.get().ajustes.movsVistos || {}, viejo = Date.now() - 40 * 864e5;
  S.guardarAjustes({ movsVistos: { ...Object.fromEntries(Object.entries(antes).filter(([, t]) => t > viejo)), ...Object.fromEntries(ids.map((i) => [i, Date.now()])) } });
  return () => { const m = { ...S.get().ajustes.movsVistos }; ids.forEach((i) => delete m[i]); S.guardarAjustes({ movsVistos: m }); };
}
/** Guarda uno y devuelve cómo deshacerlo */
function anotarMov(p, op) {
  const { que, x, plastico } = Ba.guardarComo(p, op), D = S.get(), des = [];
  if (plastico) {
    const [k, v] = plastico, antes = D.ajustes.plasticos || {};
    if (antes[k] !== v) { S.guardarAjustes({ plasticos: { ...antes, [k]: v } }); des.push(() => { const m = { ...S.get().ajustes.plasticos }; if (antes[k]) m[k] = antes[k]; else delete m[k]; S.guardarAjustes({ plasticos: m }); }); }
  }
  if (que === 'movimiento') { const g = S.guardarMovimiento(x); des.push(() => S.borrarMovimiento(g.id)); }
  else if (que === 'pago') { const g = S.pagarTarjeta(x); des.push(() => S.borrarPagoTarjeta(g.id)); }
  else if (que === 'traslado') { const g = S.guardarTraslado(x); des.push(() => S.borrarTraslado(g.id)); }
  else if (que === 'abono') { const a = S.abonar(x.deudaId, x.monto, x.fecha, '', x.bolsillo); if (a) { a.correo = x.correo; S.guardar(); des.push(() => S.quitarAbono(x.deudaId, a.id)); } }
  else if (que === 'fijo') {
    const f = { ...D.fijos.find((y) => y.id === x.fijoId) };
    if (f.monto !== x.monto) { S.guardarFijo({ ...f, monto: x.monto }); des.push(() => S.guardarFijo({ ...f })); }
    S.marcarFijo(f.id, x.per, true); des.push(() => S.marcarFijo(f.id, x.per, false), verMovs(x.correo));
  } else if (que === 'anula') { const m = { ...D.movimientos.find((y) => y.id === x.movId) }; S.borrarMovimiento(m.id); des.push(() => S.guardarMovimiento({ ...m, id: uid() }), verMovs(x.correo)); }
  return () => des.reverse().forEach((f) => f());
}
montar.movs = () => {
  if (Date.now() - movs.t > 30000) traerMovs();
  $$('[data-mv]').forEach((b) => { b.onclick = () => {
    const q = b.dataset.mv, ps = porAnotar(), p = ps.find((x) => x.k === b.dataset.k);
    if (q === 'todos') {
      const des = ps.filter((x) => !x.falta && x.clase !== 'anula').map((x) => anotarMov(x));
      toast(`Listo, anoté ${des.length}`, () => { des.reverse().forEach((f) => f()); render(); }, 6000);
      return render();
    }
    if (!p) return render();
    if (q === 'cambiar') { const { x } = Ba.guardarComo(p, p.falta === 'plastico' ? p.opciones[0].id : null); return hojaMovimiento({ sug: { ...x, lugar: undefined } }); }
    const des = q === 'no' ? verMovs(p.ids) : anotarMov(p, b.dataset.op), alerta = q === 'si' && p.clase === 'gasto' ? revisarGasto(S.get(), S.get().movimientos.at(-1)) : null;
    vibrar(15);
    toast(q === 'no' ? 'Listo, no lo anoto' : `Listo, ${p.clase === 'anula' ? 'quitada' : 'anotado'}: ${plata(p.valor)}${alerta ? `. ${alerta.texto}` : ''}`, () => { des(); render(); }, alerta ? 9000 : 5000, alerta?.nivel);
    render();
  }; });
};
// Solo en el PC: busca el desprendible entre los PDF recién descargados. El PDF no sale del PC; los demás se descartan.
const LLAVE_DESCARGAS = 'nexo.descargas';
let mirandoDescargas = false;
async function leerDescargas(hayClaveNueva = false) {
  if (mirandoDescargas || !Nube.estado.usuario) return;
  mirandoDescargas = true;
  try {
    let vistos = {}; try { vistos = JSON.parse(localStorage.getItem(LLAVE_DESCARGAS)) || {}; } catch { /* vacío */ }
    if (hayClaveNueva) for (const k in vistos) if (vistos[k] === 'clave') delete vistos[k];
    for (const f of await pdfDescargados(Object.keys(vistos))) {
      const claves = await clavesPdf(); let i = 0, lineas;
      try { lineas = await N.lineasDePdf(Uint8Array.from(atob(f.datos), (c) => c.charCodeAt(0)).buffer, () => claves[i++] ?? null, { paginas: 2, intentos: claves.length + 1 }); }
      catch (e) { if (/fetch|import|network|worker/i.test(e.message || '')) return; /* sin internet para el lector: a la próxima */ vistos[f.id] = /clave/i.test(e.message || '') ? 'clave' : 'no'; continue; }
      finally { localStorage.setItem(LLAVE_DESCARGAS, JSON.stringify(vistos)); }
      vistos[f.id] = N.deDescarga(S.get(), lineas) ? 'si' : 'no'; localStorage.setItem(LLAVE_DESCARGAS, JSON.stringify(vistos));
      await guardarNomina(lineas);
    }
  } finally { mirandoDescargas = false; }
  nominaFalta(N.pagosPendientes(S.get()).map((p) => p.fecha)); // si Juan lo dejó puesto, el programa lo trae de la página de Alsea
}
async function guardarNomina(lineas) {
  if (!N.deDescarga(S.get(), lineas)) return;
  await Nube.sincronizar(); // tal vez ya lo subió desde el celular
  const r = N.deDescarga(S.get(), lineas);
  if (!r) return;
  if (!r.reg) { await Nube.avisarme({ titulo: 'No pude leer bien el desprendible', texto: 'Los valores no me cuadran. Súbelo en Nómina y lo revisas conmigo.', url: '#nomina' }); return; }
  const d = S.guardarDesprendible(r.reg);
  await Nube.sincronizar();
  if (Date.now() - Date.parse(d.fechaPago) < 25 * 864e5) await Nube.avisarme({ ...N.avisoDesprendible(S.get(), d), url: '#nomina' });
}
if (enWidgetPC) alLeerNomina((t) => guardarNomina(N.renglones(t)).catch((e) => console.error('nomina', e)));
if (enWidgetPC) alAgregarClave(() => { leerExtractos().then(avisarCobros).catch((e) => console.error('extractos', e)); leerDescargas(true).catch((e) => console.error('descargas', e)); });
const vExtracto = (id) => (extractos.filas || !Nube.estado.usuario ? ExV.htmlExtracto(S.get(), (extractos.filas || []).find((f) => f.id === id)) : `<a class="volver" href="#correo">${ic('atras')} Correo</a><section class="card"><p class="muted">Cargando el extracto…</p></section>`);
montar.extracto = (id) => {
  if (Date.now() - extractos.t > 30000) traerExtractos(); // al llegar desde el aviso, lo que hay puede estar viejo
  if (!extractos.filas) return;
  const f = extractos.filas.find((x) => x.id === id);
  if (!f) return;
  const cambiar = async (cambios) => { Object.assign(f, cambios); render(); try { await Nube.guardarExtracto(f.id, cambios); } catch (e) { toast(e.message || String(e), null, 6000); } };
  const v = ExV.revisar(S.get(), f);
  const de = (lista, k) => v?.c[lista].find((m) => Ex.llave(m) === k);
  $$('[data-ex]').forEach((b) => { b.onclick = async () => {
    const q = b.dataset.ex, k = b.dataset.k, D = S.get();
    if (q === 'mio' || q === 'ajeno') {
      const antes = D.ajustes.extractosDe || {}, r = q === 'mio' ? 'si' : 'no';
      S.guardarAjustes({ extractosDe: { ...antes, [ExV.claveDe(f)]: r } });
      toast(r === 'si' ? 'Listo, es tuyo' : 'Listo, lo dejé aparte', () => { S.guardarAjustes({ extractosDe: antes }); render(); });
      return render();
    }
    if (q === 'tarjeta') return cambiar({ datos: { ...f.datos, tarjetaId: b.dataset.t } });
    if (q === 'no') { const antes = f.descartados || []; await cambiar({ descartados: [...antes, k] }); toast('Listo, no la anoto', () => cambiar({ descartados: antes })); return; }
    if (q === 'otra-vez') { b.disabled = true; try { await Nube.quitarExtracto(f.id); extractos.filas = extractos.filas.filter((x) => x !== f); location.hash = '#correo'; toast('En máximo 15 minutos lo vuelvo a traer', null, 5000); } catch (e) { b.disabled = false; toast(e.message || String(e), null, 6000); } return; }
    let m;
    if (q === 'anotar' || q === 'todas') {
      const nuevos = (q === 'todas' ? v.c.faltan : [de('faltan', k)]).filter(Boolean).map((x) => ({ id: uid(), ...Ex.paraAnotar(D, v.t, x) }));
      nuevos.forEach((x) => S.guardarMovimiento(x));
      toast(nuevos.length === 1 ? `Anotada: ${plata(nuevos[0].monto)} en ${categoria(nuevos[0].categoria).nombre}` : `Anoté ${nuevos.length} compras`, () => { nuevos.forEach((x) => S.borrarMovimiento(x.id)); render(); });
    } else if (q === 'corregir' && (m = de('parecidas', k))) { const antes = { ...m.mov }; S.guardarMovimiento({ ...antes, monto: Math.round(m.valor) }); toast(`Quedó en ${plata(m.valor)}`, () => { S.guardarMovimiento(antes); render(); }); }
    else if (q === 'mover' && (m = de('otras', k))) { const antes = { ...m.mov }; S.guardarMovimiento({ ...antes, metodo: 'tarjeta', tarjetaId: v.t.id, bolsillo: null, cuotas: m.cuotas }); toast(`Listo, quedó con la ${v.t.nombre}`, () => { S.guardarMovimiento(antes); render(); }); }
    else if (q === 'borrar' && (m = de('anuladas', k))) { const antes = { ...m.mov }; S.borrarMovimiento(antes.id); toast('Borrada', () => { S.guardarMovimiento({ ...antes, id: uid() }); render(); }); }
    render();
  }; });
};

montar.reportes = () => {
  if (!Nube.estado.usuario) return;
  const f = $('#rep-form');
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    try { const r = await Rp.crear(f.texto.value, { chat: A.vista() }); toast(`Reporte #${r.id} enviado a Claude`); vibrar(20); render(); }
    catch (er) { toast(er.message || String(er), null, 6000); b.disabled = false; }
  };
  const t = $('#rep-traer');
  if (t) t.onclick = async () => { t.disabled = true; await traerReportes(true); toast('Reportes al día'); render(); };
  traerReportes();
  // al verlos aquí, los ya revisados dejan de salir en Inicio
  const ids = Rp.porVer().map((r) => r.id);
  if (ids.length) Rp.marcarVistos(ids);
};

montar.correo = () => {
  const D = S.get();
  if (!D.ajustes.correo || !Nube.estado.usuario) {
    const b = $('[data-correo="activar"]');
    if (b) b.onclick = async () => { b.disabled = true; try { correo.llave = await Nube.correoLlave(); S.guardarAjustes({ correo: true }); traerCorreo(true); } catch (e) { toast(e.message || String(e), null, 6000); } render(); };
    return;
  }
  const ck = $('#correo-clave');
  const ponerLlave = (l) => { const cambio = !correo.llave || correo.llave.ultimo !== l.ultimo || correo.llave.modo !== l.modo; correo.llave = l; if (ck) ck.textContent = l.clave; return cambio; };
  if (correo.llave && ck) ck.textContent = correo.llave.clave;
  Nube.correoLlave().then((l) => { if (ponerLlave(l) && ruta().r === 'correo') render(); }).catch((e) => { if (ck) ck.textContent = e.message; });
  if (!correo.script) fetch(Nube.URL_SCRIPT_CORREO).then((r) => (r.ok ? r.text() : '')).then((t) => (correo.script = t)).catch(() => {});
  traerCorreo();
  // lo importante que ya viste aquí queda leído (se sigue viendo resaltado hasta que vuelvas a entrar)
  const nl = (correo.filas || []).filter((f) => f.accion === 'importante' && !f.leido).map((f) => f.id);
  if (nl.length) Nube.correosLeidos(nl).then(() => { (correo.filas || []).forEach((f) => { if (nl.includes(f.id)) f.leido = true; }); const g = correoGuardado(); if (g) localStorage.setItem(LLAVE_CORREO, JSON.stringify({ ...g, noLeidos: 0 })); marcarCorreoArriba(); }).catch(() => {});
  $$('[data-correo]').forEach((b) => { b.onclick = async () => {
    const q = b.dataset.correo;
    try {
      if (q === 'clave') { if (correo.llave) copiarTexto(correo.llave.clave); return; }
      if (q === 'script') { const t = correo.script || (await (await fetch(Nube.URL_SCRIPT_CORREO)).text()); copiarTexto(t); return; }
      b.disabled = true;
      if (q === 'traer') { correo.llave = await Nube.correoLlave(); await traerCorreo(true); toast('Correo al día'); }
      else if (q === 'nueva') { if (!confirm('¿Cambiar la clave? Tendrás que pegar la nueva en el script (ARIA_CLAVE).')) { b.disabled = false; return; } correo.llave = await Nube.correoLlave(true); toast('Clave nueva: pégala en el script como ARIA_CLAVE'); }
      else if (q === 'apagar') { if (!confirm('¿Apagar el correo en Aria? Para que el script deje de correr, en script.google.com ejecuta "desinstalar".')) { b.disabled = false; return; } S.guardarAjustes({ correo: false }); correo.filas = null; localStorage.removeItem(LLAVE_CORREO); }
    } catch (e) { toast(e.message || String(e), null, 6000); }
    render();
  }; });
  // cada cuenta: nombre, modo, si es mía, quitar
  $$('.cuenta-correo').forEach((el) => {
    const cu = el.dataset.cuenta, c = (correo.cuentas || []).find((x) => x.cuenta === cu);
    if (!c) return;
    const cambiar = async (cambios, aviso) => {
      try { await Nube.cambiarCuentaCorreo(cu, cambios); Object.assign(c, cambios); if (aviso) toast(aviso); } catch (e) { toast(e.message || String(e), null, 6000); }
      render();
    };
    const nom = el.querySelector('.cc-nombre');
    nom.onchange = () => { const v = nom.value.trim().slice(0, 30); if (v && v !== c.nombre) cambiar({ nombre: v }, `Ahora se llama ${v}`); };
    el.querySelectorAll('[data-cc-modo]').forEach((b) => (b.onclick = () => cambiar({ modo: b.dataset.ccModo }, `${c.nombre || cu}: ${MODOS_CORREO[b.dataset.ccModo].toLowerCase()}`)));
    el.querySelector('[data-cc-propia]').onchange = (e) => cambiar({ propia: e.target.checked });
    el.querySelector('[data-cc-quitar]').onclick = async () => {
      if (!confirm(`¿Quitar ${c.nombre || cu} de la lista? Para que deje de revisarse, en script.google.com con esa cuenta ejecuta "desinstalar". Si el script sigue andando, la cuenta vuelve a aparecer.`)) return;
      try { await Nube.quitarCuentaCorreo(cu); correo.cuentas = correo.cuentas.filter((x) => x.cuenta !== cu); } catch (e) { toast(e.message || String(e), null, 6000); }
      render();
    };
  });
  $$('[data-recuperar]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    try { await Nube.recuperarCorreo(b.dataset.recuperar); const f = correo.filas?.find((x) => x.id === b.dataset.recuperar); if (f) f.accion = 'recuperar'; toast('Vuelve a tu bandeja en máximo 15 minutos'); } catch (e) { toast(e.message || String(e), null, 6000); }
    render();
  }; });
};

// =====================================================================
// Resumen de la semana (el domingo)
// =====================================================================
function vResumen(lunes) {
  const D = S.get();
  const l = lunes && /^\d{4}-\d{2}-\d{2}$/.test(lunes) ? T.lunesDe(lunes) : Rs.lunesResumen();
  const r = Rs.resumenSemana(D, l);
  const h = (m) => T.duracion(Math.round(m));
  const maxCat = Math.max(1, ...r.cats.map((c) => c.v));
  const ICON = { plata: 'billetera', tarjeta: 'tarjeta', alerta: 'alerta', cobro: 'personas', tiempo: 'reloj', sueno: 'reloj', domicilios: 'moto' };
  return `
  <div class="mes-nav"><a class="icono" href="#resumen/${sumarDias(l, -7)}" aria-label="Semana anterior">${ic('atras')}</a><div class="centro"><h2>${Rs.tituloSemana(r)}</h2><small class="muted">Resumen de la semana</small></div>${sumarDias(l, 7) <= hoy() ? `<a class="icono" href="#resumen/${sumarDias(l, 7)}" aria-label="Semana siguiente">${ic('adelante')}</a>` : '<span class="icono"></span>'}</div>

  ${r.consejos.length ? `<section class="card consejos"><h3>${ic('chispa')} Lo que te digo</h3>${r.consejos.map((c) => `<p class="consejo c-${c.tipo}">${ic(ICON[c.tipo] || 'info')}<span>${esc(c.texto)}</span></p>`).join('')}</section>` : '<section class="card"><p class="muted">Semana tranquila: no tengo consejos. Sigue así.</p></section>'}

  ${!r.horarioNuevo && r.siguienteLunes > hoy() ? `<button class="alerta amarillo" data-horario-nuevo="${r.siguienteLunes}">${ic('alerta')}<span>Sube el horario de Domino's de la semana que viene. <b>Ponerlo</b></span></button>` : ''}

  <section class="card">
    <div class="fila"><h3>${ic('billetera')} Plata</h3><a class="chico" href="#movimientos">Movimientos ›</a></div>
    <div class="kpis"><div><small>Gastaste</small><b>${plata(r.total)}</b>${r.cambio != null ? `<small class="${r.cambio > 15 ? 'amarillo' : r.cambio < -10 ? 'verde' : 'muted'}">${r.cambio > 0 ? '+' : ''}${r.cambio} % vs la anterior</small>` : ''}</div>
      <div><small>Entró</small><b class="verde">${plata(r.ingresos)}</b>${r.picap ? `<small class="muted">Picap ${plataCorta(r.picap)}</small>` : ''}</div></div>
    ${r.cats.length ? `<div class="cats-sem">${r.cats.slice(0, 6).map((c) => `<div class="presu"><div class="fila chico"><span><i class="punto" style="background:${c.color}"></i> ${esc(c.nombre)}</span><span><b>${plataCorta(c.v)}</b>${c.cambio != null ? ` <span class="${c.cambio >= 30 ? 'amarillo' : 'muted'}">${c.cambio > 0 ? '+' : ''}${c.cambio} %</span>` : ''}</span></div>${barra(c.v / maxCat, c.color)}</div>`).join('')}</div>` : '<p class="muted chico">No anotaste gastos esta semana.</p>'}
    ${r.pagos.length ? `<p class="chico"><b>Pagos que vienen</b></p><div class="lista">${r.pagos.map(({ t, e }) => `<a class="item" href="#tarjeta/${t.id}"><span class="punto" style="background:${t.color}"></span><span class="txt"><b>${esc(t.nombre)}</b><small>${fechaRelativa(e.pago)}</small></span><span class="val">${plata(e.pendiente)}</span></a>`).join('')}</div>` : ''}
    ${r.abonos.length ? `<p class="chico verde">Te abonaron ${plata(sum(r.abonos, (a) => a.monto))} (${[...new Set(r.abonos.map((a) => a.persona))].map(esc).join(', ')}).</p>` : ''}
    ${r.teDeben ? `<p class="muted chico">Todavía te deben ${plata(r.teDeben)}.</p>` : ''}
  </section>

  <section class="card">
    <div class="fila"><h3>${ic('reloj')} Tiempo</h3><a class="chico" href="#semana">Semana ›</a></div>
    <p class="muted chico">Trabajaste <b>${T.duracion(r.abasto.trabajo)}</b> en Domino's.</p>
    ${r.metas.length ? `<div class="metas-sem">${r.metas.map((m) => `<div class="ms"><div class="fila chico"><span><i class="sw t-${m.k}"></i>${m.nombre}</span><span class="${m.hecho >= m.meta ? 'verde' : 'muted'}">${String(m.hecho).replace('.', ',')} de ${String(m.meta).replace('.', ',')} ${m.unidad}</span></div>${barra(m.meta ? m.hecho / m.meta : 0)}</div>`).join('')}</div>` : ''}
  </section>

  <a class="card enlace" href="#salud">
    <div class="fila"><h3>${ic('reloj')} Sueño</h3><span class="chico muted">Salud ›</span></div>
    ${r.sueno.vacio ? '<p class="muted chico">Sin datos del reloj esta semana.</p>' : `<div class="kpis"><div><small>Promedio</small><b class="${r.sueno.prom < r.sueno.meta - 30 ? 'amarillo' : ''}">${h(r.sueno.prom)}</b></div><div><small>Noches cortas</small><b>${r.sueno.cortas} de ${r.sueno.ns.length}</b></div><div><small>Te levantas</small><b>${T.hora12(r.sueno.despierta.mediana)}</b><small>±${Math.round(r.sueno.despierta.varia)} min</small></div>${r.sueno.estres != null ? `<div><small>Estrés</small><b>${Math.round(r.sueno.estres)}/100</b></div>` : ''}</div>`}
  </a>

  ${r.dm.pedidos ? `<a class="card enlace" href="#domicilios"><div class="fila"><h3>${ic('moto')} Domicilios</h3><span class="chico muted">›</span></div>
    <div class="kpis"><div><small>Pedidos</small><b>${r.dm.pedidos}</b></div><div><small>Min por pedido</small><b>${Math.round(r.dm.minPorPedido)}</b></div><div><small>Esperando</small><b>${minTxt(r.dm.esperaTotal)}</b></div></div></a>` : ''}`;
}
montar.resumen = () => {
  $('[data-horario-nuevo]')?.addEventListener('click', (e) => hojaHorario(e.currentTarget.dataset.horarioNuevo));
};

// Tarjetas pequeñas para Inicio: el resumen (domingo y lunes) y la noche de ayer
function cardsInicioExtra(D) {
  const out = [];
  // una sola vez: ofrecer el GPS
  if (D.ajustes.gps === undefined && U.disponible()) out.push(`<section class="card"><h3>${ic('moto')} ¿Enciendo el GPS?</h3>
    <p class="muted chico">Así sé dónde estás: el clima es el de tu sitio y las rutas de domicilios salen desde donde estás. Funciona mientras la app está abierta.</p>
    <div class="botones"><button class="btn primario" data-gps="si">Encender</button><button class="btn" data-gps="luego">Ahora no</button></div></section>`);
  const dia = new Date().getDay();
  if (dia === 0 || dia === 1) {
    const r = Rs.resumenSemana(D);
    out.push(`<a class="card enlace" href="#resumen"><div class="fila"><h3>${ic('grafico')} Resumen de la semana</h3><span class="chico muted">Ver ›</span></div>
      <p class="chico">Gastaste <b>${plata(r.total)}</b>${r.cambio != null ? ` (${r.cambio > 0 ? '+' : ''}${r.cambio} % vs la anterior)` : ''}${r.sueno.vacio ? '' : ` · dormiste ${T.duracion(Math.round(r.sueno.prom))} en promedio`}.</p>
      ${r.consejos[0] ? `<p class="muted chico">${esc(r.consejos[0].texto)}</p>` : ''}</a>`);
  }
  const dm = Dm.cargar();
  if (dm.actual) out.unshift(`<a class="card enlace fila" href="#domicilios"><div><small class="muted">Salida en curso</small><div class="grande">${dm.actual.pedidos.filter((p) => p.entregado).length}/${dm.actual.pedidos.length} entregados</div></div><div class="der">${ic('moto')}</div></a>`);
  return out.join('');
}

// ---------- arranque ----------
if (S.get().ajustes.gps) U.activar();
// si el GPS da una posición nueva con la pantalla de Aria abierta, cambia el sitio y el clima
U.alCambiar(() => { if ($('#hud-lugar')) hudClima(); });
// datos del reloj que llegan solos
Nube.alEstado(() => { traerDelReloj(); traerCorreo(); traerReportes(); A.aprender().then((n) => { if (n && ruta().r === 'ajustes') render(); }); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { traerDelReloj(); traerCorreo(); traerReportes(); A.aprender(); } });
// encender o apagar el GPS (desde Ajustes o la tarjeta de Inicio)
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-gps]');
  if (!b) return;
  if (b.dataset.gps === 'si') {
    b.disabled = true;
    const ok = await U.pedirPermiso();
    S.guardarAjustes({ gps: ok });
    if (ok) { U.activar(); toast('GPS encendido'); } else toast('El navegador no dio permiso: actívalo en los permisos del sitio', null, 5000);
  } else { S.guardarAjustes({ gps: false }); U.desactivar(); toast(b.dataset.gps === 'luego' ? 'Listo, lo puedes encender en Ajustes' : 'GPS apagado'); }
  render();
});
Nube.iniciar();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');

// Recordatorios con la app abierta: suenan aquí mismo a la hora exacta (el servidor revisa cada 5 minutos
// y manda el aviso con la app cerrada; los dos usan la misma etiqueta, así no salen repetidos).
let relojRec = [];
function programarRecordatorios() {
  relojRec.forEach(clearTimeout); relojRec = [];
  const ahora = Date.now();
  for (const r of S.get().recordatorios || []) {
    if (r.hecho || !r.hora || r.fecha !== hoy()) continue;
    const [h, m] = r.hora.split(':').map(Number);
    const t = new Date(); t.setHours(h, m || 0, 0, 0);
    const ms = t - ahora;
    if (ms >= 0 && ms < 12 * 3600e3) relojRec.push(setTimeout(() => sonarRecordatorio(r), ms));
  }
}
async function sonarRecordatorio(r) {
  if (document.hidden) return; // con la app en segundo plano avisa el servidor
  toast('⏰ ' + r.texto, null, 12000);
  try { navigator.vibrate?.([200, 100, 200]); } catch {}
  try {
    if (Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      reg?.showNotification('Aria te recuerda', { body: r.texto, icon: './icon-192.png', badge: './badge-96.png', tag: 'rec-' + r.id, data: { url: '#aria' } });
    }
  } catch {}
}
programarRecordatorios();
S.alCambiar(() => programarRecordatorios());
document.addEventListener('visibilitychange', () => { if (!document.hidden) programarRecordatorios(); });

// ---------- reportes de fallas para Claude (js/reportes.js) ----------
// Juan le dice a Aria (o escribe aquí) qué falla; Claude lo revisa cada pocas horas, arregla y publica.
const huellaReportes = () => Rp.guardados().filas.map((r) => `${r.id}${r.estado}${r.visto ? 1 : 0}`).join();
async function traerReportes(forzar = false) {
  const antes = huellaReportes();
  const filas = await Rp.traer(forzar);
  if (!filas || huellaReportes() === antes) return;
  const r = ruta().r;
  if ((r === 'reportes' || r === 'inicio') && !document.activeElement?.matches('input, textarea')) render();
}

// ---------- la moto (moto.js): mantenimiento, papeles y kilometraje ----------
const colorMoto = { rojo: 'rojo', amarillo: 'amarillo', verde: 'muted', nada: 'muted' };
function vMoto() {
  const D = S.get(), E = Mo.estado(D), K = Mo.kilometraje(D);
  const fila = (x) => `<div class="deseo">
    <div class="fila"><button class="txt" data-moto-info="${x.id}"><b>${esc(x.nombre)}</b><small class="${colorMoto[x.nivel]}">${esc(x.texto)}</small></button><button class="btn chico ${x.nivel === 'rojo' ? 'primario' : ''}" data-moto-hice="${x.id}">${x.papel ? 'Poner fecha' : `${ic('check')} Ya lo hice`}</button></div>
    ${x.pct !== null ? barra(x.pct, x.nivel === 'rojo' ? 'var(--rojo)' : x.nivel === 'amarillo' ? 'var(--amarillo)' : '') : ''}
  </div>`;
  const peso = { rojo: 0, amarillo: 1, verde: 2, nada: 3 };
  const resto = E.filter((x) => !x.papel).sort((a, b) => peso[a.nivel] - peso[b.nivel]);
  const hist = [...(D.moto || [])].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b._m || 0) - (a._m || 0));
  return `
  <div class="titulo-fila"><h1 class="titulo">Moto</h1><span class="tag">Pulsar N160</span></div>
  <section class="card"><div class="fila"><h3>${ic('moto')} Kilometraje</h3><button class="btn chico" data-moto-hice="km">Actualizar</button></div>
    <div class="cifra">${K ? `${K.estimado ? '≈ ' : ''}${Mo.kmTxt(K.hoy)}` : '—'}</div>
    <p class="muted chico">${K ? `Dijiste ${Mo.kmTxt(K.km)} el ${fechaBonita(K.fecha, { dia: true })}.${K.alDia ? ` Haces unos ${Math.round(K.alDia)} km al día.` : ' Cuando lo actualices otra vez, calculo cuánto andas al día y en qué fecha le toca cada cosa.'}` : 'Dime en cuántos kilómetros va y te aviso cuándo le toca cada cosa.'}</p></section>
  <section class="card deseos"><h3>${ic('lista')} Papeles</h3>${E.filter((x) => x.papel).map(fila).join('')}</section>
  <section class="card deseos"><h3>${ic('check')} Mantenimiento</h3>${resto.map(fila).join('')}<p class="muted chico">Toca un nombre para ver qué dice el manual y cambiar cada cuánto le toca.</p></section>
  <section class="card"><h3>${ic('info')} A la mano</h3><p class="chico"><b>Presión:</b> ${Mo.PRESION}</p><p class="chico"><b>Aceite:</b> SAE 20W50, JASO MA2, 1.250 ml. En las N160 de antes el manual dice 10W40: mira el tuyo.</p></section>
  <section class="card"><div class="fila"><h3>${ic('reloj')} Lo que le has hecho</h3><button class="btn chico" data-moto-hice="otro">${ic('mas')} Otro arreglo</button></div>
    ${hist.length ? `<div class="lista">${hist.slice(0, 40).map((x) => `<div class="item"><button class="txt" data-moto-editar="${esc(x.id)}"><b>${esc(x.que === 'km' ? 'Kilometraje' : Mo.cosa(x.que)?.nombre || x.nota || 'Otro arreglo')}</b><small>${fechaBonita(x.fecha, { dia: true })}${x.km ? ` · ${x.aprox ? '≈ ' : ''}${Mo.kmTxt(x.km)}` : ''}${x.vence ? ` · vence ${fechaBonita(x.vence, { dia: true })}` : ''}${x.nota && x.que !== 'otro' ? ` · ${esc(x.nota)}` : ''}</small></button><span class="val">${x.monto ? plata(x.monto) : ''}</span></div>`).join('')}</div>` : '<p class="muted chico">Todavía nada. También se lo puedes decir a Aria: "le cambié el aceite a la moto a los 12 mil".</p>'}</section>`;
}
function formMoto(que, reg = null) {
  const c = Mo.cosa(que), D = S.get(), antes = c?.papel ? Mo.estado(D).find((x) => x.id === que)?.fecha : null;
  const otroAno = antes && diasEntre(hoy(), antes) <= 60 ? `${Number(antes.slice(0, 4)) + 1}${antes.slice(4)}`.replace(/-02-29$/, '-02-28') : antes;
  formulario({
    titulo: que === 'km' ? 'Kilometraje de la moto' : c ? c.nombre : 'Otro arreglo',
    valores: reg || { vence: otroAno || hoy(), fecha: hoy() },
    campos: [
      ...(que === 'otro' ? [{ k: 'nota', label: '¿Qué le hiciste?', ph: 'Cambio de bombillo' }] : []),
      ...(c?.papel ? [{ k: 'vence', label: '¿Cuándo se vence?', tipo: 'fecha', ayuda: esc(c.info) }] : [{ k: 'km', label: que === 'km' ? '¿En cuántos kilómetros va?' : 'Kilometraje (opcional)', tipo: 'numero', min: 1, max: 400000, step: 1, ph: '12500' }, { k: 'fecha', label: 'Fecha', tipo: 'fecha' }]),
      ...(que === 'km' ? [] : [{ k: 'monto', label: 'Cuánto costó (opcional)', tipo: 'plata' }]),
      ...(que === 'km' || que === 'otro' ? [] : [{ k: 'nota', label: 'Nota (opcional)', ph: 'Taller, marca…' }]),
      ...(reg || que === 'km' ? [] : [{ k: 'gasto', label: 'Anotarlo también como gasto', tipo: 'check', ayuda: 'Se abre el gasto ya escrito para que escojas con qué pagaste.' }]),
    ],
    guardar: (v) => {
      if (que === 'otro' && !v.nota) return 'Escribe qué le hiciste';
      if (c?.papel && !reg && !antes && v.vence === hoy()) return 'Pon la fecha en que se vence';
      if (v.fecha > hoy()) return 'Esa fecha todavía no llega';
      if (v.gasto && !v.monto) return 'Falta cuánto costó';
      if (reg) { if (que === 'km' && !v.km) return 'Falta el kilometraje'; S.guardarMoto({ ...v, km: v.km || undefined, aprox: v.km === reg.km ? reg.aprox : undefined }); toast('Actualizado'); return; }
      const r = Mo.registro(S.get(), { que, ...v });
      if (r.error) return r.error;
      S.guardarMoto(r.x);
      toast('Anotado');
      if (v.gasto) setTimeout(() => hojaMovimiento({ linea: `${v.monto} moto ${c ? c.nombre : v.nota}` }), 350);
    },
    borrar: reg ? () => S.borrarMoto(reg.id) : null,
  });
}
function infoMoto(id) {
  const D = S.get(), c = Mo.cosa(id), x = Mo.estado(D).find((y) => y.id === id);
  if (!c.cada) { formMoto(id); return; }
  formulario({
    titulo: c.nombre, valores: { cada: x.cada },
    campos: [{ html: `<p class="chico">${esc(c.info)}</p>` }, { k: 'cada', label: '¿Cada cuántos kilómetros?', tipo: 'numero', min: 100, max: 100000, step: 100 }],
    guardar: (v) => {
      if (!(v.cada >= 100)) return 'Pon cada cuántos kilómetros';
      const m = S.get().ajustes.moto || {};
      S.guardarAjustes({ moto: { ...m, cada: { ...(m.cada || {}), [id]: v.cada } } });
      toast('Listo');
    },
  });
}
montar.moto = () => {
  $$('[data-moto-hice]').forEach((b) => (b.onclick = () => formMoto(b.dataset.motoHice)));
  $$('[data-moto-info]').forEach((b) => (b.onclick = () => infoMoto(b.dataset.motoInfo)));
  $$('[data-moto-editar]').forEach((b) => (b.onclick = () => { const x = (S.get().moto || []).find((y) => y.id === b.dataset.motoEditar); if (x) formMoto(x.que, x); }));
};

function vReportesInicio() {
  const ver = Rp.porVer();
  if (!ver.length) return '';
  const r = ver[0];
  const e = Rp.ESTADOS[r.estado] || {};
  return `<a class="card enlace" href="#reportes"><div class="fila"><h3>${ic('check')} ${r.estado === 'arreglado' ? 'Claude arregló lo que reportaste' : 'Sobre lo que reportaste'}</h3><span class="tag ${e.color || 'verde'}">${esc(e.nombre || r.estado)}</span></div>
    <p class="chico">${esc(r.respuesta || '')}</p>${ver.length > 1 ? `<p class="muted chico">y ${ver.length - 1} más</p>` : ''}${r.estado === 'arreglado' ? '<p class="muted chico">Si todavía lo ves igual, cierra la app y ábrela otra vez.</p>' : ''}</a>`;
}

function vReportes() {
  const filas = Rp.guardados().filas;
  const cab = `<a class="volver" href="#ajustes">${ic('atras')} Ajustes</a><h2 class="titulo">Reportes a Claude</h2>`;
  if (!Nube.estado.usuario) return `${cab}<section class="card"><p class="muted chico">Para mandar reportes primero entra con tu cuenta en <a href="#ajustes">Ajustes → Celular y PC</a>.</p></section>`;
  const cuando = (f) => (f ? fechaRelativa(new Date(f).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })) : '');
  const item = (r) => {
    const e = Rp.ESTADOS[r.estado] || {};
    return `<div class="item reporte"><span class="txt"><b>#${r.id} · ${esc(r.texto)}</b>
      ${r.respuesta ? `<small class="res">${esc(r.respuesta)}</small>` : ''}
      <small>${cuando(r.creado)}${r.version ? ` · arreglado en la versión ${esc(r.version)}` : ''}</small></span>
      <span class="val"><span class="tag ${e.color || 'verde'}">${esc(e.nombre || r.estado)}</span></span></div>`;
  };
  return `${cab}
  <section class="card"><h3>${ic('alerta')} ¿Algo falla?</h3>
    <p class="muted chico">Díselo a Aria ("Aria, está fallando…") o escríbelo aquí. Le llega a Claude con la versión, la pantalla y los últimos errores de este equipo. Lo revisa cada pocas horas entre 8 a. m. y 11 p. m., publica el arreglo y te llega un aviso.</p>
    <form class="form" id="rep-form"><div class="campo"><textarea name="texto" rows="3" maxlength="2000" placeholder="Qué estabas haciendo, qué esperabas y qué pasó" required></textarea></div>
    <button class="btn primario ancho">${ic('enviar')} Enviar a Claude</button></form></section>
  <section class="card"><div class="fila"><h3>Tus reportes</h3><button class="btn chico" id="rep-traer">Actualizar</button></div>
    ${filas.length ? `<div class="lista">${filas.map(item).join('')}</div>` : '<p class="muted chico">Todavía no has mandado ninguno.</p>'}</section>`;
}

// El primer dibujo va de último: abrir la app directo en una página (un aviso, un acceso) necesita todo lo de arriba ya definido
render();
