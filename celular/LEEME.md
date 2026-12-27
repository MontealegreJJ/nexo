# Aria Widget (celular y PhoneBox)

Widget, burbuja, órdenes desde otros aparatos y, en el celular del PhoneBox, dos aplausos y "Hola Aria".

## Compilar
Con el JDK de Android Studio y Gradle 8.11.1: `gradle :app:testDebugUnitTest :app:assembleDebug` dentro de `celular/`.

"Hola Aria" necesita el modelo de voz, que no está en el repositorio porque pesa 40 MB: baja `vosk-model-small-es-0.42.zip`
de https://alphacephei.com/vosk/models y deja lo que trae adentro en `app/src/main/assets/vosk-es/` (que quede `vosk-es/am`,
`vosk-es/conf`…). Sin él la app compila y funciona igual, solo con los aplausos. En el PC se pone con `pc/instalar-vosk.ps1`.
