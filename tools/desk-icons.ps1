<#
  desk-icons.ps1 —— 桌面图标生成与挂载

  读 desk-icons.config.json，为每个自研软件出一套"蓝底 + 语义图形"的图标，
  再把桌面快捷方式的 IconLocation 指过去。不改任何 exe。

  用法：
    powershell.exe -NoProfile -File tools\desk-icons.ps1                # 出图 + 挂桌面
    powershell.exe -NoProfile -File tools\desk-icons.ps1 -GenOnly       # 只出图
    powershell.exe -NoProfile -File tools\desk-icons.ps1 -ApplyOnly     # 只挂桌面
    powershell.exe -NoProfile -File tools\desk-icons.ps1 -Id ledger     # 只做一个

  图形与配色全部在配置里；本文件只管流程。
  需要 msedge.exe 当光栅化器（本机已装，无需额外依赖）。
#>
[CmdletBinding()]
param(
  [switch]$GenOnly,
  [switch]$ApplyOnly,
  [string[]]$Id
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$confPath = Join-Path $PSScriptRoot 'desk-icons.config.json'
if (-not (Test-Path -LiteralPath $confPath)) { throw "缺配置：$confPath" }
$conf = Get-Content -LiteralPath $confPath -Raw -Encoding UTF8 | ConvertFrom-Json

function Expand-EnvPath([string]$p) {
  return [Environment]::ExpandEnvironmentVariables($p)
}

# 32bpp 位图 → ICO 里的 DIB 帧（ICO 的 DIB 不存 BITMAPFILEHEADER，行序自下而上）
function ConvertTo-IcoDib([byte[]]$png, [int]$size) {
  $src = [System.Drawing.Image]::FromStream((New-Object IO.MemoryStream(, $png)))
  $bmp = New-Object System.Drawing.Bitmap -ArgumentList $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($src, 0, 0, $size, $size)
  $g.Dispose(); $src.Dispose()
  $ms = New-Object IO.MemoryStream
  $bw = New-Object IO.BinaryWriter($ms)
  $bw.Write([UInt32]40); $bw.Write([Int32]$size); $bw.Write([Int32]($size * 2))
  $bw.Write([UInt16]1); $bw.Write([UInt16]32)
  $bw.Write([UInt32]0); $bw.Write([UInt32]($size * $size * 4))
  $bw.Write([Int32]0); $bw.Write([Int32]0); $bw.Write([UInt32]0); $bw.Write([UInt32]0)
  $rect = New-Object System.Drawing.Rectangle -ArgumentList 0, 0, $size, $size
  $lock = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $px = New-Object byte[] ($size * $size * 4)
  [Runtime.InteropServices.Marshal]::Copy($lock.Scan0, $px, 0, $px.Length)
  $bmp.UnlockBits($lock)
  for ($y = $size - 1; $y -ge 0; $y--) { $bw.Write($px, $y * $size * 4, $size * 4) }
  $rowBytes = [int][Math]::Ceiling($size / 32.0) * 4
  $bw.Write((New-Object byte[] ($rowBytes * $size)), 0, $rowBytes * $size)
  $bw.Flush(); $bmp.Dispose()
  return , ($ms.ToArray())
}

function New-Ico([object[]]$shots, [string]$outPath) {
  $ms = New-Object IO.MemoryStream
  $bw = New-Object IO.BinaryWriter($ms)
  $bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$shots.Count)
  $offset = 6 + 16 * $shots.Count
  $frames = New-Object System.Collections.ArrayList
  foreach ($p in $shots) {
    $data = if ($p.Size -ge 256) { [byte[]]$p.Bytes } else { [byte[]](ConvertTo-IcoDib $p.Bytes $p.Size) }
    [void]$frames.Add($data)
    $dim = if ($p.Size -ge 256) { 0 } else { $p.Size }
    $bw.Write([byte]$dim); $bw.Write([byte]$dim)
    $bw.Write([byte]0); $bw.Write([byte]0)
    $bw.Write([UInt16]1); $bw.Write([UInt16]32)
    $bw.Write([UInt32]$data.Length); $bw.Write([UInt32]$offset)
    $offset += $data.Length
  }
  foreach ($f in $frames) { $bw.Write([byte[]]$f) }
  $bw.Flush()
  [IO.File]::WriteAllBytes($outPath, $ms.ToArray())
  $bw.Close()
}

function Find-Edge {
  $c = @(
    'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
  ) | Where-Object { Test-Path -LiteralPath $_ }
  if (-not $c) { throw '找不到 msedge.exe，无法光栅化 SVG' }
  # 注意：PS 5.1 里 Where-Object 只回一项时是标量，$c[0] 会取到字符串首字符
  return @($c)[0]
}

function Invoke-Generate([object[]]$list) {
  $edge = Find-Edge
  $outDir = Expand-EnvPath $conf.outDir
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
  $tmp = Join-Path $env:TEMP ('deskico-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $prof = Join-Path $tmp 'prof'
  try {
    foreach ($ic in $list) {
      if ($ic.handledBy) { Write-Host ("  跳过 {0}（图标由 {1} 负责）" -f $ic.id, $ic.handledBy); continue }
      $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        ('<stop offset="0" stop-color="{0}"/><stop offset="0.6" stop-color="{1}"/>' -f $ic.c1, $ic.c2) +
        '</linearGradient></defs>' +
        ('<rect width="256" height="256" rx="{0}" ry="{0}" fill="url(#g)"/>' -f $conf.radius) + $ic.body + '</svg>'
      $svgPath = Join-Path $tmp ($ic.id + '.svg')
      [IO.File]::WriteAllText($svgPath, $svg, (New-Object Text.UTF8Encoding($false)))
      $shots = @()
      foreach ($s in $conf.sizes) {
        $html = Join-Path $tmp ("{0}-{1}.html" -f $ic.id, $s)
        $body = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;' +
          'background:transparent;overflow:hidden}img{display:block;width:' + $s + 'px;height:' + $s + 'px}</style>' +
          '<img src="' + ([Uri]$svgPath).AbsoluteUri + '" alt="">'
        [IO.File]::WriteAllText($html, $body, (New-Object Text.UTF8Encoding($false)))
        $png = Join-Path $outDir ("{0}-{1}.png" -f $ic.id, $s)
        if (Test-Path -LiteralPath $png) { Remove-Item -LiteralPath $png -Force }
        Start-Process -FilePath $edge -Wait -WindowStyle Hidden `
          -RedirectStandardOutput (Join-Path $tmp 'o.txt') -RedirectStandardError (Join-Path $tmp 'e.txt') `
          -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
            '--force-device-scale-factor=1', "--user-data-dir=$prof", "--window-size=$s,$s",
            '--default-background-color=00000000', '--virtual-time-budget=3000',
            "--screenshot=$png", ([Uri]$html).AbsoluteUri) | Out-Null
        if (-not (Test-Path -LiteralPath $png)) { throw ("{0} {1}px 没出图" -f $ic.id, $s) }
        $shots += [pscustomobject]@{ Size = [int]$s; Bytes = [IO.File]::ReadAllBytes($png) }
      }
      $ico = Join-Path $outDir ($ic.id + '.ico')
      New-Ico $shots $ico
      Write-Host ("  {0,-9} {1} 字节  {2}" -f $ic.id, (Get-Item -LiteralPath $ico).Length, $ic.name)
    }
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
  Write-Host "图标目录：$outDir"
}

function Invoke-Apply([object[]]$list) {
  $outDir = Expand-EnvPath $conf.outDir
  $desk = [Environment]::GetFolderPath('Desktop')
  $wsh = New-Object -ComObject WScript.Shell
  $bkFile = Join-Path $outDir 'backup-iconlocation.json'
  $old = @{}
  if (Test-Path -LiteralPath $bkFile) {
    (Get-Content -LiteralPath $bkFile -Raw -Encoding UTF8 | ConvertFrom-Json) | ForEach-Object { $old[$_.Lnk] = $_.Old }
  }
  $rows = @()
  Get-ChildItem -LiteralPath $desk -Filter *.lnk | ForEach-Object {
    $s = $wsh.CreateShortcut($_.FullName)
    $t = [string]$s.TargetPath
    if ($t.Length -eq 0) { return }
    $leaf = Split-Path -Leaf $t
    $hit = $list | Where-Object { -not $_.handledBy -and ($_.match -contains $leaf) } | Select-Object -First 1
    if (-not $hit) { return }
    $icoFile = Join-Path $outDir ($hit.id + '.ico')
    if (-not (Test-Path -LiteralPath $icoFile)) { Write-Host ("  缺图 {0}，先跑 -GenOnly" -f $icoFile); return }
    # 注意：IconLocation 是 "路径,索引"，路径里不能带引号，拼接要整串一次成型
    $newLoc = '{0},0' -f $icoFile
    $prev = if ($old.ContainsKey($_.FullName)) { $old[$_.FullName] } else { [string]$s.IconLocation }
    $s.IconLocation = $newLoc
    $s.Save()
    $rows += [pscustomobject]@{ Lnk = $_.FullName; Old = $prev; New = $newLoc }
    Write-Host ("  改 {0} → {1}.ico" -f $_.BaseName, $hit.id)
  }
  [IO.File]::WriteAllText($bkFile, ($rows | ConvertTo-Json -Depth 3), (New-Object Text.UTF8Encoding($false)))
  ie4uinit.exe -ClearIconCache
  Start-Sleep -Milliseconds 300
  ie4uinit.exe -show
  Write-Host ("挂载 {0} 个；原 IconLocation 备份在 {1}" -f $rows.Count, $bkFile)
}

$list = $conf.icons
if ($Id) { $list = $conf.icons | Where-Object { $Id -contains $_.id } }
if (-not $list) { throw ('配置里没有这些 id：' + ($Id -join ', ')) }

if (-not $ApplyOnly) { Write-Host '== 出图 =='; Invoke-Generate $list }
if (-not $GenOnly) { Write-Host '== 挂桌面 =='; Invoke-Apply $list }