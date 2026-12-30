// El menú: abajo, tres accesos que Juan escoge, el orbe y "Menú" con todas las páginas.
// En pantallas anchas (PC) todas las páginas quedan fijas en una fila de botones redondos, con el orbe en la mitad.
// Página nueva → agregarla aquí en SECCIONES y ya sale en todas partes.
import { ic } from './icons.js';
import { esc } from './util.js';

export const SECCIONES = [
  { id: 'inicio', nombre: 'Inicio', icono: 'inicio', grupo: 'Plata' },
  { id: 'movimientos', nombre: 'Registro', icono: 'lista', grupo: 'Plata' },
  { id: 'tarjetas', nombre: 'Tarjetas', icono: 'tarjeta', grupo: 'Plata' },
  { id: 'deudas', nombre: 'Deudas', icono: 'personas', grupo: 'Plata' },
  { id: 'plan', nombre: 'Plan', icono: 'meta', grupo: 'Plata' },
  { id: 'nomina', nombre: 'Nómina', icono: 'billetera', grupo: 'Plata' },
  { id: 'semana', nombre: 'Semana', icono: 'plan', grupo: 'Tiempo' },
  { id: 'resumen', nombre: 'Resumen', icono: 'grafico', grupo: 'Tiempo' },
  { id: 'domicilios', nombre: 'Domicilios', icono: 'bolsa', grupo: 'Tiempo' },
  { id: 'moto', nombre: 'Moto', icono: 'moto', grupo: 'Tiempo' },
  { id: 'salud', nombre: 'Salud', icono: 'corazon', grupo: 'Tiempo' },
  { id: 'chat', nombre: 'Chat', icono: 'chat', grupo: 'Aria' },
  { id: 'camara', nombre: 'Cámara', icono: 'camara', grupo: 'Aria' },
  { id: 'correo', nombre: 'Correo', icono: 'correo', grupo: 'Aria' },
  { id: 'reportes', nombre: 'Reportes', icono: 'alerta', grupo: 'Aria' },
  { id: 'ajustes', nombre: 'Ajustes', icono: 'ajustes', grupo: 'Aria' },
];
export const DE_ENTRADA = ['inicio', 'tarjetas', 'deudas'];
const de = (id) => SECCIONES.find((s) => s.id === id);

/** Los tres accesos de abajo: los que escogió y, si faltan o ya no existen, los de entrada. */
export function accesos(ajustes) {
  const out = [];
  for (const id of [...(Array.isArray(ajustes?.accesos) ? ajustes.accesos : []), ...DE_ENTRADA, ...SECCIONES.map((s) => s.id)])
    if (de(id) && !out.includes(id) && out.length < 3) out.push(id);
  return out;
}

const PADRE = { tarjeta: 'tarjetas', deuda: 'deudas' };
export const paginaDe = (r) => PADRE[r] || r;

const boton = (s, r) => `<a class="acc${s.id === r ? ' on' : ''}" href="#${s.id}" title="${esc(s.nombre)}"${s.id === r ? ' aria-current="page"' : ''}>${ic(s.icono)}<span>${esc(s.nombre)}</span></a>`;

export function htmlBarra(ajustes, ruta) {
  const r = paginaDe(ruta), a = accesos(ajustes);
  const dentro = r !== 'aria' && !a.includes(r); // estás en una página que no está abajo: se marca Menú (sin cambiarle el nombre)
  return `${a.slice(0, 2).map((id) => boton(de(id), r)).join('')}<i class="hueco"></i>${boton(de(a[2]), r)}<button type="button" class="acc${dentro ? ' on' : ''}" data-menu aria-haspopup="dialog">${ic('menu')}<span>Menú</span></button>`;
}

const X = `<button class="icono" data-cerrar aria-label="Cerrar">${ic('cerrar')}</button>`;
const porGrupo = (f) => [...new Set(SECCIONES.map((s) => s.grupo))].map((g) => `<div class="menu-g"><small>${g}</small><div class="menu-r">${SECCIONES.filter((s) => s.grupo === g).map(f).join('')}</div></div>`).join('');

export function htmlRiel(ruta) {
  const m = Math.floor(SECCIONES.length / 2), lado = (xs) => `<div class="riel-l">${xs.map((s) => boton(s, paginaDe(ruta))).join('')}</div>`;
  return `${lado(SECCIONES.slice(0, m))}<i class="hueco"></i>${lado(SECCIONES.slice(m))}`;
}

/** elige: null para ir a una página, o la lista de accesos que se están escogiendo */
export function htmlMenu(ruta, elige = null) {
  if (!elige) return `<div class="hoja-cab"><h2>Menú</h2>${X}</div>${porGrupo((s) => boton(s, paginaDe(ruta)))}<button type="button" class="btn ancho" data-menu-elegir>${ic('editar')} Cambiar los 3 de abajo</button>`;
  return `<div class="hoja-cab"><h2>Tus 3 accesos</h2>${X}</div><p class="muted chico">Toca las páginas que más usas, en el orden en que las quieres. Van ${elige.length} de 3.</p>
    ${porGrupo((s) => { const n = elige.indexOf(s.id); return `<button type="button" class="acc${n >= 0 ? ' on' : ''}" data-elige="${s.id}" aria-pressed="${n >= 0}">${n >= 0 ? `<b class="num">${n + 1}</b>` : ic(s.icono)}<span>${esc(s.nombre)}</span></button>`; })}
    <button type="button" class="btn primario ancho" data-menu-guardar ${elige.length === 3 ? '' : 'disabled'}>Guardar</button>`;
}
