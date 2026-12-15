# =====================================================================
# YRUI 全球化门禁：四条纪律的静态检查（不开浏览器）
#   规则、允许清单全在 tools\check-global.config.json，脚本里不写死。
#   依据：docs\全球化约定.md 第四节（全天候部署）
#     G1 零外部请求 / G2 相对路径 / G3 无状态 / G4 时间只走 UTC
#   只扫 src\：dev\ 与 tests\ 里的 http 串是样本数据，不是真请求。
# 退出码：0 通过 / 1 有违规
# 用法： powershell -File tools\check-global.ps1
#        powershell -File tools\check-global.ps1 -List     # 只列规则与允许清单
# 说明：与 check-a11y、bench 同一类——不串 check-all（要并环得改六处口径与 CI 工作流）。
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
    foreach ($d in @($cfg.scan.$kind)) {
        if (-not $d) { continue }
        $dirPath = Join-Path $root ([string]$d)
        if (-not (Test-Path -LiteralPath $dirPath)) { continue }
        $out += @(Get-ChildItem -LiteralPath $dirPath -Recurse -File -Filter $ext)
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

# ---------------- 注释行判断 ----------------
# 整行注释直接跳过：文档里写 http 例子是正常的，不该报
function Test-CommentLine([string]$line) {
    $t = $line.TrimStart()
    return ($t.StartsWith('//') -or $t.StartsWith('*') -or $t.StartsWith('/*') -or $t.StartsWith('<!--'))
}

# ---------------- 允许清单判断 ----------------
function Test-Allowed($rule, [string]$rel, [string]$line) {
    foreach ($a in $rule.allow) {
        if ($rel -notlike ('*' + $a.file)) { continue }
        if ($line -match $a.match) { return $true }
    }
    return $false
}

function Test-UrlAllowed([string]$line) {
    foreach ($m in [regex]::Matches($line, 'https?://([A-Za-z0-9.-]+)')) {
        $host_ = $m.Groups[1].Value
        if ($cfg.urlAllow -notcontains $host_) { return $false }
    }
    return $true
}

# ---------------- 逐规则扫 ----------------
$violations = New-Object System.Collections.ArrayList
$counts = @{}

foreach ($rule in $cfg.rules) {
    $counts[$rule.id] = 0
    $kinds = $rule.scope.Split(',')
    foreach ($kind in $kinds) {
        foreach ($f in $files[$kind.Trim()]) {
            $rel = $f.FullName
            foreach ($d in $scanDirs) {
                if ($rel.StartsWith($d, [StringComparison]::OrdinalIgnoreCase)) {
                    $rel = $rel.Substring($d.Length)
                    break
                }
            }
            $rel = $rel.Replace('\', '/').TrimStart('/')
            $no = 0
            foreach ($line in [IO.File]::ReadLines($f.FullName, [Text.Encoding]::UTF8)) {
                $no++
                if (Test-CommentLine $line) { continue }
                if ($line -notmatch $rule.pattern) { continue }
                if ($rule.id -eq 'G1' -and (Test-UrlAllowed $line)) { continue }
                if (Test-Allowed $rule $rel $line) { continue }
                $counts[$rule.id]++
                [void]$violations.Add([pscustomobject]@{
                    Rule = $rule.id
                    Name = $rule.name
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
foreach ($rule in $cfg.rules) {
    $n = $counts[$rule.id]
    $flag = if ($n -gt 0) { '违规' } else { '通过' }
    $color = if ($n -gt 0) { 'Red' } else { 'Green' }
    '  {0,-5} {1,-12} {2,3} 处　{3}' -f $rule.id, $rule.name, $n, $flag | Write-Host -ForegroundColor $color
}
Write-Host '--------------------------------------------------------------' -ForegroundColor DarkGray

if ($bad -gt 0) {
    Write-Host ''
    foreach ($v in $violations) {
        '{0} {1}:{2}  {3}' -f $v.Rule, $v.File, $v.Line, $v.Text | Write-Host -ForegroundColor Red
    }
    Write-Host ''
    Write-Host ("全球化门禁未通过：{0} 处违规（规则说明见 docs\全球化约定.md 第四节）" -f $bad) -ForegroundColor Red
    exit 1
}

Write-Host '全球化门禁通过：零外部请求、无绝对路径、无 cookie/session 状态、时间只走 UTC。' -ForegroundColor Green
exit 0
