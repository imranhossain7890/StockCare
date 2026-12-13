param([string]$AppDir, [string]$BackupDir)
$ErrorActionPreference = 'SilentlyContinue'

# Firewall: LAN-only web access, direct 4015 blocked (same as the original setup)
Remove-NetFirewallRule -DisplayName 'StockCare Web (LAN only)'
Remove-NetFirewallRule -DisplayName 'StockCare block direct 4015'
New-NetFirewallRule -DisplayName 'StockCare Web (LAN only)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 80,443,4015,4016 -RemoteAddress '10.0.0.0/8','172.16.0.0/12','192.168.0.0/16' -Profile Any | Out-Null

# Backup task: every 4 hours
New-Item -ItemType Directory -Force $BackupDir | Out-Null
$node = Join-Path $AppDir 'runtime\node.exe'
$js   = Join-Path $AppDir 'tunnel\backup.js'
Unregister-ScheduledTask -TaskName 'StockCare-Backup' -Confirm:$false
$a = New-ScheduledTaskAction -Execute $node -Argument ('"' + $js + '" "' + $BackupDir + '"') -WorkingDirectory $AppDir
$t = New-ScheduledTaskTrigger -Once -At '02:00' -RepetitionInterval (New-TimeSpan -Hours 4) -RepetitionDuration (New-TimeSpan -Days 3650)
$p = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -Hidden -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'StockCare-Backup' -Action $a -Trigger $t -Principal $p -Settings $s | Out-Null

# Main server task (starts at boot, runs as SYSTEM) - existing script
& (Join-Path $AppDir 'svc\svc-install.ps1') -AppDir $AppDir

Unregister-ScheduledTask -TaskName 'OptimaSN-Backup' -Confirm:$false -ErrorAction SilentlyContinue
Remove-NetFirewallRule -DisplayName 'OptimaSN Web (LAN only)','OptimaSN block direct 4015' -ErrorAction SilentlyContinue
