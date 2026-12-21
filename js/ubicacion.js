// GPS: dónde está Juan mientras la app está abierta (una página web no puede seguirlo con la app cerrada).
// La posición se queda en este celular; la dirección aproximada se saca de OpenStreetMap (Nominatim)
// y Aria la recibe en su contexto. Para las rutas, la dirección se ubica en la cuadrícula de calles y carreras.
import * as Dm from './domicilios.js';

const LLAVE = 'nexo.ubicacion';
let vigia = null, ultimoGeo = 0, oyentes = new Set();

export const disponible = () => 'geolocation' in navigator;
export function ultima() { try { return JSON.parse(localStorage.getItem(LLAVE)) || null; } catch { return null; } }
const guardar = (u) => { localStorage.setItem(LLAVE, JSON.stringify(u)); oyentes.forEach((f) => f(u)); };
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
// ¿qué tan vieja es? (minutos)
export const minutos = (u = ultima()) => (u ? Math.round((Date.now() - u.t) / 60000) : Infinity);

const metros = (a, b) => {
  const r = 6371000, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
};

// "Carrera 104" + "139-20" → "Carrera 104 # 139-20"
async function direccionDe(lat, lon) {
  const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=18&addressdetails=1&accept-language=es`;
  const r = await fetch(u, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('Nominatim ' + r.status);
  const j = await r.json();
  const a = j.address || {};
  const via = a.road || a.pedestrian || a.footway || '';
  const num = a.house_number ? String(a.house_number).replace(/\s+/g, '') : '';
  const dir = via ? `${via}${num ? ` # ${num}` : ''}` : '';
  return {
    dir,
    barrio: a.neighbourhood || a.suburb || a.quarter || '',
    localidad: a.city_district || a.borough || a.suburb || '',
    ciudad: a.city || a.town || a.village || '',
  };
}

async function alPunto(p) {
  const nuevo = { lat: p.coords.latitude, lon: p.coords.longitude, prec: Math.round(p.coords.accuracy || 0), t: Date.now() };
  const viejo = ultima();
  // la dirección se pide si se movió más de 120 m o pasaron 10 minutos (Nominatim pide máximo 1 consulta por segundo)
  const pedir = !viejo || !viejo.dir || metros(viejo, nuevo) > 120 || Date.now() - ultimoGeo > 10 * 60000;
  Object.assign(nuevo, viejo && metros(viejo, nuevo) <= 120 ? { dir: viejo.dir, barrio: viejo.barrio, localidad: viejo.localidad, ciudad: viejo.ciudad, pos: viejo.pos } : {});
  guardar(nuevo);
  if (!pedir || Date.now() - ultimoGeo < 1500) return;
  ultimoGeo = Date.now();
  try {
    const g = await direccionDe(nuevo.lat, nuevo.lon);
    const pos = Dm.ubicar(g.dir);
    guardar({ ...ultima(), ...g, pos: pos ? { x: pos.x, y: pos.y } : null });
  } catch {}
}

// Arranca o para según la app esté a la vista (así no gasta batería en el bolsillo)
export function activar() {
  if (!disponible()) return false;
  const encender = () => {
    if (vigia != null || document.hidden) return;
    vigia = navigator.geolocation.watchPosition(alPunto, () => {}, { enableHighAccuracy: true, maximumAge: 60000, timeout: 30000 });
  };
  const apagar = () => { if (vigia != null) navigator.geolocation.clearWatch(vigia); vigia = null; };
  if (!activar.listo) {
    document.addEventListener('visibilitychange', () => (document.hidden ? apagar() : activar.on && encender()));
    activar.listo = true;
  }
  activar.on = true;
  activar.apagar = apagar;
  encender();
  return true;
}
export function desactivar() { activar.on = false; activar.apagar?.(); }

// Pide el permiso (lo muestra el navegador) y la primera posición
export const pedirPermiso = () => new Promise((res) => {
  if (!disponible()) return res(false);
  navigator.geolocation.getCurrentPosition((p) => { alPunto(p); res(true); }, () => res(false), { enableHighAccuracy: true, timeout: 20000 });
});

// Para Aria: "Carrera 104 # 139-20 (Suba), hace 3 min"
export function texto(u = ultima()) {
  if (!u) return '';
  const lugar = [u.dir, [u.barrio, u.localidad].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')].filter(Boolean).join(' — ');
  const m = minutos(u);
  return `${lugar || `${u.lat.toFixed(4)}, ${u.lon.toFixed(4)}`}${u.prec > 80 ? ` (precisión ${u.prec} m)` : ''}, ${m < 2 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`}`;
}
// La casa de Juan: se usa cuando el GPS no tiene una posición reciente
export const KENNEDY = { nombre: 'Kennedy', lat: 4.63, lon: -74.15, gps: false };
// Dónde está para el clima y la pantalla de Aria: el GPS si es de las últimas 3 horas, si no Kennedy
export function lugarActual(maxMin = 180) {
  const u = ultima();
  if (!u || minutos(u) > maxMin) return { ...KENNEDY };
  const nombre = [u.localidad, u.barrio, u.ciudad].map((x) => String(x || '').replace(/^localidad\s+(de\s+)?/i, '').trim()).find(Boolean) || 'Aquí';
  return { nombre, lat: u.lat, lon: u.lon, gps: true };
}
// Punto en la cuadrícula (para ordenar rutas) si es reciente
export const posReciente = (maxMin = 20) => { const u = ultima(); return u && u.pos && minutos(u) <= maxMin ? u.pos : null; };
