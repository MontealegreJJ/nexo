// Alertas al anotar un gasto y "¿puedo gastar…?". Son cuentas, sin IA, y nada de aquí guarda datos.
// Lo usan la app, Aria (básico y con IA) y la función "reloj" (que lo empaqueta en su app.js).
import { hoy, sumarDias, moverPeriodo, fechaDia, iso, sum } from './util.js';
import { categoria } from './store.js';
import { cajaPorBolsillo, cuotasDe, estadoTarjeta, extracto, cargosTarjeta } from './finanzas.js';

const $ = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const el = (f) => `el ${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
const enMes = (per, dia) => { const [y, m] = per.split('-').map(Number); return iso(fechaDia(y, m, dia)); };
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const real = (m) => m.tipo === 'gasto' && !m.ajuste && !m.previa;

/** Hasta cuándo tiene que durar la plata: la próxima quincena o, si no hay, 15 días. */
export function hastaCuando(D) {
  const h = hoy(), per = h.slice(0, 7);
  const dias = D.ajustes?.nomina?.activo === false ? [] : (D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
  const q = [per, moverPeriodo(per, 1)].flatMap((p) => dias.map((d) => enMes(p, d))).filter((f) => f > h).sort()[0];
  return q ? { fecha: q, quincena: true } : { fecha: sumarDias(h, 15), quincena: false };
}

/** Lo que hay que pagar antes de esa fecha: tarjetas (también lo vencido) y gastos fijos sin marcar. */
export function compromisos(D, hasta = hastaCuando(D).fecha) {
  const h = hoy(), per = h.slice(0, 7), pers = [per, moverPeriodo(per, 1)];
  const out = [];
  for (const t of D.tarjetas) {
    const cargos = cargosTarjeta(D, t);
    const vencido = estadoTarjeta(D, t).vencido;
    if (vencido > 0) out.push({ nombre: t.nombre, monto: vencido, fecha: h, vencido: true });
    for (const p of pers) {
      const e = extracto(D, t, p, cargos);
      if (e.pendiente > 0 && e.pago >= h && e.pago <= hasta) out.push({ nombre: t.nombre, monto: e.pendiente, fecha: e.pago });
    }
  }
  for (const p of pers) {
    const hechos = new Set(D.fijosHechos?.[p] || []);
    for (const f of D.fijos) {
      if (!f.activo || f.tipo !== 'gasto' || f.metodo === 'tarjeta' || f.desde > p || hechos.has(f.id)) continue;
      const fecha = enMes(p, f.dia);
      if (fecha >= h && fecha <= hasta) out.push({ nombre: f.nombre, monto: Number(f.monto) || 0, fecha });
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// La plata de hoy menos los pagos que vienen. null si este mes no ha dicho cuánta plata tiene.
function cuentas(D, hasta) {
  const B = cajaPorBolsillo(D);
  if (!B) return null;
  const pagos = compromisos(D, hasta);
  let queda = B.total, corto = null;
  for (const p of pagos) { queda -= p.monto; if (queda < 0 && !corto) corto = { ...p, falta: Math.min(p.monto, -queda) }; }
  return { caja: B.total, libre: queda, corto };
}

/** Lo que hay y lo que queda libre, ya descontados los pagos hasta la quincena. null si no se sabe cuánto hay. */
export function plataLibre(D) {
  const H = hastaCuando(D), c = cuentas(D, H.fecha);
  return c && { caja: c.caja, libre: c.libre, bolsillos: cajaPorBolsillo(D), ...H };
}

const textoFalta = (c) => (c.corto
  ? `te ${Math.round(c.corto.falta) === 1 ? 'falta' : 'faltan'} ${$(c.corto.falta)} para ${c.corto.nombre}, que ${c.corto.vencido ? 'ya está vencida' : `se paga ${el(c.corto.fecha)}`}${-c.libre - c.corto.falta >= 1 ? ` (y ${$(-c.libre)} en total con los otros pagos)` : ''}`
  : `gastas ${$(-c.libre)} más de lo que tienes en tus bolsillos`);
const plazo = (H) => (H.quincena ? `hasta la quincena (${el(H.fecha)})` : 'para los próximos 15 días');

// Las cuentas sin el gasto y con el gasto (esté o no anotado ya)
function comparar(D, m) {
  const H = hastaCuando(D);
  const sin = { ...D, movimientos: D.movimientos.filter((x) => x !== m && (!m.id || x.id !== m.id)) };
  const con = { ...sin, movimientos: [...sin.movimientos, m] };
  return { H, sin, con, antes: cuentas(sin, H.fecha), luego: cuentas(con, H.fecha) };
}

const pasado = (D, m) => {
  const t = m.metodo === 'tarjeta' && D.tarjetas.find((x) => x.id === m.tarjetaId);
  const s = t && estadoTarjeta(D, t);
  return s && s.cupo && s.disponible < 0 ? { t, de: -s.disponible } : null;
};
const esGrande = (monto, antes, luego) => antes && antes.libre > 0 && monto >= 30000 && antes.libre - luego.libre >= antes.libre / 2;

function lunesDe(f) { return sumarDias(f, -((new Date(f + 'T12:00').getDay() + 6) % 7)); }

/** La alerta de un gasto (una sola, la más importante) o null. */
export function revisarGasto(D, m) {
  const h = hoy(), monto = Number(m.monto) || 0;
  if (!real(m) || !(monto > 0) || m.fecha > h || m.fecha < sumarDias(h, -7)) return null;
  const { H, sin, con, antes, luego } = comparar(D, m);

  if (luego && luego.libre < 0 && luego.libre < antes.libre && (antes.libre >= 0 || monto >= 20000))
    return { clave: 'no_alcanza', nivel: 'rojo', texto: `Ojo: con esto ${textoFalta(luego)}.` };

  const p = pasado(con, m);
  if (p) return { clave: 'cupo', nivel: 'amarillo', texto: `Ojo: con esto te pasas ${$(p.de)} del cupo de ${p.t.nombre}.` };

  if (esGrande(monto, antes, luego))
    return { clave: 'grande', nivel: 'amarillo', texto: `Ojo: eso es el ${Math.round(((antes.libre - luego.libre) / antes.libre) * 100)} % de lo que tenías libre. Te quedan ${$(luego.libre)} ${plazo(H)}.` };

  if (m.categoria !== 'otros' && monto >= 20000) {
    const desde = sumarDias(h, -90);
    const xs = sin.movimientos.filter((x) => real(x) && x.categoria === m.categoria && x.fecha >= desde && x.fecha <= h).map((x) => Number(x.monto) || 0);
    const med = xs.length >= 8 ? mediana(xs) : 0;
    if (med > 0 && monto >= med * 3) return { clave: 'raro', nivel: 'amarillo', texto: `Ojo: es ${Math.floor(monto / med)} veces lo que sueles gastar en ${categoria(m.categoria).nombre.toLowerCase()} (${$(med)}).` };
  }

  const lunes = lunesDe(h);
  if (m.fecha >= lunes) {
    const semana = (ini) => sum(sin.movimientos.filter((x) => real(x) && x.fecha >= ini && x.fecha < sumarDias(ini, 7) && x.fecha <= h), (x) => x.monto);
    const previas = [1, 2, 3, 4].map((n) => semana(sumarDias(lunes, -7 * n)));
    const limite = previas.every((x) => x > 0) ? Math.max(50000, mediana(previas) * 2) : 0;
    const iba = semana(lunes);
    if (limite && iba < limite && iba + monto >= limite) return { clave: 'semana', nivel: 'amarillo', texto: `Ojo: esta semana ya llevas ${$(iba + monto)}, el doble de lo que sueles gastar (${$(mediana(previas))}).` };
  }
  return null;
}

/** "¿Puedo gastar X?": hace las cuentas sin anotar nada. puede: 'si' | 'ojo' | 'no' | null (no se sabe). */
export function puedoGastar(D, { monto, categoria: cat = 'otros', tarjetaId = null, cuotas = 1 }) {
  monto = Number(monto) || 0;
  const t = tarjetaId ? D.tarjetas.find((x) => x.id === tarjetaId) : null;
  const m = { id: '__pregunta', tipo: 'gasto', monto, categoria: cat, fecha: hoy(), cuotas: Math.max(1, Number(cuotas) || 1), metodo: t ? 'tarjeta' : 'cuenta', tarjetaId: t ? t.id : null, ...(t ? {} : { bolsillo: 'bbva' }) };
  const { H, con, antes, luego } = comparar(D, m);

  const p = pasado(con, m);
  if (p) return { puede: 'no', texto: `Con ${t.nombre} no: te pasarías ${$(p.de)} del cupo.` };
  if (!antes) return { puede: null, texto: 'Para decirte necesito saber cuánta plata tienes: dime cuánto hay en Efectivo, en Nequi y en la Cuenta BBVA.' };
  if (antes.libre < 0) return { puede: 'no', texto: `Mejor no: aun sin gastar eso, ${textoFalta(antes)}.` };
  if (luego.libre < 0) return { puede: 'no', texto: `Mejor no: ${textoFalta(luego)}. ${antes.libre >= 1000 ? `Puedes gastar hasta ${$(antes.libre)} ${plazo(H)}.` : `No tienes plata libre ${plazo(H)}.`}` };

  if (t && luego.libre === antes.libre) {
    const c = cuotasDe(t, m)[0];
    return { puede: 'si', texto: `Sí cabe en ${t.nombre}, pero acuérdate de que la pagas ${el(c.pago)}: ${$(c.total)}${m.cuotas > 1 ? ' la primera cuota' : ''}. Tus pagos ${plazo(H)} no cambian.` };
  }
  const cola = `te quedarían ${$(luego.libre)} ${plazo(H)}, sin contar lo del día a día`;
  if (esGrande(monto, antes, luego)) return { puede: 'ojo', texto: `Te alcanza, pero quedas justo: de ${$(antes.libre)} libres ${cola}.` };
  return { puede: 'si', texto: `Sí te alcanza: ya descontando tus pagos tienes ${$(antes.libre)} libres y ${cola}.` };
}
