// GENERADO con armar-app.sh desde js/ de la app (no editar a mano).
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../../../js/finanzas.js
var finanzas_exports = {};
__export(finanzas_exports, {
  GRUPOS_USO: () => GRUPOS_USO,
  alertas: () => alertas,
  aplicarPlanUso: () => aplicarPlanUso,
  avisosProximos: () => avisosProximos,
  beneficioPct: () => beneficioPct,
  cajaHoy: () => cajaHoy,
  cargosTarjeta: () => cargosTarjeta,
  ciclo: () => ciclo,
  cicloDePeriodo: () => cicloDePeriodo,
  consejoDeseo: () => consejoDeseo,
  cuotasDe: () => cuotasDe,
  deudaPorPeriodo: () => deudaPorPeriodo,
  estadoTarjeta: () => estadoTarjeta,
  estudio: () => estudio,
  extracto: () => extracto,
  libreMes: () => libreMes,
  picapMes: () => picapMes,
  planAhorro: () => planAhorro,
  planUso: () => planUso,
  recomendar: () => recomendar,
  resumenMes: () => resumenMes,
  saldoDeuda: () => saldoDeuda,
  tarjetaPara: () => tarjetaPara,
  tasaMensual: () => tasaMensual
});

// ../../../js/util.js
var util_exports = {};
__export(util_exports, {
  aFecha: () => aFecha,
  diasEntre: () => diasEntre,
  diasMes: () => diasMes,
  esc: () => esc,
  fechaBonita: () => fechaBonita,
  fechaDia: () => fechaDia,
  fechaRelativa: () => fechaRelativa,
  hoy: () => hoy,
  iso: () => iso,
  mesCorto: () => mesCorto,
  moverPeriodo: () => moverPeriodo,
  nombreMes: () => nombreMes,
  periodo: () => periodo,
  periodoDe: () => periodoDe,
  plata: () => plata,
  plataCorta: () => plataCorta,
  sinTildes: () => sinTildes,
  sum: () => sum,
  sumarDias: () => sumarDias,
  sumarMeses: () => sumarMeses,
  uid: () => uid
});
var uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function plata(n, { signo = false } = {}) {
  const v = Math.round(Number(n) || 0);
  const s = Math.abs(v).toLocaleString("es-CO");
  const pre = v < 0 ? "\u2212" : signo && v > 0 ? "+" : "";
  return `${pre}$${s}`;
}
function plataCorta(n) {
  const v = Math.round(Number(n) || 0), a = Math.abs(v), sg = v < 0 ? "\u2212" : "";
  if (a >= 1e6) return `${sg}$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(".", ",")} M`;
  if (a >= 1e3) return `${sg}$${Math.round(a / 1e3)} mil`;
  return `${sg}$${a}`;
}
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
function sumarDias(s, n) {
  const d = aFecha(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var DIAS = ["domingo", "lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado"];
var nombreMes = (p) => {
  const [y, m] = p.split("-").map(Number);
  return `${MESES[m - 1]} ${y}`;
};
var mesCorto = (m) => MESES[m - 1].slice(0, 3);
function fechaBonita(s, { dia = false } = {}) {
  const d = typeof s === "string" ? aFecha(s) : s;
  const t = `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
  return dia ? `${DIAS[d.getDay()]} ${t}` : t;
}
function fechaRelativa(s) {
  const n = diasEntre(hoy(), s);
  if (n === 0) return "hoy";
  if (n === 1) return "ma\xF1ana";
  if (n === -1) return "ayer";
  if (n > 1 && n < 7) return `en ${n} d\xEDas`;
  if (n < -1 && n > -7) return `hace ${-n} d\xEDas`;
  return fechaBonita(s);
}
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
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
var categoria = (id) => TODAS.find((c) => c.id === id) || { id, nombre: id || "Sin categor\xEDa", color: "#c4c4c9" };
function vacio() {
  return {
    version: 1,
    ajustes: { nombre: "", alertaPct: 80 },
    tarjetas: [],
    // {id,nombre,banco,ultimos,color,cupo,diaCorte,diaPago,tasaEA,cuotaManejo,beneficios:[{categoria,pct,tipo}],alias}
    movimientos: [],
    // {id,tipo:'gasto'|'ingreso',monto,fecha,categoria,metodo:'efectivo'|'cuenta'|'tarjeta',tarjetaId,cuotas,nota,creado}
    fijos: [],
    // {id,tipo:'gasto'|'ingreso',nombre,monto,dia,categoria,metodo,tarjetaId,desde,activo}
    fijosHechos: {},
    // {'2026-12': [fijoId]}
    pagosTarjeta: [],
    // {id,tarjetaId,periodo,monto,fecha}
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
var NO_SALARIAL = /auxilio|transporte|rodamiento|kilometr|viatico|no salarial/;
var clave = (n) => sinTildes(n).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
function parecido(a, b) {
  const bi = (s) => {
    const t = clave(s).replace(/ /g, ""), o = [];
    for (let i = 0; i < t.length - 1; i++) o.push(t.slice(i, i + 2));
    return o;
  };
  const x = bi(a), y = bi(b);
  if (!x.length || !y.length) return 0;
  let n = 0;
  const r = [...y];
  for (const g of x) {
    const i = r.indexOf(g);
    if (i >= 0) {
      n++;
      r.splice(i, 1);
    }
  }
  return 2 * n / (x.length + y.length);
}
var mismo = (a, b) => a.tipo === b.tipo && (a.codigo && a.codigo === b.codigo || clave(a.nombre) === clave(b.nombre) || parecido(a.nombre, b.nombre) >= 0.78);
function sueldoMes(D, per) {
  if (!(D.desprendibles || []).length) return null;
  const e = estadisticas(D);
  const recibido = porMes(D).get(per)?.neto || 0;
  const actual = hoy().slice(0, 7);
  const esperado = per < actual ? recibido : Math.max(recibido, e.estimado || 0);
  return { recibido, esperado, estimado: e.estimado };
}
function novedades(D, d) {
  const out = [];
  const A = ajustesNomina(D);
  const antes = (D.desprendibles || []).filter((x) => x.id !== d.id && x.fechaPago < d.fechaPago).sort((a, b) => b.fechaPago.localeCompare(a.fechaPago)).slice(0, 6);
  const f = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  if (antes.length) {
    const mitad = (x) => Number(x.fechaPago.slice(8)) <= 15 ? 1 : 2;
    let base = antes;
    if (A.frecuencia === "quincenal") {
      const mismas = antes.filter((x) => mitad(x) === mitad(d));
      if (mismas.length >= 2) base = mismas;
    }
    const ord = base.map((x) => x.neto).sort((a, b) => a - b);
    const med = ord.length % 2 ? ord[(ord.length - 1) / 2] : (ord[ord.length / 2 - 1] + ord[ord.length / 2]) / 2;
    const dif = med ? (d.neto - med) / med : 0;
    if (Math.abs(dif) >= 0.15) out.push({ nivel: dif < 0 ? "amarillo" : "info", texto: `Este pago fue ${Math.round(Math.abs(dif) * 100)} % ${dif < 0 ? "m\xE1s bajo" : "m\xE1s alto"} de lo normal (${f(d.neto)}; lo usual en ${base === antes ? "tus pagos" : "esta quincena"} es ${f(med)}).` });
    const vistos = antes.flatMap((x) => x.conceptos || []);
    for (const c of d.conceptos || []) {
      if (c.tipo !== "ded") continue;
      const prev = vistos.filter((v) => mismo(v, c));
      const pm = prev.length ? sum(prev, (v) => v.valor) / prev.length : 0;
      if (!prev.length) out.push({ nivel: "amarillo", texto: `Descuento nuevo: "${c.nombre}" por ${f(c.valor)}. Si no sabes qu\xE9 es, pregunta en n\xF3mina.` });
      else if (c.valor > pm * 1.25 && c.valor - pm > 5e3 && !/salud|eps|pension|afp/.test(sinTildes(c.nombre))) out.push({ nivel: "amarillo", texto: `"${c.nombre}" subi\xF3 a ${f(c.valor)} (antes ${f(pm)} en promedio).` });
    }
    const ahora = (d.conceptos || []).filter((c) => c.tipo === "dev");
    const fijos = [];
    for (const v of vistos) if (v.tipo === "dev" && /auxilio|transporte|basico|salario|sueldo/.test(sinTildes(v.nombre)) && !fijos.some((x) => mismo(x, v))) fijos.push(v);
    for (const v of fijos) if (antes.filter((x) => (x.conceptos || []).some((c) => mismo(c, v))).length >= Math.min(3, antes.length) && !ahora.some((c) => mismo(c, v))) out.push({ nivel: "amarillo", texto: `Esta vez no aparece "${v.nombre}", que antes siempre ven\xEDa.` });
  }
  const per = periodoDe(d.fechaPago);
  const delMes = (D.desprendibles || []).filter((x) => periodoDe(x.fechaPago) === per && (x.conceptos || []).length);
  const ultimoDelMes = delMes.every((x) => x.fechaPago <= d.fechaPago);
  if (delMes.length >= (ESPERADOS[A.frecuencia] || 1) && ultimoDelMes) {
    const cs = delMes.flatMap((x) => x.conceptos || []);
    const baseSal = sum(cs.filter((c) => c.tipo === "dev" && !NO_SALARIAL.test(sinTildes(c.nombre))), (c) => c.valor) - sum(cs.filter((c) => c.tipo === "ded" && /incapac/.test(sinTildes(c.nombre))), (c) => c.valor);
    if (baseSal > 0) for (const [re, nom] of [[/salud|\beps\b/, "Salud"], [/pension|\bafp\b/, "Pensi\xF3n"]]) {
      const cobrado = sum(cs.filter((x) => x.tipo === "ded" && re.test(sinTildes(x.nombre))), (x) => x.valor);
      if (!cobrado) continue;
      const esperado = baseSal * 0.04;
      if (Math.abs(cobrado - esperado) > Math.max(3e3, esperado * 0.06)) out.push({ nivel: "info", texto: `${nom} del mes: te descontaron ${f(cobrado)}; el 4 % de lo salarial (sin auxilio de transporte ni rodamiento) dar\xEDa \u2248 ${f(esperado)}. Puede haber una raz\xF3n, pero vale la pena preguntar.` });
    }
  }
  return out;
}
function pagosPendientes(D) {
  const A = ajustesNomina(D);
  if (!A.activo && !(D.desprendibles || []).length) return [];
  const h = hoy(), out = [];
  for (const k of [-1, 0]) {
    const [y, m] = moverPeriodo(h.slice(0, 7), k).split("-").map(Number);
    for (const dia of A.dias || []) {
      const f = iso(fechaDia(y, m, dia));
      const atras = diasEntre(f, h);
      if (atras < 0 || atras > 20) continue;
      const tiene = (D.desprendibles || []).some((d) => Math.abs(diasEntre(d.fechaPago, f)) <= 7);
      if (!tiene) out.push({ fecha: f, dias: atras });
    }
  }
  return out;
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
  const consumo = sum(gastos, (m) => m.monto);
  const directo = sum(gastos.filter((m) => m.metodo !== "tarjeta"), (m) => m.monto);
  const conTarjeta = consumo - directo;
  const fijosDirectos = sum(fijosGas.filter((f) => f.metodo !== "tarjeta"), (f) => f.monto);
  const porCategoria = {};
  for (const m of gastos) porCategoria[m.categoria] = (porCategoria[m.categoria] || 0) + m.monto;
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
    ritmoDiario = directo / dia;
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
    presupuesto
  };
}
function alertas(D) {
  const h = hoy(), per = h.slice(0, 7);
  const R = resumenMes(D, per);
  const pct = (D.ajustes.alertaPct || 80) / 100;
  const out = [];
  const tieneDatos = R.ingresos > 0 || D.fijos.length;
  for (const p of pagosPendientes(D)) {
    out.push({ nivel: p.dias >= 3 ? "amarillo" : "info", ir: "#nomina", texto: p.dias === 0 ? "Hoy es d\xEDa de pago: cuando te llegue el desprendible, s\xFAbelo en N\xF3mina." : `Falta subir el desprendible del pago del ${Number(p.fecha.slice(8))}/${Number(p.fecha.slice(5, 7))} (hace ${p.dias} ${p.dias === 1 ? "d\xEDa" : "d\xEDas"}).` });
  }
  const ultimo = [...D.desprendibles || []].sort((a, b) => b.fechaPago.localeCompare(a.fechaPago))[0];
  if (ultimo && diasEntre(ultimo.fechaPago, h) <= 20 && !ultimo.revisado) {
    for (const n of novedades(D, ultimo).filter((n2) => n2.nivel === "amarillo")) out.push({ ...n, ir: "#nomina" });
  }
  if (tieneDatos && R.queda < 0) out.push({ nivel: "rojo", texto: `Este mes no alcanza: faltan $${Math.round(-R.queda).toLocaleString("es-CO")} con lo que ya est\xE1 comprometido.` });
  else if (tieneDatos && R.proyeccion !== null && R.proyeccion < 0) out.push({ nivel: "amarillo", texto: `A este ritmo (${"$" + Math.round(R.ritmoDiario).toLocaleString("es-CO")}/d\xEDa en efectivo y cuenta) terminas el mes en rojo.` });
  for (const p of R.presupuesto) {
    const n = categoria(p.cat).nombre;
    if (p.pct > 1) out.push({ nivel: "rojo", texto: `Te pasaste en ${n}: llevas ${Math.round(p.pct * 100)} % del presupuesto.`, ir: "#plan" });
    else if (p.pct >= pct) out.push({ nivel: "amarillo", texto: `${n} va en ${Math.round(p.pct * 100)} % del presupuesto y faltan ${diasMes(...per.split("-").map(Number)) - Number(h.slice(8))} d\xEDas.`, ir: "#plan" });
  }
  for (const t of D.tarjetas) {
    const s = estadoTarjeta(D, t);
    if (s.vencido > 0) out.push({ nivel: "rojo", texto: `${t.nombre}: hay ${"$" + Math.round(s.vencido).toLocaleString("es-CO")} de extractos pasados sin marcar como pagados.`, ir: `#tarjeta/${t.id}` });
    const e = s.proximo, dias = diasEntre(h, e.pago);
    if (e.pendiente > 0 && dias <= 5) out.push({ nivel: dias <= 2 ? "rojo" : "amarillo", texto: `Pagar ${t.nombre}: ${"$" + Math.round(e.pendiente).toLocaleString("es-CO")} ${dias === 0 ? "hoy" : dias === 1 ? "ma\xF1ana" : `en ${dias} d\xEDas`}.`, ir: `#tarjeta/${t.id}` });
    if (s.cupo && s.pctUsado >= 0.7) out.push({ nivel: s.pctUsado >= 0.9 ? "rojo" : "amarillo", texto: `${t.nombre} tiene ocupado el ${Math.round(s.pctUsado * 100)} % del cupo.`, ir: `#tarjeta/${t.id}` });
  }
  const dia = Number(h.slice(8));
  for (const f of R.fijosGas) {
    if (R.hechos.has(f.id) || f.metodo === "tarjeta") continue;
    const falta = f.dia - dia;
    if (falta < 0) out.push({ nivel: "rojo", texto: `${f.nombre} (${"$" + Math.round(f.monto).toLocaleString("es-CO")}) era para el ${f.dia} y no est\xE1 marcado como pagado.`, ir: "#plan" });
    else if (falta <= 3) out.push({ nivel: "amarillo", texto: `${f.nombre}: pagar ${falta === 0 ? "hoy" : `en ${falta} d\xEDas`} (${"$" + Math.round(f.monto).toLocaleString("es-CO")}).`, ir: "#plan" });
  }
  for (const d of D.deudas) {
    const saldo = saldoDeuda(d);
    if (d.tipo !== "meDeben" || saldo <= 0) continue;
    const ultima = [d.fecha, ...d.abonos.map((a) => a.fecha)].sort().pop();
    const dias = diasEntre(ultima, h);
    if (dias >= 30) out.push({ nivel: "info", texto: `${d.persona} te debe ${"$" + Math.round(saldo).toLocaleString("es-CO")} y lleva ${dias} d\xEDas sin abonar.`, ir: `#deuda/${d.id}` });
  }
  const orden = { rojo: 0, amarillo: 1, info: 2 };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}
var saldoDeuda = (d) => Math.max(0, (Number(d.monto) || 0) - sum(d.abonos || [], (a) => a.monto));
function beneficioPct(t, cat) {
  const bs = t.beneficios || [];
  const exacto = bs.filter((b) => b.categoria === cat).map((b) => Number(b.pct) || 0);
  const general = bs.filter((b) => !b.categoria || b.categoria === "todas").map((b) => Number(b.pct) || 0);
  return Math.max(0, ...exacto, ...general);
}
function recomendar(D, { monto, categoria: cat, cuotas = 1, fecha = hoy(), sinInteres = false }) {
  const n = Math.max(1, parseInt(cuotas, 10) || 1);
  const res = D.tarjetas.map((t) => {
    const s = estadoTarjeta(D, t);
    const cs = cuotasDe(t, { monto, fecha, cuotas: n, sinInteres });
    const interes = sum(cs, (c) => c.interes);
    const dias = diasEntre(fecha, cs[0].pago);
    const pct = beneficioPct(t, cat);
    const beneficio = monto * pct / 100;
    const sinCupo = s.cupo > 0 && s.disponible < monto;
    const flotante = monto * 0.01 * (dias / 30);
    let puntaje = sinCupo ? -Infinity : beneficio + flotante - interes;
    const razones = [];
    if (sinCupo) razones.push(`sin cupo (te quedan $${Math.max(0, Math.round(s.disponible)).toLocaleString("es-CO")})`);
    razones.push(`pagas el ${cs[0].pago.slice(8)}/${cs[0].pago.slice(5, 7)}: ${dias} d\xEDas`);
    if (pct) razones.push(`${pct} % de beneficio \u2248 $${Math.round(beneficio).toLocaleString("es-CO")}`);
    if (n > 1) razones.push(`intereses \u2248 $${Math.round(interes).toLocaleString("es-CO")}`);
    const asignada = (t.usos || []).includes(cat);
    if (asignada) razones.unshift("asignada para esto");
    if (asignada && !sinCupo) puntaje += monto * 5e-3;
    return { t, s, cs, interes, dias, pct, beneficio, sinCupo, puntaje, razones, primeraCuota: cs[0].total };
  });
  return res.sort((a, b) => b.puntaje - a.puntaje);
}
function estudio(D) {
  const h = hoy();
  const filas = D.tarjetas.map((t) => {
    const s = estadoTarjeta(D, t);
    const cs = cuotasDe(t, { monto: 1e6, fecha: h, cuotas: 12 });
    return {
      t,
      s,
      tasaMV: tasaMensual(t.tasaEA) * 100,
      costo12: sum(cs, (c) => c.interes),
      manejoAnual: (Number(t.cuotaManejo) || 0) * 12,
      dias: diasEntre(h, ciclo(t, h).pago)
    };
  });
  const completas = filas.filter((f) => !f.t.incompleta);
  const mejor = (f, cmp) => f.length ? [...f].sort(cmp)[0] : null;
  const ganadores = completas.length ? {
    diferir: mejor(completas, (a, b) => (a.t.tasaEA || 99) - (b.t.tasaEA || 99)),
    hoy: mejor(completas, (a, b) => b.dias - a.dias),
    barata: mejor(completas, (a, b) => a.manejoAnual - b.manejoAnual)
  } : null;
  const cats = new Set(D.tarjetas.flatMap((t) => (t.beneficios || []).map((b) => b.categoria || "todas")));
  const porCategoria = [...cats].map((c) => {
    const top = [...D.tarjetas].sort((a, b) => beneficioPct(b, c) - beneficioPct(a, c))[0];
    return { cat: c, t: top, pct: beneficioPct(top, c) };
  }).filter((x) => x.pct > 0);
  return { filas, ganadores, porCategoria };
}
function cajaHoy(D, per = hoy().slice(0, 7)) {
  const h = hoy();
  const enMes = (f) => f && periodoDe(f) === per && f <= h;
  const movs = D.movimientos.filter((m) => !m.previa && enMes(m.fecha));
  if (!D.movimientos.some((m) => m.categoria === "saldo_anterior" && periodoDe(m.fecha) === per)) return null;
  const desp = (D.desprendibles || []).filter((d) => enMes(d.fechaPago));
  const hayDesp = desp.length > 0;
  let caja = sum(desp, (d) => d.neto || 0);
  caja += sum(movs.filter((m) => m.tipo === "ingreso" && !(hayDesp && m.categoria === "sueldo")), (m) => m.monto);
  caja -= sum(movs.filter((m) => m.tipo === "gasto" && m.metodo !== "tarjeta"), (m) => m.monto);
  const hechos = new Set(D.fijosHechos[per] || []);
  for (const f of D.fijos) {
    if (!hechos.has(f.id) || f.metodo === "tarjeta") continue;
    if (f.tipo === "gasto") caja -= f.monto;
    else if (!(f.categoria === "sueldo" && (D.desprendibles || []).length)) caja += f.monto;
  }
  caja -= sum(D.pagosTarjeta.filter((p) => enMes(p.fecha) && !p.ajuste), (p) => p.monto);
  for (const d of D.deudas) {
    const signo = d.tipo === "meDeben" ? 1 : -1;
    if (d.afectaCaja && enMes(d.fecha)) caja -= signo * (Number(d.monto) || 0);
    for (const a of d.abonos || []) if (enMes(a.fecha)) caja += signo * (Number(a.monto) || 0);
  }
  return caja;
}
function libreMes(D, per) {
  const sueldo = sueldoMes(D, per);
  const fijos = D.fijos.filter((f) => f.activo && f.desde <= per);
  const ingreso = sum(fijos.filter((f) => f.tipo === "ingreso" && !(sueldo && f.categoria === "sueldo")), (f) => f.monto) + (sueldo ? sueldo.esperado : 0);
  const gastoFijo = sum(fijos.filter((f) => f.tipo === "gasto"), (f) => f.monto);
  let tarjetas = 0;
  for (const t of D.tarjetas) {
    const items = cargosTarjeta(D, t).filter((c) => c.periodo === per && !c.fijo);
    const conFijo = fijos.some((f) => f.tipo === "gasto" && f.metodo === "tarjeta" && f.tarjetaId === t.id);
    tarjetas += sum(items, (c) => c.capital + c.interes) + (items.length || conFijo ? Number(t.cuotaManejo) || 0 : 0);
  }
  return { ingreso, gastoFijo, tarjetas, libre: ingreso - gastoFijo - tarjetas };
}
function planAhorro(D, meta) {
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
  for (const m of meses) m.guardar = total > 0 ? (alcanza ? Math.ceil(faltaInicio * m.puede / total / 1e3) : Math.floor(m.puede / 1e3)) * 1e3 : 0;
  const faltante = alcanza ? 0 : faltaInicio - total;
  const esteMes = meses[0];
  return {
    ahorrado,
    falta: Math.max(0, meta.objetivo - ahorrado),
    pct: meta.objetivo ? ahorrado / meta.objetivo : 0,
    meses,
    alcanza,
    faltante,
    extraMes: meses.length ? faltante / meses.length : 0,
    vida,
    esteMes: { meta: esteMes?.guardar || 0, llevas: esteMesLlevas, falta: Math.max(0, (esteMes?.guardar || 0) - esteMesLlevas) },
    // lo máximo que puedes gastar en lo demás cada mes y aun así llegar
    vidaMax: meses.length ? Math.max(0, (sum(meses, (m) => m.libre) - faltaInicio) / meses.length) : 0
  };
}
function consejoDeseo(D, d) {
  const precio = Number(d.precio) || 0;
  if (!precio) return { texto: "Ponle precio y te digo si te alcanza.", nivel: "muted" };
  const per = hoy().slice(0, 7);
  const caja = cajaHoy(D, per);
  const R = resumenMes(D, per);
  const cierre = R.proyeccion;
  const partes = [];
  let nivel = "muted";
  if (caja !== null && caja >= precio) {
    if (cierre !== null && cierre - precio < 0) {
      partes.push(`Tienes la plata hoy, pero cerrar\xEDas el mes en ${pesos(cierre - precio)}`);
      nivel = "rojo";
    } else {
      partes.push(`Te alcanza de contado${cierre !== null ? ` y cierras el mes con \u2248 ${pesos(cierre - precio)}` : ""}`);
      nivel = "verde";
    }
  } else if (cierre !== null && cierre >= precio) {
    partes.push(`Hoy no lo tienes, pero a fin de mes s\xED (cerrar\xEDas con \u2248 ${pesos(cierre - precio)})`);
  } else partes.push("Este mes no alcanza de contado");
  const n = Math.max(1, parseInt(d.cuotas, 10) || 1);
  if (D.tarjetas.length) {
    const r = recomendar(D, { monto: precio, categoria: d.categoria || "otros", cuotas: n, sinInteres: !!d.sinInteres })[0];
    if (!r || r.sinCupo) partes.push("ninguna tarjeta tiene cupo para esto");
    else partes.push(`con tarjeta, mejor ${r.t.nombre}${n > 1 ? ` a ${n} cuotas${d.sinInteres ? " sin inter\xE9s" : ""} (\u2248 ${pesos(r.primeraCuota)} la primera${r.interes > 0 ? `, ${pesos(r.interes)} de intereses` : ""})` : ` (la pagas el ${diaMes(r.cs[0].pago)})`}`);
  }
  return { texto: partes.join("; ") + ".", nivel };
}
var MES_AV = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
var diaMes = (f) => `${Number(f.slice(8))} de ${MES_AV[Number(f.slice(5, 7)) - 1]}`;
var pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO");
function avisosProximos(D, dias = 40) {
  const h = hoy();
  const fin = iso(new Date(aFecha(h).getTime() + dias * 864e5));
  const antes = (f, n) => {
    const d = aFecha(f);
    d.setDate(d.getDate() - n);
    return iso(d);
  };
  const out = [];
  const add = (fecha, turno, id, titulo, texto, url = "") => {
    if (fecha >= h && fecha <= fin) out.push({ id, fecha, turno, titulo, texto, url });
  };
  const actual = h.slice(0, 7);
  for (const t of D.tarjetas) {
    const cargos = cargosTarjeta(D, t);
    for (let i = 0; i < 3; i++) {
      const per = moverPeriodo(actual, i);
      const e = extracto(D, t, per, cargos);
      if (!(e.pendiente > 0) || !e.pago) continue;
      add(antes(e.pago, 3), "manana", `tc-${t.id}-${per}-3`, `Pago de ${t.nombre} en 3 d\xEDas`, `${pesos(e.pendiente)} el ${diaMes(e.pago)}.`, `#tarjeta/${t.id}`);
      add(e.pago, "manana", `tc-${t.id}-${per}-0`, `Hoy pagas ${t.nombre}`, `${pesos(e.pendiente)}. Cuando pagues, an\xF3talo en Aria.`, `#tarjeta/${t.id}`);
    }
  }
  for (let i = 0; i < 2; i++) {
    const per = moverPeriodo(actual, i);
    const [y, m] = per.split("-").map(Number);
    const hechos = new Set(D.fijosHechos[per] || []);
    for (const f of D.fijos) {
      if (!f.activo || f.tipo !== "gasto" || f.metodo === "tarjeta" || f.desde > per || hechos.has(f.id)) continue;
      const fecha = iso(fechaDia(y, m, f.dia));
      add(antes(fecha, 1), "noche", `fijo-${f.id}-${per}-1`, `Ma\xF1ana: ${f.nombre}`, `${pesos(f.monto)}.`, "#plan");
      add(fecha, "manana", `fijo-${f.id}-${per}-0`, `Hoy: ${f.nombre}`, `${pesos(f.monto)}. M\xE1rcalo en Plan cuando lo pagues.`, "#plan");
    }
  }
  const diasPago = (D.ajustes?.nomina?.dias || []).map(Number).filter(Boolean);
  const cobros = (D.deudas || []).filter((d) => d.tipo === "meDeben").map((d) => [d.persona, saldoDeuda(d)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const planes = (D.metas || []).map((mt) => [mt, planAhorro(D, mt)]);
  for (let i = 0; i < 2; i++) {
    const per = moverPeriodo(actual, i);
    const [y, m] = per.split("-").map(Number);
    for (const dp of diasPago) {
      const fecha = iso(fechaDia(y, m, dp));
      const partes = [];
      for (const [mt, P] of planes) {
        const g = P.meses.find((x) => x.per === per)?.guardar || 0;
        if (g > 0) partes.push(`guarda ${pesos(Math.ceil(g / diasPago.length / 1e3) * 1e3)} para ${mt.nombre}`);
      }
      if (cobros.length) partes.push(`c\xF3brale a ${cobros.slice(0, 3).map(([p, v]) => `${p} ${pesos(v)}`).join(", ")}`);
      if (partes.length) add(fecha, "manana", `quincena-${fecha}`, "Hoy es quincena", partes.join("; ").replace(/^./, (c) => c.toUpperCase()) + ".", "#plan");
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.turno === "manana" ? -1 : 1));
}
function picapMes(D, per) {
  const movs = D.movimientos.filter((m) => periodoDe(m.fecha) === per && !m.previa);
  const ganado = sum(movs.filter((m) => m.tipo === "ingreso" && m.categoria === "picap"), (m) => m.monto);
  const gasolina = sum(movs.filter((m) => m.tipo === "gasto" && m.categoria === "gasolina"), (m) => m.monto);
  const moto = sum(movs.filter((m) => m.tipo === "gasto" && m.categoria === "moto"), (m) => m.monto);
  const dias = new Set(movs.filter((m) => m.categoria === "picap").map((m) => m.fecha)).size;
  return { ganado, gasolina, moto, neto: ganado - gasolina - moto, dias };
}
var GRUPOS_USO = [
  { id: "diario", nombre: "Compras del d\xEDa a d\xEDa", cats: ["comida", "mercado", "transporte", "salidas"] },
  { id: "moto", nombre: "Moto y gasolina", cats: ["gasolina", "moto"] },
  { id: "linea", nombre: "Suscripciones, juegos y celular", cats: ["suscripciones", "juegos", "celular"] },
  { id: "grandes", nombre: "Compras grandes a cuotas", cats: ["tecnologia", "ropa", "universidad", "salud", "hogar", "regalos", "otros"] }
];
var tarjetaPara = (D, cat) => D.tarjetas.find((t) => (t.usos || []).includes(cat)) || null;
function planUso(D) {
  const ts = D.tarjetas.filter((t) => !t.incompleta);
  if (!ts.length) return null;
  const est = new Map(ts.map((t) => [t.id, estadoTarjeta(D, t)]));
  const usadas = /* @__PURE__ */ new Map();
  const grupos = GRUPOS_USO.map((g) => {
    let mejor = null;
    for (const t of ts) {
      const s = est.get(t.id);
      let p, motivo;
      if (g.id === "grandes") {
        p = -(Number(t.tasaEA) || 60) * 10;
        motivo = t.tasaEA ? `la tasa m\xE1s baja (${String(t.tasaEA).replace(".", ",")} % EA)` : "falta la tasa para comparar";
      } else {
        const b = sum(g.cats, (c) => beneficioPct(t, c)) / g.cats.length;
        p = b * 100 - (Number(t.cuotaManejo) || 0) / 1e3 + (s.cupo ? (1 - s.pctUsado) * 5 : 0);
        motivo = b ? `${String(+b.toFixed(1)).replace(".", ",")} % de beneficio en promedio` : (Number(t.cuotaManejo) || 0) === 0 ? "no cobra cuota de manejo" : "la que mejor queda con los datos que hay";
      }
      if (g.id !== "grandes") p -= (usadas.get(t.id) || 0) * 150;
      if (!mejor || p > mejor.p) mejor = { t, p, motivo };
    }
    usadas.set(mejor.t.id, (usadas.get(mejor.t.id) || 0) + 1);
    return { ...g, t: mejor.t, motivo: mejor.motivo };
  });
  const asignadas = new Set(grupos.map((g) => g.t.id));
  const menos = D.tarjetas.filter((t) => !asignadas.has(t.id)).map((t) => {
    if (t.incompleta) return { t, motivo: "faltan sus datos para poder compararla" };
    const m = [];
    if ((Number(t.cuotaManejo) || 0) > 0) m.push(`cobra $${Math.round(t.cuotaManejo).toLocaleString("es-CO")} al mes entre manejo y seguros${t.cuotaManejo >= 1e4 ? " (pide que te exoneren la cuota de manejo)" : ""}`);
    if (!(t.beneficios || []).length) m.push("no tiene beneficios anotados");
    if (t.tasaEA && ts.some((x) => x.tasaEA && x.tasaEA < t.tasaEA)) m.push("tiene una tasa m\xE1s alta que otras");
    return { t, motivo: m.join(", ") || "otra tarjeta hace mejor ese trabajo" };
  });
  for (const t of D.tarjetas) if (!est.has(t.id)) est.set(t.id, estadoTarjeta(D, t));
  const cupo = sum(D.tarjetas, (t) => est.get(t.id).cupo), usado = sum(D.tarjetas, (t) => est.get(t.id).usado);
  const consejos = [];
  if (cupo) consejos.push(`Usas el <b>${Math.round(usado / cupo * 100)} %</b> de tu cupo total. Para un buen puntaje en las centrales de riesgo, lo ideal es quedarse <b>por debajo del 30 %</b> en cada tarjeta.`);
  const altas = D.tarjetas.filter((t) => est.get(t.id).cupo && est.get(t.id).pctUsado > 0.3);
  if (altas.length) consejos.push(`Pasan del 30 %: <b>${altas.map((t) => t.nombre).join(", ")}</b>. Ab\xF3nales antes del <b>d\xEDa de corte</b>: el banco reporta el saldo que hay ese d\xEDa.`);
  consejos.push("Como pasas el sueldo a las tarjetas, paga <b>el total</b> antes de la fecha l\xEDmite: as\xED las compras a 1 cuota <b>nunca te cobran intereses</b>.");
  consejos.push("No canceles las tarjetas que uses poco: la antig\xFCedad suma en el historial. Hazles una compra peque\xF1a cada 2 o 3 meses y p\xE1gala completa.");
  consejos.push("Difiere a varias cuotas solo lo grande y en la tarjeta de menor tasa. Lo del d\xEDa a d\xEDa, siempre a 1 cuota.");
  return { grupos, menos, consejos };
}
function aplicarPlanUso(D, plan) {
  for (const t of D.tarjetas) t.usos = [];
  for (const g of plan.grupos) g.t.usos = [.../* @__PURE__ */ new Set([...g.t.usos || [], ...g.cats])];
}
export {
  finanzas_exports as F,
  util_exports as U,
  categoria
};
