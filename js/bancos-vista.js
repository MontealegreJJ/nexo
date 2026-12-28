// "¿Anoto esto?": lo que avisaron los bancos por correo y no está anotado. La lógica está en bancos.js.
import { esc, plata, fechaBonita } from './util.js';
import { decir } from './bancos.js';
import { categoria } from './store.js';

const SI = { gasto: 'Anotar', ingreso: 'Anotar', pago: 'Anotar', traslado: 'Anotar', abono: 'Anotar abono', fijo: 'Marcar pagado', anula: 'Quitar la compra' };

export function cardInicio(ps) {
  if (!ps.length) return '';
  return `<a class="card enlace" href="#movs"><div class="fila"><h3>¿Anoto esto?</h3><span class="tag amarillo">${ps.length}</span></div>
    <p class="chico">${esc(decir(ps[0]))}${ps.length > 1 ? ` <span class="muted">y ${ps.length - 1} más</span>` : ''}</p></a>`;
}

function fila(p) {
  const b = (q, txt, m = '') => `<button type="button" class="btn chico ${m}" data-mv="${q}" data-k="${esc(p.k)}"`;
  const entra = p.clase === 'ingreso' || (p.clase === 'abono' && p.sub === 'meDeben');
  const det = [p.clase === 'gasto' ? categoria(p.categoria).nombre : '', p.clase === 'fijo' ? 'Gasto fijo' : p.con, `${fechaBonita(p.fecha)}, ${p.hora}`].filter(Boolean).map(esc).join(' · ');
  const si = p.falta
    ? `<p class="chico">${p.falta === 'plastico' ? '¿Es la de crédito o la de tu cuenta?' : '¿De dónde salió?'}</p><div class="botones">${p.opciones.map((o) => `${b('si', '', 'primario')} data-op="${esc(o.id)}">${esc(o.nombre)}</button>`).join('')}</div><div class="botones">`
    : `<div class="botones">${b('si', '', 'primario')}>${SI[p.clase]}</button>`;
  return `<section class="card" data-mov-correo="${esc(p.k)}"><div class="fila"><b>${esc(p.titulo)}</b><b>${entra ? '+' : ''}${plata(p.valor)}</b></div>
    <p class="muted chico">${det}</p>${p.clase === 'fijo' && Math.abs(p.antes - p.valor) > 1 ? `<p class="chico">Lo tenías en ${plata(p.antes)}: queda en ${plata(p.valor)}.</p>` : ''}
    ${si}${p.clase === 'gasto' || p.clase === 'ingreso' ? `${b('cambiar')}>Cambiar</button>` : ''}${b('no')}>No</button></div></section>`;
}

export function html(ps) {
  const faciles = ps.filter((p) => !p.falta && p.clase !== 'anula');
  return `<a class="volver" href="#inicio">Inicio</a><section class="card"><h3>¿Anoto esto?</h3>
    <p class="muted chico">${ps.length ? 'Lo avisaron tus bancos por correo y no lo tienes anotado. No guardo nada hasta que toques.' : 'No hay nada por anotar. Cuando un banco avise de un pago, sale aquí.'}</p>
    ${faciles.length > 1 ? `<div class="botones"><button type="button" class="btn primario" data-mv="todos">Anotar los ${faciles.length}</button></div>` : ''}</section>${ps.map(fila).join('')}`;
}
