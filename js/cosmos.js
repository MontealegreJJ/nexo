// El fondo: polvo dorado en tres capas, brumas naranjas que se mueven despacio y un barrido
// (las partículas se estiran de lado) cuando deslizas de una sección a otra.
// Corre a ~30 cuadros por segundo (60 en pleno barrido) y se detiene cuando la app no está a la vista.
// v37: menos resolución y menos partículas en el celular, para que deslizar y bajar la página no se trabe.

// Todas las secciones comparten el mismo dorado (estilo HUD), o el color que Juan escoja (temas.js).
import { tono, alCambiarTema } from './temas.js';
const ORO = [255, 150, 40];
export const PLANETAS = {
  inicio: { nombre: 'Inicio', rgb: ORO },
  semana: { nombre: 'Semana', rgb: [255, 170, 60] },
  domicilios: { nombre: 'Domicilios', rgb: [255, 130, 30] },
  moto: { nombre: 'Moto', rgb: [255, 150, 40] },
  salud: { nombre: 'Salud', rgb: [255, 160, 70] },
  movimientos: { nombre: 'Registro', rgb: ORO },
  tarjetas: { nombre: 'Tarjetas', rgb: [255, 130, 30] },
  deudas: { nombre: 'Deudas', rgb: [255, 120, 40] },
  plan: { nombre: 'Plan', rgb: [255, 180, 70] },
  chat: { nombre: 'Chat', rgb: ORO },
  aria: { nombre: 'Aria', rgb: [255, 140, 20] },
};

export function iniciarCosmos(canvas) {
  const ctx = canvas.getContext('2d');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const neb = document.createElement('canvas'); // brumas a baja resolución (el escalado las difumina gratis)
  const nctx = neb.getContext('2d');
  let w = 0, h = 0, dpr = 1, motas = [];
  let warp = 0, wdir = 0; // wdir: -1 izquierda, 1 derecha, 0 hacia el centro (zoom)
  let tinte = [...ORO], tinteBase = ORO, tinteObj = [...ORO];
  let FONDO = 'rgb(5,3,2)', BRUMA = [[180, 60, 10], [255, 120, 20], [255, 150, 40]];
  let ultimo = 0, cuadroN = 0, t0 = performance.now();

  function medir() {
    dpr = Math.min(1.25, window.devicePixelRatio || 1); // el polvo es borroso igual: no hace falta más
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    neb.width = Math.max(40, Math.round(w / 6)); neb.height = Math.max(40, Math.round(h / 6));
    const n = Math.min(200, Math.round((w * h) / 4200));
    motas = Array.from({ length: n }, () => {
      const z = Math.random();
      const azar = Math.random();
      return {
        x: Math.random() * w, y: Math.random() * h, z,
        r: 0.3 + z * z * 1.4,
        fase: Math.random() * 6.3, vel: 0.6 + Math.random() * 1.8,
        // casi todas doradas o ámbar; unas pocas blancas calientes
        c: tono(azar < 0.45 ? [255, 190, 90] : azar < 0.78 ? [255, 140, 40] : azar < 0.92 ? [255, 230, 190] : [255, 95, 20]),
      };
    });
    pintarNebulosas(performance.now());
  }

  function pintarNebulosas(ahora) {
    const t = (ahora - t0) / 1000;
    const W = neb.width, H = neb.height;
    nctx.clearRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'lighter';
    const manchas = [
      { x: 0.15 + 0.05 * Math.sin(t / 23), y: 0.18 + 0.04 * Math.cos(t / 29), r: 0.70, c: BRUMA[0], a: 0.20 },
      { x: 0.88 + 0.04 * Math.cos(t / 31), y: 0.50 + 0.05 * Math.sin(t / 27), r: 0.60, c: BRUMA[1], a: 0.12 },
      { x: 0.50 + 0.05 * Math.sin(t / 37), y: 1.00 + 0.03 * Math.cos(t / 21), r: 0.75, c: BRUMA[2], a: 0.22 }, // el resplandor del orbe
      { x: 0.60, y: 0.05, r: 0.55, c: tinte, a: 0.10 },
    ];
    for (const m of manchas) {
      const R = m.r * Math.max(W, H);
      const g = nctx.createRadialGradient(m.x * W, m.y * H, 0, m.x * W, m.y * H, R);
      g.addColorStop(0, `rgba(${m.c[0]},${m.c[1]},${m.c[2]},${m.a})`);
      g.addColorStop(0.45, `rgba(${m.c[0]},${m.c[1]},${m.c[2]},${m.a * 0.35})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g; nctx.fillRect(0, 0, W, H);
    }
    nctx.globalCompositeOperation = 'source-over';
  }

  function cuadro(ahora) {
    if (!quieto) requestAnimationFrame(cuadro);
    if (document.hidden) return;
    if (ahora - ultimo < 32 && warp < 0.02) return; // ~30 fps, salvo en pleno barrido
    const dt = Math.min(0.05, (ahora - ultimo) / 1000); ultimo = ahora;
    for (let k = 0; k < 3; k++) tinte[k] += (tinteObj[k] - tinte[k]) * Math.min(1, dt * 2.5);
    if (cuadroN++ % 5 === 0) pintarNebulosas(ahora);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = FONDO; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(neb, 0, 0, w, h);

    const cx = w / 2, cy = h * 0.45;
    warp *= Math.pow(0.06, dt); // se apaga en ~1 s
    const t = ahora / 1000;
    for (const s of motas) {
      // suben despacio, como chispas (las cercanas más rápido: paralaje)
      s.y -= (3 + s.z * 9) * dt; s.x += Math.sin(t * 0.3 + s.fase) * (2 + s.z * 4) * dt;
      let vx = 0, vy = 0;
      if (warp > 0.02) {
        if (wdir) { vx = -wdir * warp * (500 + s.z * 1400); } // el contenido va hacia un lado, el polvo hacia el otro
        else { const dx = s.x - cx, dy = s.y - cy, d = Math.hypot(dx, dy) || 1; const v = warp * (300 + s.z * 900); vx = (dx / d) * v; vy = (dy / d) * v; }
        s.x += vx * dt; s.y += vy * dt;
      }
      if (s.y < -4) { s.y = h + 4; s.x = Math.random() * w; }
      if (s.y > h + 40) s.y = -4;
      if (s.x < -40) s.x = w + 20; else if (s.x > w + 40) s.x = -20;
      const brillo = 0.25 + 0.7 * s.z * (0.6 + 0.4 * Math.sin(t * s.vel + s.fase));
      const [r, g, b] = s.c;
      if (warp > 0.06) {
        const sp = Math.hypot(vx, vy) || 1;
        const largo = Math.min(120, sp * 0.05);
        ctx.strokeStyle = `rgba(${r},${g},${b},${Math.min(1, brillo + warp * 0.4)})`;
        ctx.lineWidth = s.r;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - (vx / sp) * largo, s.y - (vy / sp) * largo); ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(${r},${g},${b},${brillo})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.3); ctx.fill();
        if (s.z > 0.94) { // las más cercanas con un destello
          ctx.fillStyle = `rgba(${r},${g},${b},${brillo * 0.12})`;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 4, 0, 6.3); ctx.fill();
        }
      }
    }
  }

  const retenir = () => {
    FONDO = `rgb(${tono([5, 3, 2]).join(',')})`;
    BRUMA = [[180, 60, 10], [255, 120, 20], [255, 150, 40]].map(tono);
    tinteObj = tono(tinteBase); tinte = [...tinteObj];
    medir();
    if (quieto) { ultimo = -1e9; cuadro(performance.now()); }
  };
  medir();
  window.addEventListener('resize', medir);
  alCambiarTema(retenir);
  if (quieto) { // sin animaciones: un solo cuadro quieto
    ultimo = -1e9; cuadro(performance.now());
    return { saltar() {}, tinte(rgb) { tinteBase = rgb; tinteObj = tono(rgb); tinte = [...tinteObj]; pintarNebulosas(performance.now()); ultimo = -1e9; cuadro(performance.now()); } };
  }
  requestAnimationFrame(cuadro);
  return {
    // dir: -1 vas a la sección de la izquierda, 1 a la de la derecha, 0 hacia el orbe (zoom)
    saltar(dir = 0) { wdir = Math.sign(dir); warp = 1; },
    tinte(rgb) { tinteBase = rgb; tinteObj = tono(rgb); },
  };
}
