<#
.SYNOPSIS
    现代性门禁：IE 痕迹、打包依赖、前缀死代码，以及"用到的特性 vs 壳的内核版本"。

.DESCRIPTION
    `docs\许可合规与浏览器基线.md` 第二节定了浏览器基线（ES2022，Chromium 100+ /
    Firefox 100+ / Safari 15.4+），壳是 GeckoView（Firefox 152 内核）。这份脚本把
    纸面基线变成可执行的三件事：

    M1 禁用痕迹：`X-UA-Compatible`、`<!--[if`、`-ms-` 前缀、`attachEvent`、
       jQuery / polyfill / babel 产物，命中即报。例外必须写进配置 `allow`
       （文件 + 行内正则 + 理由），不许在脚本里开口子。
    M2 前缀死代码：`-webkit-` / `-moz-` 只在确无标准等价物时保留（滚动条隐藏、
       字形平滑这类），其余都是 Firefox 里的死代码，删掉。
    M3 特性版本清单：把源码里用到的 CSS / JS 特性对上 Firefox 最低版本，打印成表。
       高于壳内核版本 → 报错；标注 `unsupported` 的（如 View Transitions）→ 报错。

    阈值、规则、版本表全部在 `tools\check-modern.config.json`，脚本里不写死——
    壳升级换内核时只改配置。

.PARAMETER List
    打印全部规则与特性版本表（含未使用的），不做判定，永远返回 0。

.EXAMPLE
    powershell -File tools/check-modern.ps1
    powershell -File tools/check-modern.ps1 -List

.NOTES
    退出码：0 全部通过 / 1 有违规（逐条列出 文件:行号）。
#>
param(
    [switch]$List
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cfgPath = Join-Path $repoRoot 'tools\check-modern.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$utf8 = [Text.Encoding]::UTF8

function Get-Rel([string]$Full) {
    return $Full.Substring($repoRoot.Length).TrimStart('\', '/') -replace '\\', '/'
}

function Test-Allow($Rule, [string]$Rel, [string]$Line) {
    # 例外 = 文件通配 + 行内正则 + 理由，三条都写清楚才算数
    if (-not $Rule.allow) { return $false }
    foreach ($a in $Rule.allow) {
        $fileOk = $false
        if ([string]$a.file -like '*[*?]*') {
            $fileOk = $Rel -like ([string]$a.file)
        } else {
            $fileOk = $Rel -eq ([string]$a.file)
        }
        if (-not $fileOk) { continue }
        if ([string]::IsNullOrWhiteSpace([string]$a.pattern)) { return $true }
        if ([regex]::IsMatch($Line, [string]$a.pattern)) { return $true }
    }
    return $false
}

$srcRoot = Join-Path $repoRoot $cfg.scan.root
$exts = @($cfg.scan.extensions | ForEach-Object { ([string]$_).ToLower() })
$files = @(Get-ChildItem -LiteralPath $srcRoot -Recurse -File |
    Where-Object { $exts -contains $_.Extension.ToLower() } |
    Sort-Object FullName)

# 每份文件只读一次、只切一次行。原实现里 M1/M2 读一遍，41 条特性再各自把全部文件重读一遍
# （23 条 CSS + 18 条 JS，21 个文件 → 861 次 ReadAllText + 861 次 split），
# 那才是这个门禁 3 秒多耗时的真正来源——不是正则慢，是同一份文件被读了四十遍。
$cache = @{}
foreach ($file in $files) {
    $text = [IO.File]::ReadAllText($file.FullName, $utf8)
    $cache[$file.FullName] = [pscustomobject]@{
        rel   = Get-Rel $file.FullName
        ext   = $file.Extension.ToLower()
        text  = $text
        lines = @($text -split "`r?`n")
    }
}

# 规则正则预编译并按作用域分组：循环里不再每行重解析 pattern 字符串，也不再逐条判 scope
$rulesCss = New-Object System.Collections.Generic.List[object]
$rulesJs = New-Object System.Collections.Generic.List[object]
foreach ($r in $cfg.rules) {
    $item = [pscustomobject]@{
        id    = [string]$r.id
        scope = [string]$r.scope
        why   = [string]$r.why
        rx    = [regex][string]$r.pattern
        allow = $r.allow
    }
    if ($item.scope -eq 'any' -or $item.scope -eq 'css') { $rulesCss.Add($item) | Out-Null }
    if ($item.scope -eq 'any' -or $item.scope -eq 'js') { $rulesJs.Add($item) | Out-Null }
}

# ---------- M1 / M2：禁用痕迹与前缀 ----------
$violations = @()
$allowHits = 0
foreach ($file in $files) {
    $c = $cache[$file.FullName]
    $rules = if ($c.ext -eq '.css') { $rulesCss } else { $rulesJs }
    $lines = $c.lines
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        $t = $line.TrimStart()
        if ($t.Length -eq 0) { continue }
        # 注释行整行跳过：与原来的 Test-Comment 同义，内联掉每行一次函数调用
        $first = $t[0]
        if ($first -eq '*') { continue }
        if ($t.StartsWith('<!--')) { continue }
        if ($first -eq '/' -and $t.Length -gt 1 -and ($t[1] -eq '/' -or $t[1] -eq '*')) { continue }
        foreach ($rule in $rules) {
            if (-not $rule.rx.IsMatch($line)) { continue }
            if (Test-Allow $rule $c.rel $line) { $allowHits++; continue }
            $violations += ('{0}:{1}  [{2}] {3}　→ {4}' -f $c.rel, ($i + 1), $rule.id, $rule.why, $line.Trim())
        }
    }
}

# ---------- M3：特性 → Firefox 最低版本 ----------
$shellVersion = [int]$cfg.shell.firefox
$shellName = [string]$cfg.shell.name
$stats = New-Object System.Collections.ArrayList

function Add-FeatureStats($defs, [string]$kind) {
    foreach ($d in $defs) {
        $rx = [regex][string]$d.pattern
        $count = 0
        $where = New-Object System.Collections.ArrayList
        foreach ($file in $files) {
            $c = $cache[$file.FullName]
            if (($kind -eq 'css' -and $c.ext -ne '.css') -or ($kind -eq 'js' -and $c.ext -ne '.js')) { continue }
            # 文件级粗筛：整份都不含这个模式就别逐行跑了。判据与逐行扫描等价——单行匹配的前提是全文匹配
            if (-not $rx.IsMatch($c.text)) { continue }
            $lines = $c.lines
            for ($i = 0; $i -lt $lines.Count; $i++) {
                if ($rx.IsMatch($lines[$i])) {
                    $count++
                    if ($where.Count -lt 3) { [void]$where.Add($c.rel + ':' + ($i + 1)) }
                }
            }
        }
        $minVer = [int]$d.minFirefox
        $unsupported = $false
        if ($d.PSObject.Properties.Name -contains 'unsupported') { $unsupported = [bool]$d.unsupported }
        $status = '可用'
        if ($unsupported) {
            $status = '壳内不支持'
        } elseif ($minVer -gt $shellVersion) {
            $status = '超出内核'
        }
        [void]$stats.Add([pscustomobject]@{
            kind        = $kind
            id          = [string]$d.id
            minFirefox  = $minVer
            count       = $count
            status      = $status
            unsupported = $unsupported
            where       = @($where)
            note        = [string]$d.note
        })
    }
}

Add-FeatureStats $cfg.cssFeatures 'css'
Add-FeatureStats $cfg.jsFeatures 'js'

$badFeatures = @($stats | Where-Object { $_.count -gt 0 -and ($_.unsupported -or $_.minFirefox -gt $shellVersion) })
foreach ($b in $badFeatures) {
    if ($b.unsupported) {
        $violations += ('[{0}] 壳内不支持（{1}），须换实现（{2}）' -f $b.id, $shellName, ($b.where -join ', '))
    } else {
        $violations += ('[{0}] 需 Firefox {1}+，壳是 {2}（{3}）' -f $b.id, $b.minFirefox, $shellVersion, ($b.where -join ', '))
    }
}

# ---------- 输出 ----------
if ($List) {
    Write-Host ''
    Write-Host "  壳：$shellName"
    Write-Host ''
    Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f '规则', '作用域', '命中', '状态')
    Write-Host ('  ' + ('-' * 62))
    foreach ($rule in $cfg.rules) {
        Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f ([string]$rule.id), ([string]$rule.scope), ([string]$rule.severity), '启用')
    }
    Write-Host ''
    foreach ($kind in @('css', 'js')) {
        $title = if ($kind -eq 'css') { 'CSS 特性 → Firefox 最低版本' } else { 'JS 特性 → Firefox 最低版本' }
        Write-Host "  $title"
        Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f '特性', '最低', '用量', '判定')
        Write-Host ('  ' + ('-' * 62))
        foreach ($s in @($stats | Where-Object { $_.kind -eq $kind })) {
            $flag = if ($s.count -gt 0) { $s.status } else { '未用' }
            Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f $s.id, $s.minFirefox, $s.count, $flag)
        }
        Write-Host ''
    }
    exit 0
}

Write-Host ''
Write-Host "YRUI 现代性门禁　壳 $shellName · 扫描 $($files.Count) 个文件（$($cfg.scan.root)\）"
Write-Host ('  ' + ('-' * 66))

if ($violations.Count -gt 0) {
    Write-Host "  不通过：$($violations.Count) 处" -ForegroundColor Red
    foreach ($v in $violations) { Write-Host "    - $v" -ForegroundColor Red }
    Write-Host ''
    exit 1
}

$cssUsed = @($stats | Where-Object { $_.kind -eq 'css' -and $_.count -gt 0 })
$jsUsed = @($stats | Where-Object { $_.kind -eq 'js' -and $_.count -gt 0 })
$highest = 0
foreach ($s in @($stats | Where-Object { $_.count -gt 0 })) {
    if ($s.minFirefox -gt $highest) { $highest = $s.minFirefox }
}
Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f '用到的特性', '最低', '用量', '判定')
Write-Host ('  ' + ('-' * 66))
foreach ($s in @($cssUsed + $jsUsed | Sort-Object -Property minFirefox -Descending)) {
    Write-Host ('  {0,-26} {1,-5} {2,-5} {3}' -f $s.id, $s.minFirefox, $s.count, $s.status)
}
Write-Host ('  ' + ('-' * 66))
Write-Host "  通过：$($cfg.rules.Count) 条禁用规则 0 命中（例外放行 $allowHits 处），用到 $($cssUsed.Count) 项 CSS / $($jsUsed.Count) 项 JS 特性，最高要求 Firefox $highest ≤ $shellVersion" -ForegroundColor Green
Write-Host ''
exit 0
