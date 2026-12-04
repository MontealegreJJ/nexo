// Documentos (PDF y fotos) guardados en el propio dispositivo con IndexedDB.
// No se suben a ningún servidor.
const DB = 'nexo-archivos', STORE = 'archivos';
let abierta = null;

function abrir() {
  if (abierta) return abierta;
  abierta = new Promise((ok, mal) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return abierta;
}
async function tx(modo, f) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(STORE, modo);
    const req = f(t.objectStore(STORE));
    t.oncomplete = () => ok(req?.result);
    t.onerror = () => mal(t.error);
  });
}
export const guardarArchivo = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const leerArchivo = (id) => tx('readonly', (s) => s.get(id));
export const borrarArchivo = (id) => tx('readwrite', (s) => s.delete(id));
export const borrarArchivos = () => tx('readwrite', (s) => s.clear());

export async function abrirArchivo(id) {
  const b = await leerArchivo(id);
  if (!b) return false;
  const url = URL.createObjectURL(b);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
