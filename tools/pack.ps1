# =====================================================================
# YRUI 组包脚本
#   读 packs\*.json → 展开 @dep 闭包 → 拓扑排序 → 拼接 → 压缩 → 出分片
#   → 实测体积（min / gzip）→ 判门禁 → 写 dist\manifest.json
#   规则出处在 docs\组包规范.md 第三、五、六、七、八节；本脚本不硬编码
#   任何路径与版本号，全部取 tools\pack.config.json。
# 退出码：0 通过 / 1 门禁失败 / 2 控件缺失或声明错误 / 3 环形依赖
# 用法：
#   powershell -File tools\pack.ps1
#   powershell -File tools\pack.ps1 -Only lite
#   powershell -File tools\pack.ps1 -NoMin -NoChunks
#   powershell -File tools\pack.ps1 -ExportControls
# 注意：本文件必须保存为 UTF-8 带 BOM（见 tools\README.md 的坑 1）
# =====================================================================
[CmdletBinding()]
param(
    [string]$Only = '',
    [switch]$NoChunks,
    [switch]$NoMin,
    [switch]$Keep,
    [switch]$Quiet,
    [switch]$ExportControls
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$srcDir = Join-Path $root 'src'
$packDir = Join-Path $root 'packs'
$distDir = Join-Path $root 'dist'
$cfgPath = Join-Path $PSScriptRoot 'pack.config.json'

# ---------------- 输出助手 ----------------
function Say([string]$msg, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $msg -ForegroundColor $color }
}

function Fail([string]$msg, [int]$code) {
    Write-Host "  [失败] $msg" -ForegroundColor Red
    exit $code
}

# ---------------- 配置 ----------------
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Fail "找不到配置文件 tools\pack.config.json" 2
}
$cfg = [System.IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json

function Expand-Candidate([string]$p) {
    return [Environment]::ExpandEnvironmentVariables($p)
}

function Resolve-Tool($candidates, [string]$what) {
    foreach ($c in $candidates) {
        $p = Expand-Candidate $c
        if (Test-Path -LiteralPath $p) { return (Resolve-Path -LiteralPath $p).Path }
        $rel = Join-Path $root $p
        if (Test-Path -LiteralPath $rel) { return (Resolve-Path -LiteralPath $rel).Path }
        # 只给命令名的（如 "node"）走 PATH：CI 与别的机器上路径各不相同，
        # 硬编码绝对路径等于把组包绑死在一台机器上
        if (-not $p.Contains('\') -and -not $p.Contains('/')) {
            $cmd = Get-Command $p -ErrorAction SilentlyContinue
            if ($cmd) { return $cmd.Source }
        }
    }
    Say "  [降级] 未找到 $what，产物只拼接不压缩（编进配置 pack.config.json 的 *Candidates 即可）" 'DarkYellow'
    return $null
}

$nodeExe = Resolve-Tool $cfg.nodeCandidates 'Node'
$terserBin = if ($nodeExe) { Resolve-Tool $cfg.terserCandidates 'terser' } else { $null }
$esbuildBin = if ($nodeExe) { Resolve-Tool $cfg.esbuildCandidates 'esbuild' } else { $null }
$canMin = (-not $NoMin) -and $nodeExe -and $terserBin -and $esbuildBin

# ---------------- 编码与体积 ----------------
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Text([string]$path) {
    return [System.IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)
}

function Write-Text([string]$path, [string]$text) {
    $dir = Split-Path -Parent $path
    if ($dir -and -not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
    [System.IO.File]::WriteAllText($path, $text, $utf8NoBom)
}

function Get-BytesKB([string]$path) {
    return [math]::Round(([System.IO.File]::ReadAllBytes($path)).Length / 1KB, 2)
}

function Get-GzipKB([string]$path) {
    $bytes = [System.IO.File]::ReadAllBytes($path)
    $ms = New-Object System.IO.MemoryStream
    $level = [System.IO.Compression.CompressionLevel]::Optimal
    if ($cfg.gzipLevel -eq 'Fastest') { $level = [System.IO.Compression.CompressionLevel]::Fastest }
    if ($cfg.gzipLevel -eq 'SmallestSize') { $level = [System.IO.Compression.CompressionLevel]::SmallestSize }
    $gz = New-Object System.IO.Compression.GZipStream($ms, [System.IO.Compression.CompressionMode]::Compress, $true)
    try {
        $gz.Write($bytes, 0, $bytes.Length)
    } finally {
        $gz.Dispose()
    }
    return [math]::Round($ms.ToArray().Length / 1KB, 2)
}

function Get-BrotliKB([string]$path) {
    # .NET Framework 无 BrotliStream，取不到就记 null，只记录不判定
    try {
        $bytes = [System.IO.File]::ReadAllBytes($path)
        $ms = New-Object System.IO.MemoryStream
        $br = New-Object System.IO.Compression.BrotliStream($ms, [System.IO.Compression.CompressionMode]::Compress, $true)
        try {
            $br.Write($bytes, 0, $bytes.Length)
        } finally {
            $br.Dispose()
        }
        return [math]::Round($ms.ToArray().Length / 1KB, 2)
    } catch {
        return $null
    }
}

function Get-Hash8([string]$path) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.IO.File]::ReadAllBytes($path)
        $hash = $sha.ComputeHash($bytes)
    } finally {
        $sha.Dispose()
    }
    $hex = -join ($hash | ForEach-Object { $_.ToString('x2') })
    return $hex.Substring(0, 8)
}

# ---------------- 源码索引 ----------------
if (-not (Test-Path -LiteralPath $srcDir)) { Fail 'src\ 不存在' 2 }

$srcJs = @{}
$srcCss = @{}
foreach ($f in (Get-ChildItem -LiteralPath $srcDir -Recurse -File)) {
    $id = $f.BaseName
    if ($f.Extension -eq '.js') {
        if ($srcJs.ContainsKey($id)) { Fail "src\ 下有两个 $id.js（$($srcJs[$id]) 与 $($f.FullName)）" 2 }
        $srcJs[$id] = $f.FullName
    } elseif ($f.Extension -eq '.css') {
        if ($srcCss.ContainsKey($id)) { Fail "src\ 下有两个 $id.css（$($srcCss[$id]) 与 $($f.FullName)）" 2 }
        $srcCss[$id] = $f.FullName
    }
}

$headerCache = @{}

function Get-Header([string]$id) {
    if ($headerCache.ContainsKey($id)) { return $headerCache[$id] }
    $info = @{ dep = @(); budgetJs = $null; budgetCss = $null; group = ''; name = '' }
    $path = if ($srcJs.ContainsKey($id)) { $srcJs[$id] } elseif ($srcCss.ContainsKey($id)) { $srcCss[$id] } else { $null }
    if ($path) {
        $text = Read-Text $path
        $m = [regex]::Match($text, '^/\*[\s\S]*?\*/')
        if ($m.Success) {
            $head = $m.Value
            $d = [regex]::Match($head, '@dep\s+([^\r\n*]*)')
            if ($d.Success) {
                $info.dep = @($d.Groups[1].Value -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
            }
            $b = [regex]::Match($head, '@size-budget\s+([\d.]+)(?:\s+([\d.]+))?')
            if ($b.Success) {
                $info.budgetJs = [double]$b.Groups[1].Value
                if ($b.Groups[2].Success) { $info.budgetCss = [double]$b.Groups[2].Value }
            }
            $g = [regex]::Match($head, '@group\s+(\S+)')
            if ($g.Success) { $info.group = $g.Groups[1].Value }
            $n = [regex]::Match($head, '@name\s+(\S+)')
            if ($n.Success) { $info.name = $n.Groups[1].Value }
        }
    }
    $headerCache[$id] = $info
    return $info
}

# ---------------- 依赖闭包与拓扑排序 ----------------
function Get-OrderedList($ids) {
    $order = New-Object System.Collections.Generic.List[string]
    $state = @{}   # 0 未进栈 / 1 处理中 / 2 完成
    $stack = New-Object System.Collections.Generic.List[string]

    function Visit([string]$id) {
        if ($state.ContainsKey($id) -and $state[$id] -eq 2) { return }
        if ($state.ContainsKey($id) -and $state[$id] -eq 1) {
            $loop = (($stack.ToArray()) -join ' → ')
            Fail "环形依赖：$loop → $id" 3
        }
        $state[$id] = 1
        $stack.Add($id) | Out-Null
        foreach ($dep in (Get-Header $id).dep) {
            if (-not $srcJs.ContainsKey($dep)) { Fail "控件 $id 声明的依赖 $dep 不存在（src\ 里没有 $dep.js）" 2 }
            Visit $dep
        }
        $stack.RemoveAt($stack.Count - 1)
        $state[$id] = 2
        $order.Add($id) | Out-Null
    }

    foreach ($id in $ids) { Visit $id }
    return $order
}

# ---------------- 压缩 ----------------
# 平时走单进程批处理：产物全部登记进来，最后一次性交给 tools\packer\minify.js。
# 改造前每份产物各起一个 node、各自重新加载 terser/esbuild，整轮组包 55 s 几乎全花在加载上（现在 8 s）。
$minJobs = New-Object System.Collections.Generic.List[object]

function Add-MinJob([string]$kind, [string]$srcPath, [string]$dstPath) {
    $minJobs.Add([pscustomobject]@{ kind = $kind; srcPath = $srcPath; dstPath = $dstPath }) | Out-Null
}

# 单份 CLI：只给降级路径用（批量压不动时退回逐个压；两边产物逐字节相同，重复压只是慢）
function Invoke-MinJsCli([string]$inPath, [string]$outPath) {
    $args = @($terserBin, $inPath) + $cfg.terserArgs + @('-o', $outPath)
    $p = Start-Process -FilePath $nodeExe -ArgumentList $args -NoNewWindow -Wait -PassThru -RedirectStandardError "$outPath.err"
    $err = if (Test-Path -LiteralPath "$outPath.err") { (Read-Text "$outPath.err").Trim() } else { '' }
    Remove-Item -LiteralPath "$outPath.err" -Force -ErrorAction SilentlyContinue
    if ($p.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $outPath)) {
        Say "  [降级] terser 失败：$inPath`n         $err" 'DarkYellow'
        Copy-Item -LiteralPath $inPath -Destination $outPath -Force
    }
}

function Invoke-MinCssCli([string]$inPath, [string]$outPath) {
    $args = @($esbuildBin, $inPath) + $cfg.esbuildArgs + @("--outfile=$outPath")
    $p = Start-Process -FilePath $nodeExe -ArgumentList $args -NoNewWindow -Wait -PassThru -RedirectStandardError "$outPath.err"
    $err = if (Test-Path -LiteralPath "$outPath.err") { (Read-Text "$outPath.err").Trim() } else { '' }
    Remove-Item -LiteralPath "$outPath.err" -Force -ErrorAction SilentlyContinue
    if ($p.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $outPath)) {
        Say "  [降级] esbuild 失败：$inPath`n         $err" 'DarkYellow'
        Copy-Item -LiteralPath $inPath -Destination $outPath -Force
    }
}

# 从 bin 脚本路径推出模块目录：<...>\node_modules\terser\bin\terser → <...>\node_modules\terser
# 认不出来就返回空，批处理会自动降级（不猜路径、不写死安装位置）
function Get-PackModuleDir([string]$binPath, [string]$name) {
    if (-not $binPath) { return $null }
    $p = $binPath
    if (-not [System.IO.Path]::IsPathRooted($p)) { $p = Join-Path $root $p }
    $binDir = Split-Path -Parent $p
    if ((Split-Path -Leaf $binDir) -ne 'bin') { return $null }
    $dir = Split-Path -Parent $binDir
    if ((Split-Path -Leaf $dir) -ne $name) { return $null }
    if (-not (Test-Path -LiteralPath (Join-Path $dir 'package.json'))) { return $null }
    return $dir
}

function Invoke-MinJobs {
    if ($minJobs.Count -eq 0) { return }

    if (-not $canMin) {
        foreach ($j in $minJobs) { Copy-Item -LiteralPath $j.srcPath -Destination $j.dstPath -Force }
        return
    }

    $minJs = Join-Path $root 'tools\packer\minify.js'
    $terserModule = Get-PackModuleDir $terserBin 'terser'
    $esbuildModule = Get-PackModuleDir $esbuildBin 'esbuild'
    $tasksPath = Join-Path $env:TEMP ("yrui-min-{0}.json" -f $PID)
    $resultPath = "$tasksPath.result.json"
    $errPath = "$tasksPath.stderr.txt"

    $job = [ordered]@{
        terserOptions  = $cfg.terserOptions
        esbuildOptions = $cfg.esbuildOptions
        items          = @($minJobs | ForEach-Object {
                [ordered]@{ src = $_.srcPath; dst = $_.dstPath; kind = $_.kind }
            })
    }
    Write-Text $tasksPath (ConvertTo-Json -InputObject $job -Depth 8)

    $code = 2
    $err = ''
    if ((Test-Path -LiteralPath $minJs) -and $terserModule -and $esbuildModule) {
        $p = Start-Process -FilePath $nodeExe `
            -ArgumentList @($minJs, $terserModule, $esbuildModule, $tasksPath, $resultPath) `
            -NoNewWindow -Wait -PassThru -RedirectStandardError $errPath
        $code = $p.ExitCode
        if (Test-Path -LiteralPath $errPath) { $err = (Read-Text $errPath).Trim() }
    }

    foreach ($f in @($tasksPath, $resultPath, $errPath)) {
        Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue
    }

    if ($code -eq 0) {
        Say ("  压缩 {0} 份（单进程批处理）" -f $minJobs.Count) 'DarkGray'
        return
    }

    # 降级：整批退回逐份 CLI。批处理与 CLI 用的是同一套选项，产物逐字节相同，重复压只是慢
    Say ("  [降级] 批量压缩未成功（exit {0}），退回逐份 CLI" -f $code) 'DarkYellow'
    if ($err) { Say "         $err" 'DarkYellow' }
    foreach ($j in $minJobs) {
        if ($j.kind -eq 'css') { Invoke-MinCssCli $j.srcPath $j.dstPath }
        else { Invoke-MinJsCli $j.srcPath $j.dstPath }
    }
}

function Get-Banner([string]$fileName) {
    return ($cfg.banner -replace '\{file\}', $fileName -replace '\{version\}', $cfg.version)
}

# ---------------- -ExportControls：给打包器页面派生控件清单 ----------------
# 控件清单只有一个来源：src\ 的头注释。页面不许手抄一份（手抄必然与源码漂移）。
# 出两份：controls.json（给人看 / http 下 fetch）与 controls.json.js（注水版，让页面双击也能读——
# file:// 下 fetch 会被 CORS 拦，与 testdata\ 的双通路是同一条道理）。
function Write-Controls {
    # dist\manifest.json 存在就顺手把上次组包的实测 gzip 带上——打包器页面双击打开（file://）读不到 dist\，
    # 但读得到同目录的 controls.json.js，这样"实测列"在双击场景也不会永远空着。
    $chunkMap = @{}
    $manPath = Join-Path $root 'dist\manifest.json'
    if (Test-Path -LiteralPath $manPath) {
        try {
            $man = [System.IO.File]::ReadAllText($manPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
            foreach ($k in $man.chunks) { $chunkMap[$k.id] = $k }
        } catch {
            Write-Host "  [提示] dist\manifest.json 读不动，实测列留空：$($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    $list = New-Object System.Collections.Generic.List[object]
    foreach ($id in ($srcJs.Keys | Sort-Object)) {
        $h = Get-Header $id
        $k = if ($chunkMap.ContainsKey($id)) { $chunkMap[$id] } else { $null }
        $list.Add([ordered]@{
            id        = $id
            name      = $h.name
            group     = $h.group
            dep       = @($h.dep)
            budgetJs  = $h.budgetJs
            budgetCss = $h.budgetCss
            hasCss    = $srcCss.ContainsKey($id)
            # 下面三个是"上次组包留下的实测"，没有就是 null（页面据此显示「估算」）
            gzipJs    = if ($k) { $k.gzipKB } else { $null }
            gzipCss   = if ($k) { $k.cssGzipKB } else { $null }
            minJs     = if ($k) { $k.minKB } else { $null }
        }) | Out-Null
    }
    # 必须 .ToArray()：PowerShell 5.1 里 @($list) 包一层 List 会抛 "Argument types do not match"
    $json = (ConvertTo-Json -InputObject $list.ToArray() -Depth 5) -replace "`r`n", "`n"
    $dir = Join-Path $root 'tools\packer'
    Write-Text (Join-Path $dir 'controls.json') ($json + "`n")
    Write-Text (Join-Path $dir 'controls.json.js') ("window.YR_PACKER_CONTROLS = " + $json + ";`n")
    return $list.Count
}

if ($ExportControls) {
    $n = Write-Controls
    Say "已派生控件清单：tools\packer\controls.json + .json.js（$n 项）" 'Green'
    exit 0
}

# ---------------- 读包清单 ----------------
if (-not (Test-Path -LiteralPath $packDir)) { Fail 'packs\ 不存在' 2 }
$packFiles = Get-ChildItem -LiteralPath $packDir -Filter '*.json' -File
if ($Only) { $packFiles = $packFiles | Where-Object { $_.BaseName -eq "pack.$Only" } }
if (-not $packFiles) { Fail '没有可处理的包清单（-Only 指定错了？）' 2 }

Say "YRUI 组包　根目录：$root" 'Cyan'
Say "  版本 $($cfg.version)　压缩 $(if ($canMin) { 'terser + esbuild' } else { '未启用' })" 'DarkGray'
Say ('-' * 62) 'DarkGray'

if (-not $Keep -and (Test-Path -LiteralPath $distDir)) {
    Remove-Item -LiteralPath $distDir -Recurse -Force
}
if (-not (Test-Path -LiteralPath $distDir)) { New-Item -ItemType Directory -Path $distDir -Force | Out-Null }

# ---------------- 逐包拼接 ----------------
$manifestPacks = New-Object System.Collections.Generic.List[object]
$allChunkIds = New-Object System.Collections.Generic.List[string]
$gateFail = $false
$budgetFail = New-Object System.Collections.Generic.List[string]
# 逐包上下文：拼接阶段只登记，压缩与测量统一放到所有产物登记完之后做（见"统一压缩"）
$packCtxs = New-Object System.Collections.Generic.List[object]

foreach ($pf in $packFiles) {
    $pack = Read-Text $pf.FullName | ConvertFrom-Json
    $declared = @()
    if ($pack.mandatory) { $declared += @($pack.mandatory) }
    if ($pack.controls) { $declared += @($pack.controls) }
    $declared = @($declared | Where-Object { $_ } | Select-Object -Unique)

    # 开发期：包清单可以声明还没写的控件，带 _skipMissing 就跳过并告警，不带就按错处理
    $skipped = New-Object System.Collections.Generic.List[string]
    foreach ($id in $declared) {
        if (-not $srcJs.ContainsKey($id)) {
            if ($pack._skipMissing) { $skipped.Add($id) }
            else { Fail "包 $($pack.id) 要求控件 $id，但 src\ 里没有 $id.js" 2 }
        }
    }
    if ($skipped.Count -gt 0) {
        Say ("  包 {0} 跳过未实现控件：{1}" -f $pack.id, ($skipped -join ', ')) 'Yellow'
        $declared = @($declared | Where-Object { -not $skipped.Contains($_) })
    }

    $order = Get-OrderedList $declared
    foreach ($id in $order) { if (-not $allChunkIds.Contains($id)) { $allChunkIds.Add($id) } }

    $jsParts = New-Object System.Collections.Generic.List[string]
    $cssParts = New-Object System.Collections.Generic.List[string]
    foreach ($id in $order) {
        $jsParts.Add("`n/* ===== $id ===== */`n" + (Read-Text $srcJs[$id])) | Out-Null
        if ($srcCss.ContainsKey($id)) {
            $cssParts.Add("`n/* ===== $id ===== */`n" + (Read-Text $srcCss[$id])) | Out-Null
        }
    }

    $outJs = "$($pack.out).debug.js"
    $outCss = "$($pack.out).debug.css"
    $jsBody = (Get-Banner $outJs) + "`n" + ($jsParts -join '')
    $cssBody = (Get-Banner $outCss) + "`n" + ($cssParts -join '')
    Write-Text (Join-Path $distDir $outJs) $jsBody
    $hasCss = $cssParts.Count -gt 0
    if ($hasCss) { Write-Text (Join-Path $distDir $outCss) $cssBody }

    $minJs = "$($pack.out).min.js"
    $minCss = "$($pack.out).min.css"
    $minJsPath = Join-Path $distDir $minJs
    $minCssPath = Join-Path $distDir $minCss

    # 只登记、不在此刻压：所有产物登记完之后统一走一次批处理（见后文"统一压缩"）。
    # 测量与记账跟着后置——否则"压一份测一份"又把批处理拆回单份调用，等于白改。
    Add-MinJob 'js' (Join-Path $distDir $outJs) $minJsPath
    if ($hasCss) { Add-MinJob 'css' (Join-Path $distDir $outCss) $minCssPath }

    $packCtxs.Add([pscustomobject]@{
            pack      = $pack
            order     = $order
            skipped   = $skipped
            hasCss    = $hasCss
            minJs     = $minJs
            minCss    = $minCss
            minJsPath = $minJsPath
            minCssPath = $minCssPath
        }) | Out-Null
}

# ---------------- 分片 ----------------
$manifestChunks = New-Object System.Collections.Generic.List[object]
$chunkCtxs = New-Object System.Collections.Generic.List[object]
if (-not $NoChunks) {
    foreach ($id in $allChunkIds) {
        $jsOut = "yrui.ctl.$id.min.js"
        $jsPath = Join-Path $distDir $jsOut
        $cssOut = $null
        $cssPath = $null
        if ($srcCss.ContainsKey($id)) {
            $cssOut = "yrui.ctl.$id.min.css"
            $cssPath = Join-Path $distDir $cssOut
        }

        Add-MinJob 'js' $srcJs[$id] $jsPath
        if ($cssPath) { Add-MinJob 'css' $srcCss[$id] $cssPath }

        $chunkCtxs.Add([pscustomobject]@{
                id = $id; jsOut = $jsOut; jsPath = $jsPath
                cssOut = $cssOut; cssPath = $cssPath; head = (Get-Header $id)
            }) | Out-Null
    }
    Say "  分片 $($allChunkIds.Count) 个（yrui.ctl.*.min.js / .min.css）" 'DarkGray'
}

# ---------------- 展示主题 ios：独立产物 ----------------
# ios 不属于任何入口包（生产包不带它），但客户也可能拿它做生产项目，
# 所以照样压一份放进 dist，供 setPalette('ios') 按需取用；体积只报告、不判门禁。
$iosSrc = Join-Path $root 'src\skin\skin.ios.css'
$iosMin = Join-Path $distDir 'skin.ios.min.css'
if (Test-Path -LiteralPath $iosSrc) { Add-MinJob 'css' $iosSrc $iosMin }

# ---------------- 装饰动效 anim：独立可选产物 ----------------
# 定案（组包规范 12.3）：P2 动效独立成 yrui.anim.min.css，不进任何入口包、
# 不计入 manifest 的主体积统计，单列卡 15 KB gzip。业务调 UI.anim(true) 才注入，
# 首屏一个字节都不该见——所以它既不能进 packs\*.json，也不能算进 300 KB。
$animSrc = Join-Path $root 'src\skin\anim.css'
$animMin = Join-Path $distDir 'yrui.anim.min.css'
if (Test-Path -LiteralPath $animSrc) { Add-MinJob 'css' $animSrc $animMin }

# ---------------- 统一压缩 ----------------
# 到这里所有产物都登记完了：一次 node 进程压完全部（入口包 + 分片 + 展示主题 + 装饰动效）。
Invoke-MinJobs

# 分片头统一换成 banner，必须在压缩之后——源码里的 JSDoc 已被 terser 剥掉，压之前写会被一起压掉
foreach ($c in $chunkCtxs) {
    Write-Text $c.jsPath (((Get-Banner $c.jsOut) + "`n") + (Read-Text $c.jsPath))
    if ($c.cssPath) { Write-Text $c.cssPath (((Get-Banner $c.cssOut) + "`n") + (Read-Text $c.cssPath)) }
}

# ---------------- 入口包测量与记账 ----------------
foreach ($x in $packCtxs) {
    $pack = $x.pack
    $jsGz = Get-GzipKB $x.minJsPath
    $cssGz = if ($x.hasCss) { Get-GzipKB $x.minCssPath } else { 0 }
    $totalGz = [math]::Round($jsGz + $cssGz, 2)
    $budget = if ($pack.budgetKB) { [double]$pack.budgetKB } else { 300 }
    $pass = $totalGz -le $budget
    if (-not $pass) { $gateFail = $true }

    $manifestPacks.Add([ordered]@{
            id            = $pack.id
            title         = $pack.title
            js            = $x.minJs
            css           = if ($x.hasCss) { $x.minCss } else { $null }
            ver           = Get-Hash8 $x.minJsPath
            jsMinKB       = Get-BytesKB $x.minJsPath
            cssMinKB      = if ($x.hasCss) { Get-BytesKB $x.minCssPath } else { 0 }
            jsGzipKB      = $jsGz
            cssGzipKB     = $cssGz
            totalGzipKB   = $totalGz
            totalBrotliKB = Get-BrotliKB $x.minJsPath
            budgetKB      = $budget
            pass          = $pass
            controls      = @($x.order)
            skipped       = $x.skipped.ToArray()
        }) | Out-Null

    $flag = if ($pass) { '通过' } else { '超预算' }
    $color = if ($pass) { 'Green' } else { 'Red' }
    Say ("  {0,-6} {1,7:N2} KB gzip / 预算 {2,5} KB　{3}" -f $pack.id, $totalGz, $budget, $flag) $color
}

# ---------------- 分片测量与记账 ----------------
if (-not $NoChunks) {
    foreach ($c in $chunkCtxs) {
        $id = $c.id
        $h = $c.head
        $jsMinKB = Get-BytesKB $c.jsPath
        if ($h.budgetJs -and $jsMinKB -gt $h.budgetJs) {
            $budgetFail.Add("$id JS $jsMinKB KB > 预算 $($h.budgetJs) KB")
        }
        $cssMinKB = 0
        if ($c.cssPath) {
            $cssMinKB = Get-BytesKB $c.cssPath
            if ($h.budgetCss -and $cssMinKB -gt $h.budgetCss) {
                $budgetFail.Add("$id CSS $cssMinKB KB > 预算 $($h.budgetCss) KB")
            }
        }
        # 单片告警线按控件可覆盖（pack.config.json 的 chunkWarnOverrides）：
        # grid 这种"一个控件一整套表格"天生就大，拆不拆是架构决定，不该每天红一次
        $warnKB = [double]$cfg.chunkWarnKB
        if ($cfg.chunkWarnOverrides -and $cfg.chunkWarnOverrides.$id) {
            $warnKB = [double]$cfg.chunkWarnOverrides.$id
        }
        if ($jsMinKB -gt $warnKB) {
            Say "  [告警] $id 分片 $jsMinKB KB 超过单片上限 $warnKB KB，考虑拆控件" 'DarkYellow'
        }

        $manifestChunks.Add([ordered]@{
                id        = $id
                js        = $c.jsOut
                css       = $c.cssOut
                ver       = Get-Hash8 $c.jsPath
                cssVer    = if ($c.cssPath) { Get-Hash8 $c.cssPath } else { $null }
                minKB     = $jsMinKB
                cssMinKB  = $cssMinKB
                gzipKB    = Get-GzipKB $c.jsPath
                cssGzipKB = if ($c.cssPath) { Get-GzipKB $c.cssPath } else { 0 }
                budgetJs  = $h.budgetJs
                budgetCss = $h.budgetCss
            }) | Out-Null
    }
}

# ---------------- 展示主题与装饰动效：测量 ----------------
$iosInfo = $null
if (Test-Path -LiteralPath $iosSrc) {
    $iosBytes = (Get-Item -LiteralPath $iosMin).Length
    $iosInfo = [ordered]@{
        file     = 'skin.ios.min.css'
        minKB    = [math]::Round($iosBytes / 1KB, 2)
        gzipKB   = Get-GzipKB $iosMin
        budgeted = $false
        note     = '展示主题，独立文件按需加载，不计入任何入口包预算'
    }
    Say "  展示主题 skin.ios.min.css $($iosInfo.minKB) KB / gzip $($iosInfo.gzipKB) KB（不计预算）" 'DarkGray'
}

$animInfo = $null
if (Test-Path -LiteralPath $animSrc) {
    $animBytes = (Get-Item -LiteralPath $animMin).Length
    $animGzip = Get-GzipKB $animMin
    $animInfo = [ordered]@{
        file     = 'yrui.anim.min.css'
        minKB    = [math]::Round($animBytes / 1KB, 2)
        gzipKB   = $animGzip
        budgeted = $false
        budgetKB = 15
        note     = '装饰动效（P2），UI.anim(true) 时注入，不计入任何入口包预算'
    }
    if ($animGzip -gt 15) {
        Say ("  装饰动效 anim $animInfo.minKB KB / gzip $animGzip KB —— 超过 P2 单列上限 15 KB gzip，" +
            '按组包规范 12.5 该往里加的东西已经塞太多了，先甄别再说') 'Yellow'
    } else {
        Say "  装饰动效 yrui.anim.min.css $($animInfo.minKB) KB / gzip $animGzip KB（不计预算）" 'DarkGray'
    }
}

# ---------------- manifest.json ----------------
$manifest = [ordered]@{
    generatedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    tool        = 'pack.ps1'
    version     = $cfg.version
    # 用 ToArray() 而不是 @(...)：PowerShell 5.1 把 List<object> 塞进 [ordered] 会报
    # "Argument types do not match"，这是 5.1 的老毛病，别改回去
    packs       = $manifestPacks.ToArray()
    chunks      = $manifestChunks.ToArray()
    optional    = @($iosInfo, $animInfo)
}
Write-Text (Join-Path $distDir 'manifest.json') (ConvertTo-Json -InputObject $manifest -Depth 6)
Say "  已写 dist\manifest.json" 'DarkGray'

# 顺手重新派生打包器页面的控件清单：每次组包都刷一遍，页面上的依赖/预算就不可能落后于源码。
# 出错也不该挡组包（清单只是工具页的数据），所以只提示不中断。
try {
    $ctlCount = Write-Controls
    Say "  已刷 tools\packer\controls.json（$ctlCount 项）" 'DarkGray'
} catch {
    Write-Host "  [提示] tools\packer\controls.json 没刷新：$($_.Exception.Message)" -ForegroundColor Yellow
}

# ---------------- 判定 ----------------
Say ('-' * 62) 'DarkGray'
if ($budgetFail.Count -gt 0) {
    Write-Host "控件预算超出（口径：压缩后产物）$($budgetFail.Count) 项：" -ForegroundColor Red
    foreach ($b in $budgetFail) { Write-Host "  $b" -ForegroundColor Red }
    if ($cfg.chunkFailOnBudget) { $gateFail = $true }
}
if ($gateFail) {
    Write-Host '组包失败：有包超预算或有控件超预算。产物已保留在 dist\ 便于排查。' -ForegroundColor Red
    exit 1
}
Say "组包通过：$($manifestPacks.Count) 个入口包，门禁全绿" 'Green'
exit 0