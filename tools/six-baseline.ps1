# 六档尺寸回归：真 Gecko 里量列数 / 行数 / 分页数 / 任务栏高，跟基线比对（或回填基线）。
#
# 为什么要有它：docs\项目目标.md 第五节验收口径 2 写着"六档逐一核对列数、行数、分页数、
# 任务栏高度，与基线对不上即回归"，但基线文件里那几列一直是 null——没有量具，这条验收
# 等于空转。量具拆两件：tools\six-baseline.js（最小 marionette 客户端 + 样张页 driver），
# 本脚本负责命令行体验、回填与比对。
#
# 用法：
#   powershell -File tools\six-baseline.ps1              量一遍、跟基线比（有差就红）
#   powershell -File tools\six-baseline.ps1 -Record      量一遍、回填基线（改形态后才用）
#   powershell -File tools\six-baseline.ps1 -Show        只打印量到的数字
# 退出码：0 通过 / 1 有档对不上或没量到 / 2 环境不对（缺 node、缺浏览器）
param(
    [switch]$Record,
    [switch]$Show,
    [string]$Expected = '',
    [string]$Firefox = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = 'D:\nodejs\node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node = 'node' }
if (-not $Expected) { $Expected = Join-Path $root 'testdata\expected\mobile-six.json' }

function Say([string]$msg, [string]$color = 'Gray') { Write-Host $msg -ForegroundColor $color }

if ($Firefox) { $env:YRUI_FIREFOX = $Firefox }

Say '六档尺寸量尺：真 Gecko（Firefox + marionette），样张 dev\mobile-six.html' 'White'
$raw = & $node (Join-Path $root 'tools\six-baseline.js') --json 2>&1
if ($LASTEXITCODE -ne 0) {
    Say ('量尺失败：' + ($raw -join ' ')) 'Red'
    exit 2
}
$json = $raw -join "`n"
$got = $json | ConvertFrom-Json
$cases = @($got.cases)
if (-not $cases.Count) {
    Say '量尺没返回任何档位' 'Red'
    exit 2
}

Say ''
Say '  档位        框内        列   行   页   任务栏' 'White'
Say ('  ' + ('-' * 58)) 'DarkGray'
foreach ($c in $cases) {
    if ($c.missed) {
        Say ('  {0,-10}  没量到' -f $c.size) 'Red'
        continue
    }
    Say ('  {0,-10}  {1}x{2}  {3,3}  {4,3}  {5,3}  {6,4}px' -f $c.size, $c.vw, $c.vh, $c.cols, $c.rows, $c.pages, $c.taskbar) 'Gray'
}

if ($Show) { exit 0 }

# ---- 回填基线 ----
if ($Record) {
    $doc = Get-Content -LiteralPath $Expected -Raw -Encoding UTF8 | ConvertFrom-Json
    $doc.state = 'measured'
    $doc.note = '尺寸取自 docs\项目目标.md 第五节验收口径 2。数字由 tools\six-baseline.ps1 -Record ' +
    '在真 Gecko 里实测回填（样张 dev\mobile-six.html：6 列 60 行、每页 20、带任务栏）；' +
    'cols 只数数据列（不含 # 行号列），rows 只数完整可见行，taskbar 是任务栏实际高度。禁止手填猜数。'
    foreach ($c in $cases) {
        $hit = @($doc.cases | Where-Object { $_.size -eq $c.size })
        if (-not $hit.Count) { continue }
        $one = $hit[0]
        $one.cols = $c.cols
        $one.rows = $c.rows
        $one.pages = $c.pages
        $one.taskbar = $c.taskbar
    }
    # 重新把 cases 里的字段顺序按原样排好（ConvertTo-Json 会保序，深度够用即可）
    # 换行一律 LF：.gitattributes 定的是 eol=lf，生成物带 CRLF 会天天报"清单不一致"
    $out = (($doc | ConvertTo-Json -Depth 6) -replace "`r`n", "`n")
    [IO.File]::WriteAllText($Expected, ($out + "`n"), (New-Object Text.UTF8Encoding($false)))
    Say ''
    Say ('基线已回填：' + $Expected) 'Green'
    exit 0
}

# ---- 跟基线比 ----
if (-not (Test-Path -LiteralPath $Expected)) {
    Say ('找不到基线：' + $Expected) 'Red'
    exit 2
}
$base = Get-Content -LiteralPath $Expected -Raw -Encoding UTF8 | ConvertFrom-Json
if ($base.state -ne 'measured') {
    Say ('基线还是 ' + $base.state + '（没实测定稿）：先跑 -Record 回填，再谈比对') 'Yellow'
    exit 2
}

$bad = @()
foreach ($c in $cases) {
    if ($c.missed) { $bad += ($c.size + ' 没量到'); continue }
    $b = @($base.cases | Where-Object { $_.size -eq $c.size })[0]
    if (-not $b) { $bad += ($c.size + ' 基线里没有这一档'); continue }
    foreach ($k in @('cols', 'rows', 'pages', 'taskbar')) {
        if ($null -eq $b.$k) { $bad += ('{0} 的 {1} 基线是空的' -f $c.size, $k); continue }
        if ([int]$b.$k -ne [int]$c.$k) { $bad += ('{0} {1}：基线 {2} / 实测 {3}' -f $c.size, $k, $b.$k, $c.$k) }
    }
}

Say ''
if ($bad.Count) {
    Say ('对不上 ' + $bad.Count + ' 处：') 'Red'
    foreach ($b in $bad) { Say ('  ' + $b) 'Red' }
    Say '形态确实改了就走 -Record 回填，别直接手改 JSON。' 'Yellow'
    exit 1
}
Say '六档全部对上基线。' 'Green'
exit 0
