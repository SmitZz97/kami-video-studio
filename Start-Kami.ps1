param(
    [switch]$RenderDemo,
    [switch]$SkipInstall,
    [int]$Port = 3000
)
$ErrorActionPreference = 'Stop'

function Invoke-Step {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command failed (exit $LASTEXITCODE)."
    }
}
Push-Location -LiteralPath $PSScriptRoot
try {
    foreach ($Tool in @('node.exe','npm.cmd','ffmpeg.exe','ffprobe.exe')) {
        if (-not (Get-Command $Tool -ErrorAction SilentlyContinue)) {
            throw "$Tool was not found on PATH. See README.md."
        }
    }
    $NodeVersion = [version]((& node.exe --version).TrimStart('v'))
    if ($NodeVersion -lt [version]'22.12.0') {
        throw 'Node.js 22.12 or newer is required.'
    }
    if (-not $SkipInstall) {
        Invoke-Step -Command 'npm.cmd' -Arguments @('ci')
    }
    Invoke-Step -Command 'npm.cmd' -Arguments @('run','check')
    Invoke-Step -Command 'npm.cmd' -Arguments @('test')
    Invoke-Step -Command 'npm.cmd' -Arguments @('run','build')
    if ($RenderDemo) {
        Invoke-Step -Command 'npm.cmd' -Arguments @('run','render:demo')
    } else {
        $env:PORT = "$Port"
        Invoke-Step -Command 'npm.cmd' -Arguments @('start')
    }
} finally {
    Pop-Location
}
