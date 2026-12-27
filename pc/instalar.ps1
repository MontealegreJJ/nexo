# Compila e instala Aria para el PC en C:\Users\<usuario>\AriaWidget. No descarga nada: usa el csc.exe de Windows
# y las DLL de WebView2 (firmadas por Microsoft) que ya trae el complemento de Teams.
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:USERPROFILE 'AriaWidget'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
New-Item -ItemType Directory -Force $dest | Out-Null
$exe = Join-Path $dest 'AriaWidget.exe'
Get-Process AriaWidget -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force
Start-Sleep -Milliseconds 800
if (-not (Test-Path "$dest\WebView2Loader.dll")) {
  $teams = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\TeamsMeetingAdd-in\*\x64\Microsoft.Web.WebView2.WinForms.dll" | Sort-Object LastWriteTime | Select-Object -Last 1
  if (-not $teams) { throw 'No encontre las DLL de WebView2 en este PC.' }
  $d = $teams.DirectoryName
  foreach ($f in "$d\Microsoft.Web.WebView2.Core.dll", "$d\Microsoft.Web.WebView2.WinForms.dll", "$d\runtimes\win-x64\native\WebView2Loader.dll") {
    $s = Get-AuthenticodeSignature $f
    if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw "Sin firma de Microsoft: $f" }
    Copy-Item $f $dest -Force
  }
}
Copy-Item "$aqui\..\herramientas\aria.ico" $dest -Force
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$exe" "/win32icon:$dest\aria.ico" "/r:$dest\Microsoft.Web.WebView2.Core.dll" "/r:$dest\Microsoft.Web.WebView2.WinForms.dll" "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationClient.dll" "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationTypes.dll" "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\WindowsBase.dll" /r:System.Web.Extensions.dll /r:Microsoft.CSharp.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Security.dll "$aqui\AriaWidget.cs" "$aqui\Control.cs" "$aqui\Audio.cs" "$aqui\Aplausos.cs" "$aqui\PhoneBox.cs" "$aqui\Ia.cs" "$aqui\Claves.cs" "$aqui\Descargas.cs" "$aqui\Nomina.cs" "$aqui\Copias.cs" "$aqui\Presencia.cs" "$aqui\Palabra.cs"
if ($LASTEXITCODE) { throw 'No compilo' }
"Listo: $exe"
