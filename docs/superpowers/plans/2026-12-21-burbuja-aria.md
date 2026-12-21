# Burbuja de Aria en el widget: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** tocar el orbe del widget abre una burbuja flotante con el orbe animado, que escucha, le pregunta a Aria
(función `reloj`) y responde en voz y en texto sin abrir la página.

**Architecture:** una actividad nueva, `BurbujaActivity` (tema de diálogo transparente), en la app `celular/`. Copia
`OrbeView` y `Locutor` del reloj. La lógica pura (leer la respuesta y el texto de la última respuesta) va en
`Charla.kt`, con pruebas JUnit. El servidor no cambia.

**Tech Stack:** Kotlin 2.1, AGP 8.7.3, minSdk 26, `SpeechRecognizer`, `TextToSpeech` y `AudioTrack`, `RemoteViews`, JUnit 4 + org.json.

**Spec:** `docs/superpowers/specs/2026-12-21-burbuja-aria-design.md`

## Global Constraints
- Probar y compilar (bash, dentro de `celular/`): `JAVA_HOME="/c/Program Files/Android/Android Studio/jbr" ~/.gradle/wrapper/dists/gradle-8.11.1-bin/*/gradle-8.11.1/bin/gradle :app:testDebugUnitTest :app:assembleDebug`
- Instalar: `~/AppData/Local/Android/Sdk/platform-tools/adb.exe install -r app/build/outputs/apk/debug/app-debug.apk`
- URL de la función: `https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/reloj`, encabezado `x-aria-reloj` con `Api.llave(ctx)`.
- Colores de `res/values/colores.xml`: dorado y naranja sobre `#050302`. Nada azul. El rojo es solo para errores o lo vencido.
- En las pruebas y en git, solo montos inventados.
- Textos en español, con "tú".

## Review Focus
- Juan niega el permiso del micrófono: el panel dice "Sin permiso del micrófono no te puedo escuchar" y no se cuelga.
- La respuesta tarda (Gemini a veces tarda 50 s o más): el `readTimeout` de la llamada debe ser de 90 s, y el panel no se cierra mientras piensa.
- Juan cierra el panel mientras Aria habla: la voz se para (`Locutor.parar()` en `onDestroy`) y no queda sonando.
- Respuesta 502 con `error` y también `acciones` (se anotó algo y luego falló la IA): muestra las acciones y el error.
- El widget sin vincular: el orbe abre la pantalla de vincular, no la burbuja.

---

### Task 1: Lógica de la charla (`Charla.kt`)

**Files:**
- Create: `celular/app/src/main/java/co/aria/widget/Charla.kt`
- Test: `celular/app/src/test/java/co/aria/widget/CharlaTest.kt`

**Interfaces:**
- Produces:
  - `sealed class Resultado { data class Bien(val texto: String, val hechos: List<String>); object Desvinculado; data class Fallo(val mensaje: String, val hechos: List<String>) }`
  - `fun leerRespuesta(codigo: Int, j: JSONObject?): Resultado`
  - `fun textoUltima(texto: String?, t: Long, ahora: Long): String?`
  - `const val CERRAR_MS = 5_000L`

- [ ] **Step 1: Pruebas (`CharlaTest`)**
  - `leerRespuesta(200, {texto:"Anotado.", acciones:[{titulo:"Gasto · Comida", detalle:"$20.000"}]})` == `Bien("Anotado.", listOf("✓ Gasto · Comida — $20.000"))`
  - `leerRespuesta(401, {vinculado:false})` == `Desvinculado`
  - `leerRespuesta(502, {error:"La IA no respondió", acciones:[{titulo:"Recordatorio", detalle:"Hoy · 5:00 p. m."}]})` == `Fallo("La IA no respondió", listOf("✓ Recordatorio — Hoy · 5:00 p. m."))`
  - `leerRespuesta(0, null)` == `Fallo("No me pude conectar. Revisa el internet.", emptyList())`
  - `leerRespuesta(500, {})` == `Fallo("Algo falló, intenta otra vez.", emptyList())`
  - `textoUltima("Listo, jefe.", t = 0, ahora = 3_600_000)` == `"Aria: Listo, jefe."`
  - `textoUltima("x", 0, 13 * 3_600_000L)` == `null` (más de 12 h)
  - `textoUltima(null, 0, 0)` y `textoUltima("  ", 0, 0)` == `null`
  - Un texto de 200 letras queda en 90 caracteres después de "Aria: ", terminados en "…".
- [ ] **Step 2: Correr y ver que fallan** (no compila: `Charla.kt` no existe).
- [ ] **Step 3: Escribir `Charla.kt`** con esas firmas. Una acción sin `detalle` se muestra solo como "✓ título".
- [ ] **Step 4: Correr `:app:testDebugUnitTest`.** Esperado: todas pasan (37 de antes y las nuevas).
- [ ] **Step 5: Commit** "widget: lógica de la charla con Aria".

### Task 2: Llamar a Aria y guardar la última respuesta (`Api.kt`)

**Files:** Modify: `celular/app/src/main/java/co/aria/widget/Api.kt`

**Interfaces:**
- Consumes: nada nuevo.
- Produces:
  - `fun hablar(ctx: Context, texto: String): Respuesta`: POST `{accion:"hablar", texto}` a la URL de `reloj`, con `readTimeout` de 90 s.
  - `fun guardarUltima(ctx: Context, texto: String)`: guarda `ultima_texto` y `ultima_t` (System.currentTimeMillis).
  - `fun ultima(ctx: Context): Pair<String, Long>?`
  - `pedir()` queda igual por fuera. Por dentro usa un `post(url, cuerpo, leer)` común.

- [ ] **Step 1: Escribirlo.** Lo de red no tiene prueba unitaria; se prueba en el celular en la tarea 3.
- [ ] **Step 2: `:app:assembleDebug`.** Esperado: BUILD SUCCESSFUL.
- [ ] **Step 3: Commit** "widget: hablar con la función de Aria".

### Task 3: La burbuja (`BurbujaActivity`)

**Files:**
- Create: `celular/app/src/main/java/co/aria/widget/OrbeView.kt` (copia de `reloj/.../OrbeView.kt`, paquete `co.aria.widget`)
- Create: `celular/app/src/main/java/co/aria/widget/Locutor.kt` (copia de `reloj/.../Locutor.kt`, paquete `co.aria.widget`)
- Create: `celular/app/src/main/java/co/aria/widget/BurbujaActivity.kt`
- Create: `celular/app/src/main/res/values/temas.xml` (estilo `Burbuja`, padre `@android:style/Theme.DeviceDefault.Dialog.NoActionBar`, con `windowBackground` transparente, `windowCloseOnTouchOutside` true y `backgroundDimAmount` 0.35)
- Create: `celular/app/src/main/res/drawable/fondo_burbuja.xml` (rectángulo `#F2050302`, esquinas de 28 dp, borde de 1 dp dorado al 40 %)
- Modify: `celular/app/src/main/AndroidManifest.xml`: permiso `RECORD_AUDIO`. La actividad `.BurbujaActivity` lleva `theme=@style/Burbuja`, `exported=false`, `excludeFromRecents=true`, `taskAffinity="co.aria.widget.burbuja"`, `launchMode="singleTask"` y `label="Aria"`.

**Interfaces:**
- Consumes: `Api.hablar`, `Api.guardarUltima`, `Api.ponerVinculado`, `leerRespuesta`, `Resultado`, `CERRAR_MS`, `AriaWidget.repintar(ctx)` (tarea 4; mientras tanto, la llamada se deja comentada).
- Produces: `BurbujaActivity`, que se abre con un Intent explícito.

Comportamiento: está en el spec, pasos 1 a 5. Se copia el flujo de `reloj/.../MainActivity.kt`: `escucharAqui()` con
`RecognitionListener` (nivel del orbe en `onRmsChanged`, parciales en el texto de Juan), `enviar()` en un hilo
(`Executors`) y `Locutor` con `nivel → orbe.nivelObjetivo` y `alTerminar →` programar `finish()` a los `CERRAR_MS`.
Tocar el orbe quita el cierre programado y vuelve a escuchar. En `onDestroy` se llama `locutor.parar()`,
`reconocedor.destroy()` y `tts.shutdown()`. Si no hay `SpeechRecognizer`, se usa `RecognizerIntent` con `startActivityForResult`.

- [ ] **Step 1: Escribir los archivos y el manifiesto.**
- [ ] **Step 2: `:app:testDebugUnitTest :app:assembleDebug :app:lintDebug`.** Esperado: compila, las pruebas pasan y lint da 0 errores.
- [ ] **Step 3: Instalar y abrir la burbuja a mano:** `adb shell am start -n co.aria.widget/.BurbujaActivity`. Esperado: sale el panel con el orbe y pide el micrófono.
  - Si Juan está con el celular, él la prueba diciendo "¿cuánto tengo disponible?".
  - Si no, solo se revisa con `adb logcat` que la llamada responda 200, y la prueba de voz se le pide a Juan.
- [ ] **Step 4: Commit** "widget: burbuja flotante con el orbe para hablarle a Aria".

### Task 4: El orbe en el widget

**Files:**
- Modify: `celular/app/src/main/res/layout/widget.xml`: el botón `hablar` pasa a ser un `ImageView` `@+id/orbe` (44 dp, `src=@drawable/ic_aria_frente`, con `contentDescription` "Hablarle a Aria") a la derecha del total disponible. Se agrega `TextView @+id/ultima` (12 sp, dorado claro, 2 líneas como máximo, `gone` por defecto) antes de la fila de botones.
- Modify: `celular/app/src/main/java/co/aria/widget/AriaWidget.kt`

**Interfaces:**
- Consumes: `Api.ultima`, `textoUltima`, `BurbujaActivity`.
- Produces: `fun repintar(ctx: Context)` en el `companion` de `AriaWidget`: repinta todos los widgets sin traer datos.

- [ ] **Step 1: Escribirlo.**
  - Si está vinculado, el orbe abre `BurbujaActivity` con `PendingIntent.getActivity`, código 4, `FLAG_IMMUTABLE`.
  - Si no está vinculado, abre `MainActivity`.
  - `ultima` muestra `textoUltima(...)`, o queda `gone` si da null.
  - Se quita la línea comentada de la tarea 3 y se llama `AriaWidget.repintar` después de `guardarUltima`.
- [ ] **Step 2: Compilar, probar y lint** como en la tarea 3. Esperado: lo mismo.
- [ ] **Step 3: Instalar y revisar el widget** con una captura (`adb exec-out screencap -p`), solo si el widget está en la pantalla que se ve. No se deslizan las pantallas de Juan.
- [ ] **Step 4: Commit** "widget: el orbe abre la burbuja y muestra la última respuesta".

### Task 5: Notas
- [ ] En `CLAUDE.md` (privado), en la sección del 21 dic:
  - La burbuja usa la función `reloj` con la llave del widget. El pendiente de la llave pasa a ser a propósito.
  - La instrucción de `reloj` dice "desde el reloj".
