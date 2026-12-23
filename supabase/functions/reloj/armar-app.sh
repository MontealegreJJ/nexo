#!/bin/sh
# Empaqueta los cálculos de plata de la app (js/finanzas.js y lo que usa) para la función "reloj".
# Sin npx sirve igual `deno bundle --format esm -o app.js entrada-app.js` (y poner el banner a mano).
# Correr cada vez que cambie js/finanzas.js, js/gastos.js, js/store.js, js/util.js o js/nomina.js, y volver a desplegar "reloj".
cd "$(dirname "$0")"
cat > /tmp/entrada-app.js <<'JS'
// solo lo que usa index.ts (así el paquete cabe en el límite de 64 KB del despliegue)
import { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda } from '__JS__/finanzas.js';
import { puedoGastar, revisarGasto } from '__JS__/gastos.js';
import { moverPeriodo } from '__JS__/util.js';
export const F = { cajaHoy, cajaPorBolsillo, consejos, deudaPorPeriodo, estadoTarjeta, resumenMes, saldoDeuda, puedoGastar, revisarGasto };
export const U = { moverPeriodo };
export { categoria } from '__JS__/store.js';
JS
sed -i "s#__JS__#$(cd ../../../js && pwd)#g" /tmp/entrada-app.js
npx --yes esbuild@0.24 /tmp/entrada-app.js --bundle --format=esm --platform=neutral --outfile=app.js \
  --banner:js="// GENERADO con armar-app.sh desde js/ de la app (no editar a mano)." --log-level=warning
