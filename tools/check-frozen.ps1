# =====================================================================
# YRUI 冻结件门禁：核对"谁都不许悄悄改"的文件有没有被动过
#   · 登记表 tools\frozen.config.json：path + sha256 + why
#   · 不符即红，并直接说出"这一份是谁的地盘、要动先找谁"
#   · 合法改动后重新登记：tools\check-frozen.ps1 -Update
#   · 只看登记表里列的文件，不做全仓冻结——全仓冻结等于谁也别干活
# 退出码：0 全符 / 1 有文件变了 / 2 登记表缺失或读坏（配置问题，不是代码问题）
# 加一份进来：先把 path 与 why 写进登记表（sha256 留空也行），再跑 -Update 补指纹。
# =====================================================================
[CmdletBinding()]
param(
    [switch]$Update,
    [switch]$List
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) {
    $root = (Get-Location).Path
}
$cfgPath = Join-Path $root 'tools\frozen.config.json'

Write-Host ''
Write-Host "YRUI 冻结件门禁　根目录：$root"
Write-Host ('-' * 62)

if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "  登记表不在：$cfgPath" -ForegroundColor Red
    Write-Host '  没有登记表就无从比对。先建一份，或把这一环从 check-all 里摘掉。' -ForegroundColor Red
    exit 2
}

try {
    $cfg = [System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
}
catch {
    Write-Host "  登记表读坏了：$($_.Exception.Message)" -ForegroundColor Red
    exit 2
}

$files = @($cfg.files | Where-Object { $_ -and $_.path })
if ($files.Count -eq 0) {
    Write-Host '  登记表里一份文件都没列：这一环等于没跑。' -ForegroundColor Yellow
    Write-Host '  要么加几份进来，要么把这一环从 check-all 里摘掉——留着空转比不跑更糟。' -ForegroundColor Yellow
    exit 0
}

function Get-Sha256([string]$full) {
    return (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLowerInvariant()
}

# -List：只把登记了什么打出来，不比对
if ($List) {
    foreach ($f in $files) {
        $full = Join-Path $root $f.path
        $now = if (Test-Path -LiteralPath $full) { Get-Sha256 $full } else { '(文件不在)' }
        Write-Host ("  {0}`n     期望 {1}`n     现在 {2}`n     {3}" -f $f.path, $f.sha256, $now, $f.why)
    }
    Write-Host ''
    Write-Host "共登记 $($files.Count) 份。" -ForegroundColor Cyan
    exit 0
}

# -Update：重算全部指纹并写回（合法改动后的登记动作）
# 只在原文里换指纹，不整份重写：登记表里那些中文说明与注释得原样留着，
# 运维要用眼睛读它，ConvertTo-Json 会把中文全转成 \uXXXX。
if ($Update) {
    $missing = New-Object System.Collections.Generic.List[string]
    $text = [System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8)
    foreach ($f in $files) {
        $full = Join-Path $root $f.path
        if (-not (Test-Path -LiteralPath $full)) {
            $missing.Add($f.path)
            continue
        }
        $sha = Get-Sha256 $full
        $pat = '("path"\s*:\s*"' + [regex]::Escape($f.path) + '"\s*,\s*"sha256"\s*:\s*")[0-9a-fA-F]*(")'
        $text = [regex]::Replace($text, $pat, ('${1}' + $sha + '${2}'))
    }
    if ($missing.Count -gt 0) {
        Write-Host ('  这些登记的文件不在了，先处理掉再登记：' + ($missing -join '、')) -ForegroundColor Red
        exit 1
    }
    [System.IO.File]::WriteAllText($cfgPath, $text, (New-Object Text.UTF8Encoding($false)))
    Write-Host "  已重新登记 $($files.Count) 份的指纹。" -ForegroundColor Green
    Write-Host '  这次登记就是一次"我确认改过并接受"的签字——提交时把登记表一起带上。' -ForegroundColor Green
    exit 0
}

# 正常比对
$bad = New-Object System.Collections.Generic.List[object]
$skip = New-Object System.Collections.Generic.List[string]
foreach ($f in $files) {
    $full = Join-Path $root $f.path
    if (-not (Test-Path -LiteralPath $full)) {
        $skip.Add($f.path)
        continue
    }
    $now = Get-Sha256 $full
    if ($f.sha256 -and ($now -ne ([string]$f.sha256).ToLowerInvariant())) {
        $bad.Add([pscustomobject]@{ Path = $f.path; Why = $f.why })
    }
}

if ($skip.Count -gt 0) {
    Write-Host ('  跳过（文件不在，多半是闭源目录没进这份克隆）：' + ($skip -join '、')) -ForegroundColor Yellow
}

if ($bad.Count -eq 0) {
    Write-Host "冻结件门禁通过：$($files.Count) 份登记文件全符。" -ForegroundColor Green
    exit 0
}

Write-Host "冻结件被动过：$($bad.Count) 份不符——" -ForegroundColor Red
foreach ($b in $bad) {
    Write-Host ("  ✗ " + $b.Path) -ForegroundColor Red
    if ($b.Why) {
        Write-Host ("     " + $b.Why) -ForegroundColor Yellow
    }
}
Write-Host '  这不是"格式不对"那类小事：这些文件是多处共用的地基，悄悄改一处，' -ForegroundColor Yellow
Write-Host '  别处的现象往往隔很久才冒出来，还很难查。' -ForegroundColor Yellow
Write-Host '  确实要改：改完跑 tools\check-frozen.ps1 -Update 重新登记，' -ForegroundColor Yellow
Write-Host '  把登记表跟代码一起提交——那次登记就是签字。' -ForegroundColor Yellow
exit 1