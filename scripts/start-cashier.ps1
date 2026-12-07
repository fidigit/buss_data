param([int]$Port = 18082)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:HOST = '127.0.0.1'
$env:PORT = "$Port"
$previous = $env:MYSQL_PASSWORD
try {
    if (!$previous -and !(Test-Path '.env' -PathType Leaf)) {
        $secret = Read-Host 'MySQL password (hidden)' -AsSecureString
        $env:MYSQL_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
    }
    $backend = Start-Process -FilePath (Get-Command node).Source -ArgumentList '--env-file-if-exists=.env','server.mjs' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -PassThru
    Start-Sleep -Seconds 2
    if ($backend.HasExited) { throw 'Backend startup failed. Check the port and build.' }
    Invoke-RestMethod "http://127.0.0.1:$Port/api/health" | Out-Null
    Write-Host "Backend running in background (PID $($backend.Id)). You can close this window."
} finally {
    $env:MYSQL_PASSWORD = $previous
    if ($secret) { $secret.Dispose() }
}


