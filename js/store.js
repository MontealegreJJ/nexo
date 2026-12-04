// Datos de la app: se guardan en este dispositivo (localStorage).
// Fase 3: sincronizar con Supabase sin cambiar la forma de los datos.
import { uid, hoy } from './util.js';

const KEY = 'nexo.datos.v1';

export const CATEGORIAS_GASTO = [
  { id: 'comida', nombre: 'Comida', color: '#f4f4f5' },
  { id: 'mercado', nombre: 'Mercado', color: '#e4e4e7' },
  { id: 'transporte', nombre: 'Transporte', color: '#d4d4d8' },
  { id: 'gasolina', nombre: 'Gasolina', color: '#c4c4c9' },
  { id: 'moto', nombre: 'Moto', color: '#a1a1aa' },
  { id: 'universidad', nombre: 'Universidad', color: '#8e8e96' },
  { id: 'salidas', nombre: 'Salidas', color: '#71717a' },
  { id: 'juegos', nombre: 'Juegos', color: '#63636b' },
  { id: 'suscripciones', nombre: 'Suscripciones', color: '#f4f4f5' },
  { id: 'hogar', nombre: 'Hogar y servicios', color: '#e4e4e7' },
  { id: 'celular', nombre: 'Celular e internet', color: '#d4d4d8' },
  { id: 'salud', nombre: 'Salud', color: '#c4c4c9' },
  { id: 'ropa', nombre: 'Ropa', color: '#a1a1aa' },
  { id: 'tecnologia', nombre: 'Tecnología', color: '#8e8e96' },
  { id: 'regalos', nombre: 'Regalos', color: '#71717a' },
  { id: 'otros', nombre: 'Otros', color: '#63636b' },
];
export const CATEGORIAS_INGRESO = [
  { id: 'sueldo', nombre: 'Sueldo', color: '#f4f4f5' },
  { id: 'picap', nombre: 'Picap', color: '#e4e4e7' },
  { id: 'otros_ingresos', nombre: 'Otros ingresos', color: '#d4d4d8' },
];
const TODAS = [...CATEGORIAS_GASTO, ...CATEGORIAS_INGRESO];
export const categoria = (id) => TODAS.find((c) => c.id === id) || { id, nombre: id || 'Sin categoría', color: '#c4c4c9' };

export const COLORES_TARJETA = ['#f4f4f5', '#d4d4d8', '#a1a1aa', '#71717a', '#52525b', '#3f3f46', '#27272a', '#18181b'];

function vacio() {
  return {
    version: 1,
    ajustes: { nombre: '', alertaPct: 80 },
    tarjetas: [],      // {id,nombre,banco,ultimos,color,cupo,diaCorte,diaPago,tasaEA,cuotaManejo,beneficios:[{categoria,pct,tipo}],alias}
    movimientos: [],   // {id,tipo:'gasto'|'ingreso',monto,fecha,categoria,metodo:'efectivo'|'cuenta'|'tarjeta',tarjetaId,cuotas,nota,creado}
    fijos: [],         // {id,tipo:'gasto'|'ingreso',nombre,monto,dia,categoria,metodo,tarjetaId,desde,activo}
    fijosHechos: {},   // {'2026-12': [fijoId]}
    pagosTarjeta: [],  // {id,tarjetaId,periodo,monto,fecha}
    presupuestos: {},  // {categoriaId: monto mensual}
    deudas: [],        // {id,tipo:'meDeben'|'yoDebo',persona,concepto,monto,fecha,abonos:[{id,monto,fecha,nota}]}
    desprendibles: [], // {id,fechaPago,desde,neto,devengado,deducciones,conceptos:[{nombre,valor,tipo}],archivoId,archivoNombre,archivoTipo,manual}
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
  localStorage.setItem(KEY, JSON.stringify(datos));
  oyentes.forEach((f) => f(datos));
}
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Otra pestaña cambió los datos
window.addEventListener('storage', (e) => { if (e.key === KEY) { datos = cargar(); oyentes.forEach((f) => f(datos)); } });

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

export function guardarPresupuesto(cat, monto) {
  if (monto > 0) datos.presupuestos[cat] = monto; else delete datos.presupuestos[cat];
  guardar();
}

export function guardarDeuda(d) { if (!d.abonos) d.abonos = []; return upsert('deudas', d); }
export const borrarDeuda = (id) => quitar('deudas', id);
export function abonar(deudaId, monto, fecha = hoy(), nota = '') {
  const d = datos.deudas.find((x) => x.id === deudaId);
  if (!d) return null;
  const a = { id: uid(), monto, fecha, nota };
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
    throw new Error('El archivo no es de nómina de Nexo');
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

export function guardarAjustes(a) { datos.ajustes = { ...datos.ajustes, ...a }; guardar(); }

// ---- respaldo ----
export const exportar = () => JSON.stringify({ app: 'nexo', exportado: new Date().toISOString(), datos }, null, 1);
export function importar(texto) {
  const j = JSON.parse(texto);
  const d = j.datos || j;
  if (!Array.isArray(d.tarjetas) || !Array.isArray(d.movimientos)) throw new Error('El archivo no es un respaldo de Nexo');
  datos = { ...vacio(), ...d };
  guardar();
}
export function borrarTodo() { datos = vacio(); guardar(); }
