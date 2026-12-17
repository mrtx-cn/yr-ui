<#
.SYNOPSIS
    验 api\yr-ui.d.ts 到底能不能用：严格模式编译一遍，再拿 tools\dts-usage.ts 当
    "真实用法"编一遍。

.DESCRIPTION
    生成器只保证"按 JSDoc 拼出了一份 .d.ts"，拼得对不对、第三方照着写能不能编过，
    得让 tsc 说话。这里跑两道：

      1. `tsc --noEmit --strict api\yr-ui.d.ts`  —— 声明自身语法与类型必须干净；
      2. `tsc --noEmit --strict tools\dts-usage.ts` —— 照文档写法真用一遍。

    顺手看一眼新鲜度：src 下的文件比 .d.ts 新，就提一句"可能忘了重生成"（只提示，
    不改退出码——时间戳受 checkout 影响，当证据不够硬）。

    tsc 从哪找：-TscPath → 环境变量 YRUITSC → tools\pack.config.json 的 tscCandidates
    → PATH。候选清单在配置文件里，换机器只改那边。一个都没有就退出码 2（"没验"，
    不是"验不过"）——本库不引构建链，TypeScript 是外部工具，装不装由人决定，
    脚本不能因为机器上没装就把门禁弄红。

.PARAMETER TscPath
    tsc 的完整路径（`...\node_modules\.bin\tsc.cmd` 或全局 tsc.cmd）。

.EXAMPLE
    powershell -File tools\check-dts.ps1

.EXAMPLE
    $env:YRUITSC = 'C:\Users\me\AppData\Local\yrui-ts\node_modules\.bin\tsc.cmd'
    powershell -File tools\check-dts.ps1

.NOTES
    退出码：0 通过 / 1 有错 / 2 没找到 tsc（tools\check-all.ps1 把 2 记成"跳过"）。
#>
param(
    [string]$TscPath = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

# tsc 是 .cmd 批处理，启动时先调 chcp 切代码页。某些终端会话的 PATH 里没有 System32
# （只带用户级路径就启动、或由别的进程直接拉起 pwsh 时常见），于是 tsc 会报
# `'chcp' is not recognized` 并以非零码退出——看起来像"类型错误"，其实是环境缺路。
# 这里把系统目录补回去，让门禁只对类型本身负责。
foreach ($sysDir in @("$env:SystemRoot\System32", "$env:SystemRoot", "$env:SystemRoot\System32\Wbem")) {
    if ($sysDir -and (Test-Path -LiteralPath $sysDir) -and ($env:PATH -notlike "*$sysDir*")) {
        $env:PATH = $sysDir + ';' + $env:PATH
    }
}

$dts = Join-Path $root 'api\yr-ui.d.ts'
$use = Join-Path $root 'tools\dts-usage.ts'
$cfgPath = Join-Path $root 'tools\pack.config.json'

function Say($msg, $color = 'Gray') { Write-Host $msg -ForegroundColor $color }

Say 'YRUI 类型声明检查' 'Cyan'
Say ('根目录：' + $root)
Say ('-' * 62)

foreach ($f in @($dts, $use)) {
    if (-not (Test-Path -LiteralPath $f)) { Say ('缺文件：' + $f) 'Red'; exit 1 }
}

# 同步性：源码动过、.d.ts 没跟着重生成，这里编的就是一份旧声明——tsc 编得再干净也没意义
# （真实漏过一次：`util.isRtl` 与 `Upload.preview` 加进源码后 .d.ts 停在一天前，
#  第三方 TS 用户看不到这两个 API，而门禁照样绿——因为下面只剩时间戳"提醒"、不判红。）
# 现在直接让生成器算一份、与仓库里的逐字比：判据是"同一份生成器的输出"，不会假阳性。
# 结论由 gen-api 自己打（它也用 Write-Host，这里一并输出），所以成功时不重复说一遍。
$gen = Join-Path $root 'tools\gen-api.ps1'
$stale = $false
if (Test-Path -LiteralPath $gen) {
    & $gen -DtsCheck 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { $stale = $true }
} else {
    Say '  [注意] 没找到 tools\gen-api.ps1，跳过同步检查' 'DarkYellow'
}

# 时间戳只作补充提示：时间戳会被 checkout / 复制刷新，不能当判据
$dtsTime = (Get-Item -LiteralPath $dts).LastWriteTime
$newest = Get-ChildItem -LiteralPath (Join-Path $root 'src') -Recurse -File -Filter *.js -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $stale -and $newest -and $newest.LastWriteTime -gt $dtsTime.AddSeconds(1)) {
    Say ('  [注意] src\' + $newest.Name + ' 比 .d.ts 新（' + $newest.LastWriteTime.ToString('MM-dd HH:mm') + '），内容比对通过就不影响使用') 'DarkYellow'
}

# 文档里写 `UI.x.y(...)` 的，都必须真在 API 索引里。
# 真实漏过两处：`UI.html.safe`（这函数根本不存在）、`new UI.layout.form()`（表单容器叫 `UI.form`）。
# 用户照文档抄就报错，而门禁一路绿——因为从来没人比对过"文档说的"和"代码有的"。
$idxPath = Join-Path $root 'api\index.json'
$dangling = @()
$apiCount = 0
if (Test-Path -LiteralPath $idxPath) {
    $apiIdx = [IO.File]::ReadAllText($idxPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    $apiCount = $apiIdx.idx.Count
    $idSet = @{}
    $nameSet = @{}
    foreach ($m in $apiIdx.idx) {
        $idSet[$m.i.ToLower()] = $true
        $nameSet[($m.i.Split('#')[1]).ToLower()] = $m.i
    }
    $scanFiles = @()
    foreach ($dir in @('docs', 'demo', 'dev')) {
        $p = Join-Path $root $dir
        # 别用 -Include：在 -LiteralPath 下它不生效，会把 docs.data.js（生成物）也扫进来，
        # 于是"改了 md 还没重生成"会报成两处悬空，看着像文档错两次。
        if (Test-Path -LiteralPath $p) {
            $scanFiles += @(Get-ChildItem -LiteralPath $p -Recurse -File | Where-Object { $_.Extension -eq '.md' -or $_.Extension -eq '.html' })
        }
    }
    foreach ($f in $scanFiles) {
        $t = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
        foreach ($m in [regex]::Matches($t, 'UI\.([A-Za-z][A-Za-z0-9_]*)\.([A-Za-z_$][\w$]*)')) {
            $modName = $m.Groups[1].Value
            $mem = $m.Groups[2].Value
            # `UI.grid.prototype.xxx` 是讨论实现，prototype 不是成员
            if ($mem -eq 'prototype') { continue }
            if ($idSet.ContainsKey("$($modName.ToLower())#$($mem.ToLower())")) { continue }
            # 挂在 UI 根上的函数属性（`UI.anim.config` / `UI.token.clear`）在索引里按 core 记
            if ($nameSet.ContainsKey("$modName.$mem".ToLower())) { continue }
            $dangling += ('{0} 里的 UI.{1}.{2}' -f $f.Name, $modName, $mem)
        }
    }
}
$dangling = @($dangling | Select-Object -Unique)
if (-not (Test-Path -LiteralPath $idxPath)) {
    Say '  [注意] 没有 api\index.json，跳过文档引用检查' 'DarkYellow'
} elseif ($dangling.Count -eq 0) {
    Say ('  [OK]   文档/demo 引用的 API 全部存在（{0} 条成员）' -f $apiCount) 'Green'
} else {
    Say ('  [悬空] 文档引用了不存在的 API，{0} 处：' -f $dangling.Count) 'Red'
    foreach ($d in $dangling) { Say ('        ' + $d) 'DarkYellow' }
}

# 找 tsc：显式参数 → 环境变量 → 配置文件候选 → PATH
$cands = New-Object System.Collections.Generic.List[string]
if ($TscPath) { $cands.Add($TscPath) }
if ($env:YRUITSC) { $cands.Add($env:YRUITSC) }
if (Test-Path -LiteralPath $cfgPath) {
    try {
        $cfg = [System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
        foreach ($n in @($cfg.tscCandidates)) { if ($n) { $cands.Add([string]$n) } }
    }
    catch {
        # 配置读坏了不该让检查起不来：下面还有 PATH 兜底
    }
}
$cands.Add('tsc.cmd')
$cands.Add('tsc')

$tsc = $null
foreach ($c in $cands) {
    $x = [Environment]::ExpandEnvironmentVariables($c)
    if (Test-Path -LiteralPath $x) { $tsc = (Resolve-Path -LiteralPath $x).Path; break }
    if (-not $x.Contains('\') -and -not $x.Contains('/')) {
        $g = Get-Command $x -ErrorAction SilentlyContinue
        if ($g) { $tsc = $g.Source; break }
    }
}
if (-not $tsc) {
    Say '没找到 tsc（TypeScript）。本库不引构建链，这个检查是可选的：' 'Yellow'
    Say '  npm i typescript@5 --prefix "$env:LOCALAPPDATA\yrui-ts"' 'Yellow'
    Say '  装完直接重跑本脚本即可（候选清单见 tools\pack.config.json 的 tscCandidates）；' 'Yellow'
    Say '  装在别处就传 -TscPath <路径>。' 'Yellow'
    exit 2
}
Say ('tsc：' + $tsc)
Say ('版本：' + (& $tsc -v))

$common = @('--noEmit', '--strict', '--target', 'ES2022', '--lib', 'ES2022,DOM')

Say ''
Say '1) 声明自身（严格模式，不 skipLibCheck）' 'Cyan'
$out1 = & $tsc @common $dts 2>&1
$code1 = $LASTEXITCODE
if ($code1 -eq 0) { Say '   ✓ api\yr-ui.d.ts 干净' 'Green' } else { $out1 | ForEach-Object { Say ('   ' + $_) 'Red' } }

Say ''
Say '2) 真实用法（tools\dts-usage.ts 照文档写一遍）' 'Cyan'
$out2 = & $tsc @common $use 2>&1
$code2 = $LASTEXITCODE
if ($code2 -eq 0) { Say '   ✓ 样例编译通过' 'Green' } else { $out2 | ForEach-Object { Say ('   ' + $_) 'Red' } }

Say ''
Say ('-' * 62)
if ($stale) {
    # 声明落后时 tsc 可能照样绿（编的是旧声明），不能让它把门禁糊过去
    Say '类型声明检查未过：.d.ts 与源码不同步，先跑 tools\gen-api.ps1 -Dts 重生成。' 'Red'
    exit 1
}
if ($dangling.Count -gt 0) {
    Say '类型声明检查未过：文档引用了不存在的 API，改文档（或补上那个 API）后重跑。' 'Red'
    exit 1
}
if ($code1 -eq 0 -and $code2 -eq 0) {
    Say '类型声明检查通过：两道都干净，声明与源码同步，文档引用无悬空。' 'Green'
    exit 0
}
Say '类型声明检查未过：上面红的先修，改完重跑 tools\gen-api.ps1 -Dts。' 'Red'
exit 1