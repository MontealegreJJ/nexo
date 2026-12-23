// El widget del PC: una ventana de Aria (#tablero) con todo a la vista, para dejar en el escritorio.
// Aquí solo se arma el HTML con los datos; app.js pone el orbe, la voz y el refresco.
import { hoy, sumarDias, plata, plataCorta, esc, fechaRelativa } from './util.js';
import { BOLSILLOS } from './store.js';
import { ic } from './icons.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import * as G from './gastos.js';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const nombre = (x) => (['tarea', 'evento', 'turno'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo);
const caja = (clase, titulo, ir, cuerpo) => `<section class="card ${clase}"><a class="tab-t" href="${ir}"><h3>${titulo}</h3><span>›</span></a>${cuerpo}</section>`;
const nada = (t) => `<p class="muted chico">${t}</p>`;

function bPlata(D) {
  const L = G.plataLibre(D), per = hoy().slice(0, 7), R = F.resumenMes(D, per);
  if (!L) return caja('t-plata', 'Tu plata', '#inicio', nada('Dile a Aria cuánto tienes en Efectivo, Nequi y la Cuenta BBVA para ver tu plata aquí.'));
  return caja('t-plata', 'Tu plata', '#inicio', `<div class="tab-grande">${plata(L.caja)}</div>
    <div class="tab-bol">${BOLSILLOS.map((b) => `<div><small>${esc(b.corto || b.nombre)}</small><b>${plata(L.bolsillos[b.id] || 0)}</b></div>`).join('')}</div>
    <div class="desglose"><div><span>${L.quincena ? 'Libre hasta la quincena' : 'Libre los próximos 15 días'}</span><b class="${L.libre < 0 ? 'rojo' : 'verde'}">${plata(L.libre)}</b></div>
      <div><span>Gastado este mes</span><b>${plata(R.consumo)}</b></div></div>`);
}
function bPagos(D) {
  const ps = G.compromisos(D, sumarDias(hoy(), 20));
  return caja('t-pagos', 'Próximos pagos', '#plan', ps.length ? `<div class="tab-filas">${ps.slice(0, 6).map((p) => `<div><span>${esc(p.nombre)}<small class="${p.vencido ? 'rojo' : ''}">${p.vencido ? 'vencido' : fechaRelativa(p.fecha)}</small></span><b>${plata(p.monto)}</b></div>`).join('')}</div>${ps.length > 6 ? nada(`y ${ps.length - 6} más`) : ''}` : nada('Nada por pagar en 20 días.'));
}
function bTarjetas(D) {
  if (!D.tarjetas.length) return '';
  const tope = (D.ajustes.alertaPct || 80) / 100;
  return caja('t-tarjetas', 'Tarjetas', '#tarjetas', `<div class="tab-filas">${D.tarjetas.map((t) => {
    const e = F.estadoTarjeta(D, t), p = e.pctUsado;
    return `<div class="tab-tc"><span>${esc(t.nombre)}<small>${e.cupo ? `quedan ${plataCorta(e.disponible)}` : 'sin cupo anotado'}</small></span><b>${plata(e.usado)}</b>
      <div class="barra"><i style="width:${Math.min(100, Math.max(0, p * 100)).toFixed(1)}%;${p > 1 ? 'background:var(--rojo)' : p >= tope ? 'background:var(--amarillo)' : ''}"></i></div></div>`;
  }).join('')}</div>`);
}
function bDia(D) {
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === hoy()).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  const a = (D.turnos || []).length || (D.tareas || []).length || (D.eventos || []).length ? T.ahora(D) : null;
  const min = new Date().getHours() * 60 + new Date().getMinutes();
  const xs = (a?.dia?.bloques || []).filter((x) => !['libre', 'comida', 'traslado'].includes(x.tipo) && !(x.tipo === 'sueno' && x.antes) && x.ib > min);
  return caja('t-dia', 'Tu día', '#semana', `${xs.length ? `<div class="tab-dia">${xs.slice(0, 7).map((x) => `<p class="t-${x.tipo}${x === a.actual ? ' ya' : ''}"><i class="sw"></i><span>${x === a.actual ? 'Ahora' : T.hora12(x.ra)}</span><b>${esc(nombre(x))}</b>${x === a.actual ? `<small>hasta ${T.hora12(x.rb)}</small>` : ''}</p>`).join('')}</div>` : nada('Nada más planeado hoy.')}
    ${recs.length ? `<div class="tab-recs">${recs.slice(0, 4).map((r) => `<p>${ic('reloj')}<span>${r.hora ? T.hora12(T.hm(r.hora)) : ''}</span> ${esc(r.texto)}</p>`).join('')}</div>` : ''}`);
}
function bTurnos(D) {
  const h = hoy(), l = T.lunesDe(h);
  const de = (f) => (D.turnos || []).filter((t) => t.fecha === f && (t.tipo || 'dominos') === 'dominos')[0];
  return caja('t-turnos', "Turnos de Domino's", '#semana', `<div class="tab-sem">${DIAS.map((d, i) => { const f = sumarDias(l, i), t = de(f); return `<div class="${f === h ? 'hoy' : f < h ? 'paso' : ''}${t ? ' si' : ''}"><small>${d}</small><b>${Number(f.slice(8))}</b><span>${t ? T.rango(T.hm(t.ini), T.hm(t.finReal || t.fin)) : '—'}</span></div>`; }).join('')}</div>`);
}
function bConsejos(D) {
  const cs = F.consejos(D).slice(0, 3);
  return cs.length ? `<section class="card consejos t-consejos"><h3><i class="orbe-mini"></i> Aria te recomienda</h3>${cs.map((c) => `<a class="consejo ${c.nivel}" ${c.ir ? `href="${c.ir}"` : ''}><i></i><span>${esc(c.texto)}</span></a>`).join('')}</section>` : '';
}

/** Lo mismo, en corto, para la página de Aria en el PhoneBox (la manda el programa del widget; ver pc/). */
export function datosPanel(D) {
  const h = hoy(), L = G.plataLibre(D), hm = (x) => T.hora12(x);
  let sigue = null;
  try { const a = T.ahora(D), x = a.actual || a.siguientes[0]; if (x) sigue = `${nombre(x)} · ${x === a.actual ? 'hasta ' + hm(x.rb) : hm(x.ra)}`; } catch { /* sin plan */ }
  const t = (D.turnos || []).filter((x) => x.fecha >= h && (x.tipo || 'dominos') === 'dominos').sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  return {
    plata: L ? plata(L.caja) : '', libre: L ? plata(L.libre) : '', falta: !!L && L.libre < 0, plazo: L?.quincena ? 'hasta la quincena' : 'los próximos 15 días',
    sigue: sigue || '', turno: t ? `${fechaRelativa(t.fecha)} · ${T.rango(T.hm(t.ini), T.hm(t.finReal || t.fin))}` : '',
    pagos: G.compromisos(D, sumarDias(h, 20)).slice(0, 3).map((p) => ({ n: p.nombre, m: plata(p.monto), c: p.vencido ? 'vencido' : fechaRelativa(p.fecha), v: !!p.vencido })),
  };
}

/** extra: tarjetas que arma app.js (sugerencia, correo, reportes). */
export const htmlDatos = (D, extra = '') => [bPlata(D), bDia(D), bPagos(D), bTarjetas(D), extra, bConsejos(D), bTurnos(D)].join('');
