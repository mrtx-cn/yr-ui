<#
.SYNOPSIS
    用本机 Edge 的无头模式给页面截图，落盘到仓库里。

.DESCRIPTION
    这个脚本存在的唯一理由是绕开一个 Chromium 的坑：`--screenshot` 收到**相对路径**时，
    浏览器不是按调用方的当前目录去写，而是按自己进程的当前目录（安装目录，普通用户无写权限），
    于是 CreateFile 直接返回 0x5「拒绝访问」，文件也不会出现在任何显眼的地方。
    所以本脚本一律把 -Out 解析成绝对路径、先把目录建出来，再校验产物；少了这一步，
    截图会时成时败，看起来像"某个盘写不进去"，其实跟盘符无关。

.PARAMETER Url
    要截的地址，file:/// 或 http(s):// 都行，自检页的 query（?only=fmt&theme=dark 之类）直接写在里面。

.PARAMETER Out
    输出 PNG。相对路径按仓库根目录解析，绝对路径照用。

.PARAMETER Width / Height
    视口尺寸，默认 1440x900。截长表格就给大一点的高度，或配合页面的 ?pose 参数控制。

.PARAMETER WaitMs
    虚拟时间预算（毫秒），页面里的异步渲染（字体、图片、断言）靠它等齐，默认 6000。

.PARAMETER EdgePath
    指定浏览器可执行文件，不给就按 tools\shot.config.json 的 edgeCandidates 依次找。

.EXAMPLE
    powershell -File tools\shot.ps1 -Url 'file:///E:/2027/YRUI/dev/table-test.html?only=fmt&theme=dark' `
        -Out 'docs\img\grid-fmt.png' -Width 1560 -Height 700

.NOTES
    退出码：0 成功 / 1 截图失败（未找到浏览器、Edge 报错、产物为空）。
#>
param(
    [Parameter(Mandatory = $true)][string]$Url,
    [Parameter(Mandatory = $true)][string]$Out,
    [int]$Width = 1440,
    [int]$Height = 900,
    [int]$WaitMs = 0,
    [string]$EdgePath = ''
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$cfgPath = Join-Path $repoRoot 'tools\shot.config.json'

function Resolve-AbsPath([string]$Base, [string]$Path) {
    if ([IO.Path]::IsPathRooted($Path)) { return [IO.Path]::GetFullPath($Path) }
    return [IO.Path]::GetFullPath((Join-Path $Base $Path))
}

function Expand-EnvVars([string]$Path) {
    return [Environment]::ExpandEnvironmentVariables($Path)
}

# 配置走文件，脚本里只留兜底默认值（运维改配置不用碰脚本）
if (Test-Path -LiteralPath $cfgPath) {
    $cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
} else {
    $cfg = [pscustomobject]@{ edgeCandidates = @(); extraArgs = @('--headless=new'); defaultWaitMs = 6000 }
}

if ($WaitMs -le 0) { $WaitMs = [int]$cfg.defaultWaitMs }
if (-not $WaitMs) { $WaitMs = 6000 }

# 找浏览器：显式 -EdgePath 优先，其次按配置里的候选顺序
$exe = ''
if ($EdgePath) {
    $exe = Resolve-AbsPath $repoRoot $EdgePath
    if (-not (Test-Path -LiteralPath $exe)) {
        Write-Host "找不到浏览器：$exe" -ForegroundColor Red
        exit 1
    }
} else {
    foreach ($candidate in @($cfg.edgeCandidates)) {
        if (-not $candidate) { continue }
        $probe = Resolve-AbsPath $repoRoot (Expand-EnvVars $candidate)
        if (Test-Path -LiteralPath $probe) { $exe = $probe; break }
    }
}
if (-not $exe) {
    Write-Host '找不到 Edge：请改 tools\shot.config.json 的 edgeCandidates，或用 -EdgePath 指定。' -ForegroundColor Red
    exit 1
}

# 关键一步：目标必须是绝对路径，且目录先建好
$outFull = Resolve-AbsPath $repoRoot $Out
$outDir = Split-Path -Parent $outFull
if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}
# 旧文件先删：否则截图失败而旧图还在，会被误判为成功
if (Test-Path -LiteralPath $outFull) { Remove-Item -LiteralPath $outFull -Force }

# 每次用独立的临时配置目录，避免撞上正在运行的 Edge 实例（同一 profile 会复用旧实例导致参数失效）
$profileDir = Join-Path $env:TEMP ('yrui-shot-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $profileDir -Force | Out-Null

$size = "$Width,$Height"
$argList = @()
foreach ($a in @($cfg.extraArgs)) { if ($a) { $argList += $a } }
$argList += @(
    "--user-data-dir=$profileDir"
    "--window-size=$size"
    "--virtual-time-budget=$WaitMs"
    "--screenshot=$outFull"
    $Url
)

# 第二个坑：`& $exe @args` 调的是 GUI 子系统程序，PowerShell 不等它跑完就往下走（实测 25ms 就返回），
# 立刻查文件必然"没生成"。这里用 Start-Process -Wait 老实等，输出重定向到临时文件再读，
# 免得 PS 5.1 把 Edge 写到 stderr 的普通告警当成终止错误（NativeCommandError）。
$errFile = Join-Path $env:TEMP ('yrui-shot-err-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')
$logFile = Join-Path $env:TEMP ('yrui-shot-out-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.txt')
# 参数里有空格的自己加引号，Start-Process 是拼命令行传下去的
$quoted = @($argList | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } })

$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    $proc = Start-Process -FilePath $exe -ArgumentList $quoted -PassThru -Wait -NoNewWindow `
        -RedirectStandardError $errFile -RedirectStandardOutput $logFile
} catch {
    $ErrorActionPreference = $prevEap
    Write-Host "启动浏览器失败：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
$ErrorActionPreference = $prevEap
$code = if ($proc) { $proc.ExitCode } else { -1 }
$stderr = ''
if (Test-Path -LiteralPath $errFile) { $stderr = [IO.File]::ReadAllText($errFile, [Text.Encoding]::UTF8) }
Remove-Item -LiteralPath $errFile, $logFile -Force -ErrorAction SilentlyContinue

# 候补：个别机器上进程退出了、写盘还差一点点，最多再等 5 秒
$deadline = (Get-Date).AddSeconds(5)
while (-not (Test-Path -LiteralPath $outFull) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }

Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue

if (-not (Test-Path -LiteralPath $outFull)) {
    Write-Host '截图失败：目标文件没生成。' -ForegroundColor Red
    Write-Host "  浏览器：$exe"
    Write-Host "  目标  ：$outFull"
    Write-Host "  源页  ：$Url"
    if ($stderr) { Write-Host "  Edge 输出：$($stderr.Trim())" -ForegroundColor DarkYellow }
    Write-Host '若报 0x5 拒绝访问：确认 -Out 解析后的绝对路径是否存在、是否有写权限（本脚本已自动建目录）。' -ForegroundColor DarkYellow
    exit 1
}

$bytes = (Get-Item -LiteralPath $outFull).Length
if ($bytes -le 0) {
    Write-Host "截图失败：$outFull 是空文件。" -ForegroundColor Red
    exit 1
}
if ($stderr -match 'Failed to write file') {
    # 极少见：文件在但 Edge 也报了写失败（多半是本进程占着同路径）
    Write-Host "截图可能有异常，Edge 报过写失败：$($stderr.Trim())" -ForegroundColor DarkYellow
}

Write-Host "截图完成：$outFull（$bytes 字节，${Width}x${Height}，Edge 退出码 $code）"
exit 0
