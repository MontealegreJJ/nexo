# Widget de Aria y logo nuevo: plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Widget de pantalla de inicio en Android con la plata, el próximo turno y el próximo pago de tarjeta, más el logo dorado de Aria en la app instalada.

**Architecture:** Función de Supabase `widget` (solo lectura, misma llave y vinculación que el reloj) → app nativa `celular/` (Kotlin, `AppWidgetProvider` + `RemoteViews` + WorkManager). Toda la lógica de qué mostrar vive en Kotlin puro (`Tablero.kt`) y se prueba con JUnit. El logo es un SVG nuevo y los PNG se generan con Python/PIL.

**Tech Stack:** Deno + supabase-js (función), Kotlin 2.1.0, AGP 8.7.3, Gradle 8.11.1, JUnit 4, WorkManager 2.9.1, Python PIL 13.

**Spec:** `docs/superpowers/specs/2026-12-21-widget-y-logo-design.md`

## Global Constraints
- Dorado/naranja sobre negro (`#050302` fondo, `#f5b041` dorado, `#ff8a1f` naranja); rojo solo para vencido o negativo.
- La app se llama **Aria**; nunca "Nexo" ni "Jarvis" en lo visible. Rutas internas `nexo` no se tocan.
- La función `widget` NO escribe en `nexo_datos` ni en `nexo_avisos`.
- Nada de datos personales en archivos que van a GitHub (montos reales, nombres).
- Hora de Colombia: `America/Bogota`.
- Publicar = v42: `sw.js` `nx-v42`, `?v=41` en `index.html`, `VERSION_APP = 42`.
- Claude no escribe códigos de vinculación ni claves: el código de 6 números lo escribe Juan.

## Review Focus
- Resumen viejo (la app del celular no sincroniza hace horas): mostrar "hace X h" para no confundir cifras viejas con actuales → `textoFrescura` en Task 3.
- Sin "Plata de antes" este mes (`bolsillos` null): mostrar "Cuadra tu plata en Aria", no $0 → test en Task 3.
- Turno que pasa de medianoche (`fin < ini`) y turno ya terminado hoy: el siguiente es el de mañana → tests en Task 3.
- Sin internet o con un 401 (desvinculado): el widget conserva lo último y dice "sin conexión" / vuelve a pedir vincular → Task 4.
- Descanso (`tipo` con "desc"): no es turno → test en Task 3.

---

### Task 1: Logo dorado y app web v42

**Files:**
- Modify: `icon.svg`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest`, `index.html`, `sw.js`, `js/reportes.js`, `js/app.js` (texto de `vRelojAria`)
- Create: `herramientas/iconos.py` (genera los PNG)

- [ ] Dibujo: fondo `#050302` con esquinas `rx=112`; anillo exterior segmentado (12 arcos) en `#f5b041`; anillo interior fino `#ff8a1f`; núcleo con degradado radial dorado→naranja. Mismo dibujo en SVG y en PIL (dibujado a 4× y reducido con LANCZOS).
- [ ] `python herramientas/iconos.py` → `icon-192.png` y `icon-512.png`. Verificar mirando los PNG.
- [ ] Manifiesto: `background_color` y `theme_color` `#050302`; el SVG con `purpose: "any"` y los PNG con `"any maskable"` (el dibujo deja margen seguro del 10 %).
- [ ] `vRelojAria`: título "Aria en el reloj y el widget"; el texto menciona el widget del celular.
- [ ] Subir versión (v42) y commit.

### Task 2: Función `widget`

**Files:** Create `supabase/functions/widget/index.ts`

**Interfaces:**
- Produces: `POST /functions/v1/widget`, encabezado `x-aria-reloj: <llave hex de 64>`.
  - `{accion:'pedir_codigo', nombre}` → `{vinculado:false, codigo, vence:600}` o `{vinculado:true}` (misma lógica y tabla `nexo_relojes` que `reloj`).
  - `{accion:'resumen'}` → `{vinculado:true, actualizado: ISO|null, resumen: <nexo_avisos.resumen>|null, turnos: [{fecha:'AAAA-MM-DD', ini:'HH:MM', fin:'HH:MM', tipo}]}` con los turnos de hoy a hoy+7, sin los que están en `borrados`, ordenados.
  - Sin vincular → 401 `{vinculado:false}`.

- [ ] Escribir la función copiando el arranque (cliente con llave de servicio, `cors`, `json`, `sha256`) de `reloj/index.ts`.
- [ ] Desplegar con el conector de Supabase (Verify JWT apagado).
- [ ] Probar con curl: sin llave → 401; llave nueva + `pedir_codigo` → código de 6 dígitos; `resumen` → 401 `vinculado:false`.
- [ ] Commit.

### Task 3: Lógica del tablero (Kotlin puro, con pruebas)

**Files:**
- Create: `celular/` (settings, build, gradle.properties, `.gitignore` con `local.properties` y `build/`), `celular/app/src/main/java/co/aria/widget/Tablero.kt`
- Test: `celular/app/src/test/java/co/aria/widget/TableroTest.kt`

**Interfaces:**
- Produces:
  - `data class Turno(val fecha: LocalDate, val ini: LocalTime, val fin: LocalTime, val tipo: String)`
  - `data class Pago(val tarjeta: String, val fecha: LocalDate, val monto: Long)`
  - `fun plataCorta(n: Long): String` → `45000→"45k"`, `136700→"136,7k"`, `1250000→"1,25 M"`, `-5000→"−5k"`
  - `fun plata(n: Long): String` → `312450→"$312.450"`
  - `fun proximoTurno(turnos: List<Turno>, ahora: LocalDateTime): Turno?` (ignora descansos y los ya terminados; `fin < ini` termina al día siguiente)
  - `fun textoTurno(t: Turno?, hoy: LocalDate): String` → `"Turno hoy 6:00 p.m. – 12:00 a.m."`, `"Turno mañana …"`, `"Turno el lun 22 …"`, `"Sin turnos cargados"`
  - `fun proximoPago(pagos: List<Pago>): Pago?` (fecha más cercana)
  - `fun textoPago(p: Pago?, hoy: LocalDate): String` → `"Pagar Nu: $95.000 en 3 días"`, `"… hoy"`, `"… mañana"`, `"Vencido: Nu $95.000"`, `"Sin pagos pendientes"`
  - `fun textoFrescura(actualizado: Instant?, ahora: Instant): String?` → null si < 2 h; `"Datos de hace 5 h"`; `"Datos de hace 2 días"`

- [ ] Escribir `TableroTest` con esos casos (incluye los de Review Focus) y ver que falle.
- [ ] Implementar `Tablero.kt`; `gradle :app:testDebugUnitTest` en verde.
- [ ] Commit.

### Task 4: Widget, vinculación e instalación

**Files:**
- Create: `celular/app/src/main/AndroidManifest.xml`, `Api.kt` (copia del reloj con URL `widget`), `AriaWidget.kt` (`AppWidgetProvider`), `Actualizar.kt` (`CoroutineWorker` periódico 30 min + uno inmediato), `MainActivity.kt` (vincular), `res/layout/widget.xml`, `res/xml/aria_widget_info.xml`, `res/drawable/*` (fondo, botones, ícono vectorial del logo), `res/values/strings.xml`

**Interfaces:**
- Consumes: Task 2 (`resumen`, `pedir_codigo`), Task 3 (todas las funciones de `Tablero.kt`).
- Produces: APK `celular/app/build/outputs/apk/debug/app-debug.apk`, paquete `co.aria.widget`.

- [ ] Guardar la última respuesta buena en SharedPreferences y pintar desde ahí; si falla la red, pintar lo guardado + "sin conexión"; si 401, poner "Abre Aria Widget para vincular".
- [ ] Botones: "Hablar" → `https://montealegrejj.github.io/nexo/#aria?hablar=1`; "Anotar" → `…/#nuevo` (ACTION_VIEW: la app instalada las abre); tocar la hora → actualizar ya.
- [ ] Compilar con `gradle :app:assembleDebug`.
- [ ] Instalar por ADB (Juan acepta la depuración en el celular), vincular (Juan escribe el código), poner el widget y mirar que las cifras coincidan con la app.
- [ ] Commit.

### Task 5: Publicar y dejar al día
- [ ] `git push` (publica la v42).
- [ ] PC: Chrome cambia nombre e ícono solo o se reinstala desde la página.
- [ ] `CLAUDE.md`: sección Estado con la v42, la función `widget` y `celular/`.
