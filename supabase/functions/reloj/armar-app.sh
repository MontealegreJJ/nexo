#!/bin/sh
# Empaqueta los cálculos de plata de la app (js/finanzas.js y lo que usa) para la función "reloj".
# Correr cada vez que cambie js/finanzas.js, js/store.js, js/util.js o js/nomina.js, y volver a desplegar "reloj".
cd "$(dirname "$0")"
cat > /tmp/entrada-app.js <<'JS'
export * as F from '__JS__/finanzas.js';
export * as U from '__JS__/util.js';
export { categoria } from '__JS__/store.js';
JS
sed -i "s#__JS__#$(cd ../../../js && pwd)#g" /tmp/entrada-app.js
npx --yes esbuild@0.24 /tmp/entrada-app.js --bundle --format=esm --platform=neutral --outfile=app.js \
  --banner:js="// GENERADO con armar-app.sh desde js/ de la app (no editar a mano)." --log-level=warning
