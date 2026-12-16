# =====================================================================
# YRUI 一键自检：所有门禁按顺序跑一遍
#   1. 风格门禁  tools\check-style.ps1
#   2. 许可门禁  tools\check-license.ps1
#   3. 现代性门禁 tools\check-modern.ps1（IE 痕迹 / 前缀死代码 / 特性 vs 壳内核 152）
#   4. 扩展点门禁 tools\check-ext.ps1（白名单 ↔ 注册 ↔ 取用，禁 console/fetch 绕道）
#   5. 可读性门禁 tools\check-a11y.ps1（WCAG 对比度，纯静态）
#   6. 全球化门禁 tools\check-global.ps1（零外部请求 / 相对路径 / 无状态 / UTC，纯静态）
#   7. 组包      tools\pack.ps1（顺带写出 dist\manifest.json）
#   8. 体积门禁  tools\check-size.ps1
# 5、6 两环 2026-12-16 起进默认：都是纯静态、不开浏览器，此前挂在 -All 下，
# 默认不跑等于平时没人跑（"挪到可选就等于没有"）。这两环实测各 1.7–1.9 s，
# 相对整轮可以忽略。八环总耗时实测约 80 s，其中组包 55 s（terser/esbuild 各起 node
# 进程压 21 个分片 + 4 个入口包），其余七环里每环约 1.2 s 是 PowerShell 5.1 的启动开销。
# 想快就先单独跑自己刚改的那一环，提交前再整轮跑一遍。
# 可选环（默认不跑，要起浏览器，CI 上没有意义）：
#   -WithTouch  + 触屏门禁（touch-check，要起无头 Firefox 造一台"假手机"）
#   -WithBench  + 性能门禁（bench，要起无头浏览器、比基线，机器慢就抖）
#   -All        兼容旧命令：可读性与全球化已默认纳入，现在不再额外加环
# 退出码：0 全过 / 1 任一环失败
# 用法： powershell -File tools\check-all.ps1
#        powershell -File tools\check-all.ps1 -Only desk     （只组这个包）
#        powershell -File tools\check-all.ps1 -SkipPack      （只查已生成的 manifest）
#        powershell -File tools\check-all.ps1 -WithTouch -WithBench
# 规范来源： docs\测试与数据.md、docs\组包规范.md 第八节、docs\扩展接口约定.md 第一节、
#           docs\许可合规与浏览器基线.md 第二节、docs\全球化约定.md 第四节
# =====================================================================
[CmdletBinding()]
param(
    [string]$Only = '',
    [switch]$SkipPack,
    [switch]$All,
    [switch]$WithTouch,
    [switch]$WithBench
)

# -All 已无实际作用：可读性与全球化 2026-12-16 起进默认八环。保留这个参数只为
# 旧命令（人肉习惯、CI 里写着的 -All）不报"参数不存在"。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'docs'))) {
    $root = (Get-Location).Path
}

$steps = New-Object System.Collections.Generic.List[object]

# 启动器：不同机器 PATH 不一样（有的机器没有 powershell 这个命令），逐级回退。
# 需要指定就用环境变量 YRUI_PS 指向 powershell.exe / pwsh.exe，脚本里不写死路径。
function Resolve-PsExe {
    if ($env:YRUI_PS -and (Test-Path -LiteralPath $env:YRUI_PS)) { return $env:YRUI_PS }
    $cand = @()
    if ($PSHOME) {
        $cand += (Join-Path $PSHOME 'powershell.exe')
        $cand += (Join-Path $PSHOME 'pwsh.exe')
    }
    if ($env:SystemRoot) { $cand += (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') }
    foreach ($c in $cand) {
        if ($c -and (Test-Path -LiteralPath $c)) { return $c }
    }
    foreach ($n in @('powershell', 'pwsh')) {
        $g = Get-Command $n -ErrorAction SilentlyContinue
        if ($g) { return $g.Source }
    }
    throw '找不到 PowerShell 启动器：请设 YRUI_PS 指向 powershell.exe 或 pwsh.exe'
}
$psExe = Resolve-PsExe

$script:lastCode = 0
function Step([string]$name, [scriptblock]$work) {
    Write-Host ''
    Write-Host ("=== $name ===") -ForegroundColor Cyan
    $code = 0
    try {
        & $work
        $code = $LASTEXITCODE
        if ($null -eq $code) { $code = 0 }
    }
    catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
        $code = 1
    }
    $script:lastCode = $code
    $steps.Add([pscustomobject]@{ Name = $name; Code = $code })
}

$styleScript = Join-Path $root 'tools\check-style.ps1'
$licenseScript = Join-Path $root 'tools\check-license.ps1'
$modernScript = Join-Path $root 'tools\check-modern.ps1'
$extScript = Join-Path $root 'tools\check-ext.ps1'
$packScript = Join-Path $root 'tools\pack.ps1'
$sizeScript = Join-Path $root 'tools\check-size.ps1'
$a11yScript = Join-Path $root 'tools\check-a11y.ps1'
$globalScript = Join-Path $root 'tools\check-global.ps1'
$touchScript = Join-Path $root 'tools\touch-check.ps1'
$benchScript = Join-Path $root 'tools\bench.ps1'

Step '风格门禁' { & $psExe -NoProfile -File $styleScript }
Step '许可门禁' { & $psExe -NoProfile -File $licenseScript }
Step '现代性门禁' { & $psExe -NoProfile -File $modernScript }
Step '扩展点门禁' { & $psExe -NoProfile -File $extScript }
Step '可读性门禁' { & $psExe -NoProfile -File $a11yScript }
Step '全球化门禁' { & $psExe -NoProfile -File $globalScript }
if (-not $SkipPack) {
    if ($Only) {
        Step ("组包（$Only）") { & $psExe -NoProfile -File $packScript -Only $Only }
    }
    else {
        Step '组包' { & $psExe -NoProfile -File $packScript }
    }
}
if ($WithTouch) {
    Step '触屏门禁' { & $psExe -NoProfile -ExecutionPolicy Bypass -File $touchScript }
}
if ($WithBench) {
    Step '性能门禁' { & $psExe -NoProfile -File $benchScript }
}
Step '体积门禁' { & $psExe -NoProfile -File $sizeScript }

Write-Host ''
Write-Host ('-' * 62) -ForegroundColor DarkGray
$bad = @($steps | Where-Object { $_.Code -ne 0 })
foreach ($s in $steps) {
    if ($s.Code -eq 0) {
        Write-Host ("  通过  {0}" -f $s.Name) -ForegroundColor Green
    }
    else {
        Write-Host ("  失败  {0}（退出码 {1}）" -f $s.Name, $s.Code) -ForegroundColor Red
    }
}
Write-Host ('-' * 62) -ForegroundColor DarkGray

if ($bad.Count -gt 0) {
    Write-Host ("自检失败：{0} 环没过，先修上面第一个红的。" -f $bad.Count) -ForegroundColor Red
    exit 1
}
Write-Host '自检全绿。' -ForegroundColor Green
exit 0