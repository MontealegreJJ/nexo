// GENERADO con armar-app.sh desde js/ de la app (no editar a mano).
// js/util.js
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
  return [
    Math.floor(t / 12),
    t % 12 + 1
  ];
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
function sumarDias(s, n) {
  const d = aFecha(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
var sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
var sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// js/store.js
var KEY = "nexo.datos.v1";
var CATEGORIAS_GASTO = [
  {
    id: "comida",
    nombre: "Comida",
    color: "#fb923c"
  },
  {
    id: "mercado",
    nombre: "Mercado",
    color: "#4ade80"
  },
  {
    id: "transporte",
    nombre: "Transporte",
    color: "#38bdf8"
  },
  {
    id: "gasolina",
    nombre: "Gasolina",
    color: "#facc15"
  },
  {
    id: "moto",
    nombre: "Moto",
    color: "#f97316"
  },
  {
    id: "universidad",
    nombre: "Universidad",
    color: "#818cf8"
  },
  {
    id: "salidas",
    nombre: "Salidas",
    color: "#f472b6"
  },
  {
    id: "juegos",
    nombre: "Juegos",
    color: "#a78bfa"
  },
  {
    id: "suscripciones",
    nombre: "Suscripciones",
    color: "#e879f9"
  },
  {
    id: "hogar",
    nombre: "Hogar y servicios",
    color: "#2dd4bf"
  },
  {
    id: "celular",
    nombre: "Celular e internet",
    color: "#22d3ee"
  },
  {
    id: "salud",
    nombre: "Salud",
    color: "#f87171"
  },
  {
    id: "ropa",
    nombre: "Ropa",
    color: "#fda4af"
  },
  {
    id: "tecnologia",
    nombre: "Tecnología",
    color: "#60a5fa"
  },
  {
    id: "regalos",
    nombre: "Regalos",
    color: "#fb7185"
  },
  {
    id: "otros",
    nombre: "Otros",
    color: "#94a3b8"
  }
];
var CATEGORIAS_INGRESO = [
  {
    id: "sueldo",
    nombre: "Sueldo",
    color: "#4ade80"
  },
  {
    id: "picap",
    nombre: "Picap",
    color: "#a3e635"
  },
  {
    id: "otros_ingresos",
    nombre: "Otros ingresos",
    color: "#34d399"
  },
  {
    id: "saldo_anterior",
    nombre: "Plata de antes",
    color: "#5eead4"
  }
];
var TODAS = [
  ...CATEGORIAS_GASTO,
  ...CATEGORIAS_INGRESO
];
var BOLSILLOS = [
  {
    id: "efectivo",
    nombre: "Efectivo",
    corto: "Efectivo"
  },
  {
    id: "nequi",
    nombre: "Nequi",
    corto: "Nequi"
  },
  {
    id: "bbva",
    nombre: "Cuenta BBVA",
    corto: "Cta. BBVA"
  }
];
var categoria = (id) => TODAS.find((c) => c.id === id) || {
  id,
  nombre: id || "Sin categoría",
  color: "#c4c4c9"
};
function vacio() {
  return {
    version: 1,
    ajustes: {
      nombre: "",
      alertaPct: 80
    },
    tarjetas: [],
    movimientos: [],
    traslados: [],
    fijos: [],
    fijosHechos: {},
    pagosTarjeta: [],
    presupuestos: {},
    deudas: [],
    desprendibles: [],
    metas: [],
    turnos: [],
    tareas: [],
    eventos: [],
    hechos: [],
    recordatorios: [],
    memoria: [],
    deseos: [],
    noches: [],
    vitales: [],
    borrados: {},
    _mk: {}
  };
}
var datos = cargar();
var oyentes = /* @__PURE__ */ new Set();
function cargar() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return vacio();
    return {
      ...vacio(),
      ...JSON.parse(raw)
    };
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
var META = /* @__PURE__ */ new Set([
  "version",
  "borrados",
  "_mk"
]);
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

// js/nomina.js
var ESPERADOS = {
  mensual: 1,
  quincenal: 2,
  semanal: 4
};
var ajustesNomina = (D) => ({
  frecuencia: "quincenal",
  dias: [
    15,
    30
  ],
  estimar: "promedio3",
  ...D.ajustes.nomina || {}
});
function porMes(D) {
  const m = /* @__PURE__ */ new Map();
  for (const d of D.desprendibles || []) {
    const p = periodoDe(d.fechaPago);
    const x = m.get(p) || {
      per: p,
      neto: 0,
      devengado: 0,
      deducciones: 0,
      n: 0,
      docs: []
    };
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
  const meses = [
    ...porMes(D).values()
  ].sort((a, b) => a.per.localeCompare(b.per));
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
    const x = acum.get(k) || {
      nombre: c.nombre,
      tipo: c.tipo,
      total: 0
    };
    x.total += c.valor;
    acum.set(k, x);
  }
  const conceptos = [
    ...acum.values()
  ].map((x) => ({
    ...x,
    porPago: x.total / (conDetalle.length || 1)
  })).sort((a, b) => b.porPago - a.porPago);
  const variacion = completos.length >= 2 ? (completos.at(-1).neto - completos.at(-2).neto) / (completos.at(-2).neto || 1) : null;
  const rodMes = (x) => sum(x.docs.flatMap((d) => d.conceptos || []).filter((c) => c.tipo === "dev" && RODAMIENTO.test(sinTildes(c.nombre))), (c) => c.valor);
  const rodamiento3 = ult3.length ? sum(ult3, rodMes) / ult3.length : 0;
  return {
    A,
    meses,
    completos,
    promedio3,
    promedio6,
    minimo3,
    minimo,
    maximo,
    estimado,
    conceptos,
    variacion,
    rodamiento3
  };
}
var RODAMIENTO = /rodamiento|kilometr|\brodam/;
var clave = (n) => sinTildes(n).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
function sueldoMes(D, per) {
  if (!(D.desprendibles || []).length) return null;
  const e = estadisticas(D);
  const recibido = porMes(D).get(per)?.neto || 0;
  const actual = hoy().slice(0, 7);
  const esperado = per < actual ? recibido : Math.max(recibido, e.estimado || 0);
  return {
    recibido,
    esperado,
    estimado: e.estimado
  };
}

// js/finanzas.js
var tasaMensual = (ea) => Math.pow(1 + (Number(ea) || 0) / 100, 1 / 12) - 1;
function ciclo(t, fecha, k = 0) {
  const d = aFecha(fecha);
  let y = d.getFullYear(), m = d.getMonth() + 1;
  if (d.getDate() > Math.min(t.diaCorte, diasMes(y, m))) [y, m] = sumarMeses(y, m, 1);
  [y, m] = sumarMeses(y, m, k);
  const corte = fechaDia(y, m, t.diaCorte);
  const [py, pm] = t.diaPago > t.diaCorte ? [
    y,
    m
  ] : sumarMeses(y, m, 1);
  const pago = fechaDia(py, pm, t.diaPago);
  return {
    corte: iso(corte),
    pago: iso(pago),
    periodo: periodo(pago)
  };
}
function cicloDePeriodo(t, per) {
  const [y, m] = per.split("-").map(Number);
  const [cy, cm] = t.diaPago > t.diaCorte ? [
    y,
    m
  ] : sumarMeses(y, m, -1);
  return {
    corte: iso(fechaDia(cy, cm, t.diaCorte)),
    pago: iso(fechaDia(y, m, t.diaPago)),
    periodo: per
  };
}
function cuotasDe(t, compra) {
  const n = Math.max(1, parseInt(compra.cuotas, 10) || 1);
  const A = Number(compra.monto) || 0;
  const i = n > 1 && !compra.sinInteres ? tasaMensual(t.tasaEA) : 0;
  const out = [];
  for (let k = 0; k < n; k++) {
    const saldo = A * (n - k) / n;
    const capital = A / n, interes = saldo * i;
    out.push({
      k: k + 1,
      n,
      ...ciclo(t, compra.fecha, k),
      capital,
      interes,
      total: capital + interes
    });
  }
  return out;
}
function cargosTarjeta(D, t) {
  const cargos = [];
  for (const m of D.movimientos) {
    if (m.tipo !== "gasto" || m.metodo !== "tarjeta" || m.tarjetaId !== t.id) continue;
    for (const c of cuotasDe(t, m)) cargos.push({
      ...c,
      fechaCompra: m.fecha,
      nombre: m.nota || categoria(m.categoria).nombre,
      mov: m
    });
  }
  const actual = hoy().slice(0, 7);
  for (const f of D.fijos) {
    if (!f.activo || f.tipo !== "gasto" || f.metodo !== "tarjeta" || f.tarjetaId !== t.id) continue;
    let p = f.desde > moverPeriodo(actual, -12) ? f.desde : moverPeriodo(actual, -12);
    const fin = moverPeriodo(actual, 1);
    while (p <= fin) {
      const [y, m] = p.split("-").map(Number);
      const fecha = iso(fechaDia(y, m, f.dia));
      for (const c of cuotasDe(t, {
        monto: f.monto,
        fecha,
        cuotas: 1
      })) cargos.push({
        ...c,
        fechaCompra: fecha,
        nombre: f.nombre,
        fijo: f
      });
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
  return {
    ...cicloDePeriodo(t, per),
    items,
    capital,
    intereses,
    manejo,
    total,
    pagos,
    pagado,
    pendiente: Math.max(0, total - pagado)
  };
}
function deudaPorPeriodo(D, t, h = hoy()) {
  const cargos = cargosTarjeta(D, t);
  const pers = [
    .../* @__PURE__ */ new Set([
      ...cargos.map((c) => c.periodo),
      h.slice(0, 7)
    ])
  ].sort();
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
    if (m > 0.5) out.push({
      periodo: per,
      monto: Math.round(m)
    });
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
  return {
    cargos,
    usado,
    vencido,
    cupo,
    disponible: cupo - usado,
    pctUsado: cupo ? usado / cupo : 0,
    proximo: prox
  };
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
  const tarjetas = D.tarjetas.map((t) => ({
    t,
    e: extracto(D, t, per)
  }));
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
    return {
      cat,
      tope,
      gastado,
      pct: tope ? gastado / tope : 0
    };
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
  const enMes2 = (f) => f && periodoDe(f) === per && f <= h;
  if (!D.movimientos.some((m) => m.categoria === "saldo_anterior" && periodoDe(m.fecha) === per)) return null;
  const b = Object.fromEntries(BOLSILLOS.map((x) => [
    x.id,
    0
  ]));
  const mover = (id, v) => {
    b[id in b ? id : "bbva"] += Number(v) || 0;
  };
  const nomina = D.ajustes?.bolsilloNomina || "bbva";
  const movs = D.movimientos.filter((m) => !m.previa && enMes2(m.fecha));
  const desp = (D.desprendibles || []).filter((d) => enMes2(d.fechaPago));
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
  for (const p of D.pagosTarjeta) if (enMes2(p.fecha) && !p.ajuste) mover(bolsilloDe(p), -p.monto);
  for (const d of D.deudas) {
    const signo = d.tipo === "meDeben" ? 1 : -1;
    if (d.afectaCaja && enMes2(d.fecha)) mover(bolsilloDe(d), -signo * (Number(d.monto) || 0));
    for (const a of d.abonos || []) if (enMes2(a.fecha)) mover(bolsilloDe(a, bolsilloDe(d)), signo * (Number(a.monto) || 0));
  }
  for (const t of D.traslados || []) {
    if (!enMes2(t.fecha)) continue;
    mover(t.desde, -t.monto);
    mover(t.hacia, t.monto);
  }
  return {
    ...b,
    total: Object.values(b).reduce((x, y) => x + y, 0)
  };
}
function cajaHoy(D, per = hoy().slice(0, 7)) {
  const r = cajaPorBolsillo(D, per);
  return r ? r.total : null;
}
function consejos(D) {
  const h = hoy(), per = h.slice(0, 7);
  const $2 = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const nomB = (id) => BOLSILLOS.find((x) => x.id === id)?.nombre || id;
  const R = resumenMes(D, per);
  const B = cajaPorBolsillo(D, per);
  const dia = Number(h.slice(8)), diasRest = diasMes(...per.split("-").map(Number)) - dia + 1;
  const out = [];
  const cuando = (f) => {
    const n = diasEntre(h, f);
    return n <= 0 ? "hoy" : n === 1 ? "mañana" : `el ${Number(f.slice(8))}`;
  };
  const pagos = D.tarjetas.map((t) => ({
    t,
    s: estadoTarjeta(D, t)
  })).map((x) => ({
    ...x,
    e: x.s.proximo
  })).filter((x) => x.e && x.e.pendiente > 0 && diasEntre(h, x.e.pago) <= 10).sort((a, b) => a.e.pago.localeCompare(b.e.pago));
  let libre = B ? B.total : null;
  const saldos = B ? {
    ...B
  } : null;
  for (const { t, e } of pagos) {
    const n = diasEntre(h, e.pago);
    const nivel = n <= 2 ? "rojo" : "amarillo";
    if (libre === null) {
      out.push({
        nivel,
        clave: "pagar",
        texto: `Paga la ${t.nombre}: ${$2(e.pendiente)} ${cuando(e.pago)}.`,
        ir: `#tarjeta/${t.id}`
      });
      continue;
    }
    if (libre >= e.pendiente) {
      const desde = [
        "bbva",
        "nequi",
        "efectivo"
      ].filter((id) => saldos[id] >= e.pendiente).sort((a, b) => saldos[b] - saldos[a])[0];
      out.push({
        nivel,
        clave: "pagar",
        ir: `#tarjeta/${t.id}`,
        texto: `Te recomiendo pagar la ${t.nombre} (${$2(e.pendiente)}) ${cuando(e.pago)}${desde ? ` desde ${nomB(desde)}` : " juntando de tus bolsillos"}: te quedarían ${$2(libre - e.pendiente)}.`
      });
      libre -= e.pendiente;
      if (desde) saldos[desde] -= e.pendiente;
    } else {
      const diasN = (D.ajustes?.nomina?.activo === false ? [] : D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
      const quincena = diasN.map((d) => {
        const f = `${per}-${String(Math.min(d, diasMes(...per.split("-").map(Number)))).padStart(2, "0")}`;
        return f;
      }).filter((f) => f > h && f <= e.pago).sort()[0];
      out.push({
        nivel: quincena ? "amarillo" : "rojo",
        clave: "pagar",
        ir: `#tarjeta/${t.id}`,
        texto: quincena ? `Para la ${t.nombre} (${$2(e.pendiente)}, vence ${cuando(e.pago)}) hoy te faltan ${$2(e.pendiente - Math.max(0, libre))}, pero el ${Number(quincena.slice(8))} te llega la quincena: guárdala para eso y no gastes de más antes.` : `No te alcanza para la ${t.nombre} (${$2(e.pendiente)}, vence ${cuando(e.pago)}): te faltan ${$2(e.pendiente - Math.max(0, libre))}. No gastes en nada que no sea necesario hasta pagarla y paga al menos el mínimo para no caer en mora.`
      });
      libre = Math.max(0, libre - e.pendiente);
    }
  }
  const entra = R.ingresos - R.ajusteIng;
  const gastado = R.consumo;
  if (entra > 0 && gastado > 0) {
    const pct = gastado / entra;
    if (pct >= 1) out.push({
      nivel: "rojo",
      clave: "gasto",
      ir: "#movimientos",
      texto: `Este mes llevas ${$2(gastado)} en gastos y te entran ${$2(entra)}: ya gastaste más de lo que ganas. Frena las compras y las salidas hasta que llegue la próxima plata.`
    });
    else if (pct >= 0.8) out.push({
      nivel: "amarillo",
      clave: "gasto",
      ir: "#movimientos",
      texto: `Llevas ${$2(gastado)} en gastos de ${$2(entra)} que te entran este mes (${Math.round(pct * 100)} %). Te estás acercando al límite: quedan ${diasRest} días.`
    });
  }
  if (R.proyeccion !== null && R.proyeccion < 0) {
    const base = B ? Math.min(B.total, R.queda) : R.queda;
    out.push({
      nivel: "amarillo",
      clave: "ritmo",
      ir: "#movimientos",
      texto: base > 0 ? `A este ritmo terminas el mes en ${$2(R.proyeccion)}. Para no quedar en rojo, gasta máximo ${$2(base / diasRest)} al día (sin tarjeta) hasta fin de mes.` : `A este ritmo terminas el mes en ${$2(R.proyeccion)} y ya no queda margen: evita gastar con efectivo o cuenta lo que no sea necesario.`
    });
  }
  const usables = D.tarjetas.map((t) => ({
    t,
    s: estadoTarjeta(D, t)
  })).filter((x) => x.s.cupo);
  for (const { t, s } of usables) {
    if (s.pctUsado < 0.8) continue;
    const otra = usables.filter((x) => x.t.id !== t.id && x.s.pctUsado < 0.5 && x.s.disponible > 0).sort((a, b) => (Number(a.t.tasaEA) || 99) - (Number(b.t.tasaEA) || 99))[0];
    out.push({
      nivel: s.pctUsado >= 0.95 ? "rojo" : "amarillo",
      clave: "cupo",
      ir: `#tarjeta/${t.id}`,
      texto: `La ${t.nombre} va en ${Math.round(s.pctUsado * 100)} % del cupo: no le cargues más${otra ? `; si necesitas la tarjeta, usa la ${otra.t.nombre} (le quedan ${$2(otra.s.disponible)})` : ""}.`
    });
  }
  for (const p of R.presupuesto) {
    if (p.pct < 0.8) continue;
    const n = categoria(p.cat).nombre;
    out.push({
      nivel: p.pct > 1 ? "rojo" : "amarillo",
      clave: "tope",
      ir: "#plan",
      texto: p.pct > 1 ? `Te pasaste en ${n}: llevas ${$2(p.gastado)} de ${$2(p.tope)}. Para el resto del mes, mejor nada más en ${n}.` : `${n} va en ${$2(p.gastado)} de ${$2(p.tope)} (${Math.round(p.pct * 100)} %): te quedan ${$2(p.tope - p.gastado)} para ${diasRest} días.`
    });
  }
  if (B && libre !== null) {
    const fijosPend = sum(R.fijosGas.filter((f) => !R.hechos.has(f.id) && f.metodo !== "tarjeta"), (f) => f.monto);
    const colchon = libre - fijosPend - R.ritmoDiario * diasRest;
    const cara = D.tarjetas.map((t) => ({
      t,
      s: estadoTarjeta(D, t)
    })).filter((x) => x.s.usado > 0 && Number(x.t.tasaEA) > 0).sort((a, b) => Number(b.t.tasaEA) - Number(a.t.tasaEA))[0];
    if (colchon >= 1e5 && cara) out.push({
      nivel: "verde",
      clave: "sobra",
      ir: `#tarjeta/${cara.t.id}`,
      texto: `Después de tus pagos y lo que sueles gastar hasta fin de mes te sobrarían \u2248 ${$2(colchon)}. Si abonas ${$2(Math.min(colchon * 0.7, cara.s.usado))} a la ${cara.t.nombre} (la de más interés, ${cara.t.tasaEA} % EA), pagas menos intereses.`
    });
  }
  if (!B) out.push({
    nivel: "info",
    clave: "cuadrar",
    texto: "Dile a Aria cuánto tienes en Efectivo, Nequi y la Cuenta BBVA para darte consejos con tu plata real."
  });
  const orden = {
    rojo: 0,
    amarillo: 1,
    verde: 2,
    info: 3
  };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]).slice(0, 6);
}

// js/gastos.js
var $ = (n) => "$" + Math.round(n).toLocaleString("es-CO");
var MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic"
];
var el = (f) => `el ${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
var enMes = (per, dia) => {
  const [y, m] = per.split("-").map(Number);
  return iso(fechaDia(y, m, dia));
};
var mediana = (xs) => {
  const s = [
    ...xs
  ].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
var real = (m) => m.tipo === "gasto" && !m.ajuste && !m.previa;
function hastaCuando(D) {
  const h = hoy(), per = h.slice(0, 7);
  const dias = D.ajustes?.nomina?.activo === false ? [] : (D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
  const q = [
    per,
    moverPeriodo(per, 1)
  ].flatMap((p) => dias.map((d) => enMes(p, d))).filter((f) => f > h).sort()[0];
  return q ? {
    fecha: q,
    quincena: true
  } : {
    fecha: sumarDias(h, 15),
    quincena: false
  };
}
function compromisos(D, hasta = hastaCuando(D).fecha) {
  const h = hoy(), per = h.slice(0, 7), pers = [
    per,
    moverPeriodo(per, 1)
  ];
  const out = [];
  for (const t of D.tarjetas) {
    const cargos = cargosTarjeta(D, t);
    const vencido = estadoTarjeta(D, t).vencido;
    if (vencido > 0) out.push({
      nombre: t.nombre,
      monto: vencido,
      fecha: h,
      vencido: true
    });
    for (const p of pers) {
      const e = extracto(D, t, p, cargos);
      if (e.pendiente > 0 && e.pago >= h && e.pago <= hasta) out.push({
        nombre: t.nombre,
        monto: e.pendiente,
        fecha: e.pago
      });
    }
  }
  for (const p of pers) {
    const hechos = new Set(D.fijosHechos?.[p] || []);
    for (const f of D.fijos) {
      if (!f.activo || f.tipo !== "gasto" || f.metodo === "tarjeta" || f.desde > p || hechos.has(f.id)) continue;
      const fecha = enMes(p, f.dia);
      if (fecha >= h && fecha <= hasta) out.push({
        nombre: f.nombre,
        monto: Number(f.monto) || 0,
        fecha
      });
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
function cuentas(D, hasta) {
  const B = cajaPorBolsillo(D);
  if (!B) return null;
  const pagos = compromisos(D, hasta);
  let queda = B.total, corto = null;
  for (const p of pagos) {
    queda -= p.monto;
    if (queda < 0 && !corto) corto = {
      ...p,
      falta: Math.min(p.monto, -queda)
    };
  }
  return {
    caja: B.total,
    libre: queda,
    corto
  };
}
var textoFalta = (c) => c.corto ? `te ${Math.round(c.corto.falta) === 1 ? "falta" : "faltan"} ${$(c.corto.falta)} para ${c.corto.nombre}, que ${c.corto.vencido ? "ya está vencida" : `se paga ${el(c.corto.fecha)}`}${-c.libre - c.corto.falta >= 1 ? ` (y ${$(-c.libre)} en total con los otros pagos)` : ""}` : `gastas ${$(-c.libre)} más de lo que tienes en tus bolsillos`;
var plazo = (H) => H.quincena ? `hasta la quincena (${el(H.fecha)})` : "para los próximos 15 días";
function comparar(D, m) {
  const H = hastaCuando(D);
  const sin = {
    ...D,
    movimientos: D.movimientos.filter((x) => x !== m && (!m.id || x.id !== m.id))
  };
  const con = {
    ...sin,
    movimientos: [
      ...sin.movimientos,
      m
    ]
  };
  return {
    H,
    sin,
    con,
    antes: cuentas(sin, H.fecha),
    luego: cuentas(con, H.fecha)
  };
}
var pasado = (D, m) => {
  const t = m.metodo === "tarjeta" && D.tarjetas.find((x) => x.id === m.tarjetaId);
  const s = t && estadoTarjeta(D, t);
  return s && s.cupo && s.disponible < 0 ? {
    t,
    de: -s.disponible
  } : null;
};
var esGrande = (monto, antes, luego) => antes && antes.libre > 0 && monto >= 3e4 && antes.libre - luego.libre >= antes.libre / 2;
function lunesDe(f) {
  return sumarDias(f, -(((/* @__PURE__ */ new Date(f + "T12:00")).getDay() + 6) % 7));
}
function revisarGasto(D, m) {
  const h = hoy(), monto = Number(m.monto) || 0;
  if (!real(m) || !(monto > 0) || m.fecha > h || m.fecha < sumarDias(h, -7)) return null;
  const { H, sin, con, antes, luego } = comparar(D, m);
  if (luego && luego.libre < 0 && luego.libre < antes.libre && (antes.libre >= 0 || monto >= 2e4)) return {
    clave: "no_alcanza",
    nivel: "rojo",
    texto: `Ojo: con esto ${textoFalta(luego)}.`
  };
  const p = pasado(con, m);
  if (p) return {
    clave: "cupo",
    nivel: "amarillo",
    texto: `Ojo: con esto te pasas ${$(p.de)} del cupo de ${p.t.nombre}.`
  };
  if (esGrande(monto, antes, luego)) return {
    clave: "grande",
    nivel: "amarillo",
    texto: `Ojo: eso es el ${Math.round((antes.libre - luego.libre) / antes.libre * 100)} % de lo que tenías libre. Te quedan ${$(luego.libre)} ${plazo(H)}.`
  };
  if (m.categoria !== "otros" && monto >= 2e4) {
    const desde = sumarDias(h, -90);
    const xs = sin.movimientos.filter((x) => real(x) && x.categoria === m.categoria && x.fecha >= desde && x.fecha <= h).map((x) => Number(x.monto) || 0);
    const med = xs.length >= 8 ? mediana(xs) : 0;
    if (med > 0 && monto >= med * 3) return {
      clave: "raro",
      nivel: "amarillo",
      texto: `Ojo: es ${Math.floor(monto / med)} veces lo que sueles gastar en ${categoria(m.categoria).nombre.toLowerCase()} (${$(med)}).`
    };
  }
  const lunes = lunesDe(h);
  if (m.fecha >= lunes) {
    const semana = (ini) => sum(sin.movimientos.filter((x) => real(x) && x.fecha >= ini && x.fecha < sumarDias(ini, 7) && x.fecha <= h), (x) => x.monto);
    const previas = [
      1,
      2,
      3,
      4
    ].map((n) => semana(sumarDias(lunes, -7 * n)));
    const limite = previas.every((x) => x > 0) ? Math.max(5e4, mediana(previas) * 2) : 0;
    const iba = semana(lunes);
    if (limite && iba < limite && iba + monto >= limite) return {
      clave: "semana",
      nivel: "amarillo",
      texto: `Ojo: esta semana ya llevas ${$(iba + monto)}, el doble de lo que sueles gastar (${$(mediana(previas))}).`
    };
  }
  return null;
}
function puedoGastar(D, { monto, categoria: cat = "otros", tarjetaId = null, cuotas = 1 }) {
  monto = Number(monto) || 0;
  const t = tarjetaId ? D.tarjetas.find((x) => x.id === tarjetaId) : null;
  const m = {
    id: "__pregunta",
    tipo: "gasto",
    monto,
    categoria: cat,
    fecha: hoy(),
    cuotas: Math.max(1, Number(cuotas) || 1),
    metodo: t ? "tarjeta" : "cuenta",
    tarjetaId: t ? t.id : null,
    ...t ? {} : {
      bolsillo: "bbva"
    }
  };
  const { H, con, antes, luego } = comparar(D, m);
  const p = pasado(con, m);
  if (p) return {
    puede: "no",
    texto: `Con ${t.nombre} no: te pasarías ${$(p.de)} del cupo.`
  };
  if (!antes) return {
    puede: null,
    texto: "Para decirte necesito saber cuánta plata tienes: dime cuánto hay en Efectivo, en Nequi y en la Cuenta BBVA."
  };
  if (antes.libre < 0) return {
    puede: "no",
    texto: `Mejor no: aun sin gastar eso, ${textoFalta(antes)}.`
  };
  if (luego.libre < 0) return {
    puede: "no",
    texto: `Mejor no: ${textoFalta(luego)}. ${antes.libre >= 1e3 ? `Puedes gastar hasta ${$(antes.libre)} ${plazo(H)}.` : `No tienes plata libre ${plazo(H)}.`}`
  };
  if (t && luego.libre === antes.libre) {
    const c = cuotasDe(t, m)[0];
    return {
      puede: "si",
      texto: `Sí cabe en ${t.nombre}, pero acuérdate de que la pagas ${el(c.pago)}: ${$(c.total)}${m.cuotas > 1 ? " la primera cuota" : ""}. Tus pagos ${plazo(H)} no cambian.`
    };
  }
  const cola = `te quedarían ${$(luego.libre)} ${plazo(H)}, sin contar lo del día a día`;
  if (esGrande(monto, antes, luego)) return {
    puede: "ojo",
    texto: `Te alcanza, pero quedas justo: de ${$(antes.libre)} libres ${cola}.`
  };
  return {
    puede: "si",
    texto: `Sí te alcanza: ya descontando tus pagos tienes ${$(antes.libre)} libres y ${cola}.`
  };
}

// js/_entrada.js
var F = { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda, puedoGastar, revisarGasto };
var U = { moverPeriodo };
export {
  F,
  U,
  categoria
};
