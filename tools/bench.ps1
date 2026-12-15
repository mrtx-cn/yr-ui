<#
.SYNOPSIS
    性能回归门禁：无头跑 dev\perf-probe.html，把页面上的数字抓下来，与基线比。

.DESCRIPTION
    性能基线（docs\性能基线.md 第六节与 6.1）要求"不许拍脑袋"：数字必须是量出来的，
    且与上一版比劣化超过阈值要判失败。这个脚本就是那条门禁的执行者。

    做法：用本机 Edge 的 --dump-dom 打开 perf-probe 的各个场景，从结果表里按指标名取值，
    写一份 JSON 流水，再与 tools\bench-baseline.json 逐项比对。

    为什么要 --dump-dom 而不是读控制台：与 shot.ps1 同源的坑——GUI 子程序用 & 调不等进程，
    必须 Start-Process -Wait 并把输出重定向到文件再读。

    帧类指标（平均/p50/p95/最大/掉帧率/采样帧数）**不进无头门禁**：无头与后台标签页会把
    requestAnimationFrame 掐到每秒一两帧，量出来的数字没有意义。它们在输出里只作记录。

.PARAMETER Update
    把本次结果写成新的基线（tools\bench-baseline.json）。发版时用。

.PARAMETER EdgePath
    指定浏览器可执行文件，不给就按 tools\shot.config.json 的 edgeCandidates 依次找。

.PARAMETER Baseline
    换一份基线比对（默认 tools\bench-baseline.json，见配置）。试跑、或想跟另一台机器的基线比时用。

.PARAMETER Quiet
    少打几行（只打结果与失败项）。

.EXAMPLE
    powershell -File tools\bench.ps1 -Update      # 采一次，成为基线
    powershell -File tools\bench.ps1              # 与基线比，劣化 >10% 返回 1

.NOTES
    退出码：0 全部在阈值内 / 1 有指标劣化超阈值或采集失败。
#>
param(
    [switch]$Update,
    [string]$EdgePath = '',
    [string]$Baseline = '',
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cfgPath = Join-Path $repoRoot 'tools\bench.config.json'

function Resolve-AbsPath([string]$Base, [string]$Path) {
    if ([IO.Path]::IsPathRooted($Path)) { return [IO.Path]::GetFullPath($Path) }
    return [IO.Path]::GetFullPath((Join-Path $Base $Path))
}

function Expand-EnvVars([string]$Path) {
    return [Environment]::ExpandEnvironmentVariables($Path)
}

function Read-JsonConfig([string]$Path) {
    return [IO.File]::ReadAllText($Path, [Text.Encoding]::UTF8) | ConvertFrom-Json
}

if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = Read-JsonConfig $cfgPath
# -Baseline 只改基线位置，便于试跑或对比另一份基线，不影响默认配置
if ($Baseline) { $cfg.baseline = $Baseline }

# 浏览器候选与公共参数复用 shot.config.json，避免两处维护同一个路径列表
$shotCfgPath = Resolve-AbsPath $repoRoot $cfg.browserConfig
if (-not (Test-Path -LiteralPath $shotCfgPath)) {
    Write-Host "找不到浏览器配置：$shotCfgPath" -ForegroundColor Red
    exit 1
}
$shotCfg = Read-JsonConfig $shotCfgPath

$exe = ''
if ($EdgePath) {
    $exe = Resolve-AbsPath $repoRoot $EdgePath
    if (-not (Test-Path -LiteralPath $exe)) {
        Write-Host "找不到浏览器：$exe" -ForegroundColor Red
        exit 1
    }
} else {
    foreach ($candidate in @($shotCfg.edgeCandidates)) {
        if (-not $candidate) { continue }
        $probe = Resolve-AbsPath $repoRoot (Expand-EnvVars $candidate)
        if (Test-Path -LiteralPath $probe) { $exe = $probe; break }
    }
}
if (-not $exe) {
    Write-Host '找不到 Edge：请改 tools\shot.config.json 的 edgeCandidates，或用 -EdgePath 指定。' -ForegroundColor Red
    exit 1
}

$pagePath = Resolve-AbsPath $repoRoot $cfg.page
if (-not (Test-Path -LiteralPath $pagePath)) {
    Write-Host "找不到探针页：$pagePath" -ForegroundColor Red
    exit 1
}
$pageUrl = 'file:///' + ($pagePath -replace '\\', '/')

# 版本从组包配置读，跟产物上的 banner 对齐
$verText = 'unknown'
$packCfgPath = Join-Path $repoRoot 'tools\pack.config.json'
if (Test-Path -LiteralPath $packCfgPath) {
    $verText = (Read-JsonConfig $packCfgPath).version
}

function Get-MetricValue([string]$Cell) {
    # 单元格是「21.9 ms」「82 个」「未采到」这种；取不到数字就记 -1（表示没采到，不参与比对）
    $m = [regex]::Match($Cell, '-?\d+(?:\.\d+)?')
    if (-not $m.Success) { return -1 }
    return [double]$m.Value
}

function Invoke-Case([string]$Query) {
    $url = $pageUrl + $Query
    $profileDir = Join-Path $env:TEMP ('yrui-bench-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
    $outFile = Join-Path $env:TEMP ('yrui-bench-out-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')
    $errFile = Join-Path $env:TEMP ('yrui-bench-err-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')

    $argList = @()
    foreach ($a in @($shotCfg.extraArgs)) {
        if ($a -and $a -notlike '--screenshot*') { $argList += $a }
    }
    $argList += @(
        "--user-data-dir=$profileDir"
        "--window-size=1280,900"
        "--virtual-time-budget=$($cfg.waitMs)"
        '--dump-dom'
        $url
    )
    $quoted = @($argList | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } })

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $proc = Start-Process -FilePath $exe -ArgumentList $quoted -PassThru -Wait -NoNewWindow `
            -RedirectStandardOutput $outFile -RedirectStandardError $errFile
    } catch {
        $ErrorActionPreference = $prevEap
        Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue
        throw "启动浏览器失败：$($_.Exception.Message)"
    }
    $ErrorActionPreference = $prevEap

    $html = ''
    if (Test-Path -LiteralPath $outFile) {
        $html = [IO.File]::ReadAllText($outFile, [Text.Encoding]::UTF8)
    }
    $stderr = ''
    if (Test-Path -LiteralPath $errFile) {
        $stderr = [IO.File]::ReadAllText($errFile, [Text.Encoding]::UTF8)
    }
    Remove-Item -LiteralPath $outFile, $errFile -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue

    $m = [regex]::Match($html, '(?s)<tbody id="tbody">(.*?)</tbody>')
    if (-not $m.Success) {
        throw "抓不到结果表（DOM 长度 $($html.Length)）。Edge 输出：$($stderr.Trim())"
    }
    $metrics = [ordered]@{}
    # 原值另存一份：合并多次采样时要靠量纲（带不带 ms）决定取最小还是取最大
    $units = @{}
    foreach ($tr in [regex]::Matches($m.Groups[1].Value, '(?s)<tr>(.*?)</tr>')) {
        $cells = [regex]::Matches($tr.Groups[1].Value, '(?s)<td[^>]*>(.*?)</td>')
        if ($cells.Count -lt 2) { continue }
        # 指标名里带 > 的（掉帧率 >16.7ms）在 DOM 里是 &gt;，不解码会跟基线对不上
        $name = [Net.WebUtility]::HtmlDecode(($cells[0].Groups[1].Value -replace '<[^>]+>', '')).Trim()
        $val = [Net.WebUtility]::HtmlDecode(($cells[1].Groups[1].Value -replace '<[^>]+>', '')).Trim()
        if (-not $name) { continue }
        $metrics[$name] = Get-MetricValue $val
        $units[$name] = $val
    }
    if ($metrics.Count -eq 0) {
        throw '结果表抓到了但一行都没解析出来（页面结构变了？）。'
    }
    return [PSCustomObject]@{ values = $metrics; units = $units }
}

function Merge-Runs([object[]]$Runs) {
    # 同一场景采样多次后合并：耗时类（原值带 ms）取最小，CLS 取最大，其余取首次数值。
    # 为什么要取最小：无头单次测量被机器瞬时负载带得很凶（同一天同一版实测 22～35ms，
    # 差一倍），拿单次判失败等于拿噪声判失败。取最优值才是"这套代码能做到多快"；
    # 真劣化时最优值一样会抬高，所以漏判不了。
    $first = $Runs[0]
    $merged = [ordered]@{}
    foreach ($name in $first.values.Keys) {
        $sel = $null
        foreach ($r in $Runs) {
            if (-not $r.values.Contains($name)) { continue }
            $v = [double]$r.values[$name]
            $raw = [string]$r.units[$name]
            if ($null -eq $sel) { $sel = $v; continue }
            if ($raw -match 'ms') {
                if ($v -lt $sel) { $sel = $v }
            } elseif ($name -like '*CLS*') {
                if ($v -gt $sel) { $sel = $v }
            }
        }
        if ($null -ne $sel) { $merged[$name] = $sel }
    }
    return $merged
}

$cases = [ordered]@{}
$failures = @()

Write-Host ''
Write-Host 'YRUI 性能门禁　根目录：' -NoNewline
Write-Host $repoRoot
Write-Host ('  ' + ('-' * 62))
$repeats = 3
if ($null -ne $cfg.repeats) { $repeats = [int]$cfg.repeats }
if ($repeats -lt 1) { $repeats = 1 }
Write-Host "  基线：$($cfg.baseline)　劣化阈值 $([int]([double]$cfg.regress * 100))%　版本 $verText"
Write-Host "  每场景采样 $repeats 次，耗时取最优（无头单次抖动可达一倍）"
Write-Host ''

foreach ($case in @($cfg.cases)) {
    $query = ([string]$case.query).Replace('{ms}', [string]$cfg.caseMs)
    if (-not $Quiet) { Write-Host "  采集场景 $($case.id) …" -NoNewline }
    $runs = @()
    for ($k = 1; $k -le $repeats; $k++) {
        try {
            $runs += (Invoke-Case $query)
        } catch {
            Write-Host ''
            Write-Host "  [失败] $($case.id) 第 $k 次：$($_.Exception.Message)" -ForegroundColor Red
            break
        }
        if (-not $Quiet) { Write-Host ('.') -NoNewline }
    }
    if ($runs.Count -eq 0) {
        $failures += "$($case.id) 采集失败"
        Write-Host ''
        continue
    }
    $metrics = Merge-Runs $runs
    $cases[$case.id] = $metrics
    if (-not $Quiet) {
        Write-Host (' ' + $metrics.Count + ' 项指标' + $(if ($runs.Count -gt 1) { '（' + $runs.Count + ' 次合并）' } else { '' }))
    }
}

if ($cases.Count -eq 0) {
    Write-Host '一个场景都没采到，退出。' -ForegroundColor Red
    exit 1
}

$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
$record = [ordered]@{
    at    = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    ver   = $verText
    edge  = $exe
    note  = "无头采集，每场景 $repeats 次取最优；帧类指标不进无头门禁（见 tools\bench.config.json 的 ignoreKeys）"
    cases = $cases
}

$outDir = Resolve-AbsPath $repoRoot $cfg.outDir
if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}
$outPath = Join-Path $outDir ($stamp + '.json')
# 换行统一 LF：ConvertTo-Json 在 Windows PowerShell 下带 CRLF，入仓的基线必须跟仓库其余文件一致
$jsonText = ($record | ConvertTo-Json -Depth 6) -replace "`r`n", "`n"
[IO.File]::WriteAllText($outPath, $jsonText, (New-Object Text.UTF8Encoding($false)))
Write-Host "  本次结果：$outPath"
Write-Host ''

$baselinePath = Resolve-AbsPath $repoRoot $cfg.baseline
$gateKeys = @($cfg.gateKeys)
$ignoreKeys = @($cfg.ignoreKeys)

if ($Update) {
    $dir = Split-Path -Parent $baselinePath
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
    [IO.File]::WriteAllText($baselinePath, (($record | ConvertTo-Json -Depth 6) -replace "`r`n", "`n"), (New-Object Text.UTF8Encoding($false)))
    Write-Host "  基线已更新：$baselinePath" -ForegroundColor Green
    Write-Host ''
}

function Get-GateEntry([string]$Name) {
    # gateKeys 的条目可以是纯字符串（用全局阈值），也可以是 {key,abs,rel} 对象。
    # 为什么要 abs：无头下 FCP/LCP 被对齐到帧，88→100 就是一次抖动；主题切换本身 0.1ms 级，
    # 10% 才 0.008ms，比计时器噪声还小。只看百分比等于给噪声判失败。
    foreach ($g in $gateKeys) {
        $k = if ($g -is [string]) { $g } else { [string]$g.key }
        if (-not $k) { continue }
        if ($Name -like ('*' + $k + '*')) { return $g }
    }
    return $null
}

if (Test-Path -LiteralPath $baselinePath) {
    $base = Read-JsonConfig $baselinePath
    $ratio = [double]$cfg.regress
    Write-Host ('  {0,-42} {1,10} {2,10} {3,10}' -f '指标', '基线', '本次', '变化')
    Write-Host ('  ' + ('-' * 76))
    foreach ($id in $cases.Keys) {
        $baseCase = $null
        if ($base.cases -and $base.cases.PSObject.Properties[$id]) {
            $baseCase = $base.cases.PSObject.Properties[$id].Value
        }
        foreach ($name in $cases[$id].Keys) {
            $cur = [double]$cases[$id][$name]
            $baseVal = $null
            if ($baseCase -and $baseCase.PSObject.Properties[$name]) {
                $baseVal = [double]$baseCase.PSObject.Properties[$name].Value
            }
            $gate = Get-GateEntry $name
            $gated = $null -ne $gate
            $ignored = ($ignoreKeys | Where-Object { $name -like ('*' + $_ + '*') }).Count -gt 0
            # 每个门禁指标可以有自己的容差；没写就用全局 regress，绝对容差默认 0
            $rel = $ratio
            $abs = 0.0
            if ($gated -and $gate -isnot [string]) {
                if ($null -ne $gate.rel) { $rel = [double]$gate.rel }
                if ($null -ne $gate.abs) { $abs = [double]$gate.abs }
            }
            $change = ''
            $tag = ''
            if ($null -eq $baseVal) {
                $change = '新增'
            } elseif ($baseVal -le 0 -or $cur -le 0) {
                # 0 或没采到，比值没有意义，只报数
                $change = '—'
            } else {
                $d = ($cur - $baseVal) / $baseVal
                $change = if ($d -eq 0) { '持平' } else { ('{0}{1:N1}%' -f $(if ($d -gt 0) { '+' } else { '' }), ($d * 100)) }
                if ($d -gt $rel -and ($cur - $baseVal) -gt $abs) {
                    if ($gated) {
                        $tag = '  劣化超阈值'
                        $failures += "$id / $name 由 $baseVal 涨到 $cur（+$('{0:N1}' -f ($d * 100))%）"
                    } elseif ($ignored) {
                        $tag = '  不进无头门禁'
                    }
                }
            }
            $mark = if (-not $gated) { '·' } else { ' ' }
            Write-Host ('{0} {1,-40} {2,10} {3,10} {4,10}{5}' -f $mark, $name,
                $(if ($null -eq $baseVal) { '—' } else { [string]$baseVal }),
                [string]$cur, $change, $tag)
        }
    }
    Write-Host ('  ' + ('-' * 76))
    Write-Host '  带 · 的指标只记录、不判定；帧类指标请在前后台真机上量（见 docs\性能基线.md 第六节）。'
    Write-Host ''
} else {
    Write-Host "  还没有基线：$baselinePath" -ForegroundColor DarkYellow
    Write-Host '  先跑一次 powershell -File tools\bench.ps1 -Update 建立基线。' -ForegroundColor DarkYellow
    Write-Host ''
}

if ($failures.Count -gt 0) {
    Write-Host '性能门禁不通过：' -ForegroundColor Red
    foreach ($f in $failures) { Write-Host "  - $f" -ForegroundColor Red }
    Write-Host "  已按每场景 $repeats 次取最优判定，仍红就是真劣化：要么修代码，要么 -Update 认新基线。" -ForegroundColor DarkYellow
    exit 1
}

Write-Host '性能门禁通过：所有进门槛的指标都在阈值内。' -ForegroundColor Green
exit 0
