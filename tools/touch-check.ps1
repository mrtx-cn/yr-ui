# 触屏反馈自检：真 Gecko 里把设备造成触屏，验按压态是否齐（验收口径 4）。
#
# 为什么要有它：手机上没有 hover，手指按下去有没有反应全靠 :active。这类样式改动最容易被
# 后来的重构悄悄弄没，肉眼在桌面上也看不出来——所以得有一台"假手机"天天盯着。
# 造触屏的办法与坑写在 tools\touch-check.js 头注释里（首选项是位标志，1=粗指针，不是 0）。
#
# 用法：
#   powershell -File tools\touch-check.ps1                跑一遍（红就退出 1）
#   powershell -File tools\touch-check.ps1 -Shot a.png    顺手截一张自检清单配图
# 退出码：0 全过 / 1 有项不过 / 2 环境不对（缺 node、缺浏览器）
param(
    [string]$Shot = '',
    [string]$Firefox = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = 'D:\nodejs\node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node = 'node' }
if ($Firefox) { $env:YRUI_FIREFOX = $Firefox }

$argv = @((Join-Path $root 'tools\touch-check.js'))
if ($Shot) {
    $argv += '--shot'
    $argv += $Shot
    $argv += '--shot-page'
    $argv += (Join-Path $root 'dev\touch-test.html')
}

# $args 是 PowerShell 的自动变量，别拿来做数组（会跟参数绑定的内部状态打架）
$raw = & $node @argv 2>&1
$code = $LASTEXITCODE
foreach ($line in $raw) { Write-Host $line }
if ($code -eq 2) { Write-Host '触屏自检跑不起来：先确认 Firefox 在位（-Firefox 指过去）。' -ForegroundColor Red }
if ($code -eq 1) { Write-Host '按下去没反应的地方见上，补 :active 再跑。' -ForegroundColor Yellow }
exit $code
