[CmdletBinding()]
param(
    [string]$AssetZip,
    [string]$OutputDirectory = (Join-Path (Get-Location) 'KAMI-review-output'),
    [string]$ModelPath,
    [switch]$SkipVideo,
    [switch]$SkipVoice,
    [ValidateSet('ru_larisa','ru_zhadyra','ru_zara')]
    [string]$SelectVoice,
    [switch]$NoPrompt
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
if ($SkipVideo -and $SkipVoice -and -not $SelectVoice) {
    throw 'Select a task. Remove one of the two Skip switches.'
}
if (-not $SkipVideo -and -not $SelectVoice) {
    if (-not $AssetZip -or -not (Test-Path -LiteralPath $AssetZip -PathType Leaf)) {
        throw 'Specify -AssetZip with the path to KAMI_Imagination_assets.zip, or use -SkipVideo.'
    }
    $AssetZip = (Resolve-Path -LiteralPath $AssetZip).Path
}
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$voices = Join-Path $OutputDirectory 'voices'
$venv = Join-Path $OutputDirectory '.venv'
$python = Join-Path $venv 'Scripts\python.exe'
$scriptDirectory = $PSScriptRoot

function Invoke-Checked {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code ${LASTEXITCODE}: $Executable"
    }
}

function Refresh-Path {
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$env:Path;$machine;$user"
}

function Install-FreeTool {
    param([string]$Package)
    $winget = Get-Command 'winget.exe' -ErrorAction SilentlyContinue
    if (-not $winget) {
        throw "winget is missing. Install $Package from its official publisher and run again."
    }
    Invoke-Checked -Executable $winget.Source -Arguments @(
        'install', '--id', $Package, '--exact', '--source', 'winget',
        '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'
    )
    Refresh-Path
}

function Find-Python311 {
    $launcher = Get-Command 'py.exe' -ErrorAction SilentlyContinue
    if ($launcher) {
        try {
            $executable = & $launcher.Source -3.11 -c 'import sys; print(sys.executable)' 2>$null
            if ($LASTEXITCODE -eq 0 -and $executable -and (Test-Path -LiteralPath $executable)) {
                return $executable
            }
        } catch {
            # The launcher exists but Python 3.11 has not been installed yet.
        }
    }
    $paths = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python311\python.exe'),
        (Join-Path $env:ProgramFiles 'Python311\python.exe')
    )
    foreach ($candidate in $paths) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

if ($SelectVoice) {
    if (-not (Test-Path -LiteralPath $python)) { throw 'Run the auditions first using the same output directory.' }
    Invoke-Checked -Executable $python -Arguments @(
        (Join-Path $scriptDirectory 'voice_review.py'), '--out', $voices, '--select', $SelectVoice
    )
    return
}

if (-not (Test-Path -LiteralPath $python)) {
    $basePython = Find-Python311
    if (-not $basePython) {
        Install-FreeTool 'Python.Python.3.11'
        $basePython = Find-Python311
    }
    if (-not $basePython) { throw 'Python 3.11 was not found after installation. Reopen PowerShell and retry.' }
    Invoke-Checked -Executable $basePython -Arguments @('-m', 'venv', $venv)
}

if (-not $SkipVideo) {
    if (-not (Get-Command 'ffmpeg.exe' -ErrorAction SilentlyContinue) -or
        -not (Get-Command 'ffprobe.exe' -ErrorAction SilentlyContinue)) {
        Install-FreeTool 'Gyan.FFmpeg'
    }
    $ffmpeg = (Get-Command 'ffmpeg.exe').Source
    $ffprobe = (Get-Command 'ffprobe.exe').Source
    Invoke-Checked -Executable $python -Arguments @('-m','pip','install','Pillow==12.0.0')
    Invoke-Checked -Executable $python -Arguments @(
        (Join-Path $scriptDirectory 'render_review.py'),
        $AssetZip,
        (Join-Path $scriptDirectory 'Imagination_Music_15s.wav'),
        (Join-Path $OutputDirectory 'LV_Imagination_KAMI_Visual_Review.mp4'),
        '--ffmpeg', $ffmpeg, '--ffprobe', $ffprobe
    )
}

if (-not $SkipVoice) {
    $fromOfficialSource = -not $ModelPath
    if (-not $ModelPath) {
        $models = Join-Path $OutputDirectory 'models'
        New-Item -ItemType Directory -Path $models -Force | Out-Null
        $ModelPath = Join-Path $models 'v5_cis_base.pt'
    } else {
        $ModelPath = [IO.Path]::GetFullPath($ModelPath)
    }
    if (-not (Test-Path -LiteralPath $ModelPath -PathType Leaf)) {
        if (-not $fromOfficialSource) { throw 'The supplied -ModelPath does not exist.' }
        $part = "$ModelPath.partial"
        try {
            Invoke-WebRequest -UseBasicParsing -Uri 'https://models.silero.ai/models/tts/ru/v5_cis_base.pt' -OutFile $part
            if ((Get-Item -LiteralPath $part).Length -lt 1000000) { throw 'Incomplete Silero model download.' }
            Move-Item -LiteralPath $part -Destination $ModelPath -Force
        } finally {
            if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part -Force }
        }
    }
    (Get-FileHash -LiteralPath $ModelPath -Algorithm SHA256).Hash |
        Set-Content -LiteralPath (Join-Path $OutputDirectory 'silero-model-sha256.txt') -Encoding ASCII
    Invoke-Checked -Executable $python -Arguments @(
        '-m', 'pip', 'install', 'torch==2.8.0', '--index-url', 'https://download.pytorch.org/whl/cpu'
    )
    Invoke-Checked -Executable $python -Arguments @(
        (Join-Path $scriptDirectory 'voice_review.py'), '--out', $voices,
        '--model', $ModelPath, '--scenario', (Join-Path $scriptDirectory 'Silero_Review.json')
    )
    $listener = Join-Path $voices 'Listen.html'
    Write-Host "Open to compare voices: $listener"
    if (-not $NoPrompt) {
        Start-Process $listener
        $choice = Read-Host 'After listening, enter ru_larisa, ru_zhadyra, ru_zara, or press Enter to decide later'
        if ($choice) {
            Invoke-Checked -Executable $python -Arguments @(
                (Join-Path $scriptDirectory 'voice_review.py'), '--out', $voices, '--select', $choice
            )
        }
    }
}
