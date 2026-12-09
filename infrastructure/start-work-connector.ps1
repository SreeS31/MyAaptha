$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$statePath = Join-Path $projectRoot '.tools/private/work-connector.dpapi'
if (-not (Test-Path -LiteralPath $statePath)) { throw 'Pair first: python infrastructure/remote_work_connector.py pair' }
$pythonPath = (Get-Command python -ErrorAction Stop).Source
$scriptPath = Join-Path $PSScriptRoot 'remote_work_connector.py'
$logPath = Join-Path $projectRoot '.tools/private/work-connector.log'
$errorPath = Join-Path $projectRoot '.tools/private/work-connector-error.log'
$process = Start-Process -FilePath $pythonPath -ArgumentList @('"' + $scriptPath + '"', 'run') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $logPath -RedirectStandardError $errorPath -PassThru
Start-Sleep -Milliseconds 500
$process.Refresh()
if ($process.HasExited) { throw 'Connector did not stay running. Check .tools/private/work-connector-error.log; no task was marked completed.' }
Write-Output "Work connector started (process $($process.Id)). Keep this computer awake. Use Work chat to check its heartbeat or disconnect it."
