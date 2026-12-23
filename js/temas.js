// Los colores de la app. Todo se pensó en dorado; al elegir otro color, cada tono dorado se "gira" al
// mismo tono del color nuevo (claro sigue claro, oscuro sigue oscuro). El rojo de vencido, el amarillo
// de ojo, el verde y los colores de tarjetas y categorías no cambian: esos significan algo.
export const TEMAS = [
  ['', 'Dorado', '#ffb547'], ['#b98cff', 'Morado', '#b98cff'], ['#5aa9ff', 'Azul', '#5aa9ff'], ['#3fd9e8', 'Celeste', '#3fd9e8'],
  ['#45e0a0', 'Menta', '#45e0a0'], ['#ff86c0', 'Rosado', '#ff86c0'], ['#d8d8de', 'Plata', '#d8d8de'],
];
const ORO_H = 36; // tono del dorado original (--p1)
// variable de CSS → el dorado original
const TONOS = {
  p1: [255, 181, 71], p2: [255, 106, 0], acento2: [255, 208, 138], texto: [255, 243, 226], muted: [181, 154, 124], gris: [122, 100, 76], sobre: [22, 11, 2], fondo: [5, 3, 2],
};
const TERNAS = { prgb: [255, 150, 40], prgbf: [255, 120, 20], prgbc: [255, 190, 110], frgb: [5, 3, 2], srgb: [16, 10, 4] };

export function aHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2;
  if (!d) return [0, 0, l];
  const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
export function deHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
export const esColor = (x) => /^#[0-9a-f]{6}$/i.test(x || '');
const deHex = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const brillo = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a, b) => { const x = brillo(a), y = brillo(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Pasa un dorado al tono del color elegido. Con '' (dorado) lo deja igual. */
export function tenir(rgb, color) {
  if (!esColor(color)) return [...rgb];
  const [H, S] = aHsl(deHex(color)), [h, s, l] = aHsl(rgb);
  const h2 = H + (h - ORO_H) * 0.7, s2 = s * S;
  let l2 = l, c = deHsl(h2, s2, l2);
  // el azul y el morado se ven más oscuros que el dorado con la misma luz: se aclaran hasta que se lean igual de bien
  if (l > 0.3) { const quiero = Math.min(brillo(rgb), l > 0.55 ? 0.42 : 0.24); while (brillo(c) < quiero && l2 < 0.95) { l2 += 0.01; c = deHsl(h2, s2, l2); } }
  return c;
}

const aHex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
/** Los colores ya calculados, para el widget del celular, la burbuja y el reloj (así no repiten estas cuentas). */
export function paleta(color) {
  const t = (rgb) => aHex(tenir(rgb, color));
  return { p1: t(TONOS.p1), p2: t(TONOS.p2), claro: t(TONOS.acento2), texto: t(TONOS.texto), muted: t(TONOS.muted), fondo: t(TONOS.fondo), panel: t([20, 12, 6]), borde: t([90, 58, 20]), sobre: t(TONOS.sobre) };
}

let actual = null;
const oyentes = [];
export const alCambiarTema = (f) => { oyentes.push(f); if (actual !== null) f(); };
/** El tono de ahora para lo que se dibuja en canvas (el orbe y el fondo). */
export const tono = (rgb) => tenir(rgb, actual);

export function ponerTema(color) {
  const c = esColor(color) ? color.toLowerCase() : '';
  if (c === actual) return;
  actual = c;
  const st = document.documentElement.style;
  for (const [k, v] of Object.entries(TONOS)) { if (c) st.setProperty('--' + k, `rgb(${tenir(v, c).join(', ')})`); else st.removeProperty('--' + k); }
  for (const [k, v] of Object.entries(TERNAS)) { if (c) st.setProperty('--' + k, tenir(v, c).join(', ')); else st.removeProperty('--' + k); }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', `rgb(${tenir(TONOS.fondo, c).join(', ')})`);
  oyentes.forEach((f) => f());
}
