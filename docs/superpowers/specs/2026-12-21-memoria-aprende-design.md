# Aria aprende de Juan (etapa 1 de "los tres cerebros")

## Para qué
Juan quiere que Aria lo conozca sin que él tenga que decir "recuerda que…": que aprenda de lo que **le dice**, de lo que **le pide** y de lo que **hace**. Es la base de las etapas siguientes (alertas de gastos raros, asistente que reorganiza, búsqueda en internet, modelo propio): todas hablan mejor si Aria ya lo conoce.

## Decisiones de Juan
- Aria **guarda sola** lo que aprende, sin preguntar (21 dic). Él borra en Ajustes lo que no le guste.
- Todo por etapas, de lo más fácil a lo más difícil; esta es la primera.

## Qué hace
1. **De lo que le dice y le pide:** una vez al día, la app toma la conversación del día anterior (la de la app y la del reloj y la burbuja, `nexo_reloj_chat`) y le pide a Gemini, sin herramientas, una lista corta en JSON de cosas nuevas que vale la pena recordar: personas, gustos, metas, rutinas, cómo le gusta que le hablen, cosas que pide seguido. Se guardan en `memoria` con `origen: 'auto'`.
2. **De lo que hace:** `costumbres(D)` calcula, sin IA, de los datos de las últimas semanas, frases cortas como "Los viernes es cuando más gasta" o "Suele acostarse a la 1 a. m.". No se guardan: se calculan al empezar cada conversación.
3. **Aria lo usa:** el system de la app y el del reloj separan "Lo que te contó", "Lo que has aprendido de él" y "Costumbres que has notado". El reloj recibe las costumbres en `nexo_avisos.resumen.costumbres`.
4. **Control de Juan:** Ajustes → Aria → Memoria muestra dos grupos, "Me lo dijiste" y "Lo aprendí", y cada uno se borra con un toque (como hoy).

## Reglas
- Nada de cifras de plata ni datos de bancos en lo aprendido: se descarta cualquier frase con montos, números de cuenta o claves.
- Sin duplicados: se compara sin tildes ni mayúsculas, y también si casi todas las palabras coinciden.
- Tope de 200 cosas aprendidas (Juan pidió más de 40): al pasar el tope sale la más vieja. Con 200 frases cortas el system crece unos 5 mil tokens, que Gemini aguanta bien. Lo que Juan dijo con "recuerda que…" nunca se borra solo.
- Una sola llamada a Gemini al día, solo si hubo al menos 2 mensajes de Juan, y solo con sesión e internet. Si falla, se reintenta otro día con la siguiente conversación (no se acumula).
- Lo que Juan borró no vuelve a aparecer: se respeta `borrados`, y el texto borrado se recuerda para no volver a aprenderlo.

## Enfoques considerados
- **A (elegido): aprender en la app, una vez al día, con Gemini.** Usa la misma función `aria`, escribe con `S.guardarMemoria` y se sincroniza como siempre. Costo: una llamada al día.
- B: aprender en la nube con pg_cron. Necesitaría la conversación de la app en la nube (hoy solo está en el celular) y escribir en `nexo_datos` desde el servidor. Más piezas para lo mismo.
- C: aprender después de cada mensaje. Más fresco, pero muchas más llamadas y más riesgo de guardar cosas pasajeras.

## Lo que queda al constructor
Las frases exactas de `costumbres` y sus umbrales (mínimo de datos para decir algo), siempre que sean pocas (máx. 6) y verdaderas con los datos.
