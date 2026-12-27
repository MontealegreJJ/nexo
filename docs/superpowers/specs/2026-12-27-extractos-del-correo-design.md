# Extractos de tarjeta, directo del correo

**Para qué:** que las compras que cobró el banco y no se anotaron salgan solas, sin subir ningún PDF y sin gastar IA de internet.

**Camino**
1. `correo` (función) marca un correo como extracto y le responde al script de Gmail `pedir: [ids]` (solo cuentas propias, máximo 4 por vuelta).
2. El script manda el PDF tal como llegó, cerrado con su clave. Queda en `nexo_extractos` (`supabase/extractos.sql`).
3. El programa del PC lo abre con las contraseñas guardadas ahí (`pc/Claves.cs`, cifradas por Windows), lo lee, guarda los datos y borra el PDF.
4. Aviso al celular → `#extracto/ID` → un toque por cada cosa. Nada se anota sin aprobarlo.

**Lectura (`js/extractos.js`)**
- Banco de Bogotá y BBVA: reglas. Los demás: la IA del PC, que solo copia; el código convierte y comprueba cada valor contra el renglón del PDF. Lo que no cuadra se cuenta como duda, no se anota.
- PC apagado o modo juego: el PDF espera en la fila (reintento cada 10 minutos).
- Extractos que no son de tarjeta de crédito: no se comparan.

**Comparación:** mismo valor y ±5 días, una compra por renglón. Aparte: valor parecido (±3 % y ±3 días), anotada con otro medio, anuladas por el banco y pagos sin anotar. Lo anterior a empezar con la app no se ofrece. No se guarda: se calcula con los datos del momento.

**Contraseñas:** nunca van a la nube ni entran en las órdenes entre aparatos; viajan por un mensaje aparte entre el programa y su página.

**No hace:** anotar pagos (hay que decir de qué bolsillo salieron), compras en dólares, extractos que solo traen un enlace.
