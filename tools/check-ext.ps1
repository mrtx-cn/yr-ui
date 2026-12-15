<#
.SYNOPSIS
    扩展点门禁：白名单、注册处、取用纪律三件事一起卡。

.DESCRIPTION
    `docs\扩展接口约定.md` 第一节有一条硬纪律：**框架内部只能经 `YR.UI.ext(id)` 取实现，
    禁止直调默认实现**。注册了却没人取用的扩展点，业务替换了也不会生效——这是所有
    "可扩展"设计失败的唯一根因，光靠评审盯不住，所以用脚本卡住：

    R1 文档第二节的白名单 ↔ `src\core\util.js` 的 `UI._def(...)` 注册，双向一致
       （文档写了没实现 = 承诺空转；代码注册了没登记 = 白名单外的东西偷偷生效）
    R2 `UI._def(` 只许出现在默认实现文件里（默认实现唯一注册处）
    R3 `UI.ext('id')` 里的 id 必须在白名单内（拼错要报，不静默失效）
    R4 每个扩展点至少有一处 `UI.ext('id')` 取用；暂时没有消费方的必须在配置 `unusedOk` 里写理由
    R5 除默认实现文件外，`src\` 里不许直接调 `console.*`——打日志走 `UI.ext('log@1')`，
       否则业务接自己的日志上报时这些告警全漏
    R6 `fetch(` / `new XMLHttpRequest` 只许出现在配置 `netAllowed` 列的文件里，
       保证取数据只有 data.load@1 / i18n.load@1 两条通路

    注释行跳过（含块注释里以 `*` 开头的行），字符串字面量先剥掉再匹配，免得
    "文档示例里写了 fetch" 这种被当成违规。

.PARAMETER List
    只打印扩展点清单（id / 是否注册 / 取用次数 / 状态），不做判定，永远返回 0。

.EXAMPLE
    powershell -File tools\check-ext.ps1
    powershell -File tools\check-ext.ps1 -List

.NOTES
    退出码：0 全部通过 / 1 有违规（逐条列出文件:行号）。
#>
param(
    [switch]$List
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cfgPath = Join-Path $repoRoot 'tools\check-ext.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json

$srcRoot = Join-Path $repoRoot 'src'
$docPath = Join-Path $repoRoot $cfg.doc
$defPath = Join-Path $repoRoot $cfg.defFile
$bad = @()

function Get-FileLines([string]$Path) {
    return [IO.File]::ReadAllText($Path, [Text.Encoding]::UTF8) -split "`r?`n"
}

function Test-CommentLine([string]$Line) {
    $t = $Line.TrimStart()
    return $t.StartsWith('//') -or $t.StartsWith('*') -or $t.StartsWith('/*')
}

function Remove-Strings([string]$Line) {
    # 字符串字面量先剥掉：'...' 与 "..." 里的内容不参与匹配（文档示例、选择器里常有 console/fetch 字样）
    $s = [regex]::Replace($Line, "'([^'\\]|\\.)*'", "''")
    return [regex]::Replace($s, '"([^"\\]|\\.)*"', '""')
}

function Get-RelPath([string]$Full) {
    return $Full.Substring($repoRoot.Length).TrimStart('\', '/') -replace '\\', '/'
}

# ---------- R1：文档白名单 ----------
if (-not (Test-Path -LiteralPath $docPath)) {
    Write-Host "找不到扩展点文档：$docPath" -ForegroundColor Red
    exit 1
}
$docIds = @()
foreach ($line in (Get-FileLines $docPath)) {
    $m = [regex]::Match($line, '^\|\s*`([a-z0-9]+(?:\.[a-z0-9]+)*@\d+)`')
    if ($m.Success) { $docIds += $m.Groups[1].Value }
}
$docIds = @($docIds | Select-Object -Unique)
if ($docIds.Count -eq 0) {
    Write-Host '文档第二节没解析出任何扩展点 id：表格格式变了？' -ForegroundColor Red
    exit 1
}

# ---------- 注册处 ----------
$defIds = @()
foreach ($line in (Get-FileLines $defPath)) {
    foreach ($m in [regex]::Matches($line, "UI\._def\('([^']+)'")) { $defIds += $m.Groups[1].Value }
}
$defIds = @($defIds | Select-Object -Unique)

foreach ($id in $docIds) {
    if ($defIds -notcontains $id) { $bad += "文档白名单有 $id，但 $($cfg.defFile) 里没有注册" }
}
foreach ($id in $defIds) {
    if ($docIds -notcontains $id) { $bad += "$($cfg.defFile) 注册了 $id，但文档第二节白名单里没有" }
}

# ---------- 扫 src：注册位置、取用、直调 ----------
$srcFiles = @(Get-ChildItem -LiteralPath $srcRoot -Recurse -File -Filter '*.js' | Sort-Object FullName)
$useCount = @{}
foreach ($id in $defIds) { $useCount[$id] = 0 }
$consoleAllowed = @($cfg.consoleAllowed | ForEach-Object { $_ -replace '\\', '/' })
$netRules = @($cfg.netAllowed)

foreach ($f in $srcFiles) {
    $rel = Get-RelPath $f.FullName
    $lines = Get-FileLines $f.FullName
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $raw = $lines[$i]
        if (Test-CommentLine $raw) { continue }
        # 剥掉字符串字面量后再判"是不是真在调"；但**取用点的 id 本身就在字符串里**，
        # 所以取用计数要拿 $raw 匹配，不能拿剥过的文本（否则 UI.ext('log@1') 永远数不到）
        $code = Remove-Strings $raw
        $ln = $i + 1

        # R2：默认实现只许在 defFile 里注册
        if ($code -match 'UI\._def\(' -and $rel -ne ($cfg.defFile -replace '\\', '/')) {
            $bad += "$rel`:$ln 出现 UI._def(...)，默认实现只许在 $($cfg.defFile) 注册"
        }

        # R3/R4：取用点
        foreach ($m in [regex]::Matches($raw, "UI\.ext\('([^']+)'\)")) {
            $id = $m.Groups[1].Value
            if ($docIds -notcontains $id) {
                $bad += "$rel`:$ln 取用了白名单外的扩展点 $id（拼错了？）"
            } elseif ($useCount.ContainsKey($id)) {
                $useCount[$id] = $useCount[$id] + 1
            }
        }

        # R5：console 只在默认实现文件里
        if ($code -match 'console\.' -and $consoleAllowed -notcontains $rel) {
            $bad += "$rel`:$ln 直接调 console，改走 UI.ext('log@1')('warn'|'error'|'info', msg, data)"
        }

        # R6：取数据只有两条通路
        foreach ($token in @('fetch(', 'new XMLHttpRequest')) {
            if ($code.IndexOf($token, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
            $ok = $false
            foreach ($rule in $netRules) {
                if ((Get-RelPath (Join-Path $repoRoot $rule.file) -replace '\\', '/') -eq $rel) {
                    foreach ($t in @($rule.tokens)) {
                        if ($t.ToLower().Contains('xmlhttprequest') -and $token -eq 'new XMLHttpRequest') { $ok = $true }
                        elseif ($t.ToLower() -eq 'fetch' -and $token -eq 'fetch(') { $ok = $true }
                    }
                }
            }
            if (-not $ok) {
                $bad += "$rel`:$ln 直接用 $token，取数据只走 UI.ext('data.load@1') / UI.ext('i18n.load@1')"
            }
        }
    }
}

# ---------- R4：没有被取用的扩展点 ----------
$unused = @{}
if ($cfg.unusedOk) {
    foreach ($p in $cfg.unusedOk.PSObject.Properties) { $unused[$p.Name] = [string]$p.Value }
}
foreach ($id in $defIds) {
    if ($useCount[$id] -gt 0) {
        if ($unused.ContainsKey($id)) {
            $bad += "$id 已经被取用了，把 tools\check-ext.config.json 的 unusedOk 里这条删掉（$($unused[$id])）"
        }
    } elseif (-not $unused.ContainsKey($id)) {
        $bad += "$id 注册了但没有任何 UI.ext('$id') 取用：替换它不会生效。接上消费方，或在 unusedOk 里写理由"
    }
}

# ---------- 输出 ----------
if ($List) {
    Write-Host ''
    Write-Host ('  {0,-16} {1,-6} {2,-6} {3}' -f '扩展点', '注册', '取用', '状态')
    Write-Host ('  ' + ('-' * 52))
    foreach ($id in $docIds) {
        $reg = if ($defIds -contains $id) { '有' } else { '缺' }
        $n = if ($useCount.ContainsKey($id)) { $useCount[$id] } else { 0 }
        $st = if ($n -gt 0) { '在用' } elseif ($unused.ContainsKey($id)) { '登记未用' } else { '无人取用' }
        Write-Host ('  {0,-16} {1,-6} {2,-6} {3}' -f $id, $reg, $n, $st)
    }
    Write-Host ''
    exit 0
}

Write-Host ''
Write-Host "YRUI 扩展点门禁　白名单 $($docIds.Count) 个 · src\ $($srcFiles.Count) 个 js"
Write-Host ('  ' + ('-' * 58))

if ($bad.Count -gt 0) {
    Write-Host "  不通过：$($bad.Count) 处" -ForegroundColor Red
    foreach ($b in $bad) { Write-Host "    - $b" -ForegroundColor Red }
    Write-Host ''
    exit 1
}

$inUse = @($defIds | Where-Object { $useCount[$_] -gt 0 })
Write-Host "  通过：$($defIds.Count) 个扩展点全部注册、全部在白名单内，其中 $($inUse.Count) 个有真实取用（其余已登记未用）" -ForegroundColor Green
Write-Host ''
exit 0
