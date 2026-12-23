# Only stop the local listener launched by this project's Python runtime.
$ErrorActionPreference = "Stop"
$listener = Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 8000 -ErrorAction SilentlyContinue
if (!$listener) {
    Write-Host "BrailleVision is not running."
    exit 0
}
$server = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
$runtime = Join-Path $PSScriptRoot ".runtime\py\"
if (!$server.ExecutablePath -or !$server.ExecutablePath.StartsWith($runtime, [StringComparison]::OrdinalIgnoreCase) -or
    $server.CommandLine -notmatch '\s-m\s+backend\.app\s*$') {
    throw "Port 8000 is occupied by another process. Nothing was stopped."
}
Stop-Process -Id $server.ProcessId
Write-Host "BrailleVision stopped."
