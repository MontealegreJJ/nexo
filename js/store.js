// Datos de la app: se guardan en este dispositivo (localStorage).
// Fase 3: sincronizar con Supabase sin cambiar la forma de los datos.
import { actual as pasoActual } from './pasos.js';
import { uid, hoy } from './util.js';

const KEY = 'nexo.datos.v1';

export const CATEGORIAS_GASTO = [
  { id: 'comida', nombre: 'Comida', color: '#fb923c' },
  { id: 'mercado', nombre: 'Mercado', color: '#4ade80' },
  { id: 'transporte', nombre: 'Transporte', color: '#38bdf8' },
  { id: 'gasolina', nombre: 'Gasolina', color: '#facc15' },
  { id: 'moto', nombre: 'Moto', color: '#f97316' },
  { id: 'universidad', nombre: 'Universidad', color: '#818cf8' },
  { id: 'salidas', nombre: 'Salidas', color: '#f472b6' },
  { id: 'juegos', nombre: 'Juegos', color: '#a78bfa' },
  { id: 'suscripciones', nombre: 'Suscripciones', color: '#e879f9' },
  { id: 'hogar', nombre: 'Hogar y servicios', color: '#2dd4bf' },
  { id: 'celular', nombre: 'Celular e internet', color: '#22d3ee' },
  { id: 'salud', nombre: 'Salud', color: '#f87171' },
  { id: 'ropa', nombre: 'Ropa', color: '#fda4af' },
  { id: 'tecnologia', nombre: 'Tecnología', color: '#60a5fa' },
  { id: 'regalos', nombre: 'Regalos', color: '#fb7185' },
  { id: 'otros', nombre: 'Otros', color: '#94a3b8' },
];
export const CATEGORIAS_INGRESO = [
  { id: 'sueldo', nombre: 'Sueldo', color: '#4ade80' },
  { id: 'picap', nombre: 'Picap', color: '#a3e635' },
  { id: 'otros_ingresos', nombre: 'Otros ingresos', color: '#34d399' },
  { id: 'saldo_anterior', nombre: 'Plata de antes', color: '#5eead4' },
];
const TODAS = [...CATEGORIAS_GASTO, ...CATEGORIAS_INGRESO];

// Dónde está la plata disponible (sin tarjetas de crédito). Los movimientos que no dicen bolsillo:
// efectivo → Efectivo; "cuenta" → Cuenta BBVA (allá llega la nómina).
export const BOLSILLOS = [
  { id: 'efectivo', nombre: 'Efectivo', corto: 'Efectivo' },
  { id: 'nequi', nombre: 'Nequi', corto: 'Nequi' },
  { id: 'bbva', nombre: 'Cuenta BBVA', corto: 'Cta. BBVA' },
];
export const bolsillo = (id) => BOLSILLOS.find((b) => b.id === id) || null;
export const categoria = (id) => TODAS.find((c) => c.id === id) || { id, nombre: id || 'Sin categoría', color: '#c4c4c9' };

export const COLORES_TARJETA = ['#f4f4f5', '#a1a1aa', '#3f3f46', '#18181b', '#7c3aed', '#2563eb', '#0891b2', '#059669', '#d97706', '#db2777', '#be123c', '#4f46e5'];

function vacio() {
  return {
    version: 1,
    ajustes: { nombre: '', alertaPct: 80 },
    tarjetas: [],      // {id,nombre,banco,ultimos,color,cupo,diaCorte,diaPago,tasaEA,cuotaManejo,beneficios:[{categoria,pct,tipo}],alias}
    movimientos: [],   // {id,tipo:'gasto'|'ingreso',monto,fecha,categoria,metodo:'efectivo'|'cuenta'|'tarjeta',bolsillo:'efectivo'|'nequi'|'bbva',tarjetaId,cuotas,nota,creado}
    traslados: [],     // {id,fecha,desde,hacia,monto,nota} plata que pasa de un bolsillo a otro (sacar del cajero, pasar a Nequi)
    fijos: [],         // {id,tipo:'gasto'|'ingreso',nombre,monto,dia,categoria,metodo,tarjetaId,desde,activo}
    fijosHechos: {},   // {'2026-12': [fijoId]}
    pagosTarjeta: [],  // {id,tarjetaId,periodo,monto,fecha,bolsillo}
    presupuestos: {},  // {categoriaId: monto mensual}
    deudas: [],        // {id,tipo:'meDeben'|'yoDebo',persona,concepto,monto,fecha,abonos:[{id,monto,fecha,nota}]}
    desprendibles: [], // {id,fechaPago,desde,neto,devengado,deducciones,conceptos:[{nombre,valor,tipo}],archivoId,archivoNombre,archivoTipo,manual}
    metas: [],         // {id,nombre,objetivo,fecha:'2027-12',vida,aportes:[{id,monto,fecha,nota}]} (monto < 0 = sacó)
    turnos: [],        // {id,fecha,ini:'19:00',fin:'22:30',finReal,tipo:'dominos'} (fin < ini = pasa de medianoche)
    tareas: [],        // {id,titulo,entrega,dificultad:1|2|3,horas,hecha,nota}
    eventos: [],       // {id,titulo,fecha,ini,fin,semanal} citas y clases
    hechos: [],        // {id,fecha,a,b,tipo,tareaId,titulo,salto} lo que hiciste (o te saltaste) del plan; a y b en minutos del día
    recordatorios: [], // {id,texto,fecha,hora,hecho} avisos a una hora exacta (los crea Aria o tú)
    memoria: [],       // {id,texto,creado} lo que Aria sabe de ti
    deseos: [],        // {id,nombre,precio,prioridad:1|2|3,link,nota,cuotas,creado,comprado:'AAAA-MM-DD'|null} cosas que quieres comprarte
    moto: [],          // {id,que,fecha,km,vence,monto,nota} lo que se le hace a la moto, el kilometraje y los papeles (moto.js)
    noches: [],        // {id:'noche-AAAA-MM-DD',fecha (día en que te despiertas),ini,fin,min,siestaMin,score,efic,profundo,rem,ligero,despierto} del reloj
    vitales: [],       // {id:'vital-AAAA-MM-DD',fecha,fc,fcMin,fcMax,estres,spo2,spo2Min,pasos} del reloj
    borrados: {},      // {id: cuándo se borró} para que el borrado llegue a los otros dispositivos
    _mk: {},           // {ajustes: cuándo cambió, ...} para lo que no es lista
  };
}

let datos = cargar();
const oyentes = new Set();

function cargar() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return vacio();
    return { ...vacio(), ...JSON.parse(raw) };
  } catch { return vacio(); }
}

export const get = () => datos;
export function guardar() {
  sellar();
  localStorage.setItem(KEY, JSON.stringify(datos));
  oyentes.forEach((f) => f(datos));
  alGuardar.forEach((f) => f(datos));
}
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
// Solo cambios hechos en este dispositivo (para subirlos a la nube)
const alGuardar = new Set();
export const alGuardarLocal = (f) => { alGuardar.add(f); return () => alGuardar.delete(f); };

// Otra pestaña cambió los datos
window.addEventListener('storage', (e) => { if (e.key === KEY) { datos = cargar(); foto = huella(datos); oyentes.forEach((f) => f(datos)); } });

// ---- sincronización: cada cosa lleva la hora de su último cambio (_m) ----
const META = new Set(['version', 'borrados', '_mk']);
const esLista = (v) => Array.isArray(v);
// JSON con las llaves ordenadas, para comparar sin que importe el orden
export function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
const sinMarca = ({ _m, ...r }) => r;
function huella(d) {
  const h = {};
  for (const k of Object.keys(d)) {
    if (META.has(k)) continue;
    if (esLista(d[k])) { const m = new Map(); for (const x of d[k]) if (x?.id) m.set(x.id, canon(sinMarca(x))); h[k] = m; }
    else h[k] = canon(d[k]);
  }
  return h;
}
let foto = huella(datos);
// Marca con la hora lo que cambió desde la última vez y anota lo borrado
function sellar() {
  const ahora = Date.now();
  datos.borrados ||= {};
  datos._mk ||= {};
  const nueva = huella(datos);
  for (const k of new Set([...Object.keys(foto), ...Object.keys(nueva)])) {
    const antes = foto[k], hoyH = nueva[k];
    if (antes instanceof Map || hoyH instanceof Map) {
      const a = antes instanceof Map ? antes : new Map(), b = hoyH instanceof Map ? hoyH : new Map();
      for (const x of datos[k] || []) {
        if (!x.id) x.id = uid();
        if (a.get(x.id) !== b.get(x.id)) x._m = ahora;
      }
      for (const id of a.keys()) if (!b.has(id)) datos.borrados[id] = ahora;
    } else if (antes !== hoyH) datos._mk[k] = ahora;
  }
  foto = huella(datos);
}
// Junta dos versiones de los datos: en cada cosa gana el cambio más reciente
export function juntar(a, b) {
  const r = { ...vacio(), version: Math.max(a.version || 1, b.version || 1), borrados: { ...(a.borrados || {}) }, _mk: {} };
  for (const [id, t] of Object.entries(b.borrados || {})) r.borrados[id] = Math.max(r.borrados[id] || 0, t);
  const llaves = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => !META.has(k)));
  for (const k of llaves) {
    if (esLista(a[k]) || esLista(b[k])) {
      const mapa = new Map();
      for (const x of b[k] || []) if (x?.id) mapa.set(x.id, x);
      for (const x of a[k] || []) { if (!x?.id) continue; const y = mapa.get(x.id); if (!y || (x._m || 0) >= (y._m || 0)) mapa.set(x.id, x); }
      r[k] = [...mapa.values()].filter((x) => !(r.borrados[x.id] > (x._m || 0)));
    } else {
      const ta = a._mk?.[k] || 0, tb = b._mk?.[k] || 0;
      const gana = k in a && (ta >= tb || !(k in b)) ? 'a' : 'b';
      r[k] = gana === 'a' ? a[k] : b[k];
      const t = gana === 'a' ? ta : tb;
      if (t) r._mk[k] = t;
    }
  }
  return r;
}
// ¿Dicen lo mismo? (sin importar el orden de las listas)
export function iguales(a, b) {
  const ha = huella(a), hb = huella(b);
  const ks = new Set([...Object.keys(ha), ...Object.keys(hb)]);
  for (const k of ks) {
    const x = ha[k], y = hb[k];
    if (x instanceof Map && y instanceof Map) { if (x.size !== y.size) return false; for (const [id, v] of x) if (y.get(id) !== v) return false; }
    else if (x !== y && !(x instanceof Map && !x.size && y === undefined) && !(y instanceof Map && !y.size && x === undefined)) return false;
  }
  return canon(a.borrados || {}) === canon(b.borrados || {});
}
// Pone los datos que llegaron de la nube (ya juntados) sin marcarlos como cambio local
export function ponerDeNube(d) {
  datos = { ...vacio(), ...d };
  foto = huella(datos);
  localStorage.setItem(KEY, JSON.stringify(datos));
  oyentes.forEach((f) => f(datos));
}
export const tieneDatos = (d = datos) => ['tarjetas', 'movimientos', 'fijos', 'deudas', 'desprendibles', 'pagosTarjeta', 'turnos', 'tareas'].some((k) => (d[k] || []).some((x) => !x.incompleta || k !== 'tarjetas'));

// ---- operaciones ----
function upsert(lista, obj) {
  const arr = datos[lista];
  if (!obj.id) { obj.id = uid(); arr.push(obj); }
  else { const i = arr.findIndex((x) => x.id === obj.id); if (i >= 0) arr[i] = { ...arr[i], ...obj }; else arr.push(obj); }
  guardar();
  return obj;
}
function quitar(lista, id) { datos[lista] = datos[lista].filter((x) => x.id !== id); guardar(); }

export const guardarTarjeta = (t) => upsert('tarjetas', t);

// Las 6 tarjetas de Juan: nombre, alias y color. Corte, pago, cupo y tasa los completa él.
export const MIS_TARJETAS = [
  { nombre: 'Banco de Bogotá', banco: 'Banco de Bogotá', alias: 'bogota, banco de bogota', color: '#f4f4f5' },
  { nombre: 'BBVA', banco: 'BBVA', alias: 'bbva', color: '#a1a1aa' },
  { nombre: 'Codensa', banco: 'Codensa', alias: 'codensa', color: '#71717a' },
  { nombre: 'Daviplata', banco: 'Davivienda', alias: 'daviplata, davi', color: '#52525b' },
  { nombre: 'Nu', banco: 'Nu Colombia', alias: 'nu, nubank', color: '#3f3f46' },
  { nombre: 'RappiCard', banco: 'Rappi', alias: 'rappi, rappicard', color: '#27272a' },
];
export function cargarMisTarjetas() {
  const ya = new Set(datos.tarjetas.map((t) => t.nombre.toLowerCase()));
  for (const t of MIS_TARJETAS) {
    if (ya.has(t.nombre.toLowerCase())) continue;
    datos.tarjetas.push({ id: uid(), ...t, cupo: 0, diaCorte: 15, diaPago: 30, tasaEA: null, cuotaManejo: 0, beneficios: [], usos: [], incompleta: true });
  }
  guardar();
}
export function borrarTarjeta(id) {
  datos.movimientos.forEach((m) => { if (m.tarjetaId === id) { m.metodo = 'cuenta'; m.tarjetaId = null; } });
  datos.pagosTarjeta = datos.pagosTarjeta.filter((p) => p.tarjetaId !== id);
  quitar('tarjetas', id);
}

export function guardarMovimiento(m) { if (!m.creado) m.creado = Date.now(); return upsert('movimientos', m); }
export const borrarMovimiento = (id) => quitar('movimientos', id);

export function guardarFijo(f) { if (!f.desde) f.desde = hoy().slice(0, 7); if (f.activo === undefined) f.activo = true; return upsert('fijos', f); }
export const borrarFijo = (id) => quitar('fijos', id);
export function marcarFijo(id, per, hecho) {
  const l = new Set(datos.fijosHechos[per] || []);
  hecho ? l.add(id) : l.delete(id);
  datos.fijosHechos[per] = [...l];
  guardar();
}

export const pagarTarjeta = (p) => upsert('pagosTarjeta', { fecha: hoy(), ...p });
export const borrarPagoTarjeta = (id) => quitar('pagosTarjeta', id);

export const guardarTraslado = (t) => upsert('traslados', { fecha: hoy(), ...t });
export const borrarTraslado = (id) => quitar('traslados', id);

export function guardarPresupuesto(cat, monto) {
  if (monto > 0) datos.presupuestos[cat] = monto; else delete datos.presupuestos[cat];
  guardar();
}

export function guardarDeuda(d) { if (!d.abonos) d.abonos = []; return upsert('deudas', d); }
export const borrarDeuda = (id) => quitar('deudas', id);
export function abonar(deudaId, monto, fecha = hoy(), nota = '', bolsilloId = null) {
  const d = datos.deudas.find((x) => x.id === deudaId);
  if (!d) return null;
  const a = { id: uid(), monto, fecha, nota, ...(bolsilloId ? { bolsillo: bolsilloId } : {}) };
  d.abonos.push(a);
  guardar();
  return a;
}
export function quitarAbono(deudaId, abonoId) {
  const d = datos.deudas.find((x) => x.id === deudaId);
  if (d) { d.abonos = d.abonos.filter((a) => a.id !== abonoId); guardar(); }
}

export function guardarDesprendible(d) { if (!d.creado) d.creado = Date.now(); if (!d.conceptos) d.conceptos = []; return upsert('desprendibles', d); }
export const borrarDesprendible = (id) => quitar('desprendibles', id);

// Archivo de pagos de nómina (y cobros relacionados) que se suma a lo que ya hay, sin borrar nada
export function importarNomina(texto) {
  const j = JSON.parse(texto);
  if (j.app !== 'nexo' || !['nomina', 'datos'].includes(j.tipo)) {
    if (j.datos || Array.isArray(j.tarjetas)) throw new Error('Ese es un respaldo completo: cárgalo en Ajustes');
    throw new Error('El archivo no es de nómina de Aria');
  }
  let nuevos = 0, repetidos = 0, deudas = 0, tarjetas = 0, saldos = 0, fijos = 0;
  for (const t of j.tarjetas || []) {
    const ya = datos.tarjetas.find((x) => x.nombre.toLowerCase() === t.nombre.toLowerCase());
    const base = MIS_TARJETAS.find((x) => x.nombre.toLowerCase() === t.nombre.toLowerCase()) || {};
    if (ya) Object.assign(ya, t, { id: ya.id, usos: ya.usos || [], beneficios: t.beneficios || ya.beneficios || [] });
    else datos.tarjetas.push({ id: uid(), ...base, beneficios: [], usos: [], ...t });
    tarjetas++;
  }
  for (const d of j.desprendibles || []) {
    if (datos.desprendibles.some((x) => x.fechaPago === d.fechaPago && Math.abs(x.neto - d.neto) < 1)) { repetidos++; continue; }
    datos.desprendibles.push({ ...d, id: uid(), creado: Date.now(), conceptos: d.conceptos || [] });
    nuevos++;
  }
  for (const d of j.deudas || []) {
    if (datos.deudas.some((x) => x.persona === d.persona && x.concepto === d.concepto && x.monto === d.monto)) continue;
    datos.deudas.push({ abonos: [], ...d, id: uid() });
    deudas++;
  }
  // deudas que ya traía en cada tarjeta (cuotas pendientes)
  for (const m of j.saldosTarjeta || []) {
    const t = datos.tarjetas.find((x) => x.nombre.toLowerCase() === String(m.tarjeta).toLowerCase());
    if (!t) continue;
    if (datos.movimientos.some((x) => x.tarjetaId === t.id && x.nota === m.nota && x.monto === m.monto)) continue;
    datos.movimientos.push({ id: uid(), tipo: 'gasto', previa: m.previa !== false, monto: m.monto, cuotas: m.cuotas || 1, sinInteres: !!m.sinInteres, fecha: m.fecha || hoy(), metodo: 'tarjeta', tarjetaId: t.id, categoria: m.categoria || 'otros', nota: m.nota || 'Saldo anterior', creado: Date.now() });
    saldos++;
  }
  // gastos fijos del mes (arriendo, servicios…); si ya hay uno con el mismo nombre, se actualiza
  for (const f of j.fijos || []) {
    const t = f.tarjeta ? datos.tarjetas.find((x) => x.nombre.toLowerCase() === String(f.tarjeta).toLowerCase()) : null;
    const { tarjeta, ...resto } = f;
    const nuevo = { tipo: 'gasto', activo: true, desde: hoy().slice(0, 7), ...resto, metodo: t ? 'tarjeta' : f.metodo || 'cuenta', tarjetaId: t ? t.id : null };
    const ya = datos.fijos.find((x) => x.nombre.toLowerCase() === f.nombre.toLowerCase());
    if (ya) Object.assign(ya, nuevo, { id: ya.id, desde: ya.desde }); else datos.fijos.push({ id: uid(), ...nuevo });
    fijos++;
  }
  if (j.ajustesNomina) datos.ajustes = { ...datos.ajustes, nomina: { ...(datos.ajustes.nomina || {}), ...j.ajustesNomina, activo: true } };
  guardar();
  return { nuevos, repetidos, deudas, tarjetas, saldos, fijos };
}

// ---- metas de ahorro ----
export function guardarMeta(m) { if (!m.aportes) m.aportes = []; if (!m.creado) m.creado = Date.now(); return upsert('metas', m); }
export const borrarMeta = (id) => quitar('metas', id);
export function aportarMeta(metaId, monto, fecha = hoy(), nota = '') {
  const m = datos.metas.find((x) => x.id === metaId);
  if (!m) return null;
  const a = { id: uid(), monto, fecha, nota };
  m.aportes = [...(m.aportes || []), a];
  guardar();
  return a;
}
export function quitarAporte(metaId, aporteId) {
  const m = datos.metas.find((x) => x.id === metaId);
  if (m) { m.aportes = m.aportes.filter((a) => a.id !== aporteId); guardar(); }
}

// ---- semana y tiempo ----
// Pone los turnos de Domino's de una semana (lunes..domingo): reemplaza los que había esos días
export function guardarTurnosSemana(fechas, lista) {
  const dias = new Set(fechas);
  datos.turnos = (datos.turnos || []).filter((t) => !(dias.has(t.fecha) && (t.tipo || 'dominos') === 'dominos'));
  for (const t of lista) datos.turnos.push({ id: uid(), tipo: 'dominos', ...t });
  guardar();
}
export const guardarTurno = (t) => upsert('turnos', t);
export const borrarTurno = (id) => quitar('turnos', id);
export function guardarTarea(t) { if (!t.creado) t.creado = Date.now(); return upsert('tareas', t); }
export const borrarTarea = (id) => { datos.hechos = (datos.hechos || []).filter((h) => h.tareaId !== id); quitar('tareas', id); };
export const guardarEvento = (e) => upsert('eventos', e);
export const borrarEvento = (id) => quitar('eventos', id);
// un rato de un trabajo con pasos queda en el paso que tocaba (js/pasos.js)
export const marcarHecho = (h) => { const paso = h.paso || (h.tareaId && !h.salto ? pasoActual((datos.tareas || []).find((t) => t.id === h.tareaId))?.id : null); return upsert('hechos', { ...h, ...(paso ? { paso } : {}) }); };
export const guardarRecordatorio = (r) => upsert('recordatorios', { hecho: false, ...r });
export const borrarRecordatorio = (id) => quitar('recordatorios', id);
export const guardarMemoria = (m) => upsert('memoria', { creado: Date.now(), ...m });
export const borrarMemoria = (id) => quitar('memoria', id);
// los valores por defecto solo al crear (al editar no se pisa "comprado" ni "creado")
export const guardarDeseo = (d) => upsert('deseos', d.id ? d : { creado: Date.now(), prioridad: 2, comprado: null, ...d });
export const borrarDeseo = (id) => quitar('deseos', id);
export const guardarMoto = (x) => upsert('moto', x);
export const borrarMoto = (id) => quitar('moto', id);
// Sueño y signos vitales importados del reloj: se reemplaza el día si ya estaba (ids por fecha)
export function guardarSalud({ noches = [], vitales = [] }) {
  for (const [k, xs] of [['noches', noches], ['vitales', vitales]]) {
    const m = new Map((datos[k] || []).map((x) => [x.id, x]));
    for (const x of xs) m.set(x.id, { ...(m.get(x.id) || {}), ...x });
    datos[k] = [...m.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-150);
  }
  guardar();
}
export const quitarHecho = (id) => quitar('hechos', id);
// Cambios de la agenda (agenda.js): cada uno trae cómo estaba y cómo queda. Al revés, sirve para deshacer.
export function ponerCambios(cambios, alReves = false) {
  for (const c of cambios) {
    const x = alReves ? c.antes : c.despues;
    datos[c.lista] = (datos[c.lista] || []).filter((y) => y.id !== c.id);
    if (x) datos[c.lista].push({ ...x });
  }
  guardar();
}

export function guardarAjustes(a) { datos.ajustes = { ...datos.ajustes, ...a }; guardar(); }

// ---- respaldo ----
export const exportar = () => JSON.stringify({ app: 'nexo', exportado: new Date().toISOString(), datos }, null, 1);
export function importar(texto) {
  const j = JSON.parse(texto);
  const d = j.datos || j;
  if (!Array.isArray(d.tarjetas) || !Array.isArray(d.movimientos)) throw new Error('El archivo no es un respaldo de Aria');
  datos = { ...vacio(), ...d };
  guardar();
}
export function borrarTodo() { datos = vacio(); guardar(); }
