# =====================================================================
# YRUI 全球化门禁：四条纪律的静态检查（不开浏览器）
#   规则、允许清单全在 tools\check-global.config.json，脚本里不写死。
#   依据：docs\全球化约定.md 第四节（全天候部署）
#     G1 零外部请求 / G2 相对路径 / G3 无状态 / G4 时间只走 UTC
#   只扫 src\：dev\ 与 tests\ 里的 http 串是样本数据，不是真请求。
# 退出码：0 通过 / 1 有违规
# 用法： powershell -File tools\check-global.ps1
#        powershell -File tools\check-global.ps1 -List     # 只列规则与允许清单
# 说明：纯静态、不开浏览器，**已进 check-all 默认八环**（2026-12-16 起；此前挂在 -All 下，
#       默认不跑等于平时没人跑）。实测单跑约 2 s，其中 1.2 s 是 PowerShell 5.1 自身启动
#       （八环各起一个子进程，光启动就是十秒量级），扫描本身约 0.8 s。
# =====================================================================
[CmdletBinding()]
param(
    [switch]$List
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) { $root = (Get-Location).Path }

$cfgPath = Join-Path $root 'tools\check-global.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json

if ($List) {
    Write-Host 'YRUI 全球化门禁　四条纪律（docs\全球化约定.md 第四节）' -ForegroundColor Cyan
    foreach ($r in $cfg.rules) {
        '{0}  {1,-12} 范围 {2,-7} {3}' -f $r.id, $r.name, $r.scope, $r.why | Write-Host
        foreach ($a in $r.allow) {
            '     允许  {0}  {1}' -f $a.file, $a.reason | Write-Host
        }
    }
    '允许的外部域名：{0}' -f ($cfg.urlAllow -join ', ') | Write-Host
    exit 0
}

# ---------------- 取文件 ----------------
# scan.js / scan.css 可以是单个目录名，也可以是数组（src + editor 同一套规矩）
$scanDirs = @()
foreach ($kind in @('js', 'css')) {
    foreach ($d in @($cfg.scan.$kind)) {
        if (-not $d) { continue }
        $dirPath = Join-Path $root ([string]$d)
        if ((Test-Path -LiteralPath $dirPath) -and ($scanDirs -notcontains $dirPath)) {
            $scanDirs += $dirPath
        }
    }
}

function Get-ScanFiles([string]$kind) {
    $ext = if ($kind -eq 'js') { '*.js' } else { '*.css' }
    $out = @()
    # 第三方目录按 scan.exclude 跳过：Ace 里那些 CDN 兜底地址不是我们发的请求，
    # 它自己的来源与指纹登记在 editor\vendor\SOURCES.md，另有许可门禁逐字节核对
    $excl = @($cfg.scan.exclude) | Where-Object { $_ } |
        ForEach-Object { ([string]$_).Replace('/', '\').TrimEnd('\') }
    foreach ($d in @($cfg.scan.$kind)) {
        if (-not $d) { continue }
        $dirPath = Join-Path $root ([string]$d)
        if (-not (Test-Path -LiteralPath $dirPath)) { continue }
        $out += @(Get-ChildItem -LiteralPath $dirPath -Recurse -File -Filter $ext | Where-Object {
                $rel = $_.FullName.Substring($root.Length + 1).Replace('/', '\')
                $skip = $false
                foreach ($e in $excl) {
                    if ($rel.StartsWith($e + '\', [StringComparison]::OrdinalIgnoreCase)) {
                        $skip = $true
                        break
                    }
                }
                -not $skip
            })
    }
    return $out
}

$files = @{}
foreach ($kind in @('js', 'css')) {
    $files[$kind] = Get-ScanFiles $kind
}

if (-not $files['js'].Count -and -not $files['css'].Count) {
    Write-Host '  [--]   src\ 里没有 .js/.css，无内容可检' -ForegroundColor DarkYellow
    exit 0
}

# ---------------- 规则预编译 ----------------
# 原来每条规则各自把每个文件从头读一遍（4 条规则 = 同一个文件读 4 次、逐行迭代近十万次），
# 再对每一行调一次 Test-CommentLine / Test-Allowed —— PowerShell 的函数调用比正则慢一个量级，
# 整条门禁实测 6.2 s。要进默认八环，先把它压下来：正则只编译一次、判据内联、
# 文件级先粗筛（整份不含该规则模式就跳过逐行），实测 6.2 s → 2.0 s（其中 1.2 s 是进程启动）。
$urlRx = [regex]::new('https?://([A-Za-z0-9.-]+)')
$rules = @()
$ord = 0
foreach ($r in $cfg.rules) {
    $allow = @()
    foreach ($a in @($r.allow)) {
        if (-not $a) { continue }
        $allow += [pscustomobject]@{ like = ('*' + [string]$a.file); rx = [regex]::new([string]$a.match) }
    }
    $rules += [pscustomobject]@{
        ord   = $ord
        id    = [string]$r.id
        name  = [string]$r.name
        rx    = [regex]::new([string]$r.pattern)
        kinds = @(([string]$r.scope).Split(',') | ForEach-Object { $_.Trim() })
        allow = $allow
        hits  = 0
    }
    $ord++
}

# ---------------- 扫描 ----------------
$violations = New-Object System.Collections.ArrayList
$enc = [Text.Encoding]::UTF8

foreach ($kind in @('js', 'css')) {
    $ofKind = @($rules | Where-Object { $_.kinds -contains $kind })
    if ($ofKind.Count -eq 0) { continue }
    foreach ($f in $files[$kind]) {
        if (-not $f) { continue }
        $rel = $f.FullName
        foreach ($d in $scanDirs) {
            if ($rel.StartsWith($d, [StringComparison]::OrdinalIgnoreCase)) {
                $rel = $rel.Substring($d.Length)
                break
            }
        }
        $rel = $rel.Replace('\', '/').TrimStart('/')

        # 文件级粗筛：整份文件都不含这条规则的模式，就不必逐行看。
        # 46 个文件里绝大多数既没有外部 URL，也没有绝对路径与本地时间，这一层筛掉九成工作。
        $text = [IO.File]::ReadAllText($f.FullName, $enc)
        $active = @($ofKind | Where-Object { $_.rx.IsMatch($text) })
        if ($active.Count -eq 0) { continue }

        $lines = $text -split "\r?\n"
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            $no = $i + 1
            # 整行注释直接跳过：文档里写 http 例子是正常的，不该报
            $t = $line.TrimStart()
            if ($t.StartsWith('//') -or $t.StartsWith('*') -or $t.StartsWith('/*') -or $t.StartsWith('<!--')) {
                continue
            }
            foreach ($r in $active) {
                if (-not $r.rx.IsMatch($line)) { continue }
                if ($r.id -eq 'G1') {
                    $ok = $true
                    foreach ($m in $urlRx.Matches($line)) {
                        if ($cfg.urlAllow -notcontains $m.Groups[1].Value) { $ok = $false; break }
                    }
                    if ($ok) { continue }
                }
                $allowed = $false
                foreach ($a in $r.allow) {
                    if (($rel -like $a.like) -and $a.rx.IsMatch($line)) { $allowed = $true; break }
                }
                if ($allowed) { continue }
                $r.hits++
                [void]$violations.Add([pscustomobject]@{
                    Ord  = $r.ord
                    Rule = $r.id
                    Name = $r.name
                    File = $rel
                    Line = $no
                    Text = $line.Trim()
                })
            }
        }
    }
}

# ---------------- 汇总 ----------------
Write-Host ''
Write-Host '--------------------------------------------------------------' -ForegroundColor DarkGray
$bad = $violations.Count
foreach ($rule in $rules) {
    $n = $rule.hits
    $flag = if ($n -gt 0) { '违规' } else { '通过' }
    $color = if ($n -gt 0) { 'Red' } else { 'Green' }
    '  {0,-5} {1,-12} {2,3} 处　{3}' -f $rule.id, $rule.name, $n, $flag | Write-Host -ForegroundColor $color
}
Write-Host '--------------------------------------------------------------' -ForegroundColor DarkGray

if ($bad -gt 0) {
    Write-Host ''
    foreach ($v in ($violations | Sort-Object Ord)) {
        '{0} {1}:{2}  {3}' -f $v.Rule, $v.File, $v.Line, $v.Text | Write-Host -ForegroundColor Red
    }
    Write-Host ''
    Write-Host ("全球化门禁未通过：{0} 处违规（规则说明见 docs\全球化约定.md 第四节）" -f $bad) -ForegroundColor Red
    exit 1
}

Write-Host '全球化门禁通过：零外部请求、无绝对路径、无 cookie/session 状态、时间只走 UTC。' -ForegroundColor Green
exit 0
