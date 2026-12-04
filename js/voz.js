// Dictado por voz con el reconocedor del navegador (Chrome/Edge en Android y PC, Safari en iPhone).
// El audio lo procesa el servicio de voz del navegador; Nexo solo recibe el texto.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const vozDisponible = !!SR;

let activo = null;

export function escuchar({ alParcial, alFinal, alError, alTerminar } = {}) {
  if (!SR) { alError?.('no-disponible'); return null; }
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

export function detener() { try { activo?.stop(); } catch {} activo = null; }
export const escuchando = () => !!activo;

export function mensajeError(code) {
  return ({
    'not-allowed': 'Dale permiso al micrófono en el navegador',
    'service-not-allowed': 'Dale permiso al micrófono en el navegador',
    'no-speech': 'No te escuché, intenta otra vez',
    'audio-capture': 'No encontré micrófono',
    'network': 'El dictado necesita internet',
    'no-disponible': 'Este navegador no tiene dictado; usa el micrófono del teclado',
  })[code] || 'No pude escuchar';
}
