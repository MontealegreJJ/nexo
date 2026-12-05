// Resumen de la semana (el domingo): plata, tiempo, sueño y domicilios, con consejos sacados de tus datos.
import { hoy, sumarDias, sum, aFecha, plata, fechaBonita } from './util.js';
import { categoria } from './store.js';
import * as F from './finanzas.js';
import * as T from './tiempo.js';
import { resumenSueno } from './salud.js';
import * as Dm from './domicilios.js';

const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const gastosEntre = (D, a, b) => D.movimientos.filter((m) => m.tipo === 'gasto' && !m.previa && m.fecha >= a && m.fecha <= b);

// La semana que se resume: el domingo y el lunes muestran la semana que termina/terminó
export function lunesResumen(fecha = hoy()) {
  const d = aFecha(fecha).getDay();
  const l = T.lunesDe(fecha);
  return d === 0 ? l : d === 1 ? sumarDias(l, -7) : l;
}

export function resumenSemana(D, lunes = lunesResumen()) {
  const dom = sumarDias(lunes, 6);
  const hasta = dom < hoy() ? dom : hoy();
  const consejos = [];

  // ---- plata ----
  const gastos = gastosEntre(D, lunes, dom);
  const total = sum(gastos, (m) => m.monto);
  const antes = sum(gastosEntre(D, sumarDias(lunes, -7), sumarDias(lunes, -1)), (m) => m.monto);
  const porCat = {};
  for (const m of gastos) porCat[m.categoria] = (porCat[m.categoria] || 0) + m.monto;
  // promedio de las 4 semanas anteriores por categoría
  const base = {};
  for (let k = 1; k <= 4; k++) for (const m of gastosEntre(D, sumarDias(lunes, -7 * k), sumarDias(lunes, -7 * k + 6))) base[m.categoria] = (base[m.categoria] || 0) + m.monto / 4;
  const cats = Object.entries(porCat).map(([c, v]) => ({ c, nombre: categoria(c).nombre, color: categoria(c).color, v, cambio: base[c] >= 10000 ? pct(v, base[c]) : null })).sort((a, b) => b.v - a.v);
  for (const x of cats) if (x.cambio != null && x.cambio >= 30 && x.v >= 20000) consejos.push({ tipo: 'plata', texto: `Esta semana gastaste ${x.cambio} % más en ${x.nombre.toLowerCase()} que lo normal (${plata(x.v)} contra ${plata(Math.round(base[x.c]))}).` });
  const ingresos = D.movimientos.filter((m) => m.tipo === 'ingreso' && !m.previa && m.fecha >= lunes && m.fecha <= dom);
  const picap = sum(ingresos.filter((m) => m.categoria === 'picap'), (m) => m.monto);
  // ¿pagaste con la tarjeta que no era?
  const malTarjeta = {};
  for (const m of gastos) {
    const ideal = F.tarjetaPara(D, m.categoria);
    if (!ideal || m.tarjetaId === ideal.id) continue;
    (malTarjeta[m.categoria] ||= { ideal, veces: 0, monto: 0 }).veces++;
    malTarjeta[m.categoria].monto += m.monto;
  }
  for (const [c, x] of Object.entries(malTarjeta)) if (x.monto >= 15000) consejos.push({ tipo: 'tarjeta', texto: `Para ${categoria(c).nombre.toLowerCase()} usa la ${x.ideal.nombre}: es la que le asignaste (esta semana pagaste ${x.veces === 1 ? 'una vez' : x.veces + ' veces'} con otra o en efectivo).` });
  // presupuesto del mes
  const mes = F.resumenMes(D, hasta.slice(0, 7));
  for (const p of mes.presupuesto) if (p.pct >= 0.8) consejos.push({ tipo: p.pct > 1 ? 'alerta' : 'plata', texto: p.pct > 1 ? `Te pasaste del presupuesto de ${categoria(p.cat).nombre.toLowerCase()}: llevas ${plata(p.gastado)} de ${plata(p.tope)}.` : `Vas en el ${Math.round(p.pct * 100)} % del presupuesto de ${categoria(p.cat).nombre.toLowerCase()} y quedan ${30 - Number(hasta.slice(8))} días del mes.` });
  // pagos de tarjeta de los próximos 10 días
  const pagos = D.tarjetas.map((t) => ({ t, e: F.estadoTarjeta(D, t).proximo })).filter(({ e }) => e && e.pendiente > 0 && e.pago >= hoy() && e.pago <= sumarDias(hoy(), 10)).sort((a, b) => a.e.pago.localeCompare(b.e.pago));
  // cobros: lo que te abonaron y lo que falta
  const abonos = D.deudas.filter((d) => d.tipo === 'meDeben').flatMap((d) => (d.abonos || []).filter((a) => a.fecha >= lunes && a.fecha <= dom).map((a) => ({ ...a, persona: d.persona })));
  const teDeben = sum(D.deudas.filter((d) => d.tipo === 'meDeben'), F.saldoDeuda);
  if (teDeben > 0 && !abonos.length) {
    const mayor = D.deudas.filter((d) => d.tipo === 'meDeben' && F.saldoDeuda(d) > 0).sort((a, b) => F.saldoDeuda(b) - F.saldoDeuda(a))[0];
    if (mayor) consejos.push({ tipo: 'cobro', texto: `Nadie te abonó esta semana. ${mayor.persona} es quien más te debe (${plata(F.saldoDeuda(mayor))}): escríbele.` });
  }

  // ---- tiempo ----
  const P = T.planear(D, lunes);
  const metas = T.METAS.map((m) => {
    const r = P.resumen[m.k];
    if (!r) return null;
    return m.k === 'ejercicio' ? { ...m, meta: r.meta, hecho: r.hecho } : { ...m, meta: Math.round(r.meta / 6) / 10, hecho: Math.round(r.hecho / 6) / 10 };
  }).filter((m) => m && m.meta > 0);
  const cortas = metas.filter((m) => m.k !== 'juego' && m.hecho / m.meta < 0.5);
  if (cortas.length) {
    const n = (x) => String(x).replace('.', ',');
    const lista = cortas.map((m) => `${m.nombre.toLowerCase()} ${n(m.hecho)} de ${n(m.meta)} ${m.unidad}`);
    const txt = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}` : lista[0];
    consejos.push({ tipo: 'tiempo', texto: `Te quedaron cortas las metas: ${txt}. Si es mucho para esta época, bájalas en Metas y horas de la semana; si no, empieza el lunes con un bloque corto de la que más te importe.` });
  }
  const juego = metas.find((m) => m.k === 'juego');
  if (juego && juego.hecho > juego.meta * 1.25) consejos.push({ tipo: 'tiempo', texto: `Jugaste ${String(juego.hecho).replace('.', ',')} h y la meta era ${String(juego.meta).replace('.', ',')} h. Ojo, que eso sale del sueño.` });
  const trabajo = Math.round(P.abasto.trabajo / 6) / 10;
  const siguienteLunes = sumarDias(lunes, 7);
  const horarioNuevo = (D.turnos || []).some((t) => T.lunesDe(t.fecha) === siguienteLunes);

  // ---- sueño ----
  const sueno = resumenSueno(D, hasta, 7);
  if (!sueno.vacio) {
    const h = (m) => T.duracion(Math.round(m));
    if (sueno.prom < sueno.meta - 30) consejos.push({ tipo: 'sueno', texto: `Dormiste en promedio ${h(sueno.prom)} y tu meta es ${h(sueno.meta)}. Te faltaron ${h(sueno.deuda)} en la semana.` });
    if (sueno.despierta.varia > 60) consejos.push({ tipo: 'sueno', texto: `Te levantas a horas muy distintas (±${Math.round(sueno.despierta.varia)} min). Lo que más ayuda es levantarse siempre a la misma hora, ${T.hora12(sueno.despierta.mediana)} por ejemplo, aunque te acuestes tarde.` });
    if (sueno.estres != null && sueno.estres >= 50) consejos.push({ tipo: 'sueno', texto: `Tu estrés promedio del reloj fue ${Math.round(sueno.estres)}/100. Ojo con las noches cortas y la pantalla antes de dormir.` });
  } else consejos.push({ tipo: 'sueno', texto: 'No tengo datos de sueño de esta semana. En Salud está cómo bajarlos del reloj (toma un minuto).' });

  // ---- domicilios (de este celular) ----
  const dm = Dm.estadisticas(Dm.cargar(), lunes);
  if (dm.pedidos && dm.esperaProm >= 4) consejos.push({ tipo: 'domicilios', texto: `Esperaste ${Math.round(dm.esperaTotal)} min en total a que bajaran (${Math.round(dm.esperaProm)} min por pedido). Llama antes de llegar a los que más se demoran.` });

  return { lunes, dom, hasta, total, antes, cambio: pct(total, antes), cats, ingresos: sum(ingresos, (m) => m.monto), picap, pagos, abonos, teDeben, metas, trabajo, abasto: P.abasto, horarioNuevo, siguienteLunes, sueno, dm, consejos, nMov: gastos.length + ingresos.length };
}

export const tituloSemana = (r) => `${fechaBonita(r.lunes)} – ${fechaBonita(r.dom)}`;
