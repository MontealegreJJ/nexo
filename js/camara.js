// Las cámaras de la casa. El Moto lee la cámara por el wifi y le pasa el video a la app directo y cifrado (WebRTC):
// por la nube solo va el saludo entre los dos aparatos. El otro lado está en celular/…/Puente.kt.
import { pelada } from './util.js';

const LADOS = { izquierda: 'izquierda', derecha: 'derecha', arriba: 'arriba', abajo: 'abajo', sube: 'arriba', baja: 'abajo' };
const VER = '(?:(?:quiero|dejame|vamos a|puedo) )?(?:ver|veamos|(?:mues?tra|ensena|abre|pon|mira|revisa|prende|activa|conecta)(?:me|r|rme)?)';
const RE_VER = new RegExp(`^(?:${VER} )?(?:a |en )?(?:las? |mis? )?camaras?(?: (?:de|del|en|que (?:esta|hay) en)(?: el| la| mi)? (.+)| (.+))?$`);
const RE_LUGAR = new RegExp(`^${VER} (?:el |la |a la |al |mi )?(.+)$`), RE_SE_VE = /^que (?:se ve|hay|pasa) (?:en|por) (?:el |la )?(?:camara(?: (?:de|del)(?: la| el)?)? ?)?(.*)$/;
const RE_MOVER = /^(?:mueve|gira|voltea|corre|rota)(?:me|r)? (?:la )?camara(?: (?:de|del)(?: la| el)? (.+?))? (un poco |un poquito |un poquitico |mas |mucho |toda |del todo )?(?:mas )?(?:(?:hacia|para|a|pa) )?(?:la |el )?(derecha|izquierda|arriba|abajo)( un poco| un poquito| mucho| del todo)?$/;
const RE_SUBE = /^(sube|baja)(?:me|r)? (un poco |mas |mucho )?(?:la )?camara(?: (?:de|del)(?: la| el)? (.+?))?( un poco| un poquito| mucho| del todo)?$/;
const RE_IR = /^(?:pon|mueve|gira|apunta|lleva|voltea|enfoca)(?:me)? (?:la )?camara(?: (?:de|del)(?: la| el)? (.+?))? (?:en|a|al|hacia|para|mirando a)(?: la| el)? (.+)$/;
const NO_ES = /\b(celular|telefono|cel|movil|pc|computador|compu|foto|selfie|tablet|galaxy|moto)\b/;

const cuanto = (t = '') => (/poc|poq/.test(t) ? 500 : /much|tod/.test(t) ? 5000 : 1300);
const igual = (xs, t) => (xs || []).find((x) => pelada(x) === pelada(t || ''));

/** Frase → { ver?, ir?, mover?, ms? } o null. `sabe` = { camaras: ['Sala'], posiciones: { Sala: ['Puerta'] } }. ver '' = la última. */
export function pideCamara(frase, sabe = {}) {
  const n = pelada(frase), cams = sabe.camaras || [], sitios = Object.entries(sabe.posiciones || {});
  if (!n || NO_ES.test(n)) return null;
  const cam = (t) => (t ? igual(cams, t) || t : '');
  let m = n.match(RE_MOVER);
  if (m) return { ver: cam(m[1]), mover: LADOS[m[3]], ms: cuanto(`${m[2] || ''}${m[4] || ''}`) };
  if ((m = n.match(RE_SUBE))) return { ver: cam(m[3]), mover: LADOS[m[1]], ms: cuanto(`${m[2] || ''}${m[4] || ''}`) };
  const enSitio = (t) => { for (const [c, xs] of sitios) { const p = igual(xs, t); if (p) return { ver: c, ir: p }; } return null; };
  if ((m = n.match(RE_IR))) { const s = enSitio(m[2]); if (s) return m[1] ? { ...s, ver: cam(m[1]) } : s; if (!igual(cams, m[2])) return null; return { ver: igual(cams, m[2]) }; }
  if ((m = n.match(RE_VER))) return { ver: cam(m[1] || m[2]) };
  if ((m = n.match(RE_SE_VE)) && /camara/.test(n)) return { ver: cam(m[1]) };
  if ((m = n.match(RE_LUGAR) || n.match(RE_SE_VE))) { const c = igual(cams, m[1]); return c ? { ver: c } : enSitio(m[1]); } // "muéstrame la sala", solo si hay una cámara o posición que se llame así
  return null;
}

/** Junta los pedazos en cuadros. Adelante de cada uno van 5 bytes: qué es (1 entero, 2 H.265, 4 último) y la hora de la cámara. */
export class Armador {
  #va = [];
  meter(buf) {
    const b = new Uint8Array(buf);
    if (b.length < 6) return null;
    this.#va.push(b.subarray(5));
    if (!(b[0] & 4)) return null;
    const datos = new Uint8Array(this.#va.reduce((a, x) => a + x.length, 0));
    let i = 0; for (const x of this.#va) { datos.set(x, i); i += x.length; }
    this.#va = [];
    return { entero: !!(b[0] & 1), h265: !!(b[0] & 2), ms: new DataView(b.buffer, b.byteOffset).getUint32(1), datos };
  }
}

/** Cómo se llama el tipo exacto de video, para pedirle al navegador que lo abra. Null si ese cuadro no lo dice. */
export function codecDe(d, h265) {
  if (h265) return 'hev1.1.6.L120.B0';
  for (let i = 0; i + 6 < d.length && i < 400; i++)
    if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1 && (d[i + 3] & 31) === 7) return 'avc1.' + [d[i + 4], d[i + 5], d[i + 6]].map((x) => x.toString(16).padStart(2, '0')).join('');
  return null;
}

const VUELTA = ['arriba', 'derecha', 'abajo', 'izquierda'];
/** Con la imagen girada (90, 180 o 270 a la derecha), hacia dónde debe moverse la cámara para que en la imagen vaya hacia `lado`. */
export const alGirar = (lado, giro = 0) => VUELTA[(VUELTA.indexOf(lado) - giro / 90 + 4) % 4];

/** Abre los cuadros y los pinta en un lienzo, girados lo que diga `giro`. `alPintar` avisa con cada uno. */
export class Pantalla {
  constructor(lienzo, alPintar = () => {}) { this.lienzo = lienzo; this.alPintar = alPintar; this.espera = true; this.giro = 0; }
  cuadro(q) {
    if (this.abre?.decodeQueueSize > 25) this.espera = true; // va atrasado: mejor saltar al próximo entero
    if (this.espera && !q.entero) return;
    if (q.entero) {
      const codec = codecDe(q.datos, q.h265) || this.codec;
      if (!codec) return;
      if (this.espera || codec !== this.codec || this.abre?.state !== 'configured') {
        this.cerrar(); this.codec = codec;
        const este = new VideoDecoder({
          output: (f) => {
            if (this.abre === este) { this.pintar(f); this.alPintar(); }
            f.close();
          },
          error: (e) => { console.warn('cámara', e); if (this.abre === este) this.espera = true; },
        });
        this.abre = este; este.configure({ codec, optimizeForLatency: true });
      }
      this.espera = false;
    }
    this.t = Math.max((this.t || 0) + 1, q.ms * 1000);
    try { this.abre.decode(new EncodedVideoChunk({ type: q.entero ? 'key' : 'delta', timestamp: this.t, data: q.datos })); } catch (e) { console.warn('cámara', e); this.espera = true; }
  }
  pintar(f) {
    const l = this.lienzo, w = f.displayWidth, h = f.displayHeight, parada = this.giro % 180 !== 0, W = parada ? h : w, H = parada ? w : h;
    if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
    const g = l.getContext('2d');
    g.setTransform(1, 0, 0, 1, W / 2, H / 2); g.rotate(this.giro * Math.PI / 180); g.drawImage(f, -w / 2, -h / 2);
  }
  cerrar() { try { if (this.abre && this.abre.state !== 'closed') this.abre.close(); } catch { /* ya */ } this.abre = null; this.espera = true; }
}

const aviso = (o, que, ms) => new Promise((ok) => { const t = setTimeout(ok, ms, false); que(() => { clearTimeout(t); ok(true); }); });

/** El Moto contestó pero no se encontraron. Desde Android 17 Chrome necesita permiso para hablar con aparatos del mismo wifi, y la página no puede saber si lo tiene. */
export const noConecto = (ua) => /Android/.test(ua)
  ? 'No pude conectar con el Moto. Si estás en el wifi de la casa, falta un permiso: Ajustes del celular → Aplicaciones → Chrome → Permisos → Dispositivos cercanos → Permitir. Si estás por fuera, prueba con otro internet.'
  : 'Este internet no dejó conectar directo con la casa. Prueba con otro.';

/** Se conecta con el Moto. `pedir(oferta)` le lleva el saludo y trae la respuesta. Devuelve { decir, cerrar } o { error }. */
export async function conectar(pedir, { alMensaje, alCuadro, alCerrar }) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] });
  const canal = pc.createDataChannel('aria'), arma = new Armador();
  canal.binaryType = 'arraybuffer';
  let vivo = true, latido;
  const cerrar = () => { if (!vivo) return; vivo = false; clearInterval(latido); pc.close(); };
  const seFue = () => { if (vivo) { cerrar(); alCerrar(); } };
  canal.onmessage = (e) => {
    if (!vivo) return;
    if (typeof e.data === 'string') { try { alMensaje(JSON.parse(e.data)); } catch (x) { console.warn('cámara', x); } } else { const q = arma.meter(e.data); if (q) alCuadro(q); }
  };
  await pc.setLocalDescription(await pc.createOffer());
  if (pc.iceGatheringState !== 'complete') await aviso(pc, (ok) => { pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') ok(); }; }, 2000);
  const r = await pedir(pc.localDescription.sdp).catch(() => ({ error: 'Revisa el internet.' }));
  if (!r?.respuesta) { cerrar(); return { error: r?.nadie ? 'El Moto no contesta: mira que esté prendido y con wifi.' : r?.error || 'El Moto no pudo abrir la cámara.' }; }
  const abierto = aviso(canal, (ok) => { canal.onopen = ok; }, 15000);
  await pc.setRemoteDescription({ type: 'answer', sdp: r.respuesta });
  if (!(await abierto)) { cerrar(); return { error: noConecto(navigator.userAgent) }; }
  canal.onclose = seFue;
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') seFue(); };
  const decir = (o) => { if (vivo && canal.readyState === 'open') canal.send(JSON.stringify(o)); };
  latido = setInterval(() => decir({ vivo: 1 }), 5000); // si deja de llegar, el Moto suelta la cámara
  return { decir, cerrar };
}
