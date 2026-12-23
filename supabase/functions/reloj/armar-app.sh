#!/bin/sh
# Empaqueta las cuentas de la app (plata y agenda) para la función "reloj" → app.js, y la función → dist/index.js.
# Correr cada vez que cambie js/finanzas.js, gastos.js, agenda.js, moto.js, tiempo.js, store.js, util.js o nomina.js, y desplegar
# de nuevo "reloj" con 4 archivos: index.js (dist/index.js), ia.ts, shim.ts y app.js. Cada uno debe pesar menos de 64 KB.
# shim.ts va aparte y se importa ANTES que app.js: si se empaqueta dentro de index.js, app.js carga primero y falla.
# Necesita deno: DENO=ruta/deno.exe sh armar-app.sh (TMP y TEMP en el mismo disco que DENO_DIR).
set -e
cd "$(dirname "$0")"
DENO=${DENO:-deno}
E=../../../js/_entrada-reloj.js
trap 'rm -f "$E"' EXIT
cat > "$E" <<'JS'
import { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda } from './finanzas.js';
import { puedoGastar, revisarGasto } from './gastos.js';
import { ordenar, queSeMovio, juntar } from './agenda.js';
import { registro, confirmar, resumen } from './moto.js';
import { directa, dudoso, moverPeriodo, msDeVoz, ordenPhoneBox, reglasDictado } from './util.js';
export const F = { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda, puedoGastar, revisarGasto };
export const G = { ordenar, queSeMovio, juntar };
export const M = { registro, confirmar, resumen };
export const U = { directa, dudoso, moverPeriodo, msDeVoz, ordenPhoneBox, reglasDictado };
export { categoria } from './store.js';
JS
"$DENO" bundle --quiet --minify --format esm --platform browser -o app.js "$E"
"$DENO" bundle --quiet --minify --format esm --platform deno --external 'npm:*' --external './ia.ts' --external './shim.ts' --external './app.js' -o dist/index.js index.ts
python - <<'PY'
import re
for p in ('app.js', 'dist/index.js'):  # Deno escribe las tildes como \xE9: volverlas letra para que pese menos
    s = open(p, encoding='utf-8', newline='').read()
    s = re.sub(r'(?<!\\)((?:\\\\)*)\\(?:x([0-9A-Fa-f]{2})|u([0-9A-Fa-f]{4}))', lambda m: m[1] + chr(int(m[2] or m[3], 16)) if int(m[2] or m[3], 16) >= 0xA1 and not 0x300 <= int(m[2] or m[3], 16) <= 0x36f and not 0x2028 <= int(m[2] or m[3], 16) <= 0x2029 and not 0xD800 <= int(m[2] or m[3], 16) <= 0xDFFF else m[0], s)
    if p == 'app.js': s = '// GENERADO con armar-app.sh desde js/ de la app (no editar a mano).\n' + s
    open(p, 'w', encoding='utf-8', newline='').write(s)
    print(p, len(s.encode()), 'bytes de 65536')
PY
