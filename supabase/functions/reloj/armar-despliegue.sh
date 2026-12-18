#!/bin/sh
# Junta index.ts + shim.ts + app.js en un solo archivo compacto (dist/index.js) para desplegar "reloj"
# (la herramienta de despliegue acepta hasta 64 KB por llamada). Se despliegan dist/index.js (con el nombre index.js) e ia.ts, los dos en la raíz de la función.
cd "$(dirname "$0")"
npx --yes esbuild@0.24 index.ts --bundle --format=esm --platform=neutral --minify \
  --external:'npm:*' --external:'./ia.ts' --outfile=dist/index.js --log-level=warning
