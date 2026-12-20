// GENERADO con armar-app.sh desde js/ de la app (no editar a mano).

// ../../../js/util.js
var pad = (n) => String(n).padStart(2, "0");
var iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
var hoy = () => iso(/* @__PURE__ */ new Date());
function aFecha(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}
var diasMes = (y, m) => new Date(y, m, 0).getDate();
var fechaDia = (y, m, dia) => new Date(y, m - 1, Math.min(dia, diasMes(y, m)));
var periodo = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
var periodoDe = (s) => s.slice(0, 7);
function sumarMeses(y, m, n) {
  const t = y * 12 + (m - 1) + n;
  return [Math.floor(t / 12), t % 12 + 1];
}
function moverPeriodo(p, n) {
  const [y, m] = p.split("-").map(Number);
  const [a, b] = sumarMeses(y, m, n);
  return `${a}-${pad(b)}`;
}
function diasEntre(a, b) {
  const A = typeof a === "string" ? aFecha(a) : a, B = typeof b === "string" ? aFecha(b) : b;
  return Math.round((Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 864e5);
}
var sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
var sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// ../../../js/store.js
var KEY = "nexo.datos.v1";
var CATEGORIAS_GASTO = [
  { id: "comida", nombre: "Comida", color: "#fb923c" },
  { id: "mercado", nombre: "Mercado", color: "#4ade80" },
  { id: "transporte", nombre: "Transporte", color: "#38bdf8" },
  { id: "gasolina", nombre: "Gasolina", color: "#facc15" },
  { id: "moto", nombre: "Moto", color: "#f97316" },
  { id: "universidad", nombre: "Universidad", color: "#818cf8" },
  { id: "salidas", nombre: "Salidas", color: "#f472b6" },
  { id: "juegos", nombre: "Juegos", color: "#a78bfa" },
  { id: "suscripciones", nombre: "Suscripciones", color: "#e879f9" },
  { id: "hogar", nombre: "Hogar y servicios", color: "#2dd4bf" },
  { id: "celular", nombre: "Celular e internet", color: "#22d3ee" },
  { id: "salud", nombre: "Salud", color: "#f87171" },
  { id: "ropa", nombre: "Ropa", color: "#fda4af" },
  { id: "tecnologia", nombre: "Tecnolog\xEDa", color: "#60a5fa" },
  { id: "regalos", nombre: "Regalos", color: "#fb7185" },
  { id: "otros", nombre: "Otros", color: "#94a3b8" }
];
var CATEGORIAS_INGRESO = [
  { id: "sueldo", nombre: "Sueldo", color: "#4ade80" },
  { id: "picap", nombre: "Picap", color: "#a3e635" },
  { id: "otros_ingresos", nombre: "Otros ingresos", color: "#34d399" },
  { id: "saldo_anterior", nombre: "Plata de antes", color: "#5eead4" }
];
var TODAS = [...CATEGORIAS_GASTO, ...CATEGORIAS_INGRESO];
var BOLSILLOS = [
  { id: "efectivo", nombre: "Efectivo", corto: "Efectivo" },
  { id: "nequi", nombre: "Nequi", corto: "Nequi" },
  { id: "bbva", nombre: "Cuenta BBVA", corto: "BBVA" }
];
var categoria = (id) => TODAS.find((c) => c.id === id) || { id, nombre: id || "Sin categor\xEDa", color: "#c4c4c9" };
function vacio() {
  return {
    version: 1,
    ajustes: { nombre: "", alertaPct: 80 },
    tarjetas: [],
    // {id,nombre,banco,ultimos,color,cupo,diaCorte,diaPago,tasaEA,cuotaManejo,beneficios:[{categoria,pct,tipo}],alias}
    movimientos: [],
    // {id,tipo:'gasto'|'ingreso',monto,fecha,categoria,metodo:'efectivo'|'cuenta'|'tarjeta',bolsillo:'efectivo'|'nequi'|'bbva',tarjetaId,cuotas,nota,creado}
    traslados: [],
    // {id,fecha,desde,hacia,monto,nota} plata que pasa de un bolsillo a otro (sacar del cajero, pasar a Nequi)
    fijos: [],
    // {id,tipo:'gasto'|'ingreso',nombre,monto,dia,categoria,metodo,tarjetaId,desde,activo}
    fijosHechos: {},
    // {'2026-12': [fijoId]}
    pagosTarjeta: [],
    // {id,tarjetaId,periodo,monto,fecha,bolsillo}
    presupuestos: {},
    // {categoriaId: monto mensual}
    deudas: [],
    // {id,tipo:'meDeben'|'yoDebo',persona,concepto,monto,fecha,abonos:[{id,monto,fecha,nota}]}
    desprendibles: [],
    // {id,fechaPago,desde,neto,devengado,deducciones,conceptos:[{nombre,valor,tipo}],archivoId,archivoNombre,archivoTipo,manual}
    metas: [],
    // {id,nombre,objetivo,fecha:'2027-12',vida,aportes:[{id,monto,fecha,nota}]} (monto < 0 = sacó)
    turnos: [],
    // {id,fecha,ini:'19:00',fin:'22:30',finReal,tipo:'dominos'} (fin < ini = pasa de medianoche)
    tareas: [],
    // {id,titulo,entrega,dificultad:1|2|3,horas,hecha,nota}
    eventos: [],
    // {id,titulo,fecha,ini,fin,semanal} citas y clases
    hechos: [],
    // {id,fecha,a,b,tipo,tareaId,titulo,salto} lo que hiciste (o te saltaste) del plan; a y b en minutos del día
    recordatorios: [],
    // {id,texto,fecha,hora,hecho} avisos a una hora exacta (los crea Aria o tú)
    memoria: [],
    // {id,texto,creado} lo que Aria sabe de ti
    deseos: [],
    // {id,nombre,precio,prioridad:1|2|3,link,nota,cuotas,creado,comprado:'AAAA-MM-DD'|null} cosas que quieres comprarte
    noches: [],
    // {id:'noche-AAAA-MM-DD',fecha (día en que te despiertas),ini,fin,min,siestaMin,score,efic,profundo,rem,ligero,despierto} del reloj
    vitales: [],
    // {id:'vital-AAAA-MM-DD',fecha,fc,fcMin,fcMax,estres,spo2,spo2Min,pasos} del reloj
    borrados: {},
    // {id: cuándo se borró} para que el borrado llegue a los otros dispositivos
    _mk: {}
    // {ajustes: cuándo cambió, ...} para lo que no es lista
  };
}
var datos = cargar();
var oyentes = /* @__PURE__ */ new Set();
function cargar() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return vacio();
    return { ...vacio(), ...JSON.parse(raw) };
  } catch {
    return vacio();
  }
}
window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    datos = cargar();
    foto = huella(datos);
    oyentes.forEach((f) => f(datos));
  }
});
var META = /* @__PURE__ */ new Set(["version", "borrados", "_mk"]);
var esLista = (v) => Array.isArray(v);
function canon(v) {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().filter((k) => v[k] !== void 0).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v ?? null);
}
var sinMarca = ({ _m, ...r }) => r;
function huella(d) {
  const h = {};
  for (const k of Object.keys(d)) {
    if (META.has(k)) continue;
    if (esLista(d[k])) {
      const m = /* @__PURE__ */ new Map();
      for (const x of d[k]) if (x?.id) m.set(x.id, canon(sinMarca(x)));
      h[k] = m;
    } else h[k] = canon(d[k]);
  }
  return h;
}
var foto = huella(datos);

// ../../../js/nomina.js
var ESPERADOS = { mensual: 1, quincenal: 2, semanal: 4 };
var ajustesNomina = (D) => ({ frecuencia: "quincenal", dias: [15, 30], estimar: "promedio3", ...D.ajustes.nomina || {} });
function porMes(D) {
  const m = /* @__PURE__ */ new Map();
  for (const d of D.desprendibles || []) {
    const p = periodoDe(d.fechaPago);
    const x = m.get(p) || { per: p, neto: 0, devengado: 0, deducciones: 0, n: 0, docs: [] };
    x.neto += d.neto || 0;
    x.devengado += d.devengado || 0;
    x.deducciones += d.deducciones || 0;
    x.n++;
    x.docs.push(d);
    m.set(p, x);
  }
  return m;
}
function estadisticas(D) {
  const A = ajustesNomina(D);
  const actual = hoy().slice(0, 7);
  const meses = [...porMes(D).values()].sort((a, b) => a.per.localeCompare(b.per));
  for (const x of meses) x.completo = x.per < actual || x.n >= (ESPERADOS[A.frecuencia] || 99);
  const completos = meses.filter((x) => x.completo);
  const prom = (arr) => arr.length ? sum(arr, (x) => x.neto) / arr.length : 0;
  const ult3 = completos.slice(-3), ult6 = completos.slice(-6);
  const promedio3 = prom(ult3), promedio6 = prom(ult6);
  const minimo3 = ult3.length ? Math.min(...ult3.map((x) => x.neto)) : 0;
  const minimo = completos.length ? Math.min(...completos.map((x) => x.neto)) : 0;
  const maximo = completos.length ? Math.max(...completos.map((x) => x.neto)) : 0;
  let estimado = A.estimar === "minimo3" ? minimo3 : promedio3;
  if (!estimado && meses.length) {
    const docs = D.desprendibles;
    estimado = sum(docs, (d) => d.neto) / docs.length * (ESPERADOS[A.frecuencia] || 1);
  }
  const conDetalle = (D.desprendibles || []).filter((d) => (d.conceptos || []).some((c) => c.tipo === "dev" || c.tipo === "ded")).sort((a, b) => a.fechaPago.localeCompare(b.fechaPago)).slice(-6);
  const acum = /* @__PURE__ */ new Map();
  for (const d of conDetalle) for (const c of d.conceptos || []) {
    if (c.tipo !== "dev" && c.tipo !== "ded") continue;
    const k = c.tipo + "|" + (c.codigo || clave(c.nombre));
    const x = acum.get(k) || { nombre: c.nombre, tipo: c.tipo, total: 0 };
    x.total += c.valor;
    acum.set(k, x);
  }
  const conceptos = [...acum.values()].map((x) => ({ ...x, porPago: x.total / (conDetalle.length || 1) })).sort((a, b) => b.porPago - a.porPago);
  const variacion = completos.length >= 2 ? (completos.at(-1).neto - completos.at(-2).neto) / (completos.at(-2).neto || 1) : null;
  const rodMes = (x) => sum(x.docs.flatMap((d) => d.conceptos || []).filter((c) => c.tipo === "dev" && RODAMIENTO.test(sinTildes(c.nombre))), (c) => c.valor);
  const rodamiento3 = ult3.length ? sum(ult3, rodMes) / ult3.length : 0;
  return { A, meses, completos, promedio3, promedio6, minimo3, minimo, maximo, estimado, conceptos, variacion, rodamiento3 };
}
var RODAMIENTO = /rodamiento|kilometr|\brodam/;
var clave = (n) => sinTildes(n).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
function sueldoMes(D, per) {
  if (!(D.desprendibles || []).length) return null;
  const e = estadisticas(D);
  const recibido = porMes(D).get(per)?.neto || 0;
  const actual = hoy().slice(0, 7);
  const esperado = per < actual ? recibido : Math.max(recibido, e.estimado || 0);
  return { recibido, esperado, estimado: e.estimado };
}

// ../../../js/finanzas.js
var tasaMensual = (ea) => Math.pow(1 + (Number(ea) || 0) / 100, 1 / 12) - 1;
function ciclo(t, fecha, k = 0) {
  const d = aFecha(fecha);
  let y = d.getFullYear(), m = d.getMonth() + 1;
  if (d.getDate() > Math.min(t.diaCorte, diasMes(y, m))) [y, m] = sumarMeses(y, m, 1);
  [y, m] = sumarMeses(y, m, k);
  const corte = fechaDia(y, m, t.diaCorte);
  const [py, pm] = t.diaPago > t.diaCorte ? [y, m] : sumarMeses(y, m, 1);
  const pago = fechaDia(py, pm, t.diaPago);
  return { corte: iso(corte), pago: iso(pago), periodo: periodo(pago) };
}
function cicloDePeriodo(t, per) {
  const [y, m] = per.split("-").map(Number);
  const [cy, cm] = t.diaPago > t.diaCorte ? [y, m] : sumarMeses(y, m, -1);
  return { corte: iso(fechaDia(cy, cm, t.diaCorte)), pago: iso(fechaDia(y, m, t.diaPago)), periodo: per };
}
function cuotasDe(t, compra) {
  const n = Math.max(1, parseInt(compra.cuotas, 10) || 1);
  const A = Number(compra.monto) || 0;
  const i = n > 1 && !compra.sinInteres ? tasaMensual(t.tasaEA) : 0;
  const out = [];
  for (let k = 0; k < n; k++) {
    const saldo = A * (n - k) / n;
    const capital = A / n, interes = saldo * i;
    out.push({ k: k + 1, n, ...ciclo(t, compra.fecha, k), capital, interes, total: capital + interes });
  }
  return out;
}
function cargosTarjeta(D, t) {
  const cargos = [];
  for (const m of D.movimientos) {
    if (m.tipo !== "gasto" || m.metodo !== "tarjeta" || m.tarjetaId !== t.id) continue;
    for (const c of cuotasDe(t, m)) cargos.push({ ...c, fechaCompra: m.fecha, nombre: m.nota || categoria(m.categoria).nombre, mov: m });
  }
  const actual = hoy().slice(0, 7);
  for (const f of D.fijos) {
    if (!f.activo || f.tipo !== "gasto" || f.metodo !== "tarjeta" || f.tarjetaId !== t.id) continue;
    let p = f.desde > moverPeriodo(actual, -12) ? f.desde : moverPeriodo(actual, -12);
    const fin = moverPeriodo(actual, 1);
    while (p <= fin) {
      const [y, m] = p.split("-").map(Number);
      const fecha = iso(fechaDia(y, m, f.dia));
      for (const c of cuotasDe(t, { monto: f.monto, fecha, cuotas: 1 })) cargos.push({ ...c, fechaCompra: fecha, nombre: f.nombre, fijo: f });
      p = moverPeriodo(p, 1);
    }
  }
  return cargos;
}
function extracto(D, t, per, cargos = cargosTarjeta(D, t)) {
  const items = cargos.filter((c) => c.periodo === per).sort((a, b) => a.fechaCompra.localeCompare(b.fechaCompra));
  const saldada = D.pagosTarjeta.filter((p) => p.tarjetaId === t.id && p.total).reduce((a, p) => p.fecha > a ? p.fecha : a, "");
  const corte = cicloDePeriodo(t, per).corte;
  const capital = sum(items, (c) => c.capital), intereses = sum(items, (c) => saldada && c.fechaCompra <= saldada && corte > saldada ? 0 : c.interes);
  const manejo = items.length ? Number(t.cuotaManejo) || 0 : 0;
  const total = capital + intereses + manejo;
  const pagos = D.pagosTarjeta.filter((p) => p.tarjetaId === t.id && p.periodo === per);
  const pagado = sum(pagos, (p) => p.monto);
  return { ...cicloDePeriodo(t, per), items, capital, intereses, manejo, total, pagos, pagado, pendiente: Math.max(0, total - pagado) };
}
function deudaPorPeriodo(D, t, h = hoy()) {
  const cargos = cargosTarjeta(D, t);
  const pers = [.../* @__PURE__ */ new Set([...cargos.map((c) => c.periodo), h.slice(0, 7)])].sort();
  const out = [];
  for (const per of pers) {
    const e = extracto(D, t, per, cargos);
    let m;
    if (e.pago < h || e.corte <= h) m = e.pendiente;
    else {
      const enCurso = cicloDePeriodo(t, moverPeriodo(per, -1)).corte < h;
      const cargado = e.items.filter((c) => c.fechaCompra <= h || enCurso && c.fijo);
      m = Math.max(0, sum(cargado, (c) => c.capital) + (enCurso && cargado.length ? e.manejo : 0) - e.pagado);
    }
    if (m > 0.5) out.push({ periodo: per, monto: Math.round(m) });
  }
  return out;
}
function estadoTarjeta(D, t) {
  const cargos = cargosTarjeta(D, t);
  const h = hoy();
  const pers = new Set(cargos.map((c) => c.periodo));
  pers.add(h.slice(0, 7));
  let usado = 0, vencido = 0;
  for (const per2 of pers) {
    const e = extracto(D, t, per2, cargos);
    if (e.pago < h) {
      usado += e.pendiente;
      vencido += e.pendiente;
      continue;
    }
    const enCurso = cicloDePeriodo(t, moverPeriodo(per2, -1)).corte < h;
    const cargado = e.items.filter((c) => c.fechaCompra <= h || enCurso && c.fijo);
    const manejo = enCurso && cargado.length ? e.manejo : 0;
    usado += Math.max(0, sum(cargado, (c) => c.capital) + manejo - e.pagado);
  }
  const cupo = Number(t.cupo) || 0;
  let per = h.slice(0, 7);
  let prox = extracto(D, t, per, cargos);
  if (prox.pago < h) {
    per = moverPeriodo(per, 1);
    prox = extracto(D, t, per, cargos);
  }
  return { cargos, usado, vencido, cupo, disponible: cupo - usado, pctUsado: cupo ? usado / cupo : 0, proximo: prox };
}
function resumenMes(D, per) {
  const movs = D.movimientos.filter((m) => periodoDe(m.fecha) === per && !m.previa);
  const gastos = movs.filter((m) => m.tipo === "gasto");
  const ingresosMov = movs.filter((m) => m.tipo === "ingreso");
  const fijosAct = D.fijos.filter((f) => f.activo && f.desde <= per);
  const hechos = new Set(D.fijosHechos[per] || []);
  const sueldo = sueldoMes(D, per);
  const fijosIng = fijosAct.filter((f) => f.tipo === "ingreso" && !(sueldo && f.categoria === "sueldo"));
  const fijosGas = fijosAct.filter((f) => f.tipo === "gasto");
  const ingresosVar = sum(ingresosMov, (m) => m.monto);
  const ingresosFijos = sum(fijosIng, (f) => f.monto) + (sueldo ? sueldo.esperado : 0);
  const ajusteGas = sum(gastos.filter((m) => m.ajuste), (m) => m.monto);
  const ajusteIng = sum(ingresosMov.filter((m) => m.ajuste), (m) => m.monto);
  const consumo = sum(gastos, (m) => m.monto) - ajusteGas;
  const directo = sum(gastos.filter((m) => m.metodo !== "tarjeta"), (m) => m.monto);
  const conTarjeta = sum(gastos.filter((m) => m.metodo === "tarjeta"), (m) => m.monto);
  const fijosDirectos = sum(fijosGas.filter((f) => f.metodo !== "tarjeta"), (f) => f.monto);
  const porCategoria = {};
  for (const m of gastos) if (!m.ajuste) porCategoria[m.categoria] = (porCategoria[m.categoria] || 0) + m.monto;
  const porIngreso = {};
  for (const m of ingresosMov) porIngreso[m.categoria] = (porIngreso[m.categoria] || 0) + m.monto;
  const tarjetas = D.tarjetas.map((t) => ({ t, e: extracto(D, t, per) }));
  const pagoTarjetas = sum(tarjetas, (x) => x.e.total);
  const pendienteTarjetas = sum(tarjetas, (x) => x.e.pendiente);
  const siguiente = sum(D.tarjetas, (t) => extracto(D, t, moverPeriodo(per, 1)).total);
  let prestamosNeto = 0;
  for (const d of D.deudas) {
    const signo = d.tipo === "meDeben" ? 1 : -1;
    if (d.afectaCaja && periodoDe(d.fecha) === per) prestamosNeto -= signo * (Number(d.monto) || 0);
    for (const a of d.abonos || []) if (periodoDe(a.fecha) === per) prestamosNeto += signo * (Number(a.monto) || 0);
  }
  const queda = ingresosFijos + ingresosVar - directo - fijosDirectos - pagoTarjetas + prestamosNeto;
  let proyeccion = null, ritmoDiario = 0;
  const h = hoy();
  if (per === h.slice(0, 7)) {
    const dia = Number(h.slice(8)), dm = diasMes(...per.split("-").map(Number));
    ritmoDiario = (directo - ajusteGas) / dia;
    proyeccion = queda - ritmoDiario * (dm - dia);
  }
  const presupuesto = Object.entries(D.presupuestos).map(([cat, tope]) => {
    const gastado = porCategoria[cat] || 0;
    return { cat, tope, gastado, pct: tope ? gastado / tope : 0 };
  }).sort((a, b) => b.pct - a.pct);
  return {
    per,
    movs,
    gastos,
    ingresosVar,
    ingresosFijos,
    ingresos: ingresosFijos + ingresosVar,
    consumo,
    directo,
    conTarjeta,
    fijosIng,
    fijosGas,
    fijosDirectos,
    hechos,
    porCategoria,
    porIngreso,
    tarjetas,
    pagoTarjetas,
    pendienteTarjetas,
    siguiente,
    prestamosNeto,
    sueldo,
    queda,
    proyeccion,
    ritmoDiario,
    presupuesto,
    ajusteGas,
    ajusteIng
  };
}
var saldoDeuda = (d) => Math.max(0, (Number(d.monto) || 0) - sum(d.abonos || [], (a) => a.monto));
function bolsilloDe(x, defecto = "bbva") {
  if (x?.bolsillo && BOLSILLOS.some((b) => b.id === x.bolsillo)) return x.bolsillo;
  if (x?.metodo === "efectivo") return "efectivo";
  return defecto;
}
function cajaPorBolsillo(D, per = hoy().slice(0, 7)) {
  const h = hoy();
  const enMes = (f) => f && periodoDe(f) === per && f <= h;
  if (!D.movimientos.some((m) => m.categoria === "saldo_anterior" && periodoDe(m.fecha) === per)) return null;
  const b = Object.fromEntries(BOLSILLOS.map((x) => [x.id, 0]));
  const mover = (id, v) => {
    b[id in b ? id : "bbva"] += Number(v) || 0;
  };
  const nomina = D.ajustes?.bolsilloNomina || "bbva";
  const movs = D.movimientos.filter((m) => !m.previa && enMes(m.fecha));
  const desp = (D.desprendibles || []).filter((d) => enMes(d.fechaPago));
  const hayDesp = desp.length > 0;
  for (const d of desp) mover(nomina, d.neto || 0);
  for (const m of movs) {
    if (m.tipo === "ingreso" && !(hayDesp && m.categoria === "sueldo")) mover(bolsilloDe(m, m.categoria === "sueldo" ? nomina : "bbva"), m.monto);
    else if (m.tipo === "gasto" && m.metodo !== "tarjeta") mover(bolsilloDe(m), -m.monto);
  }
  const hechos = new Set(D.fijosHechos[per] || []);
  for (const f of D.fijos) {
    if (!hechos.has(f.id) || f.metodo === "tarjeta") continue;
    if (f.tipo === "gasto") mover(bolsilloDe(f), -f.monto);
    else if (!(f.categoria === "sueldo" && (D.desprendibles || []).length)) mover(bolsilloDe(f, f.categoria === "sueldo" ? nomina : "bbva"), f.monto);
  }
  for (const p of D.pagosTarjeta) if (enMes(p.fecha) && !p.ajuste) mover(bolsilloDe(p), -p.monto);
  for (const d of D.deudas) {
    const signo = d.tipo === "meDeben" ? 1 : -1;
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
function cajaHoy(D, per = hoy().slice(0, 7)) {
  const r = cajaPorBolsillo(D, per);
  return r ? r.total : null;
}
function consejos(D) {
  const h = hoy(), per = h.slice(0, 7);
  const $ = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const nomB = (id) => BOLSILLOS.find((x) => x.id === id)?.nombre || id;
  const R = resumenMes(D, per);
  const B = cajaPorBolsillo(D, per);
  const dia = Number(h.slice(8)), diasRest = diasMes(...per.split("-").map(Number)) - dia + 1;
  const out = [];
  const cuando = (f) => {
    const n = diasEntre(h, f);
    return n <= 0 ? "hoy" : n === 1 ? "ma\xF1ana" : `el ${Number(f.slice(8))}`;
  };
  const pagos = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).map((x) => ({ ...x, e: x.s.proximo })).filter((x) => x.e && x.e.pendiente > 0 && diasEntre(h, x.e.pago) <= 10).sort((a, b) => a.e.pago.localeCompare(b.e.pago));
  let libre = B ? B.total : null;
  const saldos = B ? { ...B } : null;
  for (const { t, e } of pagos) {
    const n = diasEntre(h, e.pago);
    const nivel = n <= 2 ? "rojo" : "amarillo";
    if (libre === null) {
      out.push({ nivel, clave: "pagar", texto: `Paga la ${t.nombre}: ${$(e.pendiente)} ${cuando(e.pago)}.`, ir: `#tarjeta/${t.id}` });
      continue;
    }
    if (libre >= e.pendiente) {
      const desde = ["bbva", "nequi", "efectivo"].filter((id) => saldos[id] >= e.pendiente).sort((a, b) => saldos[b] - saldos[a])[0];
      out.push({ nivel, clave: "pagar", ir: `#tarjeta/${t.id}`, texto: `Te recomiendo pagar la ${t.nombre} (${$(e.pendiente)}) ${cuando(e.pago)}${desde ? ` desde ${nomB(desde)}` : " juntando de tus bolsillos"}: te quedar\xEDan ${$(libre - e.pendiente)}.` });
      libre -= e.pendiente;
      if (desde) saldos[desde] -= e.pendiente;
    } else {
      const diasN = (D.ajustes?.nomina?.activo === false ? [] : D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
      const quincena = diasN.map((d) => {
        const f = `${per}-${String(Math.min(d, diasMes(...per.split("-").map(Number)))).padStart(2, "0")}`;
        return f;
      }).filter((f) => f > h && f <= e.pago).sort()[0];
      out.push({ nivel: quincena ? "amarillo" : "rojo", clave: "pagar", ir: `#tarjeta/${t.id}`, texto: quincena ? `Para la ${t.nombre} (${$(e.pendiente)}, vence ${cuando(e.pago)}) hoy te faltan ${$(e.pendiente - Math.max(0, libre))}, pero el ${Number(quincena.slice(8))} te llega la quincena: gu\xE1rdala para eso y no gastes de m\xE1s antes.` : `No te alcanza para la ${t.nombre} (${$(e.pendiente)}, vence ${cuando(e.pago)}): te faltan ${$(e.pendiente - Math.max(0, libre))}. No gastes en nada que no sea necesario hasta pagarla y paga al menos el m\xEDnimo para no caer en mora.` });
      libre = Math.max(0, libre - e.pendiente);
    }
  }
  const entra = R.ingresos - R.ajusteIng;
  const gastado = R.consumo;
  if (entra > 0 && gastado > 0) {
    const pct = gastado / entra;
    if (pct >= 1) out.push({ nivel: "rojo", clave: "gasto", ir: "#movimientos", texto: `Este mes llevas ${$(gastado)} en gastos y te entran ${$(entra)}: ya gastaste m\xE1s de lo que ganas. Frena las compras y las salidas hasta que llegue la pr\xF3xima plata.` });
    else if (pct >= 0.8) out.push({ nivel: "amarillo", clave: "gasto", ir: "#movimientos", texto: `Llevas ${$(gastado)} en gastos de ${$(entra)} que te entran este mes (${Math.round(pct * 100)} %). Te est\xE1s acercando al l\xEDmite: quedan ${diasRest} d\xEDas.` });
  }
  if (R.proyeccion !== null && R.proyeccion < 0) {
    const base = B ? Math.min(B.total, R.queda) : R.queda;
    out.push({ nivel: "amarillo", clave: "ritmo", ir: "#movimientos", texto: base > 0 ? `A este ritmo terminas el mes en ${$(R.proyeccion)}. Para no quedar en rojo, gasta m\xE1ximo ${$(base / diasRest)} al d\xEDa (sin tarjeta) hasta fin de mes.` : `A este ritmo terminas el mes en ${$(R.proyeccion)} y ya no queda margen: evita gastar con efectivo o cuenta lo que no sea necesario.` });
  }
  const usables = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).filter((x) => x.s.cupo);
  for (const { t, s } of usables) {
    if (s.pctUsado < 0.8) continue;
    const otra = usables.filter((x) => x.t.id !== t.id && x.s.pctUsado < 0.5 && x.s.disponible > 0).sort((a, b) => (Number(a.t.tasaEA) || 99) - (Number(b.t.tasaEA) || 99))[0];
    out.push({ nivel: s.pctUsado >= 0.95 ? "rojo" : "amarillo", clave: "cupo", ir: `#tarjeta/${t.id}`, texto: `La ${t.nombre} va en ${Math.round(s.pctUsado * 100)} % del cupo: no le cargues m\xE1s${otra ? `; si necesitas la tarjeta, usa la ${otra.t.nombre} (le quedan ${$(otra.s.disponible)})` : ""}.` });
  }
  for (const p of R.presupuesto) {
    if (p.pct < 0.8) continue;
    const n = categoria(p.cat).nombre;
    out.push({ nivel: p.pct > 1 ? "rojo" : "amarillo", clave: "tope", ir: "#plan", texto: p.pct > 1 ? `Te pasaste en ${n}: llevas ${$(p.gastado)} de ${$(p.tope)}. Para el resto del mes, mejor nada m\xE1s en ${n}.` : `${n} va en ${$(p.gastado)} de ${$(p.tope)} (${Math.round(p.pct * 100)} %): te quedan ${$(p.tope - p.gastado)} para ${diasRest} d\xEDas.` });
  }
  if (B && libre !== null) {
    const fijosPend = sum(R.fijosGas.filter((f) => !R.hechos.has(f.id) && f.metodo !== "tarjeta"), (f) => f.monto);
    const colchon = libre - fijosPend - R.ritmoDiario * diasRest;
    const cara = D.tarjetas.map((t) => ({ t, s: estadoTarjeta(D, t) })).filter((x) => x.s.usado > 0 && Number(x.t.tasaEA) > 0).sort((a, b) => Number(b.t.tasaEA) - Number(a.t.tasaEA))[0];
    if (colchon >= 1e5 && cara) out.push({ nivel: "verde", clave: "sobra", ir: `#tarjeta/${cara.t.id}`, texto: `Despu\xE9s de tus pagos y lo que sueles gastar hasta fin de mes te sobrar\xEDan \u2248 ${$(colchon)}. Si abonas ${$(Math.min(colchon * 0.7, cara.s.usado))} a la ${cara.t.nombre} (la de m\xE1s inter\xE9s, ${cara.t.tasaEA} % EA), pagas menos intereses.` });
  }
  if (!B) out.push({ nivel: "info", clave: "cuadrar", texto: "Dile a Aria cu\xE1nto tienes en Efectivo, Nequi y la Cuenta BBVA para darte consejos con tu plata real." });
  const orden = { rojo: 0, amarillo: 1, verde: 2, info: 3 };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]).slice(0, 6);
}

// ../../../../../../tmp/entrada-app.js
var F = { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda };
var U = { moverPeriodo };
export {
  F,
  U,
  categoria
};
