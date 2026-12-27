// El centro de mando (página de Inicio): el orbe en la mitad, tu día de 24 horas alrededor y paneles con tus datos.
// Aquí solo se arma el HTML. El PC y el celular usan los mismos paneles; css/app.css los acomoda distinto en cada uno.
import { hoy, sumarDias, plata, plataCorta, esc, fechaRelativa, fechaBonita } from './util.js';
import { BOLSILLOS, categoria } from './store.js';
import { ic } from './icons.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import * as G from './gastos.js';
import * as Mo from './moto.js';
import * as Ap from './aparatos.js';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const f1 = (n) => Number(n).toFixed(1);
const cl = (n, a, b) => Math.min(b, Math.max(a, n));
export const nombreBloque = (x) => (['tarea', 'evento', 'turno', 'comida', 'traslado'].includes(x.tipo) ? x.titulo : T.TIPOS[x.tipo]?.nombre || x.titulo);
// En el celular los paneles van en tres pestañas; en el PC se ven todos a la vez.
export const PESTANAS = [['hoy', 'Hoy', 'reloj'], ['plata', 'Plata', 'billetera'], ['yo', 'Yo y la moto', 'corazon']];
const TAB = { dia: 'hoy', turnos: 'hoy', pagos: 'hoy', aria: 'hoy', sueno: 'yo', moto: 'yo', picap: 'yo', aparatos: 'yo' };
const tab = (id) => `en-${TAB[id] || 'plata'}`;
const pan = (id, titulo, ir, cuerpo, clase = '') => `<section class="card pan p-${id} ${tab(id)} ${clase}"><a class="pan-t" href="${ir}"><h3>${titulo}</h3><i>›</i></a>${cuerpo}</section>`;
const nada = (t) => `<p class="muted chico">${t}</p>`;
const barra = (p, color = '') => `<div class="barra"><i style="width:${f1(cl(p * 100, 0, 100))}%;${color ? `background:${color}` : ''}"></i></div>`;

/** Medidor redondo: qué parte de 1 va llena, con un texto en el centro. */
export function anillo(p, txt, color = 'var(--p1)') {
  const L = 2 * Math.PI * 24, x = cl(Number(p) || 0, 0, 1) * L;
  return `<svg class="anillo" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28.5" class="an-m"/><circle cx="30" cy="30" r="24" class="an-f"/>
    ${x > 0 ? `<circle cx="30" cy="30" r="24" class="an-v" style="stroke:${color}" stroke-dasharray="${f1(x)} ${f1(L)}" transform="rotate(-90 30 30)"/>` : ''}<text x="30" y="34">${esc(txt)}</text></svg>`;
}
const pct = (p) => `${Math.round((Number(p) || 0) * 100)}%`;

/** Barras verticales. vs: [{v, l, t, on}] (valor, letra de abajo, texto al pasar el mouse, resaltada). */
export function barras(vs, { alto = 74, meta = 0 } = {}) {
  const max = Math.max(1, meta, ...vs.map((x) => x.v));
  return `<div class="bars" style="--alto:${alto}px">${meta ? `<u style="bottom:${f1((meta / max) * 100)}%"></u>` : ''}${vs.map((x) => `<div class="${x.on ? 'on' : ''}" title="${esc(x.t || '')}"><i style="height:${f1((x.v / max) * 100)}%"></i></div>`).join('')}</div>
    <div class="bars-l">${vs.map((x) => `<small class="${x.on ? 'on' : ''}">${esc(x.l)}</small>`).join('')}</div>`;
}

// ---------- alrededor del orbe: las 24 horas de hoy ----------
const punto = (r, min) => { const a = (min / 1440) * 2 * Math.PI - Math.PI / 2; return [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; };
function arco(r, a, b) {
  const [x1, y1] = punto(r, a), [x2, y2] = punto(r, Math.min(b, a + 1439));
  return `M${f1(x1)} ${f1(y1)}A${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${f1(x2)} ${f1(y2)}`;
}
export function aroDia(bloques, ahora) {
  const marcas = [...Array(96)].map((_, i) => { const g = i % 4 === 0, [x1, y1] = punto(196, i * 15), [x2, y2] = punto(g ? 189 : 193, i * 15); return `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" class="${g ? 'ad-h' : 'ad-m'}"/>`; }).join('');
  const arcos = (bloques || []).filter((x) => x.tipo !== 'libre').map((x) => ({ ...x, a: cl(x.ia, 0, 1440), b: cl(x.ib, 0, 1440) })).filter((x) => x.b - x.a >= 5)
    .map((x) => `<path d="${arco(181, x.a + 2, Math.max(x.a + 4, x.b - 2))}" class="ad-b ad-${esc(x.tipo)}${x.a <= ahora && ahora < x.b ? ' ya' : ''}"><title>${esc(nombreBloque(x))}: ${T.hora12(x.a)} a ${T.hora12(x.b % 1440)}</title></path>`).join('');
  const [ax, ay] = punto(172, ahora), [bx, by] = punto(199, ahora);
  const horas = [[0, '12am'], [360, '6am'], [720, '12m'], [1080, '6pm']].map(([m, t]) => { const [x, y] = punto(164, m); return `<text x="${f1(x)}" y="${f1(y + 4)}">${t}</text>`; }).join('');
  return `<svg class="aro-dia" viewBox="0 0 400 400" role="img" aria-label="Tu día de 24 horas"><circle cx="200" cy="200" r="181" class="ad-f"/>${marcas}${arcos}${horas}<path d="M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}" class="ad-aguja"/><circle cx="${f1(ax)}" cy="${f1(ay)}" r="4" class="ad-punta"/></svg>
    <i class="giro g1" aria-hidden="true"></i><i class="giro g2" aria-hidden="true"></i>`;
}

// ---------- la regla de arriba (solo PC): el mes, con turnos y pagos ----------
function regla(D, proximos) {
  const h = hoy(), per = h.slice(0, 7), n = new Date(Number(per.slice(0, 4)), Number(per.slice(5)), 0).getDate();
  const pagos = new Map(proximos.map((p) => [p.fecha, p.nombre])), turnos = new Set((D.turnos || []).filter((t) => (t.tipo || 'dominos') === 'dominos').map((t) => t.fecha));
  return [...Array(n)].map((_, i) => {
    const f = `${per}-${String(i + 1).padStart(2, '0')}`, q = [turnos.has(f) ? 'Turno' : '', pagos.has(f) ? 'Pago: ' + pagos.get(f) : ''].filter(Boolean).join(' · ');
    return `<div class="${f === h ? 'hoy' : f < h ? 'paso' : ''}${turnos.has(f) ? ' tu' : ''}${pagos.has(f) ? ' pa' : ''}" title="${esc(q)}">${String(i + 1).padStart(2, '0')}</div>`;
  }).join('');
}

// ---------- paneles ----------
function pPlata({ D, R, caja, bols, porDia }) {
  if (caja === null) return pan('plata', 'Tu plata', '#movimientos', `<small class="muted">Te queda este mes</small><div class="cifra ${R.queda < 0 ? 'rojo' : ''}">${plata(R.queda)}</div>
    <button class="btn chico primario" data-cuadrar-plata>${ic('billetera')} Poner cuánto tengo</button>`);
  const L = G.plataLibre(D), total = Math.max(1, BOLSILLOS.reduce((s, b) => s + Math.max(0, bols[b.id]), 0));
  return pan('plata', 'Tu plata', '#movimientos', `<div class="cifra ${caja < 0 ? 'rojo' : ''}" data-cuenta="caja" data-v="${Math.round(caja)}">${plata(caja)}</div>
    <div class="medidores">${BOLSILLOS.map((b) => `<div class="b-${b.id}">${anillo(Math.max(0, bols[b.id]) / total, pct(Math.max(0, bols[b.id]) / total))}<small>${esc(b.corto || b.nombre)}</small><b class="${bols[b.id] < 0 ? 'rojo' : ''}">${plata(bols[b.id])}</b></div>`).join('')}</div>
    <div class="desglose">${L ? `<div><span>Libre ${L.quincena ? 'hasta la quincena' : 'los próximos 15 días'}</span><b class="${L.libre < 0 ? 'rojo' : 'verde'}">${plata(L.libre)}</b></div>` : ''}${porDia ? `<div><span>Puedes gastar al día</span><b>≈ ${plataCorta(porDia)}</b></div>` : ''}</div>
    <div class="bols-acc"><button class="btn chico" data-mover-plata>Mover plata</button><button class="btn chico" data-cuadrar-plata>Cuadrar</button></div>`);
}
function pGastos({ D, R }) {
  const h = hoy(), por = {};
  for (const m of D.movimientos) if (m.tipo === 'gasto' && !m.previa && !m.ajuste) por[m.fecha] = (por[m.fecha] || 0) + (Number(m.monto) || 0);
  const vs = [...Array(14)].map((_, i) => { const f = sumarDias(h, i - 13); return { v: por[f] || 0, l: String(Number(f.slice(8))), t: `${fechaBonita(f, { dia: true })}: ${plata(por[f] || 0)}`, on: f === h }; });
  const cats = Object.entries(R.porCategoria || {}).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return pan('gastos', 'Gastos, 14 días', '#movimientos', `${barras(vs)}<div class="desglose"><div><span>Este mes</span><b>${plata(R.consumo)}</b></div>${cats.map(([c, v]) => `<div><span>${esc(categoria(c).nombre)}</span><b>${plataCorta(v)}</b></div>`).join('')}</div>`);
}
function pPagos({ proximos }) {
  return pan('pagos', 'Próximos pagos', '#plan', proximos.length ? `<div class="lista">${proximos.slice(0, 5).map((p) => `<div class="item"><span class="punto" style="background:${p.color || 'var(--muted)'}"></span>
    <a class="txt" ${p.ir ? `href="${p.ir}"` : ''}><b>${esc(p.nombre)}</b><small class="${p.vencido ? 'rojo' : ''}">${p.vencido ? 'vencido · ' : ''}${fechaRelativa(p.fecha)}</small></a><span class="val">${plata(p.monto)}</span>
    ${p.fijo ? `<button class="icono" data-pagar-fijo="${p.fijo}" aria-label="Marcar ${esc(p.nombre)} como pagado" title="Ya lo pagué">${ic('check')}</button>` : ''}</div>`).join('')}</div>${proximos.length > 5 ? nada(`y ${proximos.length - 5} más`) : ''}` : nada('No tienes pagos cerca.'));
}
function pDia({ D, ya }) {
  const h = hoy(), min = new Date().getHours() * 60 + new Date().getMinutes();
  const xs = (ya?.dia?.bloques || []).filter((x) => !['libre', 'comida', 'traslado'].includes(x.tipo) && !(x.tipo === 'sueno' && x.antes) && x.ib > min).slice(0, 5);
  const recs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === h).sort((a, b) => (a.hora || '').localeCompare(b.hora || '')).slice(0, 3);
  return pan('dia', 'Tu día', '#semana', `${xs.length ? `<div class="linea-t">${xs.map((x) => `<p class="${x === ya.actual ? 'ya' : ''}"><span>${x === ya.actual ? 'Ahora' : T.hora12(x.ra)}</span><b>${esc(nombreBloque(x))}</b>${x === ya.actual ? `<small>hasta ${T.hora12(x.rb)}</small>` : ''}</p>`).join('')}</div>` : nada('Nada más planeado hoy.')}
    ${recs.length ? `<div class="linea-t recs">${recs.map((r) => `<p><span>${r.hora ? T.hora12(T.hm(r.hora)) : ''}</span><b>${esc(r.texto)}</b></p>`).join('')}</div>` : ''}`);
}
function pTarjetas({ D }) {
  if (!D.tarjetas.length) return pan('tarjetas', 'Tarjetas', '#tarjetas', nada('Agrega tus tarjetas para ver cuánto cupo te queda.'));
  const tope = (D.ajustes.alertaPct || 80) / 100;
  return pan('tarjetas', 'Tarjetas', '#tarjetas', `<div class="medidores tcs">${D.tarjetas.map((t) => { const e = F.estadoTarjeta(D, t), p = e.pctUsado || 0;
    return `<a href="#tarjeta/${t.id}">${anillo(p, e.cupo ? pct(p) : '—', p > 1 ? 'var(--rojo)' : p >= tope ? 'var(--amarillo)' : t.color)}<small>${esc(t.nombre)}</small><b>${e.cupo ? plataCorta(e.disponible) : plataCorta(e.usado)}</b><small>${e.cupo ? 'libres' : 'usados'}</small></a>`; }).join('')}</div>`);
}
function pAria({ cons, al }) {
  const xs = [...al.filter((a) => a.nivel === 'rojo'), ...cons, ...al.filter((a) => a.nivel !== 'rojo')].slice(0, 4);
  return xs.length ? `<section class="card pan p-aria ${tab('aria')} consejos"><h3>Aria te recomienda</h3>${xs.map((c) => `<a class="consejo ${c.nivel}" ${c.ir ? `href="${c.ir}"` : ''}><i></i><span>${esc(c.texto)}</span></a>`).join('')}</section>` : '';
}
function pTurnos({ D }) {
  const h = hoy(), l = T.lunesDe(h);
  return pan('turnos', "Turnos de Domino's", '#semana', `<div class="sem7">${DIAS.map((d, i) => { const f = sumarDias(l, i), t = (D.turnos || []).find((x) => x.fecha === f && (x.tipo || 'dominos') === 'dominos');
    return `<div class="${f === h ? 'hoy' : f < h ? 'paso' : ''}${t ? ' si' : ''}"><small>${d}</small><b>${Number(f.slice(8))}</b><span>${t ? `${T.hora12(T.hm(t.ini)).replace(/:00| [ap]\. ?m\./g, '')}–${T.hora12(T.hm(t.finReal || t.fin)).replace(/:00| [ap]\. ?m\./g, '')}` : '·'}</span></div>`; }).join('')}</div>`);
}
function pSueno({ D }) {
  const h = hoy(), meta = (D.ajustes?.tiempo?.sueno || 7.5) * 60, de = (f) => (D.noches || []).find((x) => x.fecha === f)?.min || 0;
  const vs = [...Array(7)].map((_, i) => { const f = sumarDias(h, i - 6), m = de(f); return { v: m, l: DIAS[(new Date(f + 'T12:00').getDay() + 6) % 7][0], t: m ? `${fechaBonita(f, { dia: true })}: ${T.duracion(m)}` : '', on: f === h }; });
  if (!vs.some((x) => x.v)) return pan('sueno', 'Sueño', '#salud', nada('Conecta el reloj en Salud para verlo aquí.'), 'medio');
  const u = [...vs].reverse().find((x) => x.v);
  return pan('sueno', 'Sueño', '#salud', `<div class="grande ${u.v < meta - 30 ? 'amarillo' : ''}">${T.duracion(u.v)}</div>${barras(vs, { alto: 44, meta })}`, 'medio');
}
function pMoto({ D }) {
  const K = Mo.kilometraje(D), E = Mo.estado(D), u = Mo.urgentes(D)[0], a = E.find((x) => x.id === 'aceite');
  if (!K && !u) return pan('moto', 'Moto', '#moto', nada('Dile a Aria en cuántos kilómetros va.'), 'medio');
  return pan('moto', 'Moto', '#moto', `<div class="medidores uno"><div>${anillo(a.pct || 0, a.pct !== null ? pct(a.pct) : '—', a.nivel === 'rojo' ? 'var(--rojo)' : a.nivel === 'amarillo' ? 'var(--amarillo)' : undefined)}<small>aceite usado</small></div><div class="izq"><b>${K ? Mo.kmTxt(K.hoy) : ''}</b><small class="${u ? u.nivel : ''}">${u ? `${esc(u.nombre)}: ${esc(u.texto)}` : 'Al día'}</small></div></div>`, 'medio');
}
const ICONO = { reloj: 'reloj', celular: 'telefono', casa: 'mic', pc: 'grafico' };
export function pAparatos({ aparatos }) {
  const xs = Ap.estado(aparatos).filter((x) => x.estado !== 'nunca');
  if (!xs.length) return '';
  const corto = (m) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`);
  const como = (x) => (x.estado === 'prendido' ? 'Prendido' : x.estado === 'apagado' ? `Se apagó hace ${corto(x.min)}` : `Sin señal hace ${corto(x.min)}`);
  const donde = (x) => { const t = x.donde ? x.donde[0].toUpperCase() + x.donde.slice(1) + (x.desde >= 60 ? `, hace ${corto(x.desde)}` : '') : ''; return x.lat != null ? `<a href="https://www.google.com/maps?q=${Number(x.lat)},${Number(x.lon)}" target="_blank" rel="noopener">${esc(t || 'Ver en el mapa')}</a>` : esc(t); };
  return `<section class="card pan p-aparatos ${tab('aparatos')}"><h3>Tus aparatos</h3><div class="aps">${xs.map((x) => `<div class="ap ${x.estado}">${ic(ICONO[x.id])}<div><b>${x.nombre}</b><small>${como(x)}</small>${x.donde || x.lat != null ? `<small class="ap-d">${donde(x)}</small>` : ''}</div>
    ${x.bateria == null ? '' : `<span class="ap-b ${x.bateria <= 15 && !x.cargando ? 'rojo' : x.bateria <= 30 && !x.cargando ? 'amarillo' : ''}">${x.cargando ? ic('rayo') : ''}${x.bateria}%</span>`}</div>`).join('')}</div></section>`;
}
function pMes({ R }) {
  const xs = [['Ingresos', R.ingresos, 'var(--verde)'], ['Efectivo, Nequi y cuenta', R.directo], ['Gastos fijos', R.fijosDirectos], ['Tarjetas', R.pagoTarjetas]], max = Math.max(1, ...xs.map((x) => x[1]));
  return pan('mes', 'El mes', '#movimientos', `<div class="flujo">${xs.map(([n, v, c]) => `<div><span>${n}</span><b>${plata(v)}</b>${barra(v / max, c)}</div>`).join('')}</div>
    <p class="muted chico">Terminas el mes con ≈ <b class="${R.queda < 0 ? 'rojo' : ''}">${plata(R.queda)}</b> antes de comida y gasolina.${R.siguiente > 0 ? ` El próximo mes ya debes <b>${plata(R.siguiente)}</b> en tarjetas.` : ''}</p>${R.sueldo ? `<p class="muted chico"><a href="#nomina">Sueldo: van <b>${plata(R.sueldo.recibido)}</b> de ≈ ${plataCorta(R.sueldo.esperado)} ›</a></p>` : ''}`);
}
const pPresupuesto = ({ R }, colorPct) => (R.presupuesto.length ? pan('presu', 'Presupuesto', '#plan', `<div class="flujo">${R.presupuesto.slice(0, 5).map((p) => `<div><span>${esc(categoria(p.cat).nombre)}</span><b>${plataCorta(p.gastado)} de ${plataCorta(p.tope)}</b>${barra(p.pct, colorPct(p.pct))}</div>`).join('')}</div>`) : '');
const pMetas = ({ D }) => (D.metas || []).map((m) => { const P = F.planAhorro(D, m); return pan('meta', esc(m.nombre), '#plan', `<div class="medidores uno"><div>${anillo(P.pct, pct(P.pct))}</div><div class="izq"><b>${plataCorta(P.ahorrado)}</b><small>de ${plataCorta(m.objetivo)}${P.esteMes.falta ? `. Este mes guarda ${plata(P.esteMes.falta)}` : ''}</small></div></div>`, 'medio'); }).join('');
const pDeudas = ({ meDeben, debo }) => (meDeben || debo ? pan('deudas', 'Deudas', '#deudas', `<div class="desglose"><div><span>Te deben</span><b class="verde">${plata(meDeben)}</b></div><div><span>Debes</span><b>${plata(debo)}</b></div></div>`, 'medio') : '');
const pPicap = ({ pic }) => (pic.ganado || pic.gasolina ? pan('picap', 'Picap este mes', '#movimientos', `<div class="desglose"><div><span>Ganado</span><b class="verde">${plataCorta(pic.ganado)}</b></div><div><span>Gasolina</span><b>${plataCorta(pic.gasolina)}</b></div><div><span>Neto</span><b class="${pic.neto < 0 ? 'rojo' : ''}">${plataCorta(pic.neto)}</b></div></div>`, 'medio') : '');

/** X: lo que calcula vInicio (app.js) más textos ya armados: sub (última charla), avisos, ultimos, estado, hora, lugar. */
export function html(X) {
  const { caja, ya } = X, min = new Date().getHours() * 60 + new Date().getMinutes(), s = ya && (ya.actual || ya.siguientes[0]);
  return `<div class="mando" id="mando" data-tab="${X.tab || 'hoy'}">
    <div class="m-regla" id="m-regla" aria-hidden="true">${regla(X.D, X.proximos)}</div>
    <div class="m-col" id="m-izq">${pPlata(X)}${pGastos(X)}${pPagos(X)}</div>
    <section class="m-centro">
      <div class="m-orbe" id="m-orbe"><div id="m-dia24">${aroDia(ya?.dia?.bloques, min)}</div>
        <div id="m-hud"><div class="hud-dato i1"><small>${esc(X.fecha)}</small><b id="hud-hora">${X.hora}</b></div>
          <div class="hud-dato d1"><small id="hud-lugar">${esc(X.lugar)}</small><b id="hud-clima">…</b></div>
          <div class="hud-dato i2"><small>Disponible</small><b>${caja !== null ? plata(caja) : '—'}</b></div>
          <div class="hud-dato d2"><small>${ya?.actual ? 'Ahora' : 'Sigue'}</small><b>${s ? `${esc(nombreBloque(s))} · ${T.hora12(ya.actual ? s.rb : s.ia)}` : '—'}</b></div></div></div>
      <small class="m-estado" id="aria-estado">${X.estado}</small>
      <div class="subtitulos" id="aria-sub" aria-live="polite">${X.sub}</div>
      <form class="tab-form" id="aria-form" autocomplete="off"><input id="aria-txt" placeholder="Escribe: 25k almuerzo nu" enterkeyhint="send" aria-label="Escríbele a Aria"><button type="button" class="btn m-mas-b" data-anotar aria-label="Anotar a mano" title="Anotar a mano">${ic('mas')}</button><button class="btn primario" aria-label="Enviar">${ic('enviar')}</button></form>
      <a class="m-uso" id="m-uso" href="#ajustes" title="Lo que queda de Claude y de la voz">${X.uso || ''}</a>
      <div class="m-avisos" id="m-avisos">${X.avisos}</div>
      <nav class="m-tabs" id="m-tabs" aria-label="Qué ver">${PESTANAS.map(([k, n, i]) => `<button type="button" data-mtab="${k}" aria-pressed="${k === (X.tab || 'hoy')}">${ic(i)}<span>${n}</span></button>`).join('')}</nav>
      <div class="m-tiles" id="m-tiles">${pTurnos(X)}${pSueno(X)}${pMoto(X)}${pAparatos(X)}</div>
    </section>
    <div class="m-col" id="m-der">${pDia(X)}${pTarjetas(X)}${pAria(X)}</div>
    <div class="m-mas" id="m-mas">${pMes(X)}${pPresupuesto(X, X.colorPct)}${pMetas(X)}${pDeudas(X)}${pPicap(X)}${X.ultimos ? pan('ultimos', 'Últimos movimientos', '#movimientos', `<div class="lista">${X.ultimos}</div>`) : ''}</div>
  </div>`;
}
/** Lo que se repinta cuando cambian los datos: todo menos la charla y lo que está escribiendo. */
export const PARTES = ['m-regla', 'm-izq', 'm-der', 'm-mas', 'm-tiles', 'm-uso', 'm-avisos', 'm-dia24'];
