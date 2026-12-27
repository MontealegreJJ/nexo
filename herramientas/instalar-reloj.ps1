# Vincula el reloj con este PC (si hace falta) y le instala Aria. El codigo de 6 numeros lo escribe Juan.
# En el reloj: Ajustes > Opciones de desarrollador > Depuracion inalambrica > Vincular dispositivo nuevo.
param([int]$Espera = 180)
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
$apk = Join-Path $PSScriptRoot '..\reloj\app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { 'No encuentro la app compilada del reloj.'; exit 1 }
function Find-Watch($tipo) {
  foreach ($l in (& $adb mdns services)) { if ($l -match "$tipo\S*\s+(\d+\.\d+\.\d+\.\d+:\d+)") { return $Matches[1] } }
}
function Get-Watch {
  foreach ($l in (& $adb devices)) {
    if ($l -match '^(\S+)\s+device$') { $s = $Matches[1]; if ((& $adb -s $s shell getprop ro.build.characteristics) -match 'watch') { return $s } }
  }
}
$reloj = Get-Watch
if (-not $reloj) {
  'En el reloj abre: Depuracion inalambrica > Vincular dispositivo nuevo. Deja esa pantalla abierta.'
  $fin = (Get-Date).AddSeconds($Espera); $par = $null
  while (-not $par -and (Get-Date) -lt $fin) { $par = Find-Watch '_adb-tls-pairing'; if (-not $par) { Start-Sleep -Seconds 1 } }
  if (-not $par) { 'No vi el reloj. Revisa que este en el mismo wifi y vuelve a intentarlo.'; exit 1 }
  "Reloj encontrado. Escribe aqui el codigo de 6 numeros que muestra y toca Enter:"
  & $adb pair $par
  for ($i = 0; $i -lt 15 -and -not $reloj; $i++) {
    Start-Sleep -Seconds 1
    $reloj = Get-Watch
    if (-not $reloj) { $con = Find-Watch '_adb-tls-connect'; if ($con) { & $adb connect $con | Out-Null } }
  }
}
if (-not $reloj) { 'Quedo sin conectar. Vuelve a correr este comando.'; exit 1 }
'Instalando Aria en el reloj...'
& $adb -s $reloj install -r $apk
& $adb -s $reloj shell dumpsys package co.aria.reloj | Select-String 'versionName' | Select-Object -First 1
