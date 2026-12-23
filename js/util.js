// Utilidades: ids, plata, fechas (siempre fechas locales 'YYYY-MM-DD')

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function plata(n, { signo = false } = {}) {
  const v = Math.round(Number(n) || 0);
  const s = Math.abs(v).toLocaleString('es-CO');
  const pre = v < 0 ? '−' : (signo && v > 0 ? '+' : '');
  return `${pre}$${s}`;
}

export function plataCorta(n) {
  const v = Math.round(Number(n) || 0), a = Math.abs(v), sg = v < 0 ? '−' : '';
  if (a >= 1e6) return `${sg}$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1e3) return `${sg}$${Math.round(a / 1e3)} mil`;
  return `${sg}$${a}`;
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoy = () => iso(new Date());
export function aFecha(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); }
export const diasMes = (y, m) => new Date(y, m, 0).getDate(); // m: 1..12
export const fechaDia = (y, m, dia) => new Date(y, m - 1, Math.min(dia, diasMes(y, m)));
export const periodo = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const periodoDe = (s) => s.slice(0, 7);
export function sumarMeses(y, m, n) { const t = y * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; }
export function moverPeriodo(p, n) { const [y, m] = p.split('-').map(Number); const [a, b] = sumarMeses(y, m, n); return `${a}-${pad(b)}`; }
export function diasEntre(a, b) { // b - a en días
  const A = typeof a === 'string' ? aFecha(a) : a, B = typeof b === 'string' ? aFecha(b) : b;
  return Math.round((Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 864e5);
}
export function sumarDias(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return iso(d); }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const nombreMes = (p) => { const [y, m] = p.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
export const mesCorto = (m) => MESES[m - 1].slice(0, 3);
export function fechaBonita(s, { dia = false } = {}) {
  const d = typeof s === 'string' ? aFecha(s) : s;
  const t = `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
  return dia ? `${DIAS[d.getDay()]} ${t}` : t;
}
export function fechaRelativa(s) {
  const n = diasEntre(hoy(), s);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n > 1 && n < 7) return `en ${n} días`;
  if (n < -1 && n > -7) return `hace ${-n} días`;
  return fechaBonita(s);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// "¿Puedes abrirme YouTube?" → "abre YouTube": así una orden sencilla no tiene que pasar por la IA
const VERBOS = { abrir: 'abre', abras: 'abre', cerrar: 'cierra', cierres: 'cierra', subir: 'sube', subas: 'sube', bajar: 'baja', bajes: 'baja', poner: 'pon', pongas: 'pon', buscar: 'busca', busques: 'busca', pausar: 'pausa', pauses: 'pausa', silenciar: 'silencia', minimizar: 'minimiza', maximizar: 'maximiza', bloquear: 'bloquea', prender: 'prende', prendas: 'prende', encender: 'enciende', mostrar: 'muestra', reproducir: 'reproduce' };
export function directa(t) {
  const s = String(t).trim().replace(/^[¿¡\s]*(?:pues|bueno)[\s,]+/i, '');
  const m = s.match(/^[¿¡\s]*((?:(?:oye|hola|hey)[\s,]+)?(?:aria\b[\s,.]*)?)[¿¡\s]*(?:por favor[\s,]+)?(?:me\s+)?(?:puedes|podr[ií]as|quiero que|necesito que)\s+(?:por favor\s+)?(?:me\s+)?([a-z]+?)(?:me|le|la|lo)?(?=[\s?!.,]|$)(.*)$/i);
  const v = m && VERBOS[m[2].toLowerCase()];
  return v ? (m[1] + v + m[3]).replace(/[\s?!]+$/, '') : s;
}
