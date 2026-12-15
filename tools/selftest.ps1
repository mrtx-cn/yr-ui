<#
.SYNOPSIS
    把仓库里所有页面级自检跑一遍，出一张表：哪页、多少项、过没过。

.DESCRIPTION
    这些断言（合计两百多条）以前只能一页页手动打开、自己看页头那行字，参数还各不相同
    （`?selftest=1`、`?run=1&report=1`、有的不带参数自动跑）。本脚本把它们串成一条命令：
    用本机 Edge 无头打开、从 DOM 里抠出"全过"那句、顺手把项数带出来。

    判定口径刻意做成"只认绿句"：每页在配置里写一条 `ok` 正则，**匹配到才算过**，
    没匹配到一律当失败并给出页面里最近的失败行。这样页面崩了、断言多于零但没跑完、
    或者干脆白屏，都不会被误判为通过。

    Edge 在无头模式下有两个老坑（见 `shot.ps1` 的注释）：GUI 子系统程序不等人、
    dump 输出必须重定向到文件再读；另外每个页面用独立临时 profile，避免复用正在运行的实例。

.PARAMETER Only
    只跑名字匹配（支持通配）的页面，例如 `-Only 'grid*'`。

.PARAMETER List
    只列清单与判定规则，不跑浏览器。

.PARAMETER EdgePath
    指定浏览器可执行文件，不给就按 `selftest.config.json` 的 edgeCandidates 依次找。

.EXAMPLE
    powershell -File tools\selftest.ps1
    powershell -File tools\selftest.ps1 -Only '表格*'
    powershell -File tools\selftest.ps1 -List

.NOTES
    退出码：0 全过 / 1 有页面失败（或找不到浏览器、配置读不出）。
#>
param(
    [string]$Only = '',
    [switch]$List,
    [string]$EdgePath = ''
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cfgPath = Join-Path $repoRoot 'tools\selftest.config.json'

function Resolve-AbsPath([string]$Base, [string]$Path) {
    if ([IO.Path]::IsPathRooted($Path)) { return [IO.Path]::GetFullPath($Path) }
    return [IO.Path]::GetFullPath((Join-Path $Base $Path))
}

if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "读不到配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$waitMs = [int]$cfg.defaultWaitMs
if (-not $waitMs) { $waitMs = 20000 }

$pages = @($cfg.pages)
if ($Only) {
    $pages = @($pages | Where-Object { $_.name -like $Only })
    if ($pages.Count -eq 0) {
        Write-Host "没有匹配 -Only '$Only' 的页面。" -ForegroundColor Red
        exit 1
    }
}

if ($List) {
    Write-Host ''
    Write-Host '页面清单（判定规则：页面全文必须匹配 ok 正则）' -ForegroundColor Cyan
    Write-Host ('-' * 78) -ForegroundColor DarkGray
    foreach ($p in $pages) {
        $url = $p.page + $(if ($p.query) { '?' + $p.query } else { '' })
        Write-Host ("  {0,-14} {1}" -f $p.name, $url)
        Write-Host ("      验什么：{0}" -f $p.why) -ForegroundColor DarkGray
        Write-Host ("      判定  ：/{0}/" -f $p.ok) -ForegroundColor DarkGray
    }
    Write-Host ''
    exit 0
}

# 找浏览器：显式 -EdgePath 优先，其次按配置里的候选顺序（配置里写不写死由运维决定）
$exe = ''
if ($EdgePath) {
    $exe = Resolve-AbsPath $repoRoot $EdgePath
} else {
    foreach ($candidate in @($cfg.edgeCandidates)) {
        if (-not $candidate) { continue }
        $probe = Resolve-AbsPath $repoRoot ([Environment]::ExpandEnvironmentVariables($candidate))
        if (Test-Path -LiteralPath $probe) { $exe = $probe; break }
    }
}
if ($exe -and -not (Test-Path -LiteralPath $exe)) { $exe = '' }
if (-not $exe) {
    Write-Host '找不到 Edge：请在 tools\selftest.config.json 的 edgeCandidates 里补一条，或用 -EdgePath 指定。' -ForegroundColor Red
    exit 1
}

# dump 出来的 HTML 去标签、解实体、压空白，剩下纯文本再交给正则
function Get-PageText([string]$html) {
    $s = [regex]::Replace($html, '(?s)<(script|style)[^>]*>.*?</\1>', ' ')
    $s = [regex]::Replace($s, '(?s)<!--.*?-->', ' ')
    $s = [regex]::Replace($s, '<[^>]+>', ' ')
    $s = [System.Net.WebUtility]::HtmlDecode($s)
    return [regex]::Replace($s, '\s+', ' ').Trim()
}

$fileBase = 'file:///' + ($repoRoot -replace '\\', '/') + '/'
$argBase = @()
foreach ($a in @($cfg.extraArgs)) { if ($a) { $argBase += $a } }

$rows = New-Object System.Collections.Generic.List[object]
foreach ($p in $pages) {
    # optional: 页面不在仓库里（编辑器那种闭源目录不进仓库）就跳过，别让公开克隆者为"文件不存在"背红
    if ($p.optional) {
        $localPath = Join-Path $repoRoot ($p.page -split '\?')[0]
        if (-not (Test-Path -LiteralPath $localPath)) {
            $rows.Add([pscustomobject]@{ Name = $p.name; Page = $p.page; Pass = $true; Count = '跳过'; Note = '本机没有这页' })
            Write-Host ("  -- {0,-14}     跳过  {1}" -f $p.name, $p.page) -ForegroundColor DarkYellow
            continue
        }
    }
    $url = $fileBase + $p.page + $(if ($p.query) { '?' + $p.query } else { '' })
    $wait = if ($p.waitMs) { [int]$p.waitMs } else { $waitMs }
    $profileDir = Join-Path $env:TEMP ('yrui-st-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
    $domFile = Join-Path $env:TEMP ('yrui-st-dom-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')
    $errFile = Join-Path $env:TEMP ('yrui-st-err-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')

    $argList = @()
    $argList += $argBase
    $argList += @("--user-data-dir=$profileDir", "--virtual-time-budget=$wait", '--dump-dom', $url)
    $quoted = @($argList | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } })

    $text = ''
    $err = ''
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $proc = Start-Process -FilePath $exe -ArgumentList $quoted -PassThru -Wait -NoNewWindow `
            -RedirectStandardOutput $domFile -RedirectStandardError $errFile
    } catch {
        $ErrorActionPreference = $prevEap
        Write-Host ("启动浏览器失败：{0}" -f $_.Exception.Message) -ForegroundColor Red
        exit 1
    }
    $ErrorActionPreference = $prevEap

    if (Test-Path -LiteralPath $domFile) { $text = Get-PageText ([IO.File]::ReadAllText($domFile, [Text.Encoding]::UTF8)) }
    if (Test-Path -LiteralPath $errFile) { $err = [IO.File]::ReadAllText($errFile, [Text.Encoding]::UTF8) }
    Remove-Item -LiteralPath $domFile, $errFile -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue

    $pass = $false
    $count = ''
    $note = ''
    if ($text) {
        $m = [regex]::Match($text, $p.ok)
        if ($m.Success) {
            $pass = $true
            if ($m.Groups.Count -gt 1) { $count = $m.Groups[1].Value }
            # 附带信息：跳过项、人工项这类"不是失败但要看一眼"的数字
            $extra = [regex]::Match($text, '(项跳过|另 \d+ 条说明|人工 \d+)')
            if ($extra.Success) { $note = $extra.Value }
        } else {
            # 失败：捞页面里最近的失败行（各页的失败文案不尽相同，按可能性从高到低找）
            $bad = [regex]::Match($text, '(有 \d+ 项不过|\d+ 项失败|自检失败|✗[^✗]{0,40}|×[^×]{0,40})')
            if ($bad.Success) { $note = $bad.Value.Trim() }
            elseif ($err -match 'Uncaught|SyntaxError|ReferenceError') {
                $note = ([regex]::Match($err, '(Uncaught|SyntaxError|ReferenceError)[^\r\n]{0,80}')).Value
            } else {
                $note = '没找到"全过"那句（页面崩了或断言没跑完）'
            }
        }
    } else {
        $note = 'dump 不出内容（浏览器没起来或页面不存在）'
    }

    $rows.Add([pscustomobject]@{ Name = $p.name; Page = $p.page; Pass = $pass; Count = $count; Note = $note })

    if ($pass) {
        Write-Host ("  ✓ {0,-14} {1,4} 项  {2}" -f $p.name, $count, $p.page) -ForegroundColor Green
    } else {
        Write-Host ("  ✗ {0,-14}     --  {1}" -f $p.name, $p.page) -ForegroundColor Red
        Write-Host ("      {0}" -f $note) -ForegroundColor DarkYellow
    }
}

$bad = @($rows | Where-Object { -not $_.Pass })
$total = 0
foreach ($r in $rows) { if ($r.Count -match '^\d+$') { $total += [int]$r.Count } }

Write-Host ''
Write-Host ('-' * 62) -ForegroundColor DarkGray
if ($bad.Count -gt 0) {
    Write-Host ("页面自检未全过：{0} / {1} 页有败项，先修上面第一个红的。" -f $bad.Count, $rows.Count) -ForegroundColor Red
    exit 1
}
Write-Host ("页面自检全绿：{0} 页、{1} 项断言。" -f $rows.Count, $total) -ForegroundColor Green
exit 0
