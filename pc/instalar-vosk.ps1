# Pone "Hola Aria" en el PC: Vosk para Windows y su modelo pequeno de espanol (Apache 2.0), en AriaWidget\vosk.
# Si no se le dan los dos .zip, los baja de sus paginas oficiales. En los dos casos comprueba que sean exactamente los revisados el 27 dic 2026.
param([string]$Win, [string]$Modelo)
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:USERPROFILE 'AriaWidget\vosk'
$tmp = Join-Path $env:TEMP ('aria-vosk-' + [guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null
$xs = @(
  @{ f = $Win; u = 'https://github.com/alphacep/vosk-api/releases/download/v0.3.45/vosk-win64-0.3.45.zip'; h = 'f1dcc9cca460630f81ea8f71794f69c80bed6556d2a4e6237b5785e1d2dff34b' },
  @{ f = $Modelo; u = 'https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip'; h = '09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f' })
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$i = 0
foreach ($x in $xs) {
  $i++
  if (-not $x.f) { $x.f = Join-Path $tmp "$i.zip"; Invoke-WebRequest $x.u -OutFile $x.f -UseBasicParsing }
  if ((Get-FileHash $x.f -Algorithm SHA256).Hash -ne $x.h) { throw "No es el archivo revisado: $($x.u)" }
  Expand-Archive $x.f (Join-Path $tmp $i)
}
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $tmp '1\*\*.dll') $dest -Force
if (-not (Test-Path "$dest\modelo")) { Copy-Item (Get-ChildItem (Join-Path $tmp '2') -Directory)[0].FullName "$dest\modelo" -Recurse }
Remove-Item $tmp -Recurse -Force
"Listo: $dest"
