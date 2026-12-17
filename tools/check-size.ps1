# =====================================================================
# YRUI 体积门禁
#   1. 读 dist\manifest.json（由 pack.ps1 生成），逐控件比 @size-budget
#   2. 逐入口包比 budgetKB
#   3. 全量红线：任一入口包 gzip 超 300 KB 直接判失败并点名（不自动处理）
#   4. 到 90% 就提前预警，别等撞线才发现
# 退出码：0 通过 / 1 manifest 缺失 / 2 触到 300 KB 红线 / 3 控件超预算
# 用法： powershell -File tools\check-size.ps1
#        powershell -File tools\check-size.ps1 -WarnRatio 0.85
# 规范来源： docs\控件清单与规格.md 第二节「预算怎么来」、docs\组包规范.md 第八节
# =====================================================================
[CmdletBinding()]
param(
    [double]$WarnRatio = 0.9,
    [double]$HardLineKB = 300,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'docs'))) {
    $root = (Get-Location).Path
}

function Say([string]$msg, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $msg -ForegroundColor $color }
}

$manifestPath = Join-Path $root 'dist\manifest.json'
Say "YRUI 体积门禁　根目录：$root" 'Cyan'
Say ('-' * 70) 'DarkGray'

if (-not (Test-Path -LiteralPath $manifestPath)) {
    Say '找不到 dist\manifest.json，先跑一遍：powershell -File tools\pack.ps1' 'Red'
    exit 1
}

# 必须显式按 UTF-8 读：PowerShell 5.1 的 Get-Content 对无 BOM 的 UTF-8 走 ANSI，
# 中文标题会被解成乱码，运气不好还会把引号吞掉，ConvertFrom-Json 报 "Invalid object passed in"
$manifest = ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($manifestPath, [Text.Encoding]::UTF8))
Say ("版本 {0}　生成于 {1}" -f $manifest.version, $manifest.generatedAt) 'DarkGray'
Say ''

# ---------- 〇、版本号三处必须一致 ----------
# 为什么要管：分片 URL 带 ?v=<version>，版本号不对升级后浏览器会拿旧缓存配新页面；
# 排查线上问题时看到假版本号，等于没有版本号。真源是 pack.config.json，
# 源码里的 default 与 dist\manifest.json 都必须是它。
$verProblems = New-Object System.Collections.Generic.List[string]
$cfgVer = ''
$cfgPath = Join-Path $root 'tools\pack.config.json'
if (Test-Path -LiteralPath $cfgPath) {
    $cfg = ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8))
    $cfgVer = [string]$cfg.version
} else {
    $verProblems.Add('tools\pack.config.json 不存在，版本真源丢了')
}
$corePath = Join-Path $root 'src\core\core.js'
$srcVer = ''
if (Test-Path -LiteralPath $corePath) {
    $coreText = [System.IO.File]::ReadAllText($corePath, [Text.Encoding]::UTF8)
    $mm = [regex]::Match($coreText, "UI\.version\s*=\s*'([^']*)'")
    if ($mm.Success) { $srcVer = $mm.Groups[1].Value } else { $verProblems.Add('src\core\core.js 里找不到 UI.version 赋值') }
} else {
    $verProblems.Add('src\core\core.js 不存在')
}
if ($cfgVer -and $srcVer -and $srcVer -ne $cfgVer) {
    $verProblems.Add(("源码 UI.version 是 {0}，pack.config.json 是 {1}" -f $srcVer, $cfgVer))
}
if ($cfgVer -and $manifest.version -and ([string]$manifest.version) -ne $cfgVer) {
    $verProblems.Add(("dist\manifest.json 是 {0}，pack.config.json 是 {1}（产物该重出了）" -f $manifest.version, $cfgVer))
}
if ($verProblems.Count -gt 0) {
    Say '版本号不一致：' 'Red'
    foreach ($p in $verProblems) { Say ("  · " + $p) 'Red' }
    Say '把三处对齐到 pack.config.json 的 version 后重跑（产物用 tools\pack.ps1 重出）。' 'Red'
    exit 4
}
Say ("版本号一致：{0}（源码 / pack.config.json / dist\manifest.json）" -f $cfgVer) 'Green'
Say ''

# ---------- 一、逐控件比 @size-budget ----------
# 预算的权威来源是源码文件头，不是文档表格；文档表格与这里不一致时以文件头为准。
$over = New-Object System.Collections.Generic.List[string]
Say '控件        JS(min KB)   预算    差     CSS(min KB)  预算    差' 'White'
Say ('-' * 70) 'DarkGray'

foreach ($c in $manifest.chunks) {
    $id = $c.id
    # 控件散落在 src\core、src\shell 等目录，按文件名找，不假设目录名等于控件名
    $hit = Get-ChildItem -LiteralPath (Join-Path $root 'src') -Recurse -Filter "$id.js" -File |
        Where-Object { $_.BaseName -eq $id } | Select-Object -First 1
    $budgetJs = 0.0
    $budgetCss = 0.0
    if ($hit) {
        $head = Get-Content -LiteralPath $hit.FullName -TotalCount 40
        foreach ($line in $head) {
            if ($line.Contains('@size-budget')) {
                $parts = ($line -replace '.*@size-budget', '').Trim() -split '\s+'
                if ($parts.Count -ge 1) { [double]::TryParse($parts[0], [ref]$budgetJs) | Out-Null }
                if ($parts.Count -ge 2) { [double]::TryParse($parts[1], [ref]$budgetCss) | Out-Null }
            }
        }
    }
    else {
        $over.Add("$id 在 src\ 下找不到同名源码文件，无法核对预算")
    }

    $jsMin = [double]$c.minKB
    $cssMin = [double]$c.cssMinKB
    $dJs = [Math]::Round($jsMin - $budgetJs, 2)
    $dCss = [Math]::Round($cssMin - $budgetCss, 2)
    $flag = '  '
    $color = 'Gray'
    if ($budgetJs -gt 0 -and $dJs -gt 0.05) {
        $flag = '!!'
        $color = 'Red'
        $over.Add("$id 的 JS 超预算 $dJs KB（$jsMin / $budgetJs）")
    }
    if ($budgetCss -gt 0 -and $dCss -gt 0.05) {
        $flag = '!!'
        $color = 'Red'
        $over.Add("$id 的 CSS 超预算 $dCss KB（$cssMin / $budgetCss）")
    }
    Say ("{0,-9} {1,9:N2} {2,8:N2} {3,7:N2} {4,11:N2} {5,6:N2} {6,7:N2}  {7}" -f `
            $id, $jsMin, $budgetJs, $dJs, $cssMin, $budgetCss, $dCss, $flag) $color
}

Say ''

# ---------- 二、入口包比 budgetKB + 300 KB 硬红线 ----------
$hard = New-Object System.Collections.Generic.List[string]
$packFail = New-Object System.Collections.Generic.List[string]
Say '入口包        gzip(KB)   预算   占比' 'White'
Say ('-' * 70) 'DarkGray'

foreach ($p in $manifest.packs) {
    $total = [double]$p.totalGzipKB
    $budget = [double]$p.budgetKB
    $ratio = if ($budget -gt 0) { $total / $budget } else { 0 }
    $color = 'Gray'
    $mark = ''
    if ($total -gt $HardLineKB) {
        $color = 'Red'
        $mark = '  超 300 KB 红线'
        $hard.Add($p.id)
    }
    elseif ($ratio -ge $WarnRatio) {
        $color = 'Yellow'
        $mark = '  接近预算'
    }
    if ($budget -gt 0 -and $total -gt $budget) {
        $packFail.Add("$($p.id) 超预算：$total / $budget KB")
        $color = 'Red'
    }
    Say ("{0,-12} {1,9:N2} {2,7:N0} {3,7:P0}{4}" -f $p.id, $total, $budget, $ratio, $mark) $color
}

Say ''
Say ("全量红线：单包 gzip ≤ {0:N0} KB（用户定的硬线，超了必须上报，脚本不自行处理）" -f $HardLineKB) 'DarkGray'
Say ''

# ---------- 三、结论 ----------
if ($hard.Count -gt 0) {
    Say ('触到红线：' + ($hard -join '、') + ' 已超 300 KB gzip，必须向用户上报') 'Red'
    exit 2
}
if ($over.Count -gt 0 -or $packFail.Count -gt 0) {
    foreach ($m in $over) { Say ('超预算：' + $m) 'Red' }
    foreach ($m in $packFail) { Say ('超预算：' + $m) 'Red' }
    Say '说明：按客户定的政策，表内数字允许按实修订，但「不许为压体积砍功能」；改完把 @size-budget 与文档表格一起更新。' 'Yellow'
    exit 3
}

Say '体积门禁通过：控件全部在预算内，入口包在预算内。' 'Green'
exit 0