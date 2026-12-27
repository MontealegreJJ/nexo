# Una sola charla en todos los aparatos

**Para qué:** seguir en el reloj lo que se empezó en la app (y al revés), sin que Aria pregunte "¿comprar qué?".

**Cómo está:** la app guarda su charla en el aparato (`nexo.aria.chat`); el reloj, la burbuja y el Moto comparten la de la nube (`nexo_reloj_chat`).

## Caminos
1. **Compartir lo que se dijo (elegido).** Cada lado conserva su conversación con la IA (tienen herramientas distintas y Claude no acepta una charla reescrita). Lo que se ve (`vista`) es común, y a cada lado se le cuenta en el `<contexto>` lo que no ha leído.
2. Compartir también los mensajes de la IA: se rompe con herramientas distintas y con las firmas del razonamiento.
3. Que la app use siempre la función `reloj`: pierde el modo básico, las fotos y lo que funciona sin internet.

## Reglas
- Cada cosa dicha lleva `id`, `t` (siempre creciente), `ap` (app, pc, reloj, celular, casa) y `tu` (el turno). `js/charla.js` es puro y lo usan la app y `reloj` (va en texto.js).
- La base agrega por `id` y ordena por `t` (`nexo_charla`, `nexo_charla_guardar`): dos aparatos a la vez no se borran. Tope 150 por día.
- `vistos`: lo que esa conversación con la IA ya leyó. Solo se cuentan turnos **ya contestados** y con el aviso de no repetirlos.
- "Conversación nueva" vale para todos: sube `corte` y lo anterior deja de mostrarse (no se borra: sirve para aprender).
- Domicilios (direcciones de clientes) y turnos que fallaron llevan `solo` y no salen del aparato.
- Sin internet la app sigue igual y sube lo pendiente al volver la señal.
