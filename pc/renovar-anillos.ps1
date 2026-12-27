# Mantiene al dia los anillos de Claude del PhoneBox (el uso del plan de Claude Code).
# PhoneBox los lee con un permiso que vence cada 8 horas y que solo renueva Claude Code de la terminal.
# Cada 15 minutos le pregunta a PhoneBox si ya se vencio (gratis) y, solo si es asi, le manda un saludo corto a Claude.
# No lee ni guarda ninguna llave. Lo que hizo queda en anillos.log, al lado de este archivo.
#   renovar-anillos.ps1 -Instalar   crea la tarea de Windows "Aria - anillos de Claude"
#   renovar-anillos.ps1 -Quitar     la borra
param([switch]$Instalar, [switch]$Quitar, [switch]$Forzar, [string]$Base = 'http://127.0.0.1:8765', [string]$Claude = "$env:USERPROFILE\.local\bin\claude.exe", [string]$Carpeta = "$env:USERPROFILE\AriaWidget")
$tarea = 'Aria - anillos de Claude'
if ($Quitar) { Unregister-ScheduledTask -TaskName $tarea -Confirm:$false; 'Tarea borrada.'; exit }
if ($Instalar) {
  $destino = Join-Path $Carpeta 'renovar-anillos.ps1'
  if ($PSCommandPath -ne $destino) { Copy-Item $PSCommandPath $destino -Force }
  # conhost --headless: sin ventana, ni siquiera un parpadeo
  $accion = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$destino`"" -WorkingDirectory $Carpeta
  $cuando = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
  $como = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $tarea -Action $accion -Trigger $cuando -Settings $como -Description 'Renueva el permiso con que el PhoneBox lee el uso del plan de Claude. La creo Claude el 27 dic 2026 a pedido de Juan.' -Force | Select-Object TaskName, State
  exit
}
$log = Join-Path $Carpeta 'anillos.log'; $marca = Join-Path $Carpeta 'anillos.ultimo'
function Write-Log($t) { Add-Content -Path $log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $t" -Encoding UTF8; if ((Get-Item $log).Length -gt 100KB) { Get-Content $log -Tail 200 | Set-Content "$log.t" -Encoding UTF8; Move-Item "$log.t" $log -Force } }
function Get-Claude { ((Invoke-RestMethod "$Base/api/quotas" -TimeoutSec 10).providers | Where-Object { $_.id -eq 'claude' }) }
try { $c = Get-Claude } catch { exit } # PhoneBox apagado: no hay nada que renovar
if (-not $Forzar -and $c.error -notmatch 'expired') { exit }
# si un intento no sirvio (por ejemplo, hay que volver a entrar a la cuenta), espera 2 horas para no gastar de mas
if (-not $Forzar -and (Test-Path $marca) -and ((Get-Date) - (Get-Item $marca).LastWriteTime).TotalHours -lt 2) { exit }
Set-Content -Path $marca -Value (Get-Date -Format s)
$vacia = Join-Path $Carpeta 'vacia'; New-Item -ItemType Directory -Force $vacia | Out-Null; Set-Location $vacia # sin proyecto: el saludo sale mas barato
$r = ('' | & $Claude -p 'Responde solo: ok' --model haiku --strict-mcp-config --no-session-persistence --tools '""' | Out-String).Trim()
try { Invoke-RestMethod "$Base/api/refresh" -Method Post -TimeoutSec 10 | Out-Null } catch { }
Start-Sleep -Seconds 6
try { $c = Get-Claude } catch { }
if ($c.error) { Write-Log "sigue sin funcionar: $($c.error) (Claude dijo: $($r.Substring(0, [Math]::Min(80, $r.Length))))" }
else { Remove-Item $marca -ErrorAction SilentlyContinue; Write-Log ('renovado: ' + (($c.limits | ForEach-Object { "$($_.label) $($_.percent)%" }) -join ', ')) }
