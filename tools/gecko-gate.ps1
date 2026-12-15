<#
  真 Gecko 门禁：用本机 Firefox 无头跑一遍 dev\gecko-gate.html，把结论截成图存档。
  用法：powershell -File tools\gecko-gate.ps1 [-Out docs\img\gecko-gate.png] [-Width 1100 -Height 700]
  说明：
    · Firefox 的 --screenshot 在 load 之后拍照，没有"再等 N 毫秒"的开关，
      所以门禁页的断言全部同步完成、load 之前就把结论写进 DOM，才读得到。
    · 结论是图上那行"全部通过 / 共 N 项"，脚本这里只负责出图并把它放到该放的地方；
      同样的断言在 Edge 侧由 selftest（?any=1）自动跑，断了会红。
    · 浏览器路径从 editor\shell.config.json 的 browsers.firefox 取（字符串或候选数组都认）。
#>
[CmdletBinding()]
param(
  [string]$Out = 'docs\img\gecko-gate.png',
  [int]$Width = 1100,
  [int]$Height = 700
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$confPath = Join-Path $root 'editor\shell.config.json'
$cand = @()
if (Test-Path -LiteralPath $confPath) {
  $conf = [IO.File]::ReadAllText($confPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
  $f = $conf.browsers.firefox
  if ($f) { $cand = @($f) }
}
$cand += @(
  'C:\Program Files\Mozilla Firefox\firefox.exe',
  'C:\Program Files (x86)\Mozilla Firefox\firefox.exe',
  'D:\Mozilla Firefox\firefox.exe'
)
$ff = $cand | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $ff) { throw '找不到 firefox.exe，请在 editor\shell.config.json 的 browsers.firefox 里配上路径' }

$page = Join-Path $root 'dev\gecko-gate.html'
if (-not (Test-Path -LiteralPath $page)) { throw "找不到 $page" }
$png = Join-Path $root $Out
$dir = Split-Path -Parent $png
if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
if (Test-Path -LiteralPath $png) { Remove-Item -LiteralPath $png -Force }

$sw = [Diagnostics.Stopwatch]::StartNew()
Start-Process -FilePath $ff -Wait -WindowStyle Hidden -ArgumentList @(
  '--headless', "--window-size=$Width,$Height", "--screenshot=$png", ([Uri]$page).AbsoluteUri
)
$sw.Stop()
if (-not (Test-Path -LiteralPath $png)) { throw 'Firefox 没出图（先单独跑一次看报错）' }
Write-Host ("Gecko 门禁截图：{0}（{1} KB，{2}，{3}）" -f `
  ($png -replace [regex]::Escape($root + '\'), ''), `
  [math]::Round((Get-Item -LiteralPath $png).Length / 1KB, 1), `
  (Get-Item -LiteralPath $ff).VersionInfo.ProductVersion, `
  $sw.Elapsed.TotalSeconds.ToString('0.0') + ' s')
Write-Host '看图上的"全部通过 / 共 N 项"；同样的断言在 Edge 侧由 tools\selftest.ps1 自动跑。'
