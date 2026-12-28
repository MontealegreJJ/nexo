// La pantalla para revisar un extracto: lo que falta por anotar, con un toque por cada cosa. Solo arma el HTML
// (los botones llevan data-ex = qué hacer y data-k = cuál renglón); app.js hace lo que Juan toca.
import { plata, fechaBonita, esc, sinTildes } from './util.js';
import { ic } from './icons.js';
import { comparar, llave, bonito, resumenCuenta, desde, rarosDesde } from './extractos.js';
import { claveDe, esMio, tarjetaDe } from './quien.js';
export { claveDe, esMio, tarjetaDe };

export function revisar(D, f) {
  const t = f?.estado === 'leido' && !f.datos?.otro && f.datos?.clase !== 'cuenta' && esMio(D, f) ? tarjetaDe(D, f) : null;
  return t ? { t, c: comparar(D, t, f.datos, f.descartados || []) } : null;
}
/** Cuántas cosas le faltan a Juan por revisar */
export function pendientes(D, f) {
  const r = revisar(D, f);
  return r ? r.c.faltan.length + r.c.parecidas.length + r.c.otras.length + r.c.anuladas.length : 0;
}
const enlace = (f) => `#extracto/${encodeURIComponent(f.id).replace(/%3A/g, ':')}`;
const ESPERA = { nuevo: 'Esperando a que tu PC lea el PDF.', clave: 'No abrió: falta la contraseña del PDF. En el PC, clic derecho en el ícono de Aria → “Contraseñas de los extractos”.', sinpdf: 'Ese correo no trae el PDF, solo un enlace.' };

const enCuenta = (D, f) => { const s = resumenCuenta(D, f.datos); return `Entraron ${plata(s.entra)}${s.salario ? ` (salario ${plata(s.salario)})` : ''} y salieron ${plata(s.sale)}.`; };
/** Lo que dice el aviso al celular; null = no avisar */
export function aviso(D, f) {
  const x = f.datos || {}, mio = esMio(D, f);
  if (x.otro || mio === false) return null;
  if (mio === null) return { titulo: 'Llegó un extracto', texto: 'No vi tu nombre en el PDF. ¿Es tuyo? Toca para decirme.' };
  if (x.clase === 'cuenta') return { titulo: 'Extracto de tu cuenta', texto: enCuenta(D, f) };
  const r = revisar(D, f);
  if (!r) return { titulo: 'Llegó un extracto', texto: 'No sé de cuál tarjeta es. Toca para decirme.' };
  const n = r.c.faltan.length;
  return { titulo: `Llegó el extracto de ${r.t.nombre}`, texto: n ? `Te ${n === 1 ? 'falta 1 compra' : `faltan ${n} compras`} por anotar. Toca para revisar.` : pendientes(D, f) ? 'Hay algo que no cuadra con lo anotado. Toca para revisar.' : 'Todo cuadra con lo que tienes anotado.' };
}

/** La línea que sale debajo del correo en la página Correo */
export function linea(D, f) {
  if (f.estado === 'error') return `<small class="amarillo">No pude leer el PDF: ${esc(f.detalle || '')}. <a href="${enlace(f)}">Ver</a></small>`;
  if (f.estado !== 'leido') return `<small class="muted">${ESPERA[f.estado]}</small>`;
  if (f.datos?.otro) return '';
  const mio = esMio(D, f);
  if (mio !== true) return `<small><a href="${enlace(f)}">${mio === false ? 'No es tuyo: quedó aparte' : '¿Es tuyo? Dime'}</a></small>`;
  if (f.datos.clase === 'cuenta') return `<small><a href="${enlace(f)}">${enCuenta(D, f)}</a></small>`;
  if (!f.datos.movs?.length && !f.datos.raros?.length) return `<small><a href="${enlace(f)}">No trae compras</a></small>`;
  const n = pendientes(D, f);
  return `<small><a href="${enlace(f)}">${!revisar(D, f) ? '¿De cuál tarjeta es? Dime' : n ? `Tienes ${n} ${n === 1 ? 'cosa' : 'cosas'} por revisar` : 'Sus compras cuadran con lo anotado'}</a></small>`;
}
const nombre = (D, f) => { const n = (f.datos ? tarjetaDe(D, f)?.nombre : '') || String(f.de || '').replace(/<.*/, '').replace(/"/g, '').trim() || 'Extracto'; return f.datos?.clase === 'cuenta' ? `Cuenta de ahorros · ${n}` : n; };
const pregunta = (D, f) => f.estado === 'leido' && !f.datos?.otro && esMio(D, f) === null;
/** Todos los extractos en un solo lugar (página Correo): primero los que esperan una respuesta de Juan */
export function lista(D, filas) {
  const xs = (filas || []).map((f) => ({ f, l: linea(D, f), p: pregunta(D, f) })).filter((x) => x.l);
  xs.sort((a, b) => b.p - a.p || String(b.f.fecha || '').localeCompare(String(a.f.fecha || '')));
  return xs.length ? `<section class="card"><h3>${ic('tarjeta')} Tus extractos</h3><div class="lista">${xs.map(({ f, l }) => `<div class="item"><span class="txt"><b>${esc(nombre(D, f))}</b>${l}</span><span class="val"><small>${f.fecha ? fechaBonita(f.fecha.slice(0, 10)) : ''}</small></span></div>`).join('')}</div></section>` : '';
}
export function cardInicio(D, filas) {
  const dudas = (filas || []).filter((f) => pregunta(D, f)).slice(0, 2).map((f) => `<a class="card enlace" href="${enlace(f)}"><div class="fila"><h3>${ic('tarjeta')} ¿Este extracto es tuyo?</h3><span class="tag amarillo">falta tu respuesta</span></div>
    <p class="chico">${esc(nombre(D, f))}${f.fecha ? `, del ${fechaBonita(f.fecha.slice(0, 10))}` : ''}. No vi tu nombre en el PDF. Toca para decirme.</p></a>`).join('');
  const xs = (filas || []).filter((f) => !f.cerrado).map((f) => ({ f, r: revisar(D, f), n: pendientes(D, f) })).filter((x) => x.n);
  return dudas + xs.slice(0, 3).map(({ f, r, n }) => `<a class="card enlace" href="${enlace(f)}"><div class="fila"><h3>${ic('tarjeta')} Extracto de ${esc(r.t.nombre)}</h3><span class="tag amarillo">${n} por revisar</span></div>
    <p class="chico">${r.c.faltan.length ? `Te ${r.c.faltan.length === 1 ? 'falta 1 compra' : `faltan ${r.c.faltan.length} compras`} por anotar.` : 'Hay algo que no cuadra con lo anotado.'}</p></a>`).join('');
}

export function htmlExtracto(D, f) {
  const volver = `<a class="volver" href="#correo">${ic('atras')} Correo</a>`;
  if (!f) return `${volver}<section class="card"><p class="muted">Ese extracto no está. Puede que apenas esté cargando.</p></section>`;
  const cab = (n) => `${volver}<h1 class="titulo">Extracto${n ? ` de ${esc(n)}` : ''}</h1>`;
  const x = f.datos || {}, t = f.datos ? tarjetaDe(D, f) : null;
  if (f.estado !== 'leido') return `${cab()}<section class="card"><p>${f.estado === 'error' ? `No pude leer el PDF: ${esc(f.detalle || 'no sé por qué')}.` : ESPERA[f.estado]}</p>
    <p class="muted chico">${esc(f.asunto || '')}</p>${f.estado === 'error' ? '<div class="botones"><button class="btn" data-ex="otra-vez">Volver a intentarlo</button></div>' : ''}</section>`;
  if (x.otro) return `${cab()}<section class="card"><p>Este extracto no es de una tarjeta de crédito, así que no hay nada para comparar.</p></section>`;
  const mio = esMio(D, f), botonMio = '<button class="btn primario" data-ex="mio">Sí, es mío</button>', botonNo = '<button class="btn" data-ex="ajeno">No es mío</button>';
  if (mio === null) return `${cab()}<section class="card"><h3>¿Este extracto es tuyo?</h3><p class="chico">No vi tu nombre en el PDF. Si es de otra persona, lo dejo aparte y no anoto nada.</p><p class="muted chico">${esc(f.asunto || '')}</p><div class="botones">${botonMio}${botonNo}</div></section>`;
  if (mio === false) return `${cab()}<section class="card"><p>Este extracto no es tuyo: lo dejé aparte y no se compara con tus tarjetas. Los próximos iguales también.</p><div class="botones">${botonMio}</div></section>`;
  const noEs = `<p class="centro"><button class="btn chico" data-ex="ajeno">No es mío</button></p>`;
  if (x.clase === 'cuenta') return cab('tu cuenta') + htmlCuenta(D, x) + noEs;
  if (!t) return `${cab()}<section class="card"><h3>¿De cuál tarjeta es?</h3><p class="muted chico">${esc(f.asunto || f.de || '')}</p><div class="chips">${D.tarjetas.map((y) => `<button class="chip" data-ex="tarjeta" data-t="${esc(y.id)}">${esc(y.nombre)}</button>`).join('')}</div></section>`;

  const c = comparar(D, t, x, f.descartados || []);
  const fila = (m, texto, si, no) => `<div class="item"><span class="txt"><b>${esc(bonito(m.desc))}</b><small>${fechaBonita(m.fecha)}${m.cuotas > 1 ? ` · ${m.cuotas} cuotas` : ''}${m.tipo === 'avance' ? ' · avance' : ''}</small>${texto ? `<small class="res">${texto}</small>` : ''}</span><span class="val">${plata(m.valor)}</span></div>
    <div class="botones ex-bot"><button class="btn chico primario" data-ex="${si[0]}" data-k="${esc(llave(m))}">${si[1]}</button><button class="btn chico" data-ex="no" data-k="${esc(llave(m))}">${no}</button></div>`;
  const bloque = (tit, nota, ms, extra = '') => (ms.length ? `<section class="card"><h3>${tit}</h3>${nota ? `<p class="muted chico">${nota}</p>` : ''}<div class="lista">${ms.join('')}</div>${extra}</section>` : '');
  const datos = [x.total != null ? `Total <b>${plata(x.total)}</b>` : '', x.minimo != null ? `mínimo <b>${plata(x.minimo)}</b>` : '', x.limite ? `paga antes del <b>${fechaBonita(x.limite)}</b>` : ''].filter(Boolean).join(' · ');
  const nada = !(c.faltan.length + c.parecidas.length + c.otras.length + c.anuladas.length);
  const pie = [`${c.cuadran} ${c.cuadran === 1 ? 'movimiento cuadra' : 'movimientos cuadran'} con lo anotado`, c.antes ? `${c.antes} son de antes de empezar con Aria o de la última vez que cuadraste la tarjeta` : '', c.intereses ? `${plata(c.intereses)} de intereses (la app los calcula aparte)` : ''].filter(Boolean).join(' · ');
  return `${cab(t.nombre)}
  ${datos ? `<section class="card"><p>${datos}</p></section>` : ''}
  ${nada ? `<section class="card"><h3>${ic('estrella')} Todo cuadra</h3><p class="chico">No te falta ninguna compra de este extracto.</p></section>` : ''}
  ${bloque(`Te ${c.faltan.length === 1 ? 'falta 1 compra' : `faltan ${c.faltan.length} compras`}`, 'El banco las cobró y no las tienes anotadas.', c.faltan.map((m) => fila(m, '', ['anotar', 'Anotar'], 'No')), c.faltan.length > 1 ? `<button class="btn primario ancho" data-ex="todas">Anotar las ${c.faltan.length}</button>` : '')}
  ${bloque('El valor no es igual', '', c.parecidas.map((m) => fila(m, `Anotaste ${plata(m.mov.monto)}${m.mov.nota ? ` (${esc(m.mov.nota)})` : ''}`, ['corregir', `Poner ${plata(m.valor)}`], 'Dejar así')))}
  ${bloque('Anotadas con otro medio', '', c.otras.map((m) => fila(m, `La tienes${m.mov.nota ? ` como “${esc(m.mov.nota)}”` : ''} sin esta tarjeta`, ['mover', `Fue con la ${esc(t.nombre)}`], 'Es otra')))}
  ${bloque('El banco las anuló', '', c.anuladas.map((m) => fila(m, `La tienes anotada${m.mov.nota ? ` como “${esc(m.mov.nota)}”` : ''}`, ['borrar', 'Borrarla'], 'Dejarla')))}
  ${c.pagos.length ? `<section class="card"><h3>Pagos que no tienes anotados</h3><div class="lista">${c.pagos.map((m) => `<div class="item"><span class="txt"><b>${esc(bonito(m.desc))}</b><small>${fechaBonita(m.fecha)}</small></span><span class="val">${plata(m.valor)}</span></div>`).join('')}</div><p class="muted chico">Si los hiciste tú, anótalos en la <a href="#tarjeta/${esc(t.id)}">${esc(t.nombre)}</a> para decir de qué bolsillo salieron.</p></section>` : ''}
  <p class="muted chico centro">${pie}.</p>
  ${dudas(x, desde(D, t))}${noEs}`;
}

const dudas = (x, ini = '') => {
  const rs = rarosDesde(x, ini), n = x.raros?.length ? rs.length : x.dudas;
  return n ? `<p class="alerta amarillo">${ic('alerta')}<span>Hay ${n} ${n === 1 ? 'renglón que no pude leer' : 'renglones que no pude leer'}${rs.length ? ' bien. Si es una compra, anótala a mano:' : ' (por ejemplo, compras en dólares). Míralos en el PDF.'}${rs.map((l) => `<br><small>${esc(l)}</small>`).join('')}</span></p>` : '';
};

const SALIDAS = { retiro: 'Retiros', compra: 'Compras y pagos', transferencia: 'Transferencias', tarjeta: 'Pagos de tarjetas', banco: 'Cobros del banco (4x1000, manejo)' };
function htmlCuenta(D, x) {
  const s = resumenCuenta(D, x), fila = (a, b, val) => `<div class="item"><span class="txt"><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span><span class="val">${plata(val)}</span></div>`;
  const nota = (n) => `${fechaBonita(n.fecha)}${n.dif === null ? '' : Math.abs(n.dif) < 1000 ? ' · igual al desprendible' : ` · te pagaron ${plata(Math.abs(n.dif))} ${n.dif < 0 ? 'menos' : 'más'} que el desprendible`}`;
  return `<section class="card"><p>Entraron <b>${plata(s.entra)}</b> · salieron <b>${plata(s.sale)}</b>${x.saldoFin != null ? ` · quedó en <b>${plata(x.saldoFin)}</b>` : ''}</p></section>
  ${s.nominas.length ? `<section class="card"><h3>Salario: ${plata(s.salario)}</h3><div class="lista">${s.nominas.map((n) => fila(esc(bonito(n.desc)), nota(n), n.valor)).join('')}</div></section>` : ''}
  ${s.entradas.length ? `<section class="card"><h3>Otras entradas</h3><div class="lista">${s.entradas.map((m) => fila(esc(bonito(m.desc)), fechaBonita(m.fecha), m.valor)).join('')}</div></section>` : ''}
  ${s.sale ? `<section class="card"><h3>En qué salió</h3><div class="lista">${Object.entries(s.salidas).sort((a, b) => b[1] - a[1]).map(([k, val]) => fila(SALIDAS[k] || k, '', val)).join('')}</div></section>` : ''}
  <p class="muted chico centro">Es solo para que lo veas: no cambia nada de lo que tienes anotado.</p>${dudas(x)}`;
}
