# Widget del PC (v50)

Pedido de Juan el 23 dic: un widget para el PC, más completo que el del celular.

- Es la misma app en una ventana aparte (`#tablero`, `js/tablero.js`), abierta con Chrome en modo app: `chrome.exe --profile-directory=Default --app=…/nexo/#tablero`. Usa la sesión y el micrófono que ya tiene Chrome, sin instalar nada ni otra llave.
- Se descartó un programa con WebView2: pide descargar librerías, otra entrada a la cuenta y ahí no sirve el dictado del navegador.
- Muestra plata y bolsillos, lo libre hasta la quincena, el día, recordatorios, pagos a 20 días, tarjetas, turnos de la semana, la sugerencia de Aria, correo y consejos. Tocar el orbe es hablarle; también se le escribe.
- Los enlaces abren la app en otra ventana. Se repinta cada minuto, sincroniza cada 2 y revisa cada hora si hay versión nueva.
- La charla es la misma en las dos ventanas (evento `storage`).

## Cambio (23 dic)

La ventana de Chrome no era lo que Juan quería: pidió que fuera parte del escritorio y que abriera sola. Ahora es un programa propio con WebView2 (`pc/AriaWidget.cs`), con las DLL firmadas por Microsoft que ya estaban en el PC. También alimenta la página de Aria del panel PhoneBox (`pc/panel.html`).
