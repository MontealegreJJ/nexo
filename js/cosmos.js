// La galaxia de fondo: estrellas en tres capas, nebulosas de colores que se mueven despacio
// y un "salto" (las estrellas se estiran) cuando viajas de un planeta a otro.
// Corre a ~40 cuadros por segundo y se detiene sola cuando la app no está a la vista.

export const PLANETAS = {
  inicio: { nombre: 'Inicio', rgb: [56, 189, 248] },
  semana: { nombre: 'Semana', rgb: [251, 191, 36] },
  movimientos: { nombre: 'Registro', rgb: [52, 211, 153] },
  tarjetas: { nombre: 'Tarjetas', rgb: [167, 139, 250] },
  deudas: { nombre: 'Deudas', rgb: [244, 114, 182] },
  plan: { nombre: 'Plan', rgb: [34, 211, 238] },
  chat: { nombre: 'Chat', rgb: [165, 180, 252] },
  aria: { nombre: 'Aria', rgb: [139, 92, 246] },
};

export function iniciarCosmos(canvas) {
  const ctx = canvas.getContext('2d');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const neb = document.createElement('canvas'); // nebulosas a baja resolución (el escalado las difumina gratis)
  const nctx = neb.getContext('2d');
  let w = 0, h = 0, dpr = 1, estrellas = [];
  let warp = 0, wx = 0.5, wy = 0.5;
  let tinte = [139, 92, 246], tinteObj = [139, 92, 246];
  let ultimo = 0, cuadroN = 0, t0 = performance.now();

  function medir() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    neb.width = Math.max(40, Math.round(w / 6)); neb.height = Math.max(40, Math.round(h / 6));
    const n = Math.min(380, Math.round((w * h) / 2600));
    estrellas = Array.from({ length: n }, () => {
      const z = Math.random();
      const tono = Math.random();
      return {
        x: Math.random() * w, y: Math.random() * h, z,
        r: 0.35 + z * z * 1.5,
        fase: Math.random() * 6.3, vel: 0.6 + Math.random() * 1.8,
        // casi todas blancas; unas pocas azuladas, doradas o rosadas
        c: tono < 0.72 ? [255, 255, 255] : tono < 0.84 ? [170, 200, 255] : tono < 0.93 ? [255, 220, 170] : [255, 180, 220],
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
      { x: 0.18 + 0.05 * Math.sin(t / 23), y: 0.22 + 0.04 * Math.cos(t / 29), r: 0.75, c: [124, 58, 237], a: 0.30 },
      { x: 0.86 + 0.04 * Math.cos(t / 31), y: 0.48 + 0.05 * Math.sin(t / 27), r: 0.65, c: [14, 165, 233], a: 0.22 },
      { x: 0.40 + 0.06 * Math.sin(t / 37), y: 0.92 + 0.03 * Math.cos(t / 21), r: 0.70, c: [219, 39, 119], a: 0.16 },
      { x: 0.62, y: 0.08, r: 0.60, c: tinte, a: 0.26 }, // el color del planeta donde estás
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
    if (ahora - ultimo < 24 && warp < 0.02) return; // ~40 fps, salvo en pleno salto
    const dt = Math.min(0.05, (ahora - ultimo) / 1000); ultimo = ahora;
    for (let k = 0; k < 3; k++) tinte[k] += (tinteObj[k] - tinte[k]) * Math.min(1, dt * 2.5);
    if (cuadroN++ % 5 === 0) pintarNebulosas(ahora);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04050d'; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(neb, 0, 0, w, h);

    const cx = wx * w, cy = wy * h;
    warp *= Math.pow(0.08, dt); // se apaga en ~1 s
    const t = ahora / 1000;
    for (const s of estrellas) {
      // deriva lenta (las cercanas se mueven más: paralaje)
      s.y += (4 + s.z * 10) * dt; s.x -= (1 + s.z * 3) * dt;
      if (warp > 0.02) { // el salto: las estrellas huyen del punto al que vas
        const dx = s.x - cx, dy = s.y - cy, d = Math.hypot(dx, dy) || 1;
        const v = warp * (300 + s.z * 900) * dt;
        s.x += (dx / d) * v; s.y += (dy / d) * v;
      }
      if (s.y > h + 4) { s.y = -4; s.x = Math.random() * w; }
      if (s.x < -4) s.x = w + 4;
      if (s.x > w + 40 || s.y < -40) { s.x = cx + (Math.random() - 0.5) * 80; s.y = cy + (Math.random() - 0.5) * 80; }
      const brillo = 0.35 + 0.65 * s.z * (0.65 + 0.35 * Math.sin(t * s.vel + s.fase));
      const [r, g, b] = s.c;
      if (warp > 0.06) {
        const dx = s.x - cx, dy = s.y - cy, d = Math.hypot(dx, dy) || 1;
        const largo = warp * (8 + s.z * 60) * Math.min(1, d / 160);
        ctx.strokeStyle = `rgba(${r},${g},${b},${Math.min(1, brillo + warp * 0.4)})`;
        ctx.lineWidth = s.r;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - (dx / d) * largo, s.y - (dy / d) * largo); ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(${r},${g},${b},${brillo})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.3); ctx.fill();
        if (s.z > 0.93) { // las más cercanas con un destello en cruz
          ctx.strokeStyle = `rgba(${r},${g},${b},${brillo * 0.35})`; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(s.x - 4, s.y); ctx.lineTo(s.x + 4, s.y); ctx.moveTo(s.x, s.y - 4); ctx.lineTo(s.x, s.y + 4); ctx.stroke();
        }
      }
    }
  }

  medir();
  window.addEventListener('resize', medir);
  if (quieto) { // sin animaciones: un solo cuadro quieto
    ultimo = -1e9; cuadro(performance.now());
    return { saltar() {}, tinte(rgb) { tinteObj = rgb; tinte = [...rgb]; pintarNebulosas(performance.now()); ultimo = -1e9; cuadro(performance.now()); } };
  }
  requestAnimationFrame(cuadro);
  return {
    // x, y en fracciones de la pantalla (0–1): hacia dónde "viajas"
    saltar(x = 0.5, y = 0.5) { wx = x; wy = y; warp = 1; },
    tinte(rgb) { tinteObj = [...rgb]; },
  };
}
