#!/bin/sh
# Empaqueta para la función "reloj" las cuentas de la app → app.js, lo que solo trabaja con texto → texto.js, y la función → dist/index.js.
# Correr cada vez que cambie js/cobros.js, quien.js, charla.js, saludo.js, saber.js, finanzas.js, salud.js, memoria.js, gastos.js, agenda.js, moto.js, tiempo.js, store.js, util.js o nomina.js, y desplegar
# de nuevo "reloj" con 5 archivos: index.js (dist/index.js), ia.ts, shim.ts, app.js y texto.js. Cada uno debe pesar menos de 64 KB.
# shim.ts va aparte y se importa ANTES que app.js: si se empaqueta dentro de index.js, app.js carga primero y falla.
# Necesita deno: DENO=ruta/deno.exe sh armar-app.sh (TMP y TEMP en el mismo disco que DENO_DIR).
set -e
cd "$(dirname "$0")"
DENO=${DENO:-deno}
E=../../../js/_entrada-reloj.js
E2=../../../js/_entrada-texto.js
trap 'rm -f "$E" "$E2"' EXIT
cat > "$E2" <<'JS'
import { completar, directa, dudoso, moverPeriodo, msDeVoz, ordenCasa, paraDecir, partirVoz, pidePrender, reglasDictado } from './util.js';
import { novedades, sellar, vivos } from './charla.js';
import { registro, confirmar, resumen } from './moto.js';
import { BREVE, HABLA } from './habla.js';
import { linea as aparatos, pcApagado, pregunta, responder } from './aparatos.js';
import { decirCobros, pideCobros } from './cobros.js';
export const U = { decirCobros, pideCobros, aparatos, pcApagado, pidePrender, pregunta, responder, BREVE, HABLA, completar, directa, dudoso, moverPeriodo, msDeVoz, ordenCasa, paraDecir, partirVoz, reglasDictado, novedades, sellar, vivos };
export const M = { registro, confirmar, resumen }; // va aquí porque app.js ya no tiene espacio
JS
cat > "$E" <<'JS'
import { cajaHoy, cajaPorBolsillo, consejoDeseo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda } from './finanzas.js';
import { puedoGastar, revisarGasto } from './gastos.js';
import { ordenar, queSeMovio, juntar } from './agenda.js';
import { conSueno, pedirClima, saludoManana, tocaSaludo } from './saludo.js';
import { resumen as saber, sugerencia, verCorreo, verDeseos, verDia, verPlata, costoAria } from './saber.js';
export const F = { cajaHoy, cajaPorBolsillo, consejoDeseo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda, puedoGastar, revisarGasto };
export const G = { ordenar, queSeMovio, juntar };
export const X = { conSueno, pedirClima, saludoManana, tocaSaludo, resumen: saber, sugerencia, verCorreo, verDeseos, verDia, verPlata, costoAria };
export { categoria } from './store.js';
JS
"$DENO" bundle --quiet --minify --format esm --platform browser -o app.js "$E"
"$DENO" bundle --quiet --minify --format esm --platform browser -o texto.js "$E2"
"$DENO" bundle --quiet --minify --format esm --platform deno --external 'npm:*' --external './ia.ts' --external './shim.ts' --external './app.js' --external './texto.js' -o dist/index.js index.ts
python - <<'PY'
import re
for p in ('app.js', 'texto.js', 'dist/index.js'):  # Deno escribe las tildes como \xE9: volverlas letra para que pese menos
    s = open(p, encoding='utf-8', newline='').read()
    s = re.sub(r'(?<!\\)((?:\\\\)*)\\(?:x([0-9A-Fa-f]{2})|u([0-9A-Fa-f]{4}))', lambda m: m[1] + chr(int(m[2] or m[3], 16)) if int(m[2] or m[3], 16) >= 0xA1 and not 0x300 <= int(m[2] or m[3], 16) <= 0x36f and not 0x2028 <= int(m[2] or m[3], 16) <= 0x2029 and not 0xD800 <= int(m[2] or m[3], 16) <= 0xDFFF else m[0], s)
    if p != 'dist/index.js': s = '// GENERADO con armar-app.sh desde js/ de la app (no editar a mano).\n' + s
    open(p, 'w', encoding='utf-8', newline='').write(s)
    print(p, len(s.encode()), 'bytes de 65536')
PY
