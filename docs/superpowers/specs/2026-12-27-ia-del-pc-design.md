# IA local del PC (27 dic 2026)

**Para qué:** que lo que gasta cupo o tokens (primero los correos; después los PDF y las fotos) lo haga una IA en el PC, sin costo.

- **Quién:** Ollama con `qwen3.5:4b`, solo en 127.0.0.1. Lo prende `pc/Ia.cs` (AriaWidget) con el primer encargo y suelta la tarjeta de video un minuto después.
- **Camino:** la función `correo` deja el encargo en `nexo_ordenes` (`para = 'ia'`, fila aparte de las órdenes del PC), espera la respuesta y borra el encargo, porque lleva texto de correos.
- **Respaldo:** PC apagado (no toma el encargo en 6 s), IA apagada, tarjeta ocupada o respuesta mala → Gemini gratis. Sin cupo → los correos quedan sin etiqueta y el script los vuelve a mandar a los 15 minutos. Nunca Claude.
- **Interruptor:** ícono de Aria en la bandeja, o "modo juego" / "apaga la IA del PC" / "prende la IA del PC" desde cualquier aparato. Apagarla cierra Ollama de inmediato; se queda como se deje.
- **Montos:** el modelo copia el texto y el código saca el número. Lo protegido (plata, citas, estudio) nunca se bota, diga lo que diga la IA.

**Descartado:** abrir el PC a internet (inseguro), y meter estos encargos en la fila `pc` (harían esperar a "abre YouTube").
