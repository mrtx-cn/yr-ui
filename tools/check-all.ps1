# =====================================================================
# YRUI 一键自检：所有门禁按顺序跑一遍
#  0. 冻结件门禁 tools\check-frozen.ps1（登记表 tools\frozen.config.json；
#      核对比对共用内核有没有被悄悄改过。纯文件哈希，几十毫秒，放最前面挡人）
#   1. 风格门禁  tools\check-style.ps1
#   2. 许可门禁  tools\check-license.ps1
#   3. 现代性门禁 tools\check-modern.ps1（IE 痕迹 / 前缀死代码 / 特性 vs 壳内核 152）
#   4. 扩展点门禁 tools\check-ext.ps1（白名单 ↔ 注册 ↔ 取用，禁 console/fetch 绕道）
#   5. 可读性门禁 tools\check-a11y.ps1（WCAG 对比度，纯静态）
#   6. 全球化门禁 tools\check-global.ps1（零外部请求 / 相对路径 / 无状态 / UTC，纯静态）
#   7. 组包      tools\pack.ps1（顺带写出 dist\manifest.json）
#   8. 文档数据  tools\gen-docs.ps1 -Check（docs\*.md → docs\docs.data.js，md 改了没重跑就红）
#   9. 体积门禁  tools\check-size.ps1
#  10. 类型声明门禁 tools\check-dts.ps1（api\yr-ui.d.ts 拿 tsc --strict 编两道，需要外部 tsc）
#      第十环的特殊约定：找不到 tsc 时 check-dts 返回 2，这里记成"跳过"而不是失败——
#      本库不引构建链，TypeScript 是外部工具，没装的机器不该红。但跳过会**明着打出来**，
#      不是静默放过：静默跳过等于假装跑过了。tsc 在哪找见 tools\pack.config.json 的 tscCandidates。
# 5、6 两环 2026-12-16 起进默认：都是纯静态、不开浏览器，此前挂在 -All 下，
# 默认不跑等于平时没人跑（"挪到可选就等于没有"）。这两环实测各 1.7–1.9 s，
# 相对整轮可以忽略。整轮总耗时实测 30–36 s：组包 8 s（单进程批处理，改造前逐份起进程是 55 s）、
# 文档数据约 6 s（22 篇 md 转一遍 HTML 再逐字比对），其余七环里每环约 1.2 s 是 PowerShell 5.1 的启动开销。
# 第十环（类型声明）另加约 3 s：tsc 编两遍，各 1–1.5 s。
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

# node 的位置同样不写死：先看环境变量 YRUI_NODE，再按 tools\pack.config.json 的
# nodeCandidates 找（组包用的就是这份清单，别在第二个地方各写一遍）。找不到就跳过
# 需要 node 的那一环，并在汇总里标出来——静默跳过等于假装跑过了。
function Resolve-NodeExe {
    $list = New-Object System.Collections.Generic.List[string]
    if ($env:YRUI_NODE) { $list.Add($env:YRUI_NODE) }
    $cfgPath = Join-Path $root 'tools\pack.config.json'
    if (Test-Path -LiteralPath $cfgPath) {
        try {
            $c = [System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
            foreach ($n in @($c.nodeCandidates)) { if ($n) { $list.Add([string]$n) } }
        }
        catch {
            # 配置读坏了不该让自检起不来：下面还有 PATH 兜底
        }
    }
    $list.Add('node')
    foreach ($c in $list) {
        $x = [Environment]::ExpandEnvironmentVariables($c)
        if (Test-Path -LiteralPath $x) { return (Resolve-Path -LiteralPath $x).Path }
        if (-not $x.Contains('\') -and -not $x.Contains('/')) {
            $g = Get-Command $x -ErrorAction SilentlyContinue
            if ($g) { return $g.Source }
        }
    }
    return $null
}
$nodeExe = Resolve-NodeExe

$script:lastCode = 0
function Step([string]$name, [scriptblock]$work, [switch]$SkipOn2) {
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
    # 退出码 2 的约定只给"外部工具没装"用（目前是第十环的 tsc）：记成跳过，不算失败
    $skip = ($SkipOn2 -and $code -eq 2)
    if ($skip) { $code = 0 }
    $steps.Add([pscustomobject]@{ Name = $name; Code = $code; Skipped = $skip })
}

$styleScript = Join-Path $root 'tools\check-style.ps1'
$frozenScript = Join-Path $root 'tools\check-frozen.ps1'
$licenseScript = Join-Path $root 'tools\check-license.ps1'
$modernScript = Join-Path $root 'tools\check-modern.ps1'
$extScript = Join-Path $root 'tools\check-ext.ps1'
$packScript = Join-Path $root 'tools\pack.ps1'
$sizeScript = Join-Path $root 'tools\check-size.ps1'
$a11yScript = Join-Path $root 'tools\check-a11y.ps1'
$globalScript = Join-Path $root 'tools\check-global.ps1'
$touchScript = Join-Path $root 'tools\touch-check.ps1'
$benchScript = Join-Path $root 'tools\bench.ps1'
$dtsScript = Join-Path $root 'tools\check-dts.ps1'

Step '冻结件门禁' { & $psExe -NoProfile -File $frozenScript }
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
# 文档数据：docs\*.md → docs\docs.data.js 是生成物，md 改了没重跑 gen-docs，
# 只表现为"菜单里读到旧正文"，不报任何错，只能靠这道门禁咬。
# 这一环原名"编辑器端到端"（打包清单 + 发布链 + 文件↔画布同步链）。2026-12-18 编辑器
# 出仓后，那三条 node 脚本随它一起走了，只剩文档校验这一件事，名字一并改过来——
# 门禁名和它干的事对不上，接手的人第一眼就会问"编辑器在哪"。
Step '文档数据' {
    # 文档手册的正文是生成物（docs\*.md → docs\docs.data.js），md 改了没重跑 gen-docs
    # 只表现为"菜单里读到旧正文"，不报任何错，所以在这里咬一次
    & $psExe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\gen-docs.ps1') -Check
    if ($LASTEXITCODE -ne 0) { throw '文档数据是旧的（tools\gen-docs.ps1 -Check）' }
    # 打包清单自检只服务 editor：它校验的是 canvas.html 点名的那批文件在不在配置里登记过。
    # 编辑器出仓后这份工具跟着走了，框架仓没有它时明着跳过一次。
    $manScript = Join-Path $root 'tools\pack-manifest.ps1'
    if (Test-Path -LiteralPath $manScript) {
        & $psExe -NoProfile -ExecutionPolicy Bypass -File $manScript -Quiet
        if ($LASTEXITCODE -ne 0) { throw '打包清单漏登记（tools\pack-manifest.ps1）' }
    }
    else {
        Write-Host '  [--] tools\pack-manifest.ps1 不在本仓库：编辑器打包清单自检跳过' -ForegroundColor DarkYellow
    }
    $e2eIn = (Join-Path $root 'tools\publish-e2e.js')
    if (-not $nodeExe) {
        Write-Host '  [--] 没找到 node：发布链与同步链跳过' -ForegroundColor DarkYellow
    }
    elseif (-not (Test-Path -LiteralPath (Join-Path $root 'editor'))) {
        # 编辑器已经不在公开仓（独立商业产品，见 LICENSE-SCOPE.md）。这两条链测的是编辑器
        # 自己的发布与"文件↔画布"同步，框架仓没有 editor\ 时明着说跳过，不静默放过。
        Write-Host '  [--] editor\ 不在本仓库：发布链与同步链跳过（归编辑器自己的仓库跑）' -ForegroundColor DarkYellow
    }
    elseif (-not (Test-Path -LiteralPath $e2eIn)) {
        Write-Host '  [--] tools\publish-e2e.js 不在本仓库：发布链与同步链跳过' -ForegroundColor DarkYellow
    }
    else {
        & $nodeExe $e2eIn
        if ($LASTEXITCODE -ne 0) { throw '发布链未通过（tools\publish-e2e.js）' }
        & $nodeExe (Join-Path $root 'tools\sync-e2e.js')
        if ($LASTEXITCODE -ne 0) { throw '同步链未通过（tools\sync-e2e.js）' }
    }
}
Step '体积门禁' { & $psExe -NoProfile -File $sizeScript }
# 类型声明：d.ts 是生成物，生成出来不等于能用。tsc 从 tools\pack.config.json 的
# tscCandidates 找；找不到就跳过（退出码 2），跳过会在汇总里单独标出来。
Step '类型声明门禁' { & $psExe -NoProfile -File $dtsScript } -SkipOn2

Write-Host ''
Write-Host ('-' * 62) -ForegroundColor DarkGray
$bad = @($steps | Where-Object { $_.Code -ne 0 })
foreach ($s in $steps) {
    if ($s.Skipped) {
        Write-Host ("  跳过  {0}（没装 tsc，见 pack.config.json 的 tscCandidates）" -f $s.Name) -ForegroundColor DarkYellow
    }
    elseif ($s.Code -eq 0) {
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