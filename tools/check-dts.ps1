<#
.SYNOPSIS
    验 api\yr-ui.d.ts 到底能不能用：严格模式编译一遍，再拿 tools\dts-usage.ts 当
    "真实用法"编一遍。

.DESCRIPTION
    生成器只保证"按 JSDoc 拼出了一份 .d.ts"，拼得对不对、第三方照着写能不能编过，
    得让 tsc 说话。这里跑两道：

      1. `tsc --noEmit --strict api\yr-ui.d.ts`  —— 声明自身语法与类型必须干净；
      2. `tsc --noEmit --strict tools\dts-usage.ts` —— 照文档写法真用一遍。

    tsc 从本机找：先看 PATH，再看 `-TscPath` 给的路径。找不到工具链就退出码 2
    （"没验"，不是"验不过"）——本库不引构建链，TypeScript 是外部工具，装不装
    由人决定，脚本不能因为没装就把门禁弄红。

.PARAMETER TscPath
    tsc 的完整路径（`...\node_modules\.bin\tsc.cmd` 或全局 tsc.cmd）。

.EXAMPLE
    powershell -File tools\check-dts.ps1

.EXAMPLE
    $env:YRUITSC = 'C:\Users\me\AppData\Local\Temp\yrui-ts\node_modules\.bin\tsc.cmd'
    powershell -File tools\check-dts.ps1

.NOTES
    退出码：0 通过 / 1 有错 / 2 没找到 tsc。
#>
param(
    [string]$TscPath = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$dts = Join-Path $root 'api\yr-ui.d.ts'
$use = Join-Path $root 'tools\dts-usage.ts'

function Say($msg, $color = 'Gray') { Write-Host $msg -ForegroundColor $color }

Say 'YRUI 类型声明检查' 'Cyan'
Say ('根目录：' + $root)
Say ('-' * 62)

foreach ($f in @($dts, $use)) {
    if (-not (Test-Path -LiteralPath $f)) { Say ('缺文件：' + $f) 'Red'; exit 1 }
}

# 找 tsc：显式参数 → 环境变量 → PATH → 常见的全局安装位置
$cands = @()
if ($TscPath) { $cands += $TscPath }
if ($env:YRUITSC) { $cands += $env:YRUITSC }
$onPath = Get-Command 'tsc.cmd', 'tsc' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($onPath) { $cands += $onPath.Source }
foreach ($p in @("$env:APPDATA\npm\tsc.cmd", "$env:ProgramFiles\nodejs\tsc.cmd")) {
    if (Test-Path -LiteralPath $p) { $cands += $p }
}
$tsc = $cands | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $tsc) {
    Say '没找到 tsc（TypeScript）。本库不引构建链，这个检查是可选的：' 'Yellow'
    Say '  npm i typescript@5 --prefix <临时目录>' 'Yellow'
    Say '  再把这个路径传进来：powershell -File tools\check-dts.ps1 -TscPath <临时目录>\node_modules\.bin\tsc.cmd' 'Yellow'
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