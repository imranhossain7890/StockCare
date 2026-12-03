@echo off
cd /d "%~dp0"
set OPTIMASN_CLEAN=1
set NODE_ENV=production
for /f "tokens=2*" %%a in ('reg query "HKLM\Software\OptimaSN" /v BackupDir 2^>nul') do set "OPTIMASN_BACKUP=%%b"
"%~dp0runtime\node.exe" "%~dp0tunnel\guard.js"
"%~dp0runtime\node.exe" server.js
