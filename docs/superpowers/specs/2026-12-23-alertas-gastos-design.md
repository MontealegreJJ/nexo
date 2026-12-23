# Alertas de gastos (etapa 2 de "los tres cerebros")

**Para qué:** que Aria le avise a Juan en el momento de anotar un gasto si no le alcanza para sus pagos o si se sale de lo normal, y que pueda preguntar antes de comprar. Aprobado por Juan el 23 dic.

**Enfoque:** cuentas propias, sin IA, en un módulo puro `js/gastos.js` que usan la app, el modo básico, Aria con IA y la función `reloj`. Descartado: que lo decida la IA (lento, y puede inventar cifras) y avisar solo por push o en Inicio (llega tarde).

## Reglas
- Máximo una alerta por gasto, en una frase. El gasto siempre se anota.
- Plata libre = bolsillos de hoy − pagos de tarjeta y gastos fijos sin pagar hasta la próxima quincena (sin quincena configurada: 15 días).
- En orden, gana la primera que aplique:
  1. **No alcanza** (rojo): la plata libre queda en negativo. Dice cuánto falta y para qué pago. Si ya faltaba desde antes, solo avisa con gastos de $20.000 o más.
  2. **Cupo** (amarillo): la compra se pasa del cupo de la tarjeta.
  3. **Grande** (amarillo): se come la mitad o más de la plata libre y son $30.000 o más.
  4. **Raro** (amarillo): 3 veces o más la mediana de esa categoría en 90 días, con 8 gastos anteriores o más y $20.000 o más. "Otros" no cuenta: ahí cabe de todo.
  5. **Semana disparada** (amarillo): la semana llega al doble de la mediana de las 4 anteriores (todas con gastos). Solo avisa el gasto que cruza ese límite.
- No aplica a ajustes, saldos anteriores, ingresos, fechas futuras ni gastos de hace más de 7 días.
- Sin "Plata de antes" este mes no se sabe cuánta plata hay: no se avisa 1 ni 3, y "¿puedo gastar?" pide los saldos.
- **¿Puedo gastar X?** usa las mismas cuentas sin anotar nada. Aclara que no cuenta los gastos del día a día.
