# =====================================================================
# YRUI 可读性门禁：读皮肤令牌算 WCAG 对比度
#   判定标准与检查对象在 tools\check-a11y.config.json，脚本里不写死配色。
#   依据：docs\皮肤与令牌.md 第六节（正文 ≥ 4.5:1，大字号 ≥ 3:1）
#         docs\控件清单与规格.md（状态不只靠颜色区分）
# 退出码：0 通过 / 1 有低于底线的配色
# 用法： powershell -File tools\check-a11y.ps1
#        powershell -File tools\check-a11y.ps1 -List     # 只列要比的配对
# 注意：只算令牌声明值，不算运行期混色（半透明、渐变、遮罩叠在别的东西上都不在范围内）。
# =====================================================================
[CmdletBinding()]
param(
    [switch]$List
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'docs'))) { $root = (Get-Location).Path }

$cfgPath = Join-Path $root 'tools\check-a11y.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$bodyRatio = [double]$cfg.bodyRatio
$largeRatio = [double]$cfg.largeRatio
$tokenPath = Join-Path $root $cfg.tokenFile

if ($List) {
    Write-Host ("YRUI 可读性门禁　正文要求 {0}:1，大字号底线 {1}:1　令牌表 {2}" -f $bodyRatio, $largeRatio, $cfg.tokenFile) -ForegroundColor Cyan
    foreach ($p in $cfg.pairs) {
        "{0,-22} {1} / {2}" -f $p.label, $p.fg, $p.bg | Write-Host
    }
    exit 0
}

if (-not (Test-Path -LiteralPath $tokenPath)) {
    Write-Host "找不到令牌文件：$($cfg.tokenFile)" -ForegroundColor Red
    exit 1
}
$cssText = [IO.File]::ReadAllText($tokenPath, [Text.Encoding]::UTF8)

# ---------------- 解析：按选择器切块，抽出 --yr-* 声明 ----------------
function Get-RuleBlock([string]$text, [string]$selector) {
    $idx = $text.IndexOf($selector)
    while ($idx -ge 0) {
        $brace = $text.IndexOf('{', $idx)
        if ($brace -lt 0) { return '' }
        # 选择器与 { 之间不许再出现别的分隔符，避免把注释里提到的选择器当成块
        $between = $text.Substring($idx + $selector.Length, $brace - $idx - $selector.Length)
        if ($between -match '^[^\{\};]*$') {
            $depth = 0
            $i = $brace
            while ($i -lt $text.Length) {
                $ch = $text[$i]
                if ($ch -eq '{') { $depth++ }
                elseif ($ch -eq '}') {
                    $depth--
                    if ($depth -eq 0) { return $text.Substring($brace + 1, $i - $brace - 1) }
                }
                $i++
            }
            return ''
        }
        $idx = $text.IndexOf($selector, $idx + $selector.Length)
    }
    return ''
}

function Get-Decls([string]$block) {
    $map = @{}
    foreach ($m in [regex]::Matches($block, '(?m)(--yr-[A-Za-z0-9-]+)\s*:\s*([^;]+);')) {
        $map[$m.Groups[1].Value] = $m.Groups[2].Value.Trim()
    }
    return $map
}

function Resolve-Token($map, $fallbackMap, [string]$name) {
    $v = $null
    if ($map.ContainsKey($name)) { $v = $map[$name] }
    elseif ($fallbackMap -and $fallbackMap.ContainsKey($name)) { $v = $fallbackMap[$name] }
    if (-not $v) { return $null }
    $m = [regex]::Match($v, '^var\(\s*(--yr-[A-Za-z0-9-]+)\s*\)$')
    if ($m.Success) { return (Resolve-Token $map $fallbackMap $m.Groups[1].Value) }
    return $v
}

# ---------------- 颜色与对比度 ----------------
function ConvertTo-Rgb([string]$v) {
    $s = $v.Trim()
    if ($s -match '^#([0-9A-Fa-f]{3})$') {
        $h = $Matches[1]
        $s = '#' + $h[0] + $h[0] + $h[1] + $h[1] + $h[2] + $h[2]
    }
    if ($s -match '^#([0-9A-Fa-f]{6})$') {
        $h = $Matches[1]
        return @(
            [Convert]::ToInt32($h.Substring(0, 2), 16),
            [Convert]::ToInt32($h.Substring(2, 2), 16),
            [Convert]::ToInt32($h.Substring(4, 2), 16)
        )
    }
    $m = [regex]::Match($s, '^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)')
    if ($m.Success) {
        return @([double]$m.Groups[1].Value, [double]$m.Groups[2].Value, [double]$m.Groups[3].Value)
    }
    return $null
}

function Get-Lum($rgb) {
    $chan = @()
    foreach ($c in $rgb) {
        $x = [double]$c / 255
        if ($x -le 0.03928) { $chan += $x / 12.92 }
        else { $chan += [Math]::Pow(($x + 0.055) / 1.055, 2.4) }
    }
    return 0.2126 * $chan[0] + 0.7152 * $chan[1] + 0.0722 * $chan[2]
}

function Get-Ratio($a, $b) {
    $la = Get-Lum $a
    $lb = Get-Lum $b
    $hi = [Math]::Max($la, $lb)
    $lo = [Math]::Min($la, $lb)
    return ($hi + 0.05) / ($lo + 0.05)
}

# ---------------- 开跑 ----------------
$lightMap = Get-Decls (Get-RuleBlock $cssText ':root')
if ($lightMap.Count -eq 0) {
    Write-Host "令牌文件里找不到 :root 的颜色声明" -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host ("YRUI 可读性门禁　令牌 {0}" -f $cfg.tokenFile) -ForegroundColor Cyan
Write-Host ("  正文要求 {0}:1　大字号底线 {1}:1　（皮肤与令牌.md 第六节）" -f $bodyRatio, $largeRatio) -ForegroundColor DarkGray

$fail = New-Object System.Collections.Generic.List[string]
$warn = New-Object System.Collections.Generic.List[string]
$checked = 0
$minSeen = 99.0

foreach ($t in $cfg.themes) {
    $map = $lightMap
    if ($t.selector -ne ':root') { $map = Get-Decls (Get-RuleBlock $cssText $t.selector) }
    else { $map = Get-Decls (Get-RuleBlock $cssText ':root') }
    $isDark = ($t.selector -ne ':root')

    Write-Host ''
    Write-Host ("  {0}（{1}）" -f $t.name, $t.selector) -ForegroundColor White
    Write-Host ("  {0,-22} {1,-34} {2,7}  {3}" -f '用途', '前景 / 背景', '比值', '判定') -ForegroundColor DarkGray
    Write-Host ('  ' + ('-' * 76)) -ForegroundColor DarkGray

    foreach ($p in $cfg.pairs) {
        $fgVal = Resolve-Token $map $lightMap $p.fg
        $bgVal = Resolve-Token $map $lightMap $p.bg
        if (-not $fgVal -or -not $bgVal) {
            $fail.Add(("{0}：令牌 {1} / {2} 取不到值" -f $t.name, $p.fg, $p.bg))
            continue
        }
        $fgRgb = ConvertTo-Rgb $fgVal
        $bgRgb = ConvertTo-Rgb $bgVal
        if (-not $fgRgb -or -not $bgRgb) {
            $fail.Add(("{0} / {1}：不是 hex 或 rgb()，算不了对比度（{2} / {3}）" -f $t.name, $p.label, $fgVal, $bgVal))
            continue
        }
        $r = Get-Ratio $fgRgb $bgRgb
        $checked++
        if ($r -lt $minSeen) { $minSeen = $r }

        $tag = ''
        $color = 'Green'
        if ($r -ge $bodyRatio) { $tag = '达标（正文）' }
        elseif ($r -ge $largeRatio) {
            $tag = '仅够大字号'
            $color = 'Yellow'
            $warn.Add(("{0} / {1}：{2:N2}:1，低于正文线 {3}（" -f $t.name, $p.label, $r, $bodyRatio) + '只够大字号）')
        }
        else {
            $tag = '不合格'
            $color = 'Red'
            $fail.Add(("{0} / {1}：{2:N2}:1，低于大字号底线 {3}" -f $t.name, $p.label, $r, $largeRatio))
        }
        Write-Host ("  {0,-22} {1,-34} {2,7:N2}  {3}" -f $p.label, ($p.fg.Replace('--yr-color-', '') + ' / ' + $p.bg.Replace('--yr-color-', '')), $r, $tag) -ForegroundColor $color
    }

    # 暗色主题不许出现纯黑纯白（刺眼，皮肤与令牌.md 第六节）
    if ($isDark) {
        foreach ($bad in $cfg.darkForbidden) {
            $hit = @($map.Keys | Where-Object { ([string]$map[$_]).Trim().ToLower() -eq $bad })
            foreach ($k in $hit) {
                $fail.Add(("{0}：{1} 直接写 {2}，暗色下用近黑近白" -f $t.name, $k, $bad))
            }
        }
    }
}

Write-Host ('-' * 62) -ForegroundColor DarkGray
foreach ($w in $warn) { Write-Host ("  [低]  " + $w) -ForegroundColor Yellow }

if ($fail.Count -gt 0) {
    Write-Host ("可读性门禁失败：{0} 对配色，{1} 项不合格，最低 {2:N2}:1" -f $checked, $fail.Count, $minSeen) -ForegroundColor Red
    foreach ($m in $fail) { Write-Host ("   - " + $m) -ForegroundColor Red }
    Write-Host '  改法：调令牌值（skin.css 是唯一允许写颜色字面量的地方），别在控件 CSS 里绕。' -ForegroundColor DarkYellow
    exit 1
}

Write-Host ("可读性门禁通过：{0} 对配色全部不低于 {1}:1，最低 {2:N2}:1" -f $checked, $largeRatio, $minSeen) -ForegroundColor Green
if ($warn.Count -gt 0) {
    Write-Host ("  其中 {0} 对只够大字号，标出来了：用在 12px 小字上就等于不合格。" -f $warn.Count) -ForegroundColor DarkYellow
}
exit 0
