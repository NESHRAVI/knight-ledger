# Knight Ledger launcher: started by the desktop knight shortcut.
# Starts the web server if it is not already running, then opens the dashboard in the browser.
$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot
# Same host the dev server binds to (package.json "dev": -H 127.0.0.1), so it is reachable from this PC only.
$url = "http://127.0.0.1:3000"

function Test-Up {
  try { (Invoke-WebRequest "$url/api/health" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}

if (-not (Test-Up)) {
  # Minimized window: close it to stop the server.
  Start-Process cmd.exe -ArgumentList "/k title Knight Ledger server && npm run dev" -WorkingDirectory $root -WindowStyle Minimized
  for ($i = 0; $i -lt 90 -and -not (Test-Up); $i++) { Start-Sleep -Seconds 1 }
}

Start-Process $url
