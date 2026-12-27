// Cálculos de plata: extractos de tarjeta, resumen del mes, alertas y recomendador.
// Los intereses son aproximados: abono constante a capital + interés sobre el saldo,
// que es como liquidan la mayoría de bancos en Colombia. Compras a 1 cuota no pagan interés.
import { aFecha, iso, hoy, diasMes, fechaDia, periodo, periodoDe, sumarMeses, moverPeriodo, diasEntre, sum } from './util.js';
import { categoria, BOLSILLOS } from './store.js';
import { sueldoMes, pagosPendientes, novedades } from './nomina.js';
import { porContestar } from './horas.js';

export const tasaMensual = (ea) => Math.pow(1 + (Number(ea) || 0) / 100, 1 / 12) - 1;

// Corte y fecha de pago para una compra hecha en `fecha` (k = cuota adicional)
export function ciclo(t, fecha, k = 0) {
  const d = aFecha(fecha);
  let y = d.getFullYear(), m = d.getMonth() + 1;
  if (d.getDate() > Math.min(t.diaCorte, diasMes(y, m))) [y, m] = sumarMeses(y, m, 1);
  [y, m] = sumarMeses(y, m, k);
  const corte = fechaDia(y, m, t.diaCorte);
  const [py, pm] = t.diaPago > t.diaCorte ? [y, m] : sumarMeses(y, m, 1);
  const pago = fechaDia(py, pm, t.diaPago);
  return { corte: iso(corte), pago: iso(pago), periodo: periodo(pago) };
}

// Corte y pago del extracto que se paga en el mes `per`
export function cicloDePeriodo(t, per) {
  const [y, m] = per.split('-').map(Number);
  const [cy, cm] = t.diaPago > t.diaCorte ? [y, m] : sumarMeses(y, m, -1);
  return { corte: iso(fechaDia(cy, cm, t.diaCorte)), pago: iso(fechaDia(y, m, t.diaPago)), periodo: per };
}

export function cuotasDe(t, compra) {
  const n = Math.max(1, parseInt(compra.cuotas, 10) || 1);
  const A = Number(compra.monto) || 0;
  const i = n > 1 && !compra.sinInteres ? tasaMensual(t.tasaEA) : 0;
  const out = [];
  for (let k = 0; k < n; k++) {
    const saldo = (A * (n - k)) / n;
    const capital = A / n, interes = saldo * i;
    out.push({ k: k + 1, n, ...ciclo(t, compra.fecha, k), capital, interes, total: capital + interes });
  }
  return out;
}

// Todos los cargos de una tarjeta (compras registradas + gastos fijos pagados con ella)
export function cargosTarjeta(D, t) {
  const cargos = [];
  for (const m of D.movimientos) {
    if (m.tipo !== 'gasto' || m.metodo !== 'tarjeta' || m.tarjetaId !== t.id) continue;
    for (const c of cuotasDe(t, m)) cargos.push({ ...c, fechaCompra: m.fecha, nombre: m.nota || categoria(m.categoria).nombre, mov: m });
  }
  const actual = hoy().slice(0, 7);
  for (const f of D.fijos) {
    if (!f.activo || f.tipo !== 'gasto' || f.metodo !== 'tarjeta' || f.tarjetaId !== t.id) continue;
    let p = f.desde > moverPeriodo(actual, -12) ? f.desde : moverPeriodo(actual, -12);
    const fin = moverPeriodo(actual, 1);
    while (p <= fin) {
      const [y, m] = p.split('-').map(Number);
      const fecha = iso(fechaDia(y, m, f.dia));
      for (const c of cuotasDe(t, { monto: f.monto, fecha, cuotas: 1 })) cargos.push({ ...c, fechaCompra: fecha, nombre: f.nombre, fijo: f });
      p = moverPeriodo(p, 1);
    }
  }
  return cargos;
}

export function extracto(D, t, per, cargos = cargosTarjeta(D, t)) {
  const items = cargos.filter((c) => c.periodo === per).sort((a, b) => a.fechaCompra.localeCompare(b.fechaCompra));
  // si pagó toda la tarjeta, las cuotas que faltaban de compras anteriores ya no generan intereses
  const saldada = D.pagosTarjeta.filter((p) => p.tarjetaId === t.id && p.total).reduce((a, p) => (p.fecha > a ? p.fecha : a), '');
  const corte = cicloDePeriodo(t, per).corte;
  const capital = sum(items, (c) => c.capital), intereses = sum(items, (c) => (saldada && c.fechaCompra <= saldada && corte > saldada ? 0 : c.interes));
  // la cuota de manejo solo se suma en meses con movimiento (así no salen extractos fantasma)
  const manejo = items.length ? Number(t.cuotaManejo) || 0 : 0;
  const total = capital + intereses + manejo;
  const pagos = D.pagosTarjeta.filter((p) => p.tarjetaId === t.id && p.periodo === per);
  const pagado = sum(pagos, (p) => p.monto);
  return { ...cicloDePeriodo(t, per), items, capital, intereses, manejo, total, pagos, pagado, pendiente: Math.max(0, total - pagado) };
}

// Lo que se debe hoy de una tarjeta, repartido por extracto (para "pagué toda la tarjeta").
// Cuenta igual que estadoTarjeta: lo vencido completo y, de lo que viene, el capital ya cargado.
export function deudaPorPeriodo(D, t, h = hoy()) {
  const cargos = cargosTarjeta(D, t);
  const pers = [...new Set([...cargos.map((c) => c.periodo), h.slice(0, 7)])].sort();
  const out = [];
  for (const per of pers) {
    const e = extracto(D, t, per, cargos);
    let m;
    if (e.pago < h || e.corte <= h) m = e.pendiente; // vencido o con extracto ya cortado: todo, con intereses
    else {
      const enCurso = cicloDePeriodo(t, moverPeriodo(per, -1)).corte < h;
      const cargado = e.items.filter((c) => c.fechaCompra <= h || (enCurso && c.fijo));
      m = Math.max(0, sum(cargado, (c) => c.capital) + (enCurso && cargado.length ? e.manejo : 0) - e.pagado);
    }
    if (m > 0.5) out.push({ periodo: per, monto: Math.round(m) });
  }
  return out;
}

// Cuánto del cupo está ocupado hoy
export function estadoTarjeta(D, t) {
  const cargos = cargosTarjeta(D, t);
  const h = hoy();
  const pers = new Set(cargos.map((c) => c.periodo));
  pers.add(h.slice(0, 7));
  let usado = 0, vencido = 0;
  for (const per of pers) {
    const e = extracto(D, t, per, cargos);
    if (e.pago < h) { usado += e.pendiente; vencido += e.pendiente; continue; }
    // ciclo en curso: los fijos y la cuota de manejo cuentan desde que arranca el ciclo, porque el banco
    // los carga en sus fechas (no en el día que uno anotó). Si no, un saldo a favor que ya se los comió
    // termina descontándose de las compras nuevas (pasó con la Bogotá el 5 dic: decía 76 mil y eran 124 mil).
    const enCurso = cicloDePeriodo(t, moverPeriodo(per, -1)).corte < h; // ya pasó el corte anterior
    const cargado = e.items.filter((c) => c.fechaCompra <= h || (enCurso && c.fijo));
    const manejo = enCurso && cargado.length ? e.manejo : 0;
    usado += Math.max(0, sum(cargado, (c) => c.capital) + manejo - e.pagado);
  }
  const cupo = Number(t.cupo) || 0;
  // próximo extracto por pagar (el primero cuyo pago es hoy o después)
  let per = h.slice(0, 7);
  let prox = extracto(D, t, per, cargos);
  if (prox.pago < h) { per = moverPeriodo(per, 1); prox = extracto(D, t, per, cargos); }
  return { cargos, usado, vencido, cupo, disponible: cupo - usado, pctUsado: cupo ? usado / cupo : 0, proximo: prox };
}

// ---- Resumen de un mes ----
export function resumenMes(D, per) {
  const movs = D.movimientos.filter((m) => periodoDe(m.fecha) === per && !m.previa);
  const gastos = movs.filter((m) => m.tipo === 'gasto');
  const ingresosMov = movs.filter((m) => m.tipo === 'ingreso');
  const fijosAct = D.fijos.filter((f) => f.activo && f.desde <= per);
  const hechos = new Set(D.fijosHechos[per] || []);
  // sueldo variable: si hay desprendibles, manda el promedio de Nómina en vez del sueldo fijo
  const sueldo = sueldoMes(D, per);
  const fijosIng = fijosAct.filter((f) => f.tipo === 'ingreso' && !(sueldo && f.categoria === 'sueldo'));
  const fijosGas = fijosAct.filter((f) => f.tipo === 'gasto');

  const ingresosVar = sum(ingresosMov, (m) => m.monto);
  const ingresosFijos = sum(fijosIng, (f) => f.monto) + (sueldo ? sueldo.esperado : 0);
  // los ajustes de "cuadrar saldos" mueven la plata disponible, pero no son gastos ni ingresos de verdad
  const ajusteGas = sum(gastos.filter((m) => m.ajuste), (m) => m.monto);
  const ajusteIng = sum(ingresosMov.filter((m) => m.ajuste), (m) => m.monto);
  const consumo = sum(gastos, (m) => m.monto) - ajusteGas;
  const directo = sum(gastos.filter((m) => m.metodo !== 'tarjeta'), (m) => m.monto);
  const conTarjeta = sum(gastos.filter((m) => m.metodo === 'tarjeta'), (m) => m.monto);
  const fijosDirectos = sum(fijosGas.filter((f) => f.metodo !== 'tarjeta'), (f) => f.monto);

  const porCategoria = {};
  for (const m of gastos) if (!m.ajuste) porCategoria[m.categoria] = (porCategoria[m.categoria] || 0) + m.monto;
  const porIngreso = {};
  for (const m of ingresosMov) porIngreso[m.categoria] = (porIngreso[m.categoria] || 0) + m.monto;

  const tarjetas = D.tarjetas.map((t) => ({ t, e: extracto(D, t, per) }));
  const pagoTarjetas = sum(tarjetas, (x) => x.e.total);
  const pendienteTarjetas = sum(tarjetas, (x) => x.e.pendiente);
  const siguiente = sum(D.tarjetas, (t) => extracto(D, t, moverPeriodo(per, 1)).total);

  // préstamos: prestar saca plata, que te presten la mete; los abonos al revés
  let prestamosNeto = 0;
  for (const d of D.deudas) {
    const signo = d.tipo === 'meDeben' ? 1 : -1;
    if (d.afectaCaja && periodoDe(d.fecha) === per) prestamosNeto -= signo * (Number(d.monto) || 0);
    for (const a of d.abonos || []) if (periodoDe(a.fecha) === per) prestamosNeto += signo * (Number(a.monto) || 0);
  }

  const queda = ingresosFijos + ingresosVar - directo - fijosDirectos - pagoTarjetas + prestamosNeto;

  let proyeccion = null, ritmoDiario = 0;
  const h = hoy();
  if (per === h.slice(0, 7)) {
    const dia = Number(h.slice(8)), dm = diasMes(...per.split('-').map(Number));
    ritmoDiario = (directo - ajusteGas) / dia;
    proyeccion = queda - ritmoDiario * (dm - dia);
  }

  const presupuesto = Object.entries(D.presupuestos).map(([cat, tope]) => {
    const gastado = porCategoria[cat] || 0;
    return { cat, tope, gastado, pct: tope ? gastado / tope : 0 };
  }).sort((a, b) => b.pct - a.pct);

  return {
    per, movs, gastos, ingresosVar, ingresosFijos, ingresos: ingresosFijos + ingresosVar,
    consumo, directo, conTarjeta, fijosIng, fijosGas, fijosDirectos, hechos,
    porCategoria, porIngreso, tarjetas, pagoTarjetas, pendienteTarjetas, siguiente, prestamosNeto, sueldo,
    queda, proyeccion, ritmoDiario, presupuesto, ajusteGas, ajusteIng,
  };
}

// ---- Alertas ----
export function alertas(D) {
  const h = hoy(), per = h.slice(0, 7);
  const R = resumenMes(D, per);
  const pct = (D.ajustes.alertaPct || 80) / 100;
  const out = [];
  const tieneDatos = R.ingresos > 0 || D.fijos.length;

  // nómina: desprendibles que faltan y novedades del último
  for (const p of pagosPendientes(D)) {
    out.push({ nivel: p.dias >= 3 ? 'amarillo' : 'info', ir: '#nomina', texto: p.dias === 0 ? 'Hoy es día de pago: descarga el desprendible en el PC y yo lo leo (o súbelo en Nómina).' : `Falta subir el desprendible del pago del ${Number(p.fecha.slice(8))}/${Number(p.fecha.slice(5, 7))} (hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}).` });
  }
  const sin = (D.ajustes.nomina?.activo || (D.desprendibles || []).length) && porContestar(D);
  if (sin) out.push({ nivel: 'info', ir: `#salida/${sin.id}`, texto: '¿Saliste a la hora en tu último turno? Si no, dime a qué hora, para revisar que te lo paguen.' });
  const ultimo = [...(D.desprendibles || [])].sort((a, b) => b.fechaPago.localeCompare(a.fechaPago))[0];
  if (ultimo && diasEntre(ultimo.fechaPago, h) <= 20 && !ultimo.revisado) {
    for (const n of novedades(D, ultimo).filter((n) => n.nivel === 'amarillo')) out.push({ ...n, ir: '#nomina' });
  }

  if (tieneDatos && R.queda < 0) out.push({ nivel: 'rojo', texto: `Este mes no alcanza: faltan $${Math.round(-R.queda).toLocaleString('es-CO')} con lo que ya está comprometido.` });
  else if (tieneDatos && R.proyeccion !== null && R.proyeccion < 0) out.push({ nivel: 'amarillo', texto: `A este ritmo (${'$' + Math.round(R.ritmoDiario).toLocaleString('es-CO')}/día en efectivo y cuenta) terminas el mes en rojo.` });

  for (const p of R.presupuesto) {
    const n = categoria(p.cat).nombre;
    if (p.pct > 1) out.push({ nivel: 'rojo', texto: `Te pasaste en ${n}: llevas ${Math.round(p.pct * 100)} % del presupuesto.`, ir: '#plan' });
    else if (p.pct >= pct) out.push({ nivel: 'amarillo', texto: `${n} va en ${Math.round(p.pct * 100)} % del presupuesto y faltan ${diasMes(...per.split('-').map(Number)) - Number(h.slice(8))} días.`, ir: '#plan' });
  }

  for (const t of D.tarjetas) {
    const s = estadoTarjeta(D, t);
    if (s.vencido > 0) out.push({ nivel: 'rojo', texto: `${t.nombre}: hay ${'$' + Math.round(s.vencido).toLocaleString('es-CO')} de extractos pasados sin marcar como pagados.`, ir: `#tarjeta/${t.id}` });
    const e = s.proximo, dias = diasEntre(h, e.pago);
    if (e.pendiente > 0 && dias <= 5) out.push({ nivel: dias <= 2 ? 'rojo' : 'amarillo', texto: `Pagar ${t.nombre}: ${'$' + Math.round(e.pendiente).toLocaleString('es-CO')} ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`}.`, ir: `#tarjeta/${t.id}` });
    if (s.cupo && s.pctUsado >= 0.7) out.push({ nivel: s.pctUsado >= 0.9 ? 'rojo' : 'amarillo', texto: `${t.nombre} tiene ocupado el ${Math.round(s.pctUsado * 100)} % del cupo.`, ir: `#tarjeta/${t.id}` });
  }

  const dia = Number(h.slice(8));
  for (const f of R.fijosGas) {
    if (R.hechos.has(f.id) || f.metodo === 'tarjeta') continue;
    const falta = f.dia - dia;
    if (falta < 0) out.push({ nivel: 'rojo', texto: `${f.nombre} (${'$' + Math.round(f.monto).toLocaleString('es-CO')}) era para el ${f.dia} y no está marcado como pagado.`, ir: '#plan' });
    else if (falta <= 3) out.push({ nivel: 'amarillo', texto: `${f.nombre}: pagar ${falta === 0 ? 'hoy' : `en ${falta} días`} (${'$' + Math.round(f.monto).toLocaleString('es-CO')}).`, ir: '#plan' });
  }

  for (const d of D.deudas) {
    const saldo = saldoDeuda(d);
    if (d.tipo !== 'meDeben' || saldo <= 0) continue;
    const ultima = [d.fecha, ...d.abonos.map((a) => a.fecha)].sort().pop();
    const dias = diasEntre(ultima, h);
    if (dias >= 30) out.push({ nivel: 'info', texto: `${d.persona} te debe ${'$' + Math.round(saldo).toLocaleString('es-CO')} y lleva ${dias} días sin abonar.`, ir: `#deuda/${d.id}` });
  }
  const orden = { rojo: 0, amarillo: 1, info: 2 };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}

export const saldoDeuda = (d) => Math.max(0, (Number(d.monto) || 0) - sum(d.abonos || [], (a) => a.monto));

// ---- ¿Con cuál tarjeta pago? ----
export function beneficioPct(t, cat) {
  const bs = t.beneficios || [];
  const exacto = bs.filter((b) => b.categoria === cat).map((b) => Number(b.pct) || 0);
  const general = bs.filter((b) => !b.categoria || b.categoria === 'todas').map((b) => Number(b.pct) || 0);
  return Math.max(0, ...exacto, ...general);
}

export function recomendar(D, { monto, categoria: cat, cuotas = 1, fecha = hoy(), sinInteres = false }) {
  const n = Math.max(1, parseInt(cuotas, 10) || 1);
  const res = D.tarjetas.map((t) => {
    const s = estadoTarjeta(D, t);
    const cs = cuotasDe(t, { monto, fecha, cuotas: n, sinInteres });
    const interes = sum(cs, (c) => c.interes);
    const dias = diasEntre(fecha, cs[0].pago);
    const pct = beneficioPct(t, cat);
    const beneficio = (monto * pct) / 100;
    const sinCupo = s.cupo > 0 && s.disponible < monto;
    // valor de tener la plata más días (~1 % mensual)
    const flotante = monto * 0.01 * (dias / 30);
    let puntaje = sinCupo ? -Infinity : beneficio + flotante - interes;
    const razones = [];
    if (sinCupo) razones.push(`sin cupo (te quedan $${Math.max(0, Math.round(s.disponible)).toLocaleString('es-CO')})`);
    razones.push(`pagas el ${cs[0].pago.slice(8)}/${cs[0].pago.slice(5, 7)}: ${dias} días`);
    if (pct) razones.push(`${pct} % de beneficio ≈ $${Math.round(beneficio).toLocaleString('es-CO')}`);
    if (n > 1) razones.push(`intereses ≈ $${Math.round(interes).toLocaleString('es-CO')}`);
    const asignada = (t.usos || []).includes(cat);
    if (asignada) razones.unshift('asignada para esto');
    if (asignada && !sinCupo) puntaje += monto * 0.005; // la asignación gana los empates
    return { t, s, cs, interes, dias, pct, beneficio, sinCupo, puntaje, razones, primeraCuota: cs[0].total };
  });
  return res.sort((a, b) => b.puntaje - a.puntaje);
}

// ---- Estudio comparativo ----
export function estudio(D) {
  const h = hoy();
  const filas = D.tarjetas.map((t) => {
    const s = estadoTarjeta(D, t);
    const cs = cuotasDe(t, { monto: 1_000_000, fecha: h, cuotas: 12 });
    return {
      t, s,
      tasaMV: tasaMensual(t.tasaEA) * 100,
      costo12: sum(cs, (c) => c.interes),
      manejoAnual: (Number(t.cuotaManejo) || 0) * 12,
      dias: diasEntre(h, ciclo(t, h).pago),
    };
  });
  const completas = filas.filter((f) => !f.t.incompleta);
  const mejor = (f, cmp) => (f.length ? [...f].sort(cmp)[0] : null);
  const ganadores = completas.length ? {
    diferir: mejor(completas, (a, b) => (a.t.tasaEA || 99) - (b.t.tasaEA || 99)),
    hoy: mejor(completas, (a, b) => b.dias - a.dias),
    barata: mejor(completas, (a, b) => a.manejoAnual - b.manejoAnual),
  } : null;
  // mejor tarjeta por categoría con beneficio
  const cats = new Set(D.tarjetas.flatMap((t) => (t.beneficios || []).map((b) => b.categoria || 'todas')));
  const porCategoria = [...cats].map((c) => {
    const top = [...D.tarjetas].sort((a, b) => beneficioPct(b, c) - beneficioPct(a, c))[0];
    return { cat: c, t: top, pct: beneficioPct(top, c) };
  }).filter((x) => x.pct > 0);
  return { filas, ganadores, porCategoria };
}

// Datos de Picap del mes (ganancia neta)
// ---- Plata que tienes HOY: solo lo que ya entró y ya salió (necesita la "plata de antes" del mes) ----
// ---- Bolsillos: Efectivo, Nequi y Cuenta BBVA ----
// A qué bolsillo pertenece algo que movió plata. Lo viejo sin bolsillo: efectivo → Efectivo; lo demás → `defecto`.
export function bolsilloDe(x, defecto = 'bbva') {
  if (x?.bolsillo && BOLSILLOS.some((b) => b.id === x.bolsillo)) return x.bolsillo;
  if (x?.metodo === 'efectivo') return 'efectivo';
  return defecto;
}

// Cuánta plata hay hoy en cada bolsillo (y el total). null si este mes no hay "Plata de antes" (no se ha cuadrado).
export function cajaPorBolsillo(D, per = hoy().slice(0, 7)) {
  const h = hoy();
  const enMes = (f) => f && periodoDe(f) === per && f <= h;
  if (!D.movimientos.some((m) => m.categoria === 'saldo_anterior' && periodoDe(m.fecha) === per)) return null;
  const b = Object.fromEntries(BOLSILLOS.map((x) => [x.id, 0]));
  const mover = (id, v) => { b[id in b ? id : 'bbva'] += Number(v) || 0; };
  const nomina = D.ajustes?.bolsilloNomina || 'bbva';
  const movs = D.movimientos.filter((m) => !m.previa && enMes(m.fecha));
  // Un desprendible que llega tarde (ya se había cuadrado ese bolsillo después del pago) no suma: esa plata ya estaba en el cuadre
  const cuadres = D.movimientos.filter((m) => m.ajuste && m.metodo !== 'tarjeta' && bolsilloDe(m) === nomina);
  const yaCuadrado = (d) => cuadres.some((m) => m.fecha > d.fechaPago && (m.creado || 0) < (d.creado || 0));
  const desp = (D.desprendibles || []).filter((d) => enMes(d.fechaPago) && !yaCuadrado(d));
  const hayDesp = desp.length > 0;
  for (const d of desp) mover(nomina, d.neto || 0);
  for (const m of movs) {
    if (m.tipo === 'ingreso' && !(hayDesp && m.categoria === 'sueldo')) mover(bolsilloDe(m, m.categoria === 'sueldo' ? nomina : 'bbva'), m.monto);
    else if (m.tipo === 'gasto' && m.metodo !== 'tarjeta') mover(bolsilloDe(m), -m.monto);
  }
  const hechos = new Set(D.fijosHechos[per] || []);
  for (const f of D.fijos) {
    if (!hechos.has(f.id) || f.metodo === 'tarjeta') continue;
    if (f.tipo === 'gasto') mover(bolsilloDe(f), -f.monto);
    else if (!(f.categoria === 'sueldo' && (D.desprendibles || []).length)) mover(bolsilloDe(f, f.categoria === 'sueldo' ? nomina : 'bbva'), f.monto);
  }
  for (const p of D.pagosTarjeta) if (enMes(p.fecha) && !p.ajuste) mover(bolsilloDe(p), -p.monto);
  for (const d of D.deudas) {
    const signo = d.tipo === 'meDeben' ? 1 : -1;
    if (d.afectaCaja && enMes(d.fecha)) mover(bolsilloDe(d), -signo * (Number(d.monto) || 0));
    for (const a of d.abonos || []) if (enMes(a.fecha)) mover(bolsilloDe(a, bolsilloDe(d)), signo * (Number(a.monto) || 0));
  }
  for (const t of D.traslados || []) {
    if (!enMes(t.fecha)) continue;
    mover(t.desde, -t.monto);
    mover(t.hacia, t.monto);
  }
  return { ...b, total: Object.values(b).reduce((x, y) => x + y, 0) };
}

// Plata disponible hoy (efectivo + Nequi + cuenta), sin tarjetas de crédito
export function cajaHoy(D, per = hoy().slice(0, 7)) {
  const r = cajaPorBolsillo(D, per);
  return r ? r.total : null;
}

// ---- Recomendaciones de plata (lo que Aria le aconseja a Juan con sus números reales) ----
// Cada una: { nivel: 'rojo'|'amarillo'|'verde'|'info', clave, texto, ir? }. Ordenadas de lo más urgente a lo menos.
export function consejos(D) {
  const h = hoy(), per = h.slice(0, 7);
  const $ = (n) => '$' + Math.round(n).toLocaleString('es-CO');
  const nomB = (id) => BOLSILLOS.find((x) => x.id === id)?.nombre || id;
  const R = resumenMes(D, per);
  const B = cajaPorBolsillo(D, per);
  const dia = Number(h.slice(8)), diasRest = diasMes(...per.split('-').map(Number)) - dia + 1;
  const out = [];
  const cuando = (f) => { const n = diasEntre(h, f); return n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `el ${Number(f.slice(8))}`; };

  // 1) Tarjetas que vencen en los próximos 10 días: ¿alcanza la plata? ¿desde qué bolsillo?
  const pagos = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).map((x) => ({ ...x, e: x.s.proximo }))
    .filter((x) => x.e && x.e.pendiente > 0 && diasEntre(h, x.e.pago) <= 10).sort((a, b) => a.e.pago.localeCompare(b.e.pago));
  let libre = B ? B.total : null;
  const saldos = B ? { ...B } : null;
  for (const { t, e } of pagos) {
    const n = diasEntre(h, e.pago);
    const nivel = n <= 2 ? 'rojo' : 'amarillo';
    if (libre === null) { out.push({ nivel, clave: 'pagar', texto: `Paga la ${t.nombre}: ${$(e.pendiente)} ${cuando(e.pago)}.`, ir: `#tarjeta/${t.id}` }); continue; }
    if (libre >= e.pendiente) {
      const desde = ['bbva', 'nequi', 'efectivo'].filter((id) => saldos[id] >= e.pendiente).sort((a, b) => saldos[b] - saldos[a])[0];
      out.push({ nivel, clave: 'pagar', ir: `#tarjeta/${t.id}`, texto: `Te recomiendo pagar la ${t.nombre} (${$(e.pendiente)}) ${cuando(e.pago)}${desde ? ` desde ${nomB(desde)}` : ' juntando de tus bolsillos'}: te quedarían ${$(libre - e.pendiente)}.` });
      libre -= e.pendiente;
      if (desde) saldos[desde] -= e.pendiente;
    } else {
      // ¿llega la quincena antes de que venza?
      const diasN = (D.ajustes?.nomina?.activo === false ? [] : (D.ajustes?.nomina?.dias || [])).map(Number).filter(Boolean);
      const quincena = diasN.map((d) => { const f = `${per}-${String(Math.min(d, diasMes(...per.split('-').map(Number)))).padStart(2, '0')}`; return f; }).filter((f) => f > h && f <= e.pago).sort()[0];
      out.push({ nivel: quincena ? 'amarillo' : 'rojo', clave: 'pagar', ir: `#tarjeta/${t.id}`, texto: quincena
        ? `Para la ${t.nombre} (${$(e.pendiente)}, vence ${cuando(e.pago)}) hoy te faltan ${$(e.pendiente - Math.max(0, libre))}, pero el ${Number(quincena.slice(8))} te llega la quincena: guárdala para eso y no gastes de más antes.`
        : `No te alcanza para la ${t.nombre} (${$(e.pendiente)}, vence ${cuando(e.pago)}): te faltan ${$(e.pendiente - Math.max(0, libre))}. No gastes en nada que no sea necesario hasta pagarla y paga al menos el mínimo para no caer en mora.` });
      libre = Math.max(0, libre - e.pendiente);
    }
  }

  // 2) Lo que se gastó vs lo que entra este mes
  const entra = R.ingresos - R.ajusteIng; // los ajustes de cuadrar no son ingresos ni gastos
  const gastado = R.consumo;
  if (entra > 0 && gastado > 0) {
    const pct = gastado / entra;
    if (pct >= 1) out.push({ nivel: 'rojo', clave: 'gasto', ir: '#movimientos', texto: `Este mes llevas ${$(gastado)} en gastos y te entran ${$(entra)}: ya gastaste más de lo que ganas. Frena las compras y las salidas hasta que llegue la próxima plata.` });
    else if (pct >= 0.8) out.push({ nivel: 'amarillo', clave: 'gasto', ir: '#movimientos', texto: `Llevas ${$(gastado)} en gastos de ${$(entra)} que te entran este mes (${Math.round(pct * 100)} %). Te estás acercando al límite: quedan ${diasRest} días.` });
  }
  // 3) ¿Termina el mes en rojo? Cuánto puede gastar al día
  if (R.proyeccion !== null && R.proyeccion < 0) {
    const base = B ? Math.min(B.total, R.queda) : R.queda;
    out.push({ nivel: 'amarillo', clave: 'ritmo', ir: '#movimientos', texto: base > 0
      ? `A este ritmo terminas el mes en ${$(R.proyeccion)}. Para no quedar en rojo, gasta máximo ${$(base / diasRest)} al día (sin tarjeta) hasta fin de mes.`
      : `A este ritmo terminas el mes en ${$(R.proyeccion)} y ya no queda margen: evita gastar con efectivo o cuenta lo que no sea necesario.` });
  }
  // 4) Tarjetas con el cupo casi lleno: cuál usar en su lugar
  const usables = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).filter((x) => x.s.cupo);
  for (const { t, s } of usables) {
    if (s.pctUsado < 0.8) continue;
    const otra = usables.filter((x) => x.t.id !== t.id && x.s.pctUsado < 0.5 && x.s.disponible > 0).sort((a, b) => (Number(a.t.tasaEA) || 99) - (Number(b.t.tasaEA) || 99))[0];
    out.push({ nivel: s.pctUsado >= 0.95 ? 'rojo' : 'amarillo', clave: 'cupo', ir: `#tarjeta/${t.id}`, texto: `La ${t.nombre} va en ${Math.round(s.pctUsado * 100)} % del cupo: no le cargues más${otra ? `; si necesitas la tarjeta, usa la ${otra.t.nombre} (le quedan ${$(otra.s.disponible)})` : ''}.` });
  }
  // 5) Topes por categoría
  for (const p of R.presupuesto) {
    if (p.pct < 0.8) continue;
    const n = categoria(p.cat).nombre;
    out.push({ nivel: p.pct > 1 ? 'rojo' : 'amarillo', clave: 'tope', ir: '#plan', texto: p.pct > 1 ? `Te pasaste en ${n}: llevas ${$(p.gastado)} de ${$(p.tope)}. Para el resto del mes, mejor nada más en ${n}.` : `${n} va en ${$(p.gastado)} de ${$(p.tope)} (${Math.round(p.pct * 100)} %): te quedan ${$(p.tope - p.gastado)} para ${diasRest} días.` });
  }
  // 6) Plata que sobra: abonar a la tarjeta con más interés
  if (B && libre !== null) {
    const fijosPend = sum(R.fijosGas.filter((f) => !R.hechos.has(f.id) && f.metodo !== 'tarjeta'), (f) => f.monto);
    const colchon = libre - fijosPend - R.ritmoDiario * diasRest;
    const cara = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).filter((x) => x.s.usado > 0 && Number(x.t.tasaEA) > 0).sort((a, b) => Number(b.t.tasaEA) - Number(a.t.tasaEA))[0];
    if (colchon >= 100000 && cara) out.push({ nivel: 'verde', clave: 'sobra', ir: `#tarjeta/${cara.t.id}`, texto: `Después de tus pagos y lo que sueles gastar hasta fin de mes te sobrarían ≈ ${$(colchon)}. Si abonas ${$(Math.min(colchon * 0.7, cara.s.usado))} a la ${cara.t.nombre} (la de más interés, ${cara.t.tasaEA} % EA), pagas menos intereses.` });
  }
  if (!B) out.push({ nivel: 'info', clave: 'cuadrar', texto: 'Dile a Aria cuánto tienes en Efectivo, Nequi y la Cuenta BBVA para darte consejos con tu plata real.' });
  const orden = { rojo: 0, amarillo: 1, verde: 2, info: 3 };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]).slice(0, 6);
}

// ---- Meta de ahorro: cuánto guardar cada mes según lo que de verdad te queda ----
// Lo que queda en un mes = ingresos − gastos fijos − cuotas de tarjetas (sin contar comida, gasolina, salidas…)
export function libreMes(D, per) {
  const sueldo = sueldoMes(D, per);
  const fijos = D.fijos.filter((f) => f.activo && f.desde <= per);
  const ingreso = sum(fijos.filter((f) => f.tipo === 'ingreso' && !(sueldo && f.categoria === 'sueldo')), (f) => f.monto) + (sueldo ? sueldo.esperado : 0);
  const gastoFijo = sum(fijos.filter((f) => f.tipo === 'gasto'), (f) => f.monto);
  let tarjetas = 0;
  for (const t of D.tarjetas) {
    const items = cargosTarjeta(D, t).filter((c) => c.periodo === per && !c.fijo);
    const conFijo = fijos.some((f) => f.tipo === 'gasto' && f.metodo === 'tarjeta' && f.tarjetaId === t.id);
    tarjetas += sum(items, (c) => c.capital + c.interes) + (items.length || conFijo ? Number(t.cuotaManejo) || 0 : 0);
  }
  return { ingreso, gastoFijo, tarjetas, libre: ingreso - gastoFijo - tarjetas };
}
export function planAhorro(D, meta) {
  const actual = hoy().slice(0, 7);
  const aportes = meta.aportes || [];
  const ahorrado = sum(aportes, (a) => a.monto);
  const antes = sum(aportes.filter((a) => a.fecha.slice(0, 7) < actual), (a) => a.monto);
  const esteMesLlevas = ahorrado - antes;
  const fin = meta.fecha >= actual ? meta.fecha : actual;
  const vida = Number(meta.vida) || 0;
  const meses = [];
  for (let p = actual; p <= fin; p = moverPeriodo(p, 1)) {
    const l = libreMes(D, p);
    meses.push({ per: p, ...l, puede: Math.max(0, l.libre - vida) });
  }
  const faltaInicio = Math.max(0, meta.objetivo - antes);
  const total = sum(meses, (m) => m.puede);
  const alcanza = total >= faltaInicio;
  for (const m of meses) m.guardar = total > 0 ? (alcanza ? Math.ceil((faltaInicio * m.puede) / total / 1000) : Math.floor(m.puede / 1000)) * 1000 : 0;
  const faltante = alcanza ? 0 : faltaInicio - total;
  const esteMes = meses[0];
  return {
    ahorrado, falta: Math.max(0, meta.objetivo - ahorrado), pct: meta.objetivo ? ahorrado / meta.objetivo : 0,
    meses, alcanza, faltante, extraMes: meses.length ? faltante / meses.length : 0, vida,
    esteMes: { meta: esteMes?.guardar || 0, llevas: esteMesLlevas, falta: Math.max(0, (esteMes?.guardar || 0) - esteMesLlevas) },
    // lo máximo que puedes gastar en lo demás cada mes y aun así llegar
    vidaMax: meses.length ? Math.max(0, (sum(meses, (m) => m.libre) - faltaInicio) / meses.length) : 0,
  };
}

// ---- Lista de deseos: ¿te alcanza para comprarlo? ----
// Mira la plata disponible hoy, cómo cierras el mes y con qué tarjeta conviene (si la hay)
export function consejoDeseo(D, d) {
  const precio = Number(d.precio) || 0;
  if (!precio) return { texto: 'Ponle precio y te digo si te alcanza.', nivel: 'muted' };
  const per = hoy().slice(0, 7);
  const caja = cajaHoy(D, per);
  const R = resumenMes(D, per);
  const cierre = R.proyeccion;
  const partes = [];
  let nivel = 'muted';
  if (caja !== null && caja >= precio) {
    if (cierre !== null && cierre - precio < 0) { partes.push(`Tienes la plata hoy, pero cerrarías el mes en ${pesos(cierre - precio)}`); nivel = 'rojo'; }
    else { partes.push(`Te alcanza de contado${cierre !== null ? ` y cierras el mes con ≈ ${pesos(cierre - precio)}` : ''}`); nivel = 'verde'; }
  } else if (cierre !== null && cierre >= precio) {
    partes.push(`Hoy no lo tienes, pero a fin de mes sí (cerrarías con ≈ ${pesos(cierre - precio)})`);
  } else partes.push('Este mes no alcanza de contado');
  const n = Math.max(1, parseInt(d.cuotas, 10) || 1);
  if (D.tarjetas.length) {
    const r = recomendar(D, { monto: precio, categoria: d.categoria || 'otros', cuotas: n, sinInteres: !!d.sinInteres })[0];
    if (!r || r.sinCupo) partes.push('ninguna tarjeta tiene cupo para esto');
    else partes.push(`con tarjeta, mejor ${r.t.nombre}${n > 1 ? ` a ${n} cuotas${d.sinInteres ? ' sin interés' : ''} (≈ ${pesos(r.primeraCuota)} la primera${r.interes > 0 ? `, ${pesos(r.interes)} de intereses` : ''})` : ` (la pagas el ${diaMes(r.cs[0].pago)})`}`);
  }
  return { texto: partes.join('; ') + '.', nivel };
}

// ---- Avisos al celular: qué avisar y cuándo, para los próximos días ----
// turno 'manana' = 7 a. m., 'noche' = 8 p. m. (hora de Colombia). El servidor solo los envía.
const MES_AV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaMes = (f) => `${Number(f.slice(8))} de ${MES_AV[Number(f.slice(5, 7)) - 1]}`;
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
export function avisosProximos(D, dias = 40) {
  const h = hoy();
  const fin = iso(new Date(aFecha(h).getTime() + dias * 864e5));
  const antes = (f, n) => { const d = aFecha(f); d.setDate(d.getDate() - n); return iso(d); };
  const out = [];
  const add = (fecha, turno, id, titulo, texto, url = '') => { if (fecha >= h && fecha <= fin) out.push({ id, fecha, turno, titulo, texto, url }); };
  const actual = h.slice(0, 7);
  // tarjetas: 3 días antes y el día del pago
  for (const t of D.tarjetas) {
    const cargos = cargosTarjeta(D, t);
    for (let i = 0; i < 3; i++) {
      const per = moverPeriodo(actual, i);
      const e = extracto(D, t, per, cargos);
      if (!(e.pendiente > 0) || !e.pago) continue;
      add(antes(e.pago, 3), 'manana', `tc-${t.id}-${per}-3`, `Pago de ${t.nombre} en 3 días`, `${pesos(e.pendiente)} el ${diaMes(e.pago)}.`, `#tarjeta/${t.id}`);
      add(e.pago, 'manana', `tc-${t.id}-${per}-0`, `Hoy pagas ${t.nombre}`, `${pesos(e.pendiente)}. Cuando pagues, anótalo en Aria.`, `#tarjeta/${t.id}`);
    }
  }
  // gastos fijos que no van a tarjeta: la noche antes y la mañana del día
  for (let i = 0; i < 2; i++) {
    const per = moverPeriodo(actual, i);
    const [y, m] = per.split('-').map(Number);
    const hechos = new Set(D.fijosHechos[per] || []);
    for (const f of D.fijos) {
      if (!f.activo || f.tipo !== 'gasto' || f.metodo === 'tarjeta' || f.desde > per || hechos.has(f.id)) continue;
      const fecha = iso(fechaDia(y, m, f.dia));
      add(antes(fecha, 1), 'noche', `fijo-${f.id}-${per}-1`, `Mañana: ${f.nombre}`, `${pesos(f.monto)}.`, '#plan');
      add(fecha, 'manana', `fijo-${f.id}-${per}-0`, `Hoy: ${f.nombre}`, `${pesos(f.monto)}. Márcalo en Plan cuando lo pagues.`, '#plan');
    }
  }
  // quincena: cuánto guardar y a quién cobrarle
  const diasPago = (D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
  const cobros = (D.deudas || []).filter((d) => d.tipo === 'meDeben').map((d) => [d.persona, saldoDeuda(d)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const planes = (D.metas || []).map((mt) => [mt, planAhorro(D, mt)]);
  for (let i = 0; i < 2; i++) {
    const per = moverPeriodo(actual, i);
    const [y, m] = per.split('-').map(Number);
    for (const dp of diasPago) {
      const fecha = iso(fechaDia(y, m, dp));
      const partes = [];
      for (const [mt, P] of planes) {
        const g = P.meses.find((x) => x.per === per)?.guardar || 0;
        if (g > 0) partes.push(`guarda ${pesos(Math.ceil(g / diasPago.length / 1000) * 1000)} para ${mt.nombre}`);
      }
      if (cobros.length) partes.push(`cóbrale a ${cobros.slice(0, 3).map(([p, v]) => `${p} ${pesos(v)}`).join(', ')}`);
      if (partes.length) add(fecha, 'manana', `quincena-${fecha}`, 'Hoy es quincena', partes.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.', '#plan');
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.turno === 'manana' ? -1 : 1));
}

export function picapMes(D, per) {
  const movs = D.movimientos.filter((m) => periodoDe(m.fecha) === per && !m.previa);
  const ganado = sum(movs.filter((m) => m.tipo === 'ingreso' && m.categoria === 'picap'), (m) => m.monto);
  const gasolina = sum(movs.filter((m) => m.tipo === 'gasto' && m.categoria === 'gasolina'), (m) => m.monto);
  const moto = sum(movs.filter((m) => m.tipo === 'gasto' && m.categoria === 'moto'), (m) => m.monto);
  const dias = new Set(movs.filter((m) => m.categoria === 'picap').map((m) => m.fecha)).size;
  return { ganado, gasolina, moto, neto: ganado - gasolina - moto, dias };
}

// ---- Plan de uso: qué tarjeta para qué, cuáles usar menos, salud crediticia ----
export const GRUPOS_USO = [
  { id: 'diario', nombre: 'Compras del día a día', cats: ['comida', 'mercado', 'transporte', 'salidas'] },
  { id: 'moto', nombre: 'Moto y gasolina', cats: ['gasolina', 'moto'] },
  { id: 'linea', nombre: 'Suscripciones, juegos y celular', cats: ['suscripciones', 'juegos', 'celular'] },
  { id: 'grandes', nombre: 'Compras grandes a cuotas', cats: ['tecnologia', 'ropa', 'universidad', 'salud', 'hogar', 'regalos', 'otros'] },
];

export const tarjetaPara = (D, cat) => D.tarjetas.find((t) => (t.usos || []).includes(cat)) || null;

export function planUso(D) {
  const ts = D.tarjetas.filter((t) => !t.incompleta);
  if (!ts.length) return null;
  const est = new Map(ts.map((t) => [t.id, estadoTarjeta(D, t)]));
  const usadas = new Map();
  const grupos = GRUPOS_USO.map((g) => {
    let mejor = null;
    for (const t of ts) {
      const s = est.get(t.id);
      let p, motivo;
      if (g.id === 'grandes') {
        // la de menor tasa, porque aquí sí se difiere
        p = -(Number(t.tasaEA) || 60) * 10;
        motivo = t.tasaEA ? `la tasa más baja (${String(t.tasaEA).replace('.', ',')} % EA)` : 'falta la tasa para comparar';
      } else {
        const b = sum(g.cats, (c) => beneficioPct(t, c)) / g.cats.length;
        p = b * 100 - (Number(t.cuotaManejo) || 0) / 1000 + (s.cupo ? (1 - s.pctUsado) * 5 : 0);
        motivo = b ? `${String(+b.toFixed(1)).replace('.', ',')} % de beneficio en promedio` : (Number(t.cuotaManejo) || 0) === 0 ? 'no cobra cuota de manejo' : 'la que mejor queda con los datos que hay';
      }
      // repartir: una tarjeta por uso (vale como 1,5 % de beneficio); las cuotas grandes van siempre a la de menor tasa
      if (g.id !== 'grandes') p -= (usadas.get(t.id) || 0) * 150;
      if (!mejor || p > mejor.p) mejor = { t, p, motivo };
    }
    usadas.set(mejor.t.id, (usadas.get(mejor.t.id) || 0) + 1);
    return { ...g, t: mejor.t, motivo: mejor.motivo };
  });

  const asignadas = new Set(grupos.map((g) => g.t.id));
  const menos = D.tarjetas.filter((t) => !asignadas.has(t.id)).map((t) => {
    if (t.incompleta) return { t, motivo: 'faltan sus datos para poder compararla' };
    const m = [];
    if ((Number(t.cuotaManejo) || 0) > 0) m.push(`cobra $${Math.round(t.cuotaManejo).toLocaleString('es-CO')} al mes entre manejo y seguros${t.cuotaManejo >= 10000 ? ' (pide que te exoneren la cuota de manejo)' : ''}`);
    if (!(t.beneficios || []).length) m.push('no tiene beneficios anotados');
    if (t.tasaEA && ts.some((x) => x.tasaEA && x.tasaEA < t.tasaEA)) m.push('tiene una tasa más alta que otras');
    return { t, motivo: m.join(', ') || 'otra tarjeta hace mejor ese trabajo' };
  });

  for (const t of D.tarjetas) if (!est.has(t.id)) est.set(t.id, estadoTarjeta(D, t));
  const cupo = sum(D.tarjetas, (t) => est.get(t.id).cupo), usado = sum(D.tarjetas, (t) => est.get(t.id).usado);
  const consejos = [];
  if (cupo) consejos.push(`Usas el <b>${Math.round((usado / cupo) * 100)} %</b> de tu cupo total. Para un buen puntaje en las centrales de riesgo, lo ideal es quedarse <b>por debajo del 30 %</b> en cada tarjeta.`);
  const altas = D.tarjetas.filter((t) => est.get(t.id).cupo && est.get(t.id).pctUsado > 0.3);
  if (altas.length) consejos.push(`Pasan del 30 %: <b>${altas.map((t) => t.nombre).join(', ')}</b>. Abónales antes del <b>día de corte</b>: el banco reporta el saldo que hay ese día.`);
  consejos.push('Como pasas el sueldo a las tarjetas, paga <b>el total</b> antes de la fecha límite: así las compras a 1 cuota <b>nunca te cobran intereses</b>.');
  consejos.push('No canceles las tarjetas que uses poco: la antigüedad suma en el historial. Hazles una compra pequeña cada 2 o 3 meses y págala completa.');
  consejos.push('Difiere a varias cuotas solo lo grande y en la tarjeta de menor tasa. Lo del día a día, siempre a 1 cuota.');
  return { grupos, menos, consejos };
}

export function aplicarPlanUso(D, plan) {
  for (const t of D.tarjetas) t.usos = [];
  for (const g of plan.grupos) g.t.usos = [...new Set([...(g.t.usos || []), ...g.cats])];
}
