$ErrorActionPreference = 'SilentlyContinue'
Stop-ScheduledTask -TaskName 'StockCare'
$dir = Split-Path -Parent $PSScriptRoot
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($dir, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 1
Stop-ScheduledTask -TaskName 'OptimaSN' -ErrorAction SilentlyContinue