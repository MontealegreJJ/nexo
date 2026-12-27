// La pantalla para revisar un extracto: lo que falta por anotar, con un toque por cada cosa. Solo arma el HTML
// (los botones llevan data-ex = qué hacer y data-k = cuál renglón); app.js hace lo que Juan toca.
import { plata, fechaBonita, esc } from './util.js';
import { ic } from './icons.js';
import { comparar, deQuien, llave, bonito } from './extractos.js';

export const tarjetaDe = (D, f) => D.tarjetas.find((t) => t.id === f.datos?.tarjetaId) || deQuien(D, f, f.datos?.banco);
export function revisar(D, f) {
  const t = f?.estado === 'leido' && !f.datos?.otro ? tarjetaDe(D, f) : null;
  return t ? { t, c: comparar(D, t, f.datos, f.descartados || []) } : null;
}
/** Cuántas cosas le faltan a Juan por revisar */
export function pendientes(D, f) {
  const r = revisar(D, f);
  return r ? r.c.faltan.length + r.c.parecidas.length + r.c.otras.length + r.c.anuladas.length : 0;
}
const enlace = (f) => `#extracto/${encodeURIComponent(f.id).replace(/%3A/g, ':')}`;
const ESPERA = { nuevo: 'Esperando a que tu PC lea el PDF.', clave: 'No abrió: falta la contraseña del PDF. En el PC, clic derecho en el ícono de Aria → “Contraseñas de los extractos”.', sinpdf: 'Ese correo no trae el PDF, solo un enlace.' };

/** La línea que sale debajo del correo en la página Correo */
export function linea(D, f) {
  if (f.estado === 'error') return `<small class="amarillo">No pude leer el PDF: ${esc(f.detalle || '')}. <a href="${enlace(f)}">Ver</a></small>`;
  if (f.estado !== 'leido') return `<small class="muted">${ESPERA[f.estado]}</small>`;
  if (f.datos?.otro) return '';
  const n = pendientes(D, f);
  return `<small><a href="${enlace(f)}">${!revisar(D, f) ? '¿De cuál tarjeta es? Dime' : n ? `Tienes ${n} ${n === 1 ? 'cosa' : 'cosas'} por revisar` : 'Sus compras cuadran con lo anotado'}</a></small>`;
}
export function cardInicio(D, filas) {
  const xs = (filas || []).filter((f) => !f.cerrado).map((f) => ({ f, r: revisar(D, f), n: pendientes(D, f) })).filter((x) => x.n);
  return xs.slice(0, 3).map(({ f, r, n }) => `<a class="card enlace" href="${enlace(f)}"><div class="fila"><h3>${ic('tarjeta')} Extracto de ${esc(r.t.nombre)}</h3><span class="tag amarillo">${n} por revisar</span></div>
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
  if (!t) return `${cab()}<section class="card"><h3>¿De cuál tarjeta es?</h3><p class="muted chico">${esc(f.asunto || f.de || '')}</p><div class="chips">${D.tarjetas.map((y) => `<button class="chip" data-ex="tarjeta" data-t="${esc(y.id)}">${esc(y.nombre)}</button>`).join('')}</div></section>`;

  const c = comparar(D, t, x, f.descartados || []);
  const fila = (m, texto, si, no) => `<div class="item"><span class="txt"><b>${esc(bonito(m.desc))}</b><small>${fechaBonita(m.fecha)}${m.cuotas > 1 ? ` · ${m.cuotas} cuotas` : ''}${m.tipo === 'avance' ? ' · avance' : ''}</small>${texto ? `<small class="res">${texto}</small>` : ''}</span><span class="val">${plata(m.valor)}</span></div>
    <div class="botones ex-bot"><button class="btn chico primario" data-ex="${si[0]}" data-k="${esc(llave(m))}">${si[1]}</button><button class="btn chico" data-ex="no" data-k="${esc(llave(m))}">${no}</button></div>`;
  const bloque = (tit, nota, ms, extra = '') => (ms.length ? `<section class="card"><h3>${tit}</h3>${nota ? `<p class="muted chico">${nota}</p>` : ''}<div class="lista">${ms.join('')}</div>${extra}</section>` : '');
  const datos = [x.total != null ? `Total <b>${plata(x.total)}</b>` : '', x.minimo != null ? `mínimo <b>${plata(x.minimo)}</b>` : '', x.limite ? `paga antes del <b>${fechaBonita(x.limite)}</b>` : ''].filter(Boolean).join(' · ');
  const nada = !(c.faltan.length + c.parecidas.length + c.otras.length + c.anuladas.length);
  const pie = [`${c.cuadran} ${c.cuadran === 1 ? 'movimiento cuadra' : 'movimientos cuadran'} con lo anotado`, c.antes ? `${c.antes} son de antes de empezar con Aria` : '', c.intereses ? `${plata(c.intereses)} de intereses (la app los calcula aparte)` : ''].filter(Boolean).join(' · ');
  return `${cab(t.nombre)}
  ${datos ? `<section class="card"><p>${datos}</p></section>` : ''}
  ${nada ? `<section class="card"><h3>${ic('estrella')} Todo cuadra</h3><p class="chico">No te falta ninguna compra de este extracto.</p></section>` : ''}
  ${bloque(`Te ${c.faltan.length === 1 ? 'falta 1 compra' : `faltan ${c.faltan.length} compras`}`, 'El banco las cobró y no las tienes anotadas.', c.faltan.map((m) => fila(m, '', ['anotar', 'Anotar'], 'No')), c.faltan.length > 1 ? `<button class="btn primario ancho" data-ex="todas">Anotar las ${c.faltan.length}</button>` : '')}
  ${bloque('El valor no es igual', '', c.parecidas.map((m) => fila(m, `Anotaste ${plata(m.mov.monto)}${m.mov.nota ? ` (${esc(m.mov.nota)})` : ''}`, ['corregir', `Poner ${plata(m.valor)}`], 'Dejar así')))}
  ${bloque('Anotadas con otro medio', '', c.otras.map((m) => fila(m, `La tienes${m.mov.nota ? ` como “${esc(m.mov.nota)}”` : ''} sin esta tarjeta`, ['mover', `Fue con la ${esc(t.nombre)}`], 'Es otra')))}
  ${bloque('El banco las anuló', '', c.anuladas.map((m) => fila(m, `La tienes anotada${m.mov.nota ? ` como “${esc(m.mov.nota)}”` : ''}`, ['borrar', 'Borrarla'], 'Dejarla')))}
  ${c.pagos.length ? `<section class="card"><h3>Pagos que no tienes anotados</h3><div class="lista">${c.pagos.map((m) => `<div class="item"><span class="txt"><b>${esc(bonito(m.desc))}</b><small>${fechaBonita(m.fecha)}</small></span><span class="val">${plata(m.valor)}</span></div>`).join('')}</div><p class="muted chico">Si los hiciste tú, anótalos en la <a href="#tarjeta/${esc(t.id)}">${esc(t.nombre)}</a> para decir de qué bolsillo salieron.</p></section>` : ''}
  <p class="muted chico centro">${pie}.</p>
  ${x.dudas ? `<p class="alerta amarillo">${ic('alerta')}<span>Hay ${x.dudas} ${x.dudas === 1 ? 'renglón que no pude leer' : 'renglones que no pude leer'} ${x.raros?.length ? ' bien. Si es una compra, anótala a mano:' : ' (por ejemplo, compras en dólares). Míralos en el PDF.'}${(x.raros || []).map((l) => `<br><small>${esc(l)}</small>`).join('')}</span></p>` : ''}`;
}
