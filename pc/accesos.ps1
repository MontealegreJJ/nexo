# Aria abre sola, oculta, al prender el PC (acceso en el inicio de Windows).
$exe = Join-Path $env:USERPROFILE 'AriaWidget\AriaWidget.exe'
$w = New-Object -ComObject WScript.Shell
foreach ($p in ,(Join-Path ([Environment]::GetFolderPath('Startup')) 'Aria widget.lnk')) {
  $s = $w.CreateShortcut($p)
  $s.TargetPath = $exe
  $s.Arguments = ''
  $s.WorkingDirectory = Split-Path $exe
  $s.IconLocation = $exe
  $s.Description = 'Aria en el PC (oculta)'
  $s.Save()
  "$p -> $(Test-Path $p)"
}
Start-Process $exe
