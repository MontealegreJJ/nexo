# Accesos directos del widget: el del escritorio y el del inicio de Windows (abre solo al prender el PC).
$exe = Join-Path $env:USERPROFILE 'AriaWidget\AriaWidget.exe'
$w = New-Object -ComObject WScript.Shell
foreach ($p in (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Aria widget.lnk'), (Join-Path ([Environment]::GetFolderPath('Startup')) 'Aria widget.lnk')) {
  $s = $w.CreateShortcut($p)
  $s.TargetPath = $exe
  $s.Arguments = ''
  $s.WorkingDirectory = Split-Path $exe
  $s.IconLocation = $exe
  $s.Description = 'Aria: widget del PC'
  $s.Save()
  "$p -> $(Test-Path $p)"
}
Start-Process $exe
