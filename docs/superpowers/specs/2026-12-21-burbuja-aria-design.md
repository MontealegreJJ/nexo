# Hablarle a Aria desde el widget (burbuja flotante)

## Qué y por qué
Juan quiere ver el orbe de Aria en el widget del celular y, al tocarlo, hablarle y que responda **ahí mismo**,
sin abrir la página. Para abrir la página ya tiene el acceso directo de la app. Le cuesta anotar: tiene que ser
un toque, hablar y listo.

## Enfoques
- **A. Burbuja flotante (elegida por Juan):** el toque abre un panel pequeño y transparente sobre la pantalla de
  inicio, con el orbe animado. Escucha, piensa y responde en voz y en texto, y luego se cierra solo. Es igual al reloj.
- B. Todo dentro del widget: solo sale el micrófono de Google y la respuesta queda escrita en el widget. Es más
  discreto, pero el orbe no se mueve, porque un widget no puede animarse.
- Descartado: abrir la página web. Es justo lo que Juan no quiere.

## Diseño
- **Widget:** el botón "Hablar" se cambia por el orbe dorado (la imagen fija del logo, `ic_aria_frente`). Tocarlo
  abre la burbuja. "Anotar" sigue abriendo la página en `#nuevo`. Debajo va una línea con la última respuesta
  ("Aria: …"), solo si es de las últimas 12 horas.
- **Burbuja** (`BurbujaActivity`, tema de diálogo transparente, fuera de recientes, en una tarea aparte para no traer
  la pantalla de vincular):
  1. Al abrir, escucha de una vez con `SpeechRecognizer` (es-CO). El orbe late con el micrófono. La primera vez
     pide el permiso del micrófono.
  2. Envía `{accion:'hablar', texto}` a la función **`reloj`**, con la misma llave del widget (`x-aria-reloj`).
     Mientras espera, el orbe está en modo "pensando".
  3. Muestra lo que dijo Juan, la respuesta y las acciones hechas ("✓ Gasto · Comida — $20.000"). Lo dice en voz
     alta con `Locutor` (voz del celular, es-CO), y el orbe se mueve con el volumen.
  4. Se cierra 5 s después de terminar de hablar. Tocar el orbe vuelve a escuchar y cancela el cierre. Tocar fuera
     cierra.
  5. Guarda la última respuesta (texto y hora) y repinta el widget.
- **Errores:** sin internet sale "No me pude conectar". Si responde 401 con `vinculado:false`, se marca como no
  vinculado y sale "Vincula el widget primero". Si no hay dictado ni permiso, se dice en el panel.
- **Servidor:** no cambia nada. La llave del widget ya sirve en la función `reloj` (ese era el "pendiente de la
  llave"; ahora es a propósito). La conversación del día se comparte con el reloj.

## Lo que queda fuera
- La función `reloj` sigue diciendo "te habla desde el reloj" en su instrucción. La respuesta puede decir "en el
  celular lo ves completo". Arreglarlo obliga a volver a desplegar `reloj`, que hoy funciona. Queda anotado.
- Las cifras del widget no cambian hasta que la app del celular sincronice: el widget lee `nexo_avisos`, que sube
  la app.
- No se usa la voz de ElevenLabs (la del reloj tampoco la usa).

## Lo que decide quien construye
Tamaños exactos del panel y del orbe (orbe de unos 160 dp en el panel y de 44 dp en el widget), y los textos de
estado, copiados del reloj.
