<#
.SYNOPSIS
    把 testdata\ 下的每份 .json 派生出一份 .json.js，并生成清单 index.json。

.DESCRIPTION
    `docs\测试与数据.md` 第三节定的双通路：http 下测试页用 fetch 取 .json，`file://` 下 fetch 会被
    CORS 拦掉，所以每个 fixture 旁边要有一份 `.json.js`（内容为 `YR_FIXTURES['id'] = {...}`）。

    两份**绝不许手工维护**——同一份数据写两遍必然分叉。改了 json 就跑一次本脚本；
    用 -Check 可以只检查是否同步（生成物缺失或内容过期就返回 1，给 CI 用）。

    写入时按原样内嵌 json 文本，不重新序列化：省一遍解析、也不会把中文转成 \uXXXX。

.PARAMETER Check
    只比对不落盘。发现缺文件或内容与 json 不一致时列出并返回 1。

.PARAMETER Root
    换一个 testdata 目录（默认仓库根的 testdata\）。

.EXAMPLE
    powershell -File tools\make-fixtures.ps1
    powershell -File tools\make-fixtures.ps1 -Check

.NOTES
    退出码：0 全部同步（或已写齐）/ 1 -Check 下发现不同步、或某份 json 读不出来。
#>
param(
    [switch]$Check,
    [string]$Root = ''
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not $Root) { $Root = Join-Path $repoRoot 'testdata' }
if (-not (Test-Path -LiteralPath $Root)) {
    Write-Host "找不到 testdata 目录：$Root" -ForegroundColor Red
    exit 1
}
$utf8 = New-Object Text.UTF8Encoding($false)

function Get-LfText([string]$s) {
    # 统一成 LF 再落盘与比对：Windows 检出（CRLF）与 Linux/CI 检出（LF）都要判同一份内容，
    # 否则本地全绿、CI 一上来就红在这上面（2026-12-15 实际踩到）
    if ($null -eq $s) { return $null }
    return ($s -replace "`r`n", "`n")
}

function New-FixtureJs([string]$Id, [string]$RawJson) {
    # 用原始 json 文本内嵌：不重新序列化，中文保持原样，也省掉大文件的一次解析
    return "window.YR_FIXTURES = window.YR_FIXTURES || {};`nYR_FIXTURES[""$Id""] = $RawJson;`n"
}

$files = @(Get-ChildItem -LiteralPath $Root -Recurse -File -Filter '*.json' |
    Where-Object { $_.Name -ne 'index.json' } |
    Sort-Object FullName)

if ($files.Count -eq 0) {
    Write-Host "testdata 下没有 .json：$Root" -ForegroundColor Red
    exit 1
}

$items = @()
$changed = 0
$broken = @()

foreach ($f in $files) {
    $rel = $f.FullName.Substring($Root.Length).TrimStart('\', '/') -replace '\\', '/'
    $raw = ''
    $obj = $null
    try {
        $raw = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
        $obj = $raw | ConvertFrom-Json
    } catch {
        $broken += "$rel（JSON 解析失败：$($_.Exception.Message)）"
        continue
    }
    # id 必须自描述，且与路径对得上：grid\multi-page.json → grid.multi-page
    $expectId = ($rel -replace '\.json$', '') -replace '/', '.'
    $id = if ($obj.id) { [string]$obj.id } else { '' }
    if (-not $id) {
        $broken += "$rel（缺 id 字段，应为 $expectId）"
        continue
    }
    if ($id -ne $expectId) {
        $broken += "$rel（id 是 $id，按路径应为 $expectId）"
        continue
    }
    if ($null -eq $obj.schema) {
        $broken += "$rel（缺 schema 字段）"
        continue
    }

    $items += [ordered]@{
        id    = $id
        title = if ($obj.title) { [string]$obj.title } else { $id }
        path  = $rel
        # 字节数按 LF 归一化后算：CRLF 检出的机器与 CI 的 LF 检出必须记同一个数，
        # 否则清单每次在不同平台上都"不一致"
        bytes = $utf8.GetByteCount((Get-LfText $raw))
        note  = if ($obj.note) { [string]$obj.note } else { '' }
    }

    $jsPath = $f.FullName + '.js'
    $want = Get-LfText (New-FixtureJs $id $raw.TrimEnd())
    $has = if (Test-Path -LiteralPath $jsPath) { [IO.File]::ReadAllText($jsPath, [Text.Encoding]::UTF8) } else { $null }
    if ($Check) {
        if ($null -eq $has) {
            $broken += "$rel（缺 $([IO.Path]::GetFileName($jsPath))）"
        } elseif ((Get-LfText $has).TrimEnd() -ne $want.TrimEnd()) {
            $broken += "$rel（$([IO.Path]::GetFileName($jsPath)) 与 json 不一致，重新跑本脚本）"
        }
    } else {
        [IO.File]::WriteAllText($jsPath, $want, $utf8)
        $changed++
    }
}

# 清单：测试页只读这一份就知道有哪些 fixture，不用把文件名写死在页面里
$indexObj = [ordered]@{
    schema = 1
    id     = 'index'
    title  = 'fixture 清单'
    note   = '由 tools\make-fixtures.ps1 生成，别手改'
    count  = $items.Count
    items  = $items
}
$indexPath = Join-Path $Root 'index.json'
$indexRaw = Get-LfText ($indexObj | ConvertTo-Json -Depth 8)
$indexJsPath = $indexPath + '.js'
$indexWant = Get-LfText (New-FixtureJs 'index' $indexRaw.TrimEnd())
if ($Check) {
    if (-not (Test-Path -LiteralPath $indexPath)) {
        $broken += 'index.json（缺清单）'
    } else {
        $nowIndex = [IO.File]::ReadAllText($indexPath, [Text.Encoding]::UTF8)
        $nowItems = ($nowIndex | ConvertFrom-Json).items
        # 只比 id 集合与字节数：时间戳类字段不入清单，避免每次跑都"不同步"
        $a = (@($nowItems) | ForEach-Object { "$($_.id):$($_.bytes)" }) -join '|'
        $b = (@($items) | ForEach-Object { "$($_.id):$($_.bytes)" }) -join '|'
        if ($a -ne $b) { $broken += 'index.json（清单与目录不一致）' }
    }
    if (Test-Path -LiteralPath $indexJsPath) {
        $hasJs = [IO.File]::ReadAllText($indexJsPath, [Text.Encoding]::UTF8)
        if ((Get-LfText $hasJs).TrimEnd() -ne $indexWant.TrimEnd()) { $broken += 'index.json.js（与 index.json 不一致）' }
    } else {
        $broken += 'index.json.js（缺文件）'
    }
} else {
    [IO.File]::WriteAllText($indexPath, $indexRaw + "`n", $utf8)
    [IO.File]::WriteAllText($indexJsPath, $indexWant, $utf8)
}

if ($broken.Count -gt 0) {
    Write-Host 'fixture 有问题：' -ForegroundColor Red
    foreach ($b in $broken) { Write-Host "  - $b" -ForegroundColor Red }
    exit 1
}

if ($Check) {
    Write-Host "fixture 全部同步：$($items.Count) 份 json + 各自的 .json.js + index" -ForegroundColor Green
} else {
    Write-Host "已生成：$($items.Count) 份 .json.js + index.json + index.json.js（写入 $changed 份）"
}
exit 0
