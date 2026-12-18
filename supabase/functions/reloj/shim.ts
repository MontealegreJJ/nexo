// Lo mínimo del navegador que esperan los módulos de la app (app.js) al cargarse: aquí no se usan,
// solo evitan que fallen al importarse. Tiene que importarse ANTES que app.js.
const g = globalThis as Record<string, unknown>;
if (!g.window) g.window = { addEventListener() {}, removeEventListener() {} };
const memoria = new Map<string, string>();
try {
  Object.defineProperty(g, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => memoria.get(k) ?? null, setItem: (k: string, v: string) => { memoria.set(k, String(v)); }, removeItem: (k: string) => { memoria.delete(k); } },
  });
} catch { /* ya había uno */ }

// Los cálculos de la app usan la hora local (new Date()); el servidor está en UTC. Mientras corre f(),
// "ahora" es la hora de Bogotá (UTC−5). Date.now() y las fechas con argumentos no cambian.
export function enHoraCO<T>(f: () => T): T {
  const Real = Date;
  class DateCO extends Real {
    constructor(...a: unknown[]) {
      if (a.length === 0) super(Real.now() - 5 * 3600e3);
      else super(...(a as [string]));
    }
    static now() { return Real.now(); }
  }
  (globalThis as Record<string, unknown>).Date = DateCO;
  try { return f(); } finally { (globalThis as Record<string, unknown>).Date = Real; }
}
