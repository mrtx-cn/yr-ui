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

# 新鲜度：源码动过、.d.ts 没跟着重生成，这里编的是一份旧声明
$dtsTime = (Get-Item -LiteralPath $dts).LastWriteTime
$newest = Get-ChildItem -LiteralPath (Join-Path $root 'src') -Recurse -File -Filter *.js -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($newest -and $newest.LastWriteTime -gt $dtsTime.AddSeconds(1)) {
    Say ('  [注意] src\' + $newest.Name + ' 比 .d.ts 新（' + $newest.LastWriteTime.ToString('MM-dd HH:mm') + '），可能忘了重跑 gen-api -Dts') 'DarkYellow'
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
if ($code1 -eq 0 -and $code2 -eq 0) {
    Say '类型声明检查通过：两道都干净。' 'Green'
    exit 0
}
Say '类型声明检查未过：上面红的先修，改完重跑 tools\gen-api.ps1 -Dts。' 'Red'
exit 1