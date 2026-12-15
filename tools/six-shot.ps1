# =====================================================================
#  six-shot.ps1 —— 把一页产物按六档尺寸各拍一张，并拼成一张联络表
#
#  为什么用 Firefox 而不是 Edge：无头 Edge 的窗口有最小宽度（实测传
#  360 出来的是 496），量不了手机档；真 Firefox 老老实实给 360。
#  而 APP 壳本来就是 GeckoView，用它最接近交付现场。
#
#  用法：
#    powershell -File tools\six-shot.ps1 -Page <预览页.html> [-Out <目录>]
#                                        [-Sizes 375x667,402x874] [-Firefox <exe>]
#  产物：<目录>\shot-<宽>x<高>.png + <目录>\index.html（按时序排一列）
# =====================================================================
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Page,
  [string]$Out = '',
  [string[]]$Sizes = @('375x667', '402x874', '430x932', '568x320', '667x375', '812x375'),
  [string]$Firefox = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

# ---- 输入校验：页面必须存在，Firefox 必须能起 ----
if (-not (Test-Path -LiteralPath $Page)) {
  throw "找不到页面：$Page（先在编辑器里「导出预览页」再跑本脚本）"
}
$page = (Resolve-Path -LiteralPath $Page).Path

if ($Firefox -eq '') {
  $cand = @(
    'D:\Mozilla Firefox\firefox.exe',
    'C:\Program Files\Mozilla Firefox\firefox.exe',
    'C:\Program Files (x86)\Mozilla Firefox\firefox.exe'
  )
  $Firefox = ($cand | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1)
}
if (-not $Firefox -or -not (Test-Path -LiteralPath $Firefox)) {
  throw '找不到 firefox.exe：用 -Firefox 指定，或装一份 Firefox'
}

if ($Out -eq '') {
  $Out = Join-Path $env:TEMP 'yrui-six'
}
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path -LiteralPath $Out).Path

# file:/// URL 要显式写全，别用拼接（拼错会静默不出图）
$url = 'file:///' + ($page -replace '\\', '/')

"六档出图　页面：$page"
"　　　　　输出：$Out"
'----------------------------------------------------------------------'

$rows = @()
foreach ($one in $Sizes) {
  $parts = $one -split 'x'
  $w = [int]$parts[0]
  $h = [int]$parts[1]
  $png = Join-Path $Out ("shot-$w" + "x$h.png")
  if (Test-Path -LiteralPath $png) {
    Remove-Item -LiteralPath $png -Force
  }
  # 每次换一份干净 profile：共用一份时第二个进程会挤前一个，静默不出图
  $prof = Join-Path $env:TEMP ("yrui-ff-" + $w + 'x' + $h + '-' + (Get-Random))
  $args = @(
    '--headless', '--no-remote', "--profile=$prof",
    "--window-size=$w,$h", "--screenshot=$png", $url
  )
  Start-Process -FilePath $Firefox -Wait -WindowStyle Hidden -ArgumentList $args | Out-Null
  if (-not (Test-Path -LiteralPath $png)) {
    throw "尺寸 $one 没出图（Firefox 的 --screenshot 失败时既不报错也不写盘）"
  }
  $kb = [math]::Round((Get-Item -LiteralPath $png).Length / 1024, 1)
  $rows += [pscustomobject]@{ 尺寸 = $one; 宽 = $w; 高 = $h; 图 = $png; KB = $kb }
  "  ✓ {0,-9} {1,8} KB" -f $one, $kb
}

# ---- 联络表：一页看完六档，省得一张张点 ----
$html = @(
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<title>六档尺寸 · 产物页</title>',
  '<style>',
  'body{margin:0;padding:24px;background:#0c1016;color:#e6edf7;',
  '  font:13px/1.6 ui-sans-serif,system-ui,sans-serif}',
  'h1{font-size:16px;margin:0 0 4px}p{margin:0 0 20px;color:#8b98ab}',
  'figure{margin:0 0 22px}figcaption{margin:6px 0 0;color:#8b98ab}',
  'img{display:block;max-width:100%;border:1px solid #223;border-radius:6px}',
  '</style></head><body>',
  '<h1>产物页 · 六档尺寸</h1>',
  ("<p>" + [IO.Path]::GetFileName($page) + ' · 真 Gecko 无头出图</p>')
)
foreach ($r in $rows) {
  $name = [IO.Path]::GetFileName($r.图)
  $html += "<figure><img src=""$name"" width=""$($r.宽)""><figcaption>$($r.尺寸) · $($r.KB) KB</figcaption></figure>"
}
$html += '</body></html>'
$sheet = Join-Path $Out 'index.html'
[IO.File]::WriteAllText($sheet, ($html -join "`n"), (New-Object Text.UTF8Encoding($false)))

'----------------------------------------------------------------------'
"共 $($rows.Count) 档，联络表：$sheet"
