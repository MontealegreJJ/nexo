# Aria en el reloj (Galaxy Watch8, Wear OS)

App pequeña de Wear OS para hablarle a Aria desde el reloj. Tocas **Hablar** (o el mosaico "Hablar con Aria"), dictas, y Aria responde en la pantalla y en voz alta, aunque el celular esté guardado.

## Cómo funciona
- El reloj dicta con su propio reconocimiento de voz (español de Colombia) y manda el texto a la función **`reloj`** de Supabase (`supabase/functions/reloj`).
- Esa función es "Aria en la nube": usa Gemini (o Claude si el cerebro está en Claude) con herramientas que escriben directo en `nexo_datos`: anotar gastos e ingresos, préstamos, recordatorios (con su aviso al celular), tareas, plata (del resumen que sube la app), el día, buscar movimientos, clima, memoria y reportar fallas. Lo que anota lleva `id` y `_m`, y el celular lo junta solo al sincronizar.
- Desde el reloj **no** se pagan tarjetas, ni se abonan deudas, ni se cuadra la plata: eso sigue en el celular.
- **Vincular:** la primera vez el reloj crea su propia llave (se queda en el reloj; el servidor solo guarda su huella) y muestra un código de 6 números. Ese código se escribe en la app del celular: **Ajustes → Aria en el reloj**. Vence en 10 minutos.

## Compilar e instalar (para Claude Code en el PC de Juan)
Primero `git pull` en `J:\Escritorio\ARIA`.

1. **Herramientas.** Hace falta JDK 17 y el Android SDK (plataforma 35, build-tools y platform-tools con `adb`). Lo más fácil es Android Studio, que trae todo. Revisa qué hay (`where adb`, `where java`, carpeta `%LOCALAPPDATA%\Android\Sdk`). Si falta Android Studio, pregúntale a Juan antes de instalarlo (`winget install Google.AndroidStudio`) y luego ábrelo una vez para que baje el SDK.
2. **Gradle.** El proyecto no trae el wrapper (`gradlew`). Ábrelo en Android Studio (carpeta `reloj`) y deja que sincronice, o con Gradle instalado corre `gradle wrapper --gradle-version 8.11.1` dentro de `reloj`. Crea `reloj/local.properties` con `sdk.dir=` apuntando al SDK si hace falta (no se sube a git).
3. **Compilar:** en `reloj`, `gradlew.bat assembleDebug` → `app\build\outputs\apk\debug\app-debug.apk`. Si las versiones de `build.gradle.kts` chocan con lo instalado, súbelas (AGP, Kotlin, tiles, protolayout) hasta que compile; no cambies la lógica sin necesidad.
4. **Reloj en modo desarrollador** (lo hace Juan en el reloj):
   - Ajustes → Acerca del reloj → Software → tocar **Versión del software** 5 veces.
   - Ajustes → Opciones de desarrollador → activar **Depuración ADB** y **Depuración inalámbrica** (reloj y PC en el mismo Wi-Fi).
   - En Depuración inalámbrica → **Vincular nuevo dispositivo**: muestra IP:puerto y un código.
5. **Conectar e instalar:**
   - `adb pair IP:PUERTO_DE_VINCULAR` → el código de vinculación lo escribe **Juan** cuando adb lo pida (Claude no escribe códigos).
   - `adb connect IP:PUERTO` (el puerto que sale en la pantalla principal de Depuración inalámbrica, distinto al de vincular).
   - `adb devices` y luego `adb -s IP:PUERTO install -r app\build\outputs\apk\debug\app-debug.apk`.
6. **Vincular con la cuenta:** abrir Aria en el reloj → sale un código → en el celular, Aria → Ajustes → **Aria en el reloj** → escribirlo → Vincular. El reloj dice "Listo, jefe".
7. **Accesos rápidos** (opcionales, en el reloj): agregar el mosaico **Hablar con Aria** (deslizar a los mosaicos → + ); y Ajustes → Funciones avanzadas → Personalizar botones → **Pulsar dos veces** el botón de inicio → Aria.
8. Al terminar, se puede apagar la Depuración ADB en el reloj.

## Si algo falla
- "Este reloj no tiene dictado por voz": instalar/activar el dictado de Google en el reloj, o revisar que la app tenga permiso de micrófono.
- No habla en voz alta: Ajustes del reloj → Accesibilidad → Texto a voz → idioma español.
- Errores de la nube: se ven en Supabase → Edge Functions → `reloj` → Logs. También se pueden reportar diciéndole a Aria "está fallando…".
