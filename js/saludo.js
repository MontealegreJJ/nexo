// El saludo de la mañana: cómo durmió, qué tiene hoy, si llueve y qué se paga. Lo arma el código, sin IA: sale igual en la app, el PC,
// el reloj, la burbuja y el Moto. Se dice en voz alta, así que va corto: lo que no hay, no se nombra.
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import { desdeWebhook, resumenSueno, ultimaNoche } from './salud.js';
import { diasEntre, diasMes, fechaBonita, hoy, plata, sinTildes, sumarDias } from './util.js';

/** "Buenos días", "Hola Aria, buenos días", "Buen día" y nada más ("buenos días, ¿qué tengo hoy?" lo contesta Aria como siempre). */
export const esSaludo = (t) => /^(?:(?:hola|oye|hey) )?(?:aria )?(?:muy )?(?:buenos dias|buen dia)(?: aria)?$/.test(sinTildes(String(t || '')).replace(/[¡!¿?.,]+/g, ' ').replace(/\s+/g, ' ').trim());
export const esManana = (d = new Date()) => d.getHours() >= 4 && d.getHours() < 12;
export const tocaSaludo = (t) => esSaludo(t) && esManana();

const punto = (t) => (/[.!?]$/.test(t) ? t : t + '.');
const juntar = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
const deA = (a, b) => `de ${T.hora12(a)} a ${T.hora12(b)}`;
const cuando = (d) => (d < 0 ? 'ya se venció' : d === 0 ? 'es hoy' : d === 1 ? 'es mañana' : '');

/** Le pone a D las noches que llegaron del reloj y que la app todavía no ha guardado. filas: las de nexo_salud. */
export function conSueno(D, filas) {
  const ns = filas?.length ? desdeWebhook(filas, sumarDias(hoy(), -2)).noches : [];
  const ya = new Set(ns.map((n) => n.fecha));
  return ns.length ? { ...D, noches: [...(D.noches || []).filter((n) => !ya.has(n.fecha)), ...ns] } : D;
}

export async function pedirClima({ lat, lon }) {
  const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability&timezone=America%2FBogota&forecast_days=1`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).catch(() => null);
  return w?.hourly?.time?.map((t, k) => ({ h: Number(t.slice(11, 13)), p: w.hourly.precipitation_probability[k] })) || null;
}

function sueno(D) {
  const n = ultimaNoche(D);
  if (!n || n.fecha !== hoy() || !(n.min > 0)) return '';
  const h = Math.floor(n.min / 60), m = Math.round(n.min % 60), r = resumenSueno(D, sumarDias(hoy(), -1), 7);
  const t = `Dormiste ${h} ${h === 1 ? 'hora' : 'horas'}${m ? ` y ${m} minutos` : ''}`;
  if (n.min < 330) return `${t}: poquito, así que hoy trata de acostarte temprano.`;
  const dif = r.vacio ? 0 : n.min - r.prom;
  return dif > 40 ? `${t}, más que de costumbre.` : dif < -40 ? `${t}, menos que de costumbre.` : `${t}.`;
}

/** Lo fijo que falta hoy: clases (juntas), citas y el turno. */
function dia(D, min) {
  const d = T.planear(D, T.lunesDe(hoy()), { desde: hoy() }).dias.find((x) => x.fecha === hoy());
  const xs = (d?.bloques || []).filter((x) => ['evento', 'turno'].includes(x.tipo) && !x.antes && x.ib > min);
  const clases = xs.filter((x) => x.clase), partes = [];
  if (clases.length) partes.push({ a: clases[0].ra, t: clases.length === 1 ? `${clases[0].titulo} ${deA(clases[0].ra, clases[0].rb)}` : `clases ${deA(clases[0].ra, clases[clases.length - 1].rb)}` });
  for (const x of xs) if (!x.clase) partes.push({ a: x.ra, t: `${x.titulo} ${deA(x.ra, x.rb)}` });
  const lleva = [...new Set(xs.map((x) => x.lleva).filter(Boolean))];
  const conHorario = (D.turnos || []).some((t) => T.lunesDe(t.fecha) === T.lunesDe(hoy()));
  return (partes.length ? punto(`Hoy tienes ${juntar(partes.sort((p, q) => p.a - q.a).slice(0, 4).map((p) => p.t))}`) : `Hoy no tienes nada fijo${conHorario ? '' : ", aunque todavía no tengo tu horario de Domino's de esta semana"}.`)
    + (lleva.length ? ` Lleva ${juntar(lleva)}.` : '');
}

function lluvia(clima, min) {
  const x = (clima || []).find((c) => c.p >= 50 && (c.h + 1) * 60 > min);
  if (!x) return '';
  return x.h * 60 <= min + 30 ? 'Puede estar lloviendo: lleva el impermeable.' : `Puede llover desde las ${T.hora12(x.h * 60)}: lleva el impermeable.`;
}

/** Pagos vencidos, de hoy, de mañana o de los próximos 3 días: tarjetas y fijos que no van a tarjeta. */
function pagos(D) {
  const h = hoy(), per = h.slice(0, 7), xs = [];
  for (const t of D.tarjetas || []) {
    const s = F.estadoTarjeta(D, t);
    if (s.vencido > 0) xs.push({ n: t.nombre, m: s.vencido, d: -1 });
    const p = s.proximo, d = p?.pago ? diasEntre(h, p.pago) : 99;
    if (p?.pendiente > 0 && d >= 0 && d <= 3) xs.push({ n: t.nombre, m: p.pendiente, d, f: p.pago });
  }
  const hechos = new Set(D.fijosHechos?.[per] || []), [y, m] = per.split('-').map(Number);
  for (const f of D.fijos || []) {
    if (!f.activo || f.tipo !== 'gasto' || f.metodo === 'tarjeta' || f.desde > per || hechos.has(f.id)) continue;
    const d = Math.min(f.dia, diasMes(y, m)) - Number(h.slice(8));
    if (d >= 0 && d <= 1) xs.push({ n: f.nombre, m: f.monto, d });
  }
  xs.sort((a, b) => a.d - b.d);
  const mas = xs.length - 2;
  return xs.slice(0, 2).map((x) => `El pago de ${x.n}, ${plata(x.m)}, ${cuando(x.d) || `es el ${fechaBonita(x.f, { dia: true })}`}.`).join(' ') + (mas > 0 ? ` Y hay ${mas === 1 ? 'otro pago' : `otros ${mas} pagos`} cerca.` : '');
}

function pendientes(D, min) {
  const rs = (D.recordatorios || []).filter((r) => !r.hecho && r.fecha === hoy() && T.hm(r.hora) >= min).sort((a, b) => a.hora.localeCompare(b.hora)).slice(0, 2);
  const ts = (D.tareas || []).filter((t) => !t.hecha && t.entrega && diasEntre(hoy(), t.entrega) >= 0 && diasEntre(hoy(), t.entrega) <= 1).slice(0, 2);
  return [...rs.map((r) => punto(`A las ${T.hora12(T.hm(r.hora))} te recuerdo: ${r.texto}`)), ...ts.map((t) => punto(`${t.entrega === hoy() ? 'Hoy' : 'Mañana'} entregas ${t.titulo}`))].join(' ');
}

/** min: minutos desde la medianoche. clima: lo de pedirClima, o null. */
export function saludoManana(D, { min = new Date().getHours() * 60 + new Date().getMinutes(), clima = null } = {}) {
  const probar = (f) => { try { return f(); } catch (e) { console.error('saludo', e); return ''; } }; // si algo falla, lo demás sale igual
  return [`Buenos días, ${String(D.ajustes?.nombre || 'Juan').split(' ')[0]}.`, probar(() => sueno(D)), probar(() => dia(D, min)), probar(() => lluvia(clima, min)), probar(() => pendientes(D, min)), probar(() => pagos(D))].filter(Boolean).join(' ');
}
