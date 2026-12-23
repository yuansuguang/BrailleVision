param([switch]$Cpu, [switch]$SkipQwen)
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$runtime = Join-Path $PSScriptRoot ".runtime"
New-Item -ItemType Directory -Force "$runtime\tmp" | Out-Null
$env:TEMP = $env:TMP = "$runtime\tmp"
$env:UV_CACHE_DIR = "$runtime\uv-cache"
$env:UV_PYTHON_INSTALL_DIR = "$runtime\py"
$env:UV_HTTP_TIMEOUT = "180"
$env:npm_config_cache = "$runtime\npm-cache"

function Assert-CommandSuccess {
    if ($LASTEXITCODE -ne 0) { throw "Command failed with exit code $LASTEXITCODE" }
}

function Get-VerifiedFile($Url, $File, $Sha) {
    if (Test-Path -LiteralPath $File) {
        if ((Get-FileHash -LiteralPath $File).Hash -eq $Sha) { return }
        throw "Unexpected checksum for $File. Check it before reinstalling."
    }
    Write-Host "Downloading $File"
    curl.exe -fL --retry 4 -C - $Url -o "$File.part"
    Assert-CommandSuccess
    if ((Get-FileHash -LiteralPath "$File.part").Hash -ne $Sha) { throw "Checksum mismatch for $File.part" }
    Move-Item -LiteralPath "$File.part" -Destination $File
}

$uv = "$runtime\uv-tool\bin\uv.exe"
if (!(Test-Path $uv)) {
    $info = Invoke-RestMethod "https://pypi.org/pypi/uv/0.14.0/json"
    $wheel = $info.urls | Where-Object { $_.filename -like "*win_amd64.whl" }
    Get-VerifiedFile $wheel.url "$runtime\uv.zip" $wheel.digests.sha256
    Expand-Archive -LiteralPath "$runtime\uv.zip" -DestinationPath "$runtime\uv-unpacked" -Force
    New-Item -ItemType Directory -Force "$runtime\uv-tool\bin" | Out-Null
    $exe = Get-ChildItem "$runtime\uv-unpacked" -Recurse -Filter uv.exe | Select-Object -First 1
    Copy-Item -LiteralPath $exe.FullName -Destination $uv
}
if (!(Test-Path ".venv\Scripts\python.exe")) {
    & $uv python install 3.12 --no-bin
    Assert-CommandSuccess
    & $uv venv --python 3.12 .venv
    Assert-CommandSuccess
}
$channel = "cpu"
if (!$Cpu -and (Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue)) { $channel = "cu128" }
& $uv pip install --python .venv\Scripts\python.exe --index "https://download.pytorch.org/whl/$channel" "torch==2.9.1+$channel" "torchvision==0.24.1+$channel"
Assert-CommandSuccess
& $uv pip install --python .venv\Scripts\python.exe -r backend/requirements.txt
Assert-CommandSuccess
& $uv pip check --python .venv\Scripts\python.exe
Assert-CommandSuccess

$node = "node-v22.16.0-win-x64"
if (!(Test-Path "$runtime\$node\npm.cmd")) {
    $base = "https://nodejs.org/dist/v22.16.0"
    $hash = (curl.exe -fsSL "$base/SHASUMS256.txt" | Select-String " $node.zip$").ToString().Split(" ")[0]
    Get-VerifiedFile "$base/$node.zip" "$runtime\$node.zip" $hash
    tar.exe -xf "$runtime\$node.zip" -C $runtime
    Assert-CommandSuccess
}
$env:Path = "$runtime\$node;$env:Path"
npm.cmd ci --no-audit --no-fund
Assert-CommandSuccess
npm.cmd run build
Assert-CommandSuccess

if (!$SkipQwen -and !$env:BRAILLE_QWEN) {
    $dest = Join-Path $PSScriptRoot "models\Qwen3.5-2B"
    New-Item -ItemType Directory -Force $dest | Out-Null
    $meta = Invoke-RestMethod "https://modelscope.cn/api/v1/models/Qwen/Qwen3.5-2B/repo/files?Revision=master"
    foreach ($item in $meta.Data.Files) {
        $name = $item.Path
        if ($name -notmatch '^[A-Za-z0-9_-][A-Za-z0-9_.-]*$' -or $name -eq "README.md") { continue }
        Get-VerifiedFile "https://modelscope.cn/models/Qwen/Qwen3.5-2B/resolve/master/$name" "$dest\$name" $item.Sha256
    }
}
Write-Host "Setup finished. Run start.cmd"
