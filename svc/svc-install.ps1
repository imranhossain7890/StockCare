param([string]$AppDir)
$ErrorActionPreference = 'SilentlyContinue'
$task = 'StockCare'
Stop-ScheduledTask -TaskName 'OptimaSN' -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'OptimaSN' -Confirm:$false -ErrorAction SilentlyContinue
$cmd = Join-Path $AppDir 'start-stockcare.cmd'
Stop-ScheduledTask -TaskName $task
Unregister-ScheduledTask -TaskName $task -Confirm:$false
$a = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $cmd + '"') -WorkingDirectory $AppDir
$t = New-ScheduledTaskTrigger -AtStartup
$p = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $task -Action $a -Trigger $t -Principal $p -Settings $s -Description 'StockCare server (background, starts with Windows)' | Out-Null
Start-ScheduledTask -TaskName $task
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 2
  try { $r = Invoke-WebRequest -Uri 'http://localhost:4015/login' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { break } } catch {}
}