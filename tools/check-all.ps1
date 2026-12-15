# =====================================================================
# YRUI 一键自检：所有门禁按顺序跑一遍
#   1. 风格门禁  tools\check-style.ps1
#   2. 许可门禁  tools\check-license.ps1
#   3. 现代性门禁 tools\check-modern.ps1（IE 痕迹 / 前缀死代码 / 特性 vs 壳内核 152）
#   4. 扩展点门禁 tools\check-ext.ps1（白名单 ↔ 注册 ↔ 取用，禁 console/fetch 绕道）
#   5. 组包      tools\pack.ps1（顺带写出 dist\manifest.json）
#   6. 体积门禁  tools\check-size.ps1
# 退出码：0 全过 / 1 任一环失败
# 用法： powershell -File tools\check-all.ps1
#        powershell -File tools\check-all.ps1 -Only desk     （只组这个包）
#        powershell -File tools\check-all.ps1 -SkipPack      （只查已生成的 manifest）
# 规范来源： docs\测试与数据.md、docs\组包规范.md 第八节、docs\扩展接口约定.md 第一节、
#           docs\许可合规与浏览器基线.md 第二节
# =====================================================================
[CmdletBinding()]
param(
    [string]$Only = '',
    [switch]$SkipPack
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'docs'))) {
    $root = (Get-Location).Path
}

$steps = New-Object System.Collections.Generic.List[object]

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

Step '风格门禁' { & powershell -NoProfile -File $styleScript }
Step '许可门禁' { & powershell -NoProfile -File $licenseScript }
Step '现代性门禁' { & powershell -NoProfile -File $modernScript }
Step '扩展点门禁' { & powershell -NoProfile -File $extScript }
if (-not $SkipPack) {
    if ($Only) {
        Step ("组包（$Only）") { & powershell -NoProfile -File $packScript -Only $Only }
    }
    else {
        Step '组包' { & powershell -NoProfile -File $packScript }
    }
}
Step '体积门禁' { & powershell -NoProfile -File $sizeScript }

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