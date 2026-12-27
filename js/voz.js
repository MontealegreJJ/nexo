// Dictado por voz. Dos formas:
//  - "celular": el reconocedor del navegador (Chrome/Edge en Android y PC, Safari en iPhone). Al instante,
//    pero a veces entiende mal y corta en cuanto haces una pausa.
//  - "ia": graba con el micrófono, corta solo cuando te callas (mide el volumen) y la IA lo pasa a texto
//    conociendo las palabras de Juan. Más preciso; tarda 1 o 2 segundos más. Si falla, se usa el del celular.
// La app le pasa a este módulo cómo transcribir (ponerTranscriptor) y qué forma usar (ponerModo).
// En el widget del PC (WebView2) el reconocedor del navegador existe pero no funciona: ahí solo se usa la IA
export const enWidgetPC = !!window.chrome?.webview;
const SR = enWidgetPC ? null : window.SpeechRecognition || window.webkitSpeechRecognition;
const puedeGrabar = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.AudioContext && window.OfflineAudioContext);
export const vozDisponible = !!SR || puedeGrabar;

let activo = null;
let transcriptor = null, modo = () => 'celular', iaFallo = 0;
export const ponerTranscriptor = (f) => { transcriptor = f; };
export const ponerModo = (f) => { modo = f; };

export function escuchar(cb = {}) {
  // si la IA falló hace poco (sin internet, sin cupo), unos minutos con el del celular
  const conIA = modo() === 'ia' && puedeGrabar && transcriptor && Date.now() - iaFallo > 5 * 60000;
  if (conIA || !SR) {
    if (puedeGrabar && transcriptor) return escucharIA(cb);
    cb.alError?.('no-disponible'); return null;
  }
  return escucharCelular(cb);
}

function escucharCelular({ alParcial, alFinal, alError, alTerminar } = {}) {
  detener();
  const r = new SR();
  r.lang = 'es-CO';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let final = '';
  r.onresult = (e) => {
    let t = '';
    for (const res of e.results) { t += res[0].transcript; if (res.isFinal) final = t; }
    alParcial?.(t);
  };
  r.onerror = (e) => alError?.(e.error);
  r.onend = () => { activo = null; if (final) alFinal?.(final.trim()); alTerminar?.(); };
  try { r.start(); activo = r; } catch (err) { alError?.(err.message); return null; }
  return r;
}

// ---------- dictado con IA ----------
const CALLADO_MS = 1300;   // tanto silencio después de hablar = terminaste
const SIN_VOZ_MS = 8000;   // si no dices nada en este tiempo, se apaga
const MAXIMO_MS = 45000;
const ARRANQUE_MS = 600;

/** Decide cuándo terminó de hablar, con el volumen (rms) cada 50 ms. Devuelve 'espera', 'habla' o 'corta'.
 *  Es voz lo que sobresale del ruido del cuarto en el volumen total o en los agudos: de lejos la voz llega casi igual de fuerte que
 *  el pito de los ventiladores, pero en los agudos le gana por mucho. Cada vez se vuelve a mirar todo lo oído, porque si Juan habla
 *  de una, el ruido solo se conoce después. Ya hablando, lo que está muy por debajo de su voz es ruido, y un golpe suelto no cuenta.
 *  Es la misma idea de Detector en celular/…/Voz.kt.
 *  Al abrirse, el micrófono suena duro mientras se ajusta: ese arranque no es voz (cortaba antes de que Juan empezara a hablar).
 *  Con muy poquita voz espera más, por si fue un ruido y apenas va a hablar. */
export function cortador({ callado: max = CALLADO_MS, sinVoz = SIN_VOZ_MS, maximo = MAXIMO_MS, crudo = false } = {}) { // crudo: el micrófono viene sin el supresor de ruido de Chrome
  // [veces el ruido, mínimo, máximo (más que eso ya es voz, no el cuarto), cuánto de su propia voz: por debajo ya se calló]
  const pista = ([veces, minimo, tope, suya]) => {
    const x = []; let ruido = Infinity, alAbrir = Infinity;
    const parte = (v, p) => [...v].sort((a, b) => a - b)[Math.floor(v.length * p)];
    const base = () => Math.min(tope, Math.max(minimo, ruido * veces));
    const antes = []; // el ruido que se conocía 300 ms después de cada pedazo
    return { x, abre(v) { alAbrir = Math.min(alAbrir, v); }, entra(v) { x.push(v); if (x.length >= 3) ruido = Math.min(ruido, parte(x.slice(-40), 0.15)); antes.push(Math.min(ruido, alAbrir)); }, base, con: (voz) => Math.max(base(), parte(x.filter((_, i) => voz[i]), 0.75) * suya), deEntonces: (i) => Math.min(tope, Math.max(minimo, antes[Math.min(antes.length - 1, i + 6)] * veces)) };
  };
  const total = pista([2, 0.012, 0.06, 0.3]), agudos = pista([3.2, 0.004, 0.03, 0.45]);
  // Chrome va bajando el ruido del cuarto en los primeros segundos: comparado con el ruido de después, ese comienzo parecía voz
  // (el 27 dic cortó antes de que Juan hablara y la IA se inventó una frase). Los primeros 3 s se comparan también con su propio momento.
  const baja = crudo ? 0 : 60;
  const voces = (a, b) => total.x.map((v, i) => v > (i < baja ? Math.max(a, total.deEntonces(i)) : a) || agudos.x[i] > (i < baja ? Math.max(b, agudos.deEntonces(i)) : b));
  let t = 0;
  return (rms, agudo = 0) => {
    t += 50;
    if (t <= ARRANQUE_MS) { if (t > 300) { total.abre(rms); agudos.abre(agudo); } return 'espera'; }
    total.entra(rms); agudos.entra(agudo);
    const voz = voces(total.base(), agudos.base()), dicho = voz.filter(Boolean).length;
    let seguidos = 0, racha = 0, fin = 0;
    for (const v of voz) { seguidos = v ? seguidos + 1 : 0; racha = Math.max(racha, seguidos); }
    const hablo = racha >= 4;
    if (hablo) { seguidos = 0; voces(total.con(voz), agudos.con(voz)).forEach((v, i) => { seguidos = v ? seguidos + 1 : 0; if (seguidos >= 2) fin = i + 1; }); }
    const callado = (voz.length - fin) * 50;
    return (hablo && callado >= (dicho < 6 ? max + 1200 : max)) || (!hablo && t > sinVoz) || t > maximo ? 'corta' : hablo ? 'habla' : 'espera';
  };
}

/** Sube el volumen de lo que quedó bajito, para que se entienda mejor al pasarlo a texto (igual que en celular/…/Voz.kt). */
export function reforzar(pcm) {
  if (!pcm.length) return pcm;
  const altos = Float32Array.from(pcm, Math.abs).sort(), alto = altos[Math.min(altos.length - 1, Math.floor(altos.length * 0.995))];
  const g = Math.min(12, Math.max(1, 0.43 / Math.max(alto, 1e-6)));
  return g === 1 ? pcm : pcm.map((v) => Math.max(-1, Math.min(1, v * g)));
}

// Al llamar a Aria con aplausos o desde el PhoneBox, Juan habla cerca del celular, aunque el micrófono principal del PC
// sea el de los audífonos: se busca por nombre. Si no está, el principal.
export async function pistaDe(mic, md = navigator.mediaDevices) {
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  if (mic) {
    // el micrófono del PhoneBox va sin los arreglos de Chrome: a Juan se le oye de lejos y el supresor se come la voz bajita
    const crudo = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
    const lista = async () => (await md.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput');
    const busca = (xs) => xs.find((d) => !['default', 'communications'].includes(d.deviceId) && d.label.toLowerCase().includes(mic.toLowerCase()));
    let xs = await lista(), abierto = null;
    if (xs.length && xs.every((d) => !d.label)) { abierto = await md.getUserMedia({ audio: base }); xs = await lista(); } // los nombres solo se ven con el micrófono ya permitido
    const m = busca(xs);
    if (m) try { const s = await md.getUserMedia({ audio: { ...crudo, deviceId: { exact: m.deviceId } } }); abierto?.getTracks().forEach((t) => t.stop()); return s; } catch { /* se desconectó: el principal */ }
    if (abierto) return abierto;
  }
  return md.getUserMedia({ audio: base });
}

function escucharIA({ mic, alAviso, alFinal, alError, alTerminar } = {}) {
  detener();
  const ctl = { parar: () => {}, cancelado: false };
  const yo = { stop: () => ctl.parar(), abort: () => { ctl.cancelado = true; ctl.parar(); } };
  activo = yo;
  const terminar = () => { if (activo === yo) activo = null; alTerminar?.(); };
  (async () => {
    let stream;
    try {
      stream = await pistaDe(mic);
    } catch (e) {
      alError?.(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'not-allowed' : 'audio-capture');
      terminar(); return;
    }
    if (ctl.cancelado) { stream.getTracks().forEach((t) => t.stop()); terminar(); return; }
    const ac = new AudioContext();
    const an = ac.createAnalyser(); an.fftSize = 1024;
    const an2 = ac.createAnalyser(); an2.fftSize = 1024; // solo los agudos: ahí la voz le gana al pito de los ventiladores
    const fuente = ac.createMediaStreamSource(stream), alto = () => new BiquadFilterNode(ac, { type: 'highpass', frequency: 1000 });
    fuente.connect(an); fuente.connect(alto()).connect(alto()).connect(an2);
    const buf = new Float32Array(an.fftSize), fuerza = (a) => { a.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.sqrt(s / buf.length); };
    const rec = new MediaRecorder(stream);
    const trozos = [];
    rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
    const parado = new Promise((ok) => { rec.onstop = ok; });
    let listo = false, hablo = false, mira = 0;
    const corte = cortador({ crudo: stream.getAudioTracks()[0]?.getSettings?.().noiseSuppression === false });
    ctl.parar = () => { if (listo) return; listo = true; clearInterval(mira); try { rec.stop(); } catch { /* ya paró */ } };
    rec.start(250);
    alAviso?.('Te escucho…');
    mira = setInterval(() => {
      const va = corte(fuerza(an), fuerza(an2));
      if (va === 'habla' && !hablo) { hablo = true; alAviso?.('Te escucho… (corto cuando te calles)'); }
      if (va === 'corta') ctl.parar();
    }, 50);
    await parado;
    stream.getTracks().forEach((t) => t.stop());
    ac.close().catch(() => {});
    if (ctl.cancelado) { terminar(); return; }
    if (!hablo) { alError?.('no-speech'); terminar(); return; }
    alAviso?.('Pasando a texto…');
    try {
      const wav = await aWav(new Blob(trozos, { type: rec.mimeType || 'audio/webm' }));
      const texto = String((await transcriptor(wav)) || '').trim();
      if (activo === yo) activo = null;
      if (texto) alFinal?.(texto); else alError?.('no-entendi');
    } catch (e) {
      iaFallo = Date.now();
      alError?.('ia:' + (e.message || e));
    }
    terminar();
  })();
  return yo;
}

// La grabación (webm/opus) → WAV de 16 kHz en mono, en base64 (lo que entiende la IA; ~43 KB por segundo)
export async function aWav(blob) {
  const ctx = new AudioContext();
  let dec;
  try { dec = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close().catch(() => {}); }
  const R = 16000;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dec.duration * R)), R);
  const src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start();
  const pcm = reforzar((await off.startRendering()).getChannelData(0));
  const dv = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, R, true);
  dv.setUint32(28, R * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); txt(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  const bytes = new Uint8Array(dv.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function detener() { try { activo?.stop(); } catch {} activo = null; }
// apagar sin usar lo que se alcanzó a decir (al salir de la pantalla)
export function cancelar() { try { activo?.abort(); } catch {} activo = null; }
export const escuchando = () => !!activo;

export function mensajeError(code) {
  if (String(code).startsWith('ia:')) return 'No pude pasar tu voz a texto (' + String(code).slice(3) + '). Por unos minutos uso el dictado del celular.';
  return ({
    'not-allowed': 'Dale permiso al micrófono en el navegador',
    'service-not-allowed': 'Dale permiso al micrófono en el navegador',
    'no-speech': 'No te escuché, intenta otra vez',
    'no-entendi': 'No te oí bien. ¿Me lo repites?',
    'audio-capture': 'No encontré micrófono',
    'network': 'El dictado necesita internet',
    'no-disponible': 'Este navegador no tiene dictado; usa el micrófono del teclado',
  })[code] || 'No pude escuchar';
}
