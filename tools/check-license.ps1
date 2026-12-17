# =====================================================================
# YRUI 许可与供应链自检
#   1. LICENSE 是否存在、版权主体是否正确
#   2. vendor\ 下每个文件是否都在 vendor\SOURCES.md 登记，且 sha256 / 字节数一致
#   3. vendor\ 是否出现许可黑名单（GPL / AGPL / LGPL）
#   4. src\ 下每个 .js 是否带标准文件头（含 @license 行）
#   5. 仓库里是否误提交了 dist\ 产物
# 退出码：0 通过 / 1 失败
# 用法： powershell -File tools\check-license.ps1
#        powershell -File tools\check-license.ps1 -Quiet
# 规范来源： docs\许可合规与浏览器基线.md、docs\安全基线.md 第六节
# =====================================================================
[CmdletBinding()]
param(
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'LICENSE'))) {
    # 允许在子目录运行，向上找两级
    $root = (Get-Location).Path
}

$fail = New-Object System.Collections.Generic.List[string]
$info = New-Object System.Collections.Generic.List[string]

function Say([string]$msg, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $msg -ForegroundColor $color }
}

# sha256 自己算，不用 Get-FileHash：
#   精简 PATH、CI、或用 Start-Process 起 PS 5.1 时，Microsoft.PowerShell.Utility 的自动加载
#   有时会失败，Get-FileHash 直接变成"命令不存在"，门禁就假红——人一看到红就去翻 vendor，
#   白查一轮。.NET 的 SHA256 不依赖模块，PS 5.1 与 pwsh 7 行为一致。
function Get-Sha256Hex([string]$path) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $fs = [IO.File]::OpenRead($path)
        try { return ([BitConverter]::ToString($sha.ComputeHash($fs)) -replace '-', '').ToLower() }
        finally { $fs.Dispose() }
    } finally { $sha.Dispose() }
}

Say "YRUI 许可自检　根目录：$root" 'Cyan'
Say ('-' * 62) 'DarkGray'

# ---------- 0. 许可口径 ----------
#   全部来自 tools\check-license.config.json，脚本里不写死许可类型与主体。
#   MIT 态与商业态只差这里几个字段：真要闭源时由 tools\close-source.ps1 改写配置，
#   门禁跟着换口径——而不是"闭源之后门禁必然红、然后被人绕着走"。
$licCfgPath = Join-Path $root 'tools\check-license.config.json'
$licCfg = $null
if (Test-Path -LiteralPath $licCfgPath) {
    $licCfg = [IO.File]::ReadAllText($licCfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
}

function Get-CfgStr([string]$name, [string]$default) {
    if ($licCfg -and $licCfg.PSObject.Properties[$name]) { return [string]$licCfg.PSObject.Properties[$name].Value }
    return $default
}
function Get-CfgList([string]$name, [string[]]$default) {
    if ($licCfg -and $licCfg.PSObject.Properties[$name]) {
        return @($licCfg.PSObject.Properties[$name].Value | ForEach-Object { [string]$_ } | Where-Object { $_ })
    }
    return @($default)
}

$licenseTitle = Get-CfgStr 'licenseTitle' 'MIT License'
$licenseYear = Get-CfgStr 'licenseYear' '2026'
$licenseSubjectZh = Get-CfgStr 'licenseSubjectZh' '宜昌亚荣软件开发有限公司'
$licenseSubjectEn = Get-CfgStr 'licenseSubjectEn' 'Yichang Yarong Software Development'
$controlRoots = Get-CfgList 'controlRoots' @('src')
$required = Get-CfgList 'controlHeaderKeys' @('@control', '@name', '@group', '@dep', '@size-budget', '@since', '@license')
$plainRoots = Get-CfgList 'plainRoots' @()
# 控件源码 @license 行必须含的词：MIT 态是 MIT，商业态由 close-source 改成 Commercial
$controlLicenseMust = Get-CfgStr 'controlLicenseMustContain' 'MIT'

# ---------- 1. LICENSE ----------
$licensePath = Join-Path $root 'LICENSE'
if (-not (Test-Path -LiteralPath $licensePath)) {
    $fail.Add('LICENSE 不存在（MIT 全文必须落盘）')
}
else {
    # 显式按 UTF-8 读：Windows PowerShell 5.1 默认按 ANSI 读，中文会变乱码导致误判
    $lines = [System.IO.File]::ReadAllLines($licensePath, [System.Text.Encoding]::UTF8)
    $joined = (($lines | Select-Object -First 5) -join ' ')
    if ($joined -notmatch [regex]::Escape($licenseTitle)) {
        $fail.Add("LICENSE 首行不是 ""$licenseTitle""（许可类型由 check-license.config.json 的 licenseTitle 定，不许随手改）")
    }
    if ($joined -notmatch [regex]::Escape($licenseYear)) {
        $fail.Add("LICENSE 缺起始年份 $licenseYear")
    }
    if ($joined -notmatch [regex]::Escape($licenseSubjectZh)) {
        $fail.Add("LICENSE 缺中文版权主体""$licenseSubjectZh""")
    }
    if ($joined -notmatch [regex]::Escape($licenseSubjectEn)) {
        $fail.Add("LICENSE 缺英文版权主体""$licenseSubjectEn""")
    }
    # 商业态额外一条：正文必须点名冻结节点，否则老客户会以为已发布的 MIT 授权被收回
    # （法律上 MIT 不可撤销，见 docs\许可与闭源.md 第一节）
    $freezeTag = Get-CfgStr 'freezeTag' 'v1.0-mit'
    if ($controlLicenseMust -ne 'MIT') {
        $allText = [System.IO.File]::ReadAllText($licensePath, [System.Text.Encoding]::UTF8)
        if (($allText -notmatch [regex]::Escape($freezeTag)) -or ($allText -notmatch 'MIT')) {
            $fail.Add("LICENSE 已切商业许可，但正文没写清""$freezeTag""及其之前的版本仍为 MIT")
        }
    }
    if ($fail.Count -eq 0) { Say '  [OK]   LICENSE 主体与年份正确' 'Green' }
}

# ---------- 2/3. 第三方登记校验（vendor\ 与 editor\vendor\） ----------
# 两处同一套规矩：逐文件在各自目录的 SOURCES.md 里登记版本、许可、字节数、sha256；
# 许可只认白名单，GPL 系一律不许进仓。以后再加一处，往 $vendorRoots 里加个名字即可。
function Test-VendorRoot([string]$vRel) {
    $vendorDir = Join-Path $root $vRel
    $sourcesPath = Join-Path $vendorDir 'SOURCES.md'
    $before = $fail.Count

    if (-not (Test-Path -LiteralPath $vendorDir)) {
        $info.Add("$vRel\ 不存在，跳过第三方校验")
        return
    }
    if (-not (Test-Path -LiteralPath $sourcesPath)) {
        $fail.Add("$vRel\SOURCES.md 不存在（第三方文件必须登记版本、许可、sha256）")
        return
    }

    # 解析表格行： | `相对路径` | 版本 | 许可 | 用途 | 字节 | `sha256` |
    $registered = @{}
    $blacklist = @('GPL', 'AGPL', 'LGPL')
    foreach ($line in [System.IO.File]::ReadAllLines($sourcesPath, [System.Text.Encoding]::UTF8)) {
        if ($line -notmatch '^\|') { continue }
        if ($line -match '^\|\s*-{3,}') { continue }
        $cells = $line.Trim('|').Split('|') | ForEach-Object { $_.Trim() }
        if ($cells.Count -lt 6) { continue }
        $rel = $cells[0].Trim('`', ' ')
        if ($rel -eq '文件' -or $rel -eq 'File' -or $rel -eq '' -or $rel -match '\s') { continue }

        $lic = $cells[2]
        foreach ($bad in $blacklist) {
            # 只拦黑名单本身，Apache/BSD/MIT 等白名单不误伤
            if ($lic -match "\b$bad\b" -and $lic -notmatch 'LGPL.*例外') {
                $fail.Add("$vRel\$rel 的许可为 $lic，属黑名单，禁止入仓")
            }
        }
        if ($lic -notmatch 'MIT|ISC|0BSD|BSD|Apache-2\.0|CC0|OFL') {
            $fail.Add("$vRel\$rel 的许可 '$lic' 不在白名单（MIT/ISC/0BSD/BSD/Apache-2.0/CC0/OFL）")
        }

        $byteText = $cells[4] -replace '[, ]', ''
        $hashText = $cells[5].Trim('`', ' ')
        $registered[$rel] = @{ Bytes = $byteText; Hash = $hashText.ToLower() }
    }

    $files = Get-ChildItem -LiteralPath $vendorDir -Recurse -File | Where-Object { $_.Name -ne 'SOURCES.md' }
    foreach ($f in $files) {
        $rel = $f.FullName.Substring($vendorDir.Length + 1)
        if (-not $registered.ContainsKey($rel)) {
            $fail.Add("$vRel\$rel 未在 SOURCES.md 登记")
            continue
        }
        $rec = $registered[$rel]
        $actualBytes = $f.Length.ToString()
        if ($rec.Bytes -ne $actualBytes) {
            $fail.Add("$vRel\$rel 字节数不符：登记 $($rec.Bytes)，实际 $actualBytes")
        }
        $actualHash = Get-Sha256Hex $f.FullName
        if ($rec.Hash -ne $actualHash) {
            $fail.Add("$vRel\$rel sha256 不符：登记 $($rec.Hash.Substring(0,12))…，实际 $($actualHash.Substring(0,12))…")
        }
    }
    if ($fail.Count -eq $before) {
        Say ("  [OK]   {0}\ 共 {1} 个文件，登记与 sha256 全部一致" -f $vRel, $files.Count) 'Green'
    }
}

# 第三方登记校验：本仓只剩根上的 vendor\。编辑器连同 editor\vendor（Ace 那批）已不在本仓，
# 它自己的第三方清单跟着它走，不在这里核。
$vendorRoots = @('vendor')
foreach ($vRel in $vendorRoots) {
    Test-VendorRoot $vRel
}

# ---------- 4. 源码文件头（许可口径见第 0 节，这里只做解释） ----------

# 4a. 控件源码：完整控件头
foreach ($relRoot in $controlRoots) {
    $srcDir = Join-Path $root $relRoot
    if (-not (Test-Path -LiteralPath $srcDir)) {
        $info.Add("$relRoot\ 尚未创建（M1 之前正常）")
        continue
    }
    $jsFiles = Get-ChildItem -LiteralPath $srcDir -Recurse -File -Filter *.js |
        Where-Object { $_.Name -notmatch '\.min\.' }
    $bad = 0
    foreach ($f in $jsFiles) {
        # 按 UTF-8 读：PS 5.1 的 Get-Content 默认走系统代码页，中文许可行会被拆成乱码，
        # 连后面那个 ASCII 词都可能被当成双字节的第二字节吃掉（"Proprietary" 变成 "roprietary"）
        $head = ([IO.File]::ReadAllLines($f.FullName, [Text.Encoding]::UTF8) | Select-Object -First 20) -join "`n"
        if ($head -notmatch '^/\*!') {
            $fail.Add("$relRoot\$($f.Name) 缺 /*! 文件头（pack.ps1 -ExportControls 靠它解析）")
            $bad++
            continue
        }
        foreach ($key in $required) {
            if ($head -notmatch [regex]::Escape($key)) {
                $fail.Add("$relRoot\$($f.Name) 文件头缺 $key")
                $bad++
            }
        }
        # @license 行必须含当前口径的许可名（MIT 态是 MIT，商业态是 Commercial）
        if ($controlLicenseMust -and $head -match '@license' -and $head -notmatch [regex]::Escape($controlLicenseMust)) {
            $fail.Add("$relRoot\$($f.Name) 的 @license 行不含 '$controlLicenseMust'（口径见 check-license.config.json）")
            $bad++
        }
    }
    if ($bad -eq 0) { Say ("  [OK]   {0}\ 共 {1} 个 .js，文件头齐全" -f $relRoot, $jsFiles.Count) 'Green' }
}

# 4b. 开发工具（编辑器这类）：只要 /*! 头 + @license，不套控件头。
#     编辑器源码随仓库分发，但不是 MIT 件：许可行必须写明 'YRUI Editor'（细则见 editor\LICENSE.txt），
#     出现 MIT 这类开源许可一律报错——免得有人把编辑器拆出来当独立产品再分发。
$plainKeys = @('@license')
if ($licCfg -and $licCfg.plainHeaderKeys) { $plainKeys = @($licCfg.plainHeaderKeys | ForEach-Object { [string]$_ }) }
$plainMust = ''
if ($licCfg -and $licCfg.plainLicenseMustContain) { $plainMust = [string]$licCfg.plainLicenseMustContain }
$plainForbid = @('MIT', 'Apache', 'BSD', 'ISC')
if ($licCfg -and $licCfg.plainLicenseForbid) {
    $plainForbid = @($licCfg.plainLicenseForbid | ForEach-Object { [string]$_ } | Where-Object { $_ })
}
foreach ($relRoot in $plainRoots) {
    $dir = Join-Path $root $relRoot
    if (-not (Test-Path -LiteralPath $dir)) {
        $info.Add("$relRoot\ 尚未创建")
        continue
    }
    # 生成物与第三方运行时不按编辑器自有许可要求：editor\build 里那份 src\ 拷贝是 MIT 原件
    $exclDirs = @()
    if ($licCfg -and $licCfg.excludeDirs) {
        $exclDirs = @($licCfg.excludeDirs | ForEach-Object { ([string]$_).Replace('/', '\').TrimEnd('\') } |
                Where-Object { $_ })
    }
    $files = Get-ChildItem -LiteralPath $dir -Recurse -File -Filter *.js |
        Where-Object {
            if ($_.Name -match '\.min\.') { return $false }
            $rel = $_.FullName.Substring($root.Length + 1).Replace('/', '\')
            foreach ($e in $exclDirs) {
                if ($rel.StartsWith($e + '\', [StringComparison]::OrdinalIgnoreCase)) { return $false }
            }
            return $true
        }
    $bad = 0
    foreach ($f in $files) {
        # 按 UTF-8 读：PS 5.1 的 Get-Content 默认走系统代码页，中文许可行会被拆成乱码，
        # 连后面那个 ASCII 词都可能被当成双字节的第二字节吃掉（"Proprietary" 变成 "roprietary"）
        $head = ([IO.File]::ReadAllLines($f.FullName, [Text.Encoding]::UTF8) | Select-Object -First 20) -join "`n"
        if ($head -notmatch '^/\*!') {
            $fail.Add("$relRoot\$($f.Name) 缺 /*! 文件头")
            $bad++
            continue
        }
        foreach ($key in $plainKeys) {
            if ($head -notmatch [regex]::Escape($key)) {
                $fail.Add("$relRoot\$($f.Name) 文件头缺 $key")
                $bad++
            }
        }
        if ($plainMust -and $head -notmatch [regex]::Escape($plainMust)) {
            $fail.Add("$relRoot\$($f.Name) 的 @license 行没写 '$plainMust'（编辑器是自有许可，细则见 editor\LICENSE.txt）")
            $bad++
        }
        foreach ($w in $plainForbid) {
            if ($head -match [regex]::Escape($w)) {
                $fail.Add("$relRoot\$($f.Name) 的许可头出现 '$w'：编辑器不是开源件，别挂开源许可")
                $bad++
            }
        }
    }
    if ($bad -eq 0) { Say ("  [OK]   {0}\ 共 {1} 个 .js，许可头齐全且写明自有许可（不要求控件头）" -f $relRoot, $files.Count) 'Green' }
}

# ---------- 5. 哪些东西不许进 Git：dist\ 产物 + 不开源的自研编辑器 ----------
$distDir = Join-Path $root 'dist'
$gitDir = Join-Path $root '.git'
$closedRoots = @()
if ($licCfg -and $licCfg.PSObject.Properties['closedRoots']) {
    # 注意：配置里写空数组时也要认（@() 在 PowerShell 里是假值，用真值判断会把空数组当没配）
    $closedRoots = @($licCfg.closedRoots | ForEach-Object { [string]$_ } | Where-Object { $_ })
}
if (Test-Path -LiteralPath $gitDir) {
    # 有的机器 PATH 里没有 git（也可用 YRUI_GIT 指定），找不到就退回查 .gitignore，不硬失败
    $gitExe = $null
    if ($env:YRUI_GIT -and (Test-Path -LiteralPath $env:YRUI_GIT)) { $gitExe = $env:YRUI_GIT }
    if (-not $gitExe -and $env:ProgramFiles) {
        foreach ($c in @('Git\cmd\git.exe', 'Git\bin\git.exe')) {
            $p = Join-Path $env:ProgramFiles $c
            if (Test-Path -LiteralPath $p) { $gitExe = $p; break }
        }
    }
    if (-not $gitExe -and ${env:ProgramFiles(x86)}) {
        $p = Join-Path ${env:ProgramFiles(x86)} 'Git\cmd\git.exe'
        if (Test-Path -LiteralPath $p) { $gitExe = $p }
    }
    # 用户级安装与 GitHub Desktop 自带的 git（本机就是后者，PATH 里没有）
    if (-not $gitExe -and $env:LOCALAPPDATA) {
        foreach ($c in @('Programs\Git\cmd\git.exe')) {
            $p = Join-Path $env:LOCALAPPDATA $c
            if (Test-Path -LiteralPath $p) { $gitExe = $p; break }
        }
    }
    if (-not $gitExe -and $env:LOCALAPPDATA) {
        $gh = Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'GitHubDesktop') -Filter 'git.exe' -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\git\\cmd\\git\.exe$' } | Sort-Object FullName -Descending | Select-Object -First 1
        if ($gh) { $gitExe = $gh.FullName }
    }
    if (-not $gitExe) {
        $g = Get-Command git -ErrorAction SilentlyContinue
        if ($g) { $gitExe = $g.Source }
    }

    # 5a. dist\ 产物
    if (Test-Path -LiteralPath $distDir) {
        if ($gitExe) {
            $tracked = & $gitExe -C $root ls-files -- 'dist/*' 2>$null
            if ($tracked) {
                $fail.Add("dist\ 下有 $($tracked.Count) 个文件被 Git 跟踪，产物不许入库（.gitignore 已排除）")
            }
        }
        else {
            $ign = Join-Path $root '.gitignore'
            $txt = ''
            if (Test-Path -LiteralPath $ign) { $txt = [IO.File]::ReadAllText($ign, [Text.Encoding]::UTF8) }
            if ($txt -notmatch '(?m)^\s*/?dist/?\s*$' -and $txt -notmatch '(?m)^\s*/?dist/\*\*') {
                $fail.Add('.gitignore 里没有排除 dist\，产物会随仓库扩散')
            }
            $info.Add('本机找不到 git，改用 .gitignore 校验 dist\ 排除规则')
        }
    }

    # 5b. 不许进 Git 的目录（closedRoots，默认空）——真要藏东西时填目录名即可恢复两道闸：
    #     索引里不许有，.gitignore 里必须有整目录排除规则（后者防下一次 git add -A）
    $ign2 = Join-Path $root '.gitignore'
    $ignTxt = ''
    if (Test-Path -LiteralPath $ign2) { $ignTxt = [IO.File]::ReadAllText($ign2, [Text.Encoding]::UTF8) }
    foreach ($relRoot in $closedRoots) {
        if ($gitExe) {
            $tr = & $gitExe -C $root ls-files -- "$relRoot/*" 2>$null
            if ($tr) {
                $fail.Add("$relRoot\ 下有 $($tr.Count) 个文件被 Git 跟踪：这里配置为不进仓库，" +
                    "不许提交（git rm -r --cached $relRoot 并确认 .gitignore 已排除）")
            }
        }
        $pat = '(?m)^\s*/?' + [regex]::Escape($relRoot) + '/?\s*$'
        if ($ignTxt -notmatch $pat) {
            $fail.Add(".gitignore 里没有整目录排除 $relRoot\（靠这一行兜底 git add -A）")
        }
    }
    if ($closedRoots.Count -eq 0) {
        $info.Add('closedRoots 为空：当前没有“不许进仓库”的目录（编辑器随仓库分发）')
    }
    elseif (-not $gitExe) {
        $info.Add('本机找不到 git，5b 只查了 .gitignore 排除规则')
    }

    # 5c. 验收口径 5：git ls-files 里不许出现 XUI / CrossUI 产物。
    #     本框架立项就是为甩掉 XUI 那套 1.25 MB 单包，参考件一律只读、不复制进仓库
    #     （docs\项目目标.md 第七节）。在册路径里冒出这两个名字，通常是有人整目录拷进来了。
    if ($gitExe) {
        $allTracked = & $gitExe -C $root ls-files 2>$null
        $bad = @($allTracked | Where-Object { $_ -match '(?i)xui|crossui' })
        if ($bad.Count -gt 0) {
            $fail.Add("验收口径 5：$($bad.Count) 个在册路径含 XUI / CrossUI，参考件不许复制进仓库" +
                "（首个：$($bad[0])）")
        }
        else {
            $info.Add("验收口径 5：$($allTracked.Count) 个在册路径零 XUI / CrossUI 痕迹")
        }
    }
    else {
        $info.Add('本机找不到 git，跳过验收口径 5（XUI 痕迹）')
    }
}

# ---------- 6. 公开面去敏 ----------
#   `docs\` 与根目录的 md 随仓库开源（口径见 docs\开源准备.md 第一节），所以"作者本机的东西"
#   不能留在里面。判据只咬三类零误报项：工程盘路径、计算机名、内网网段——
#   规则与扫描范围都在 check-license.config.json 的 pubScan / pubForbid 里，脚本不写死。
#   为什么要有这一节：2026-12-16 之前 15 份文档头部一律写着作者本机的仓库绝对路径，
#   "将来把 docs 开源"这件事只要靠人记着改，就一定会漏。
$pubScan = Get-CfgList 'pubScan' @('docs\*.md', '*.md')
$pubRules = @()
if ($licCfg -and $licCfg.PSObject.Properties['pubForbid'] -and $licCfg.pubForbid) {
    foreach ($r in $licCfg.pubForbid) {
        $pubRules += [pscustomobject]@{
            id  = [string]$r.id
            why = [string]$r.why
            rx  = [regex]([string]$r.pattern)
        }
    }
}
$pubFiles = @()
foreach ($pat in $pubScan) {
    $pubFiles += @(Get-ChildItem -Path (Join-Path $root $pat) -File -ErrorAction SilentlyContinue)
}
$pubFiles = @($pubFiles | Sort-Object FullName -Unique)

if ($pubRules.Count -eq 0) {
    $info.Add('公开面去敏：配置里没有 pubForbid 规则，本节跳过')
}
elseif ($pubFiles.Count -eq 0) {
    $info.Add('公开面去敏：pubScan 没匹配到文件，本节跳过')
}
else {
    $pubHits = 0
    foreach ($pf in $pubFiles) {
        $prel = $pf.FullName.Substring($root.Length + 1)
        $plines = [IO.File]::ReadAllText($pf.FullName, [Text.Encoding]::UTF8) -split "`r?`n"
        for ($pi = 0; $pi -lt $plines.Count; $pi++) {
            foreach ($pr in $pubRules) {
                if (-not $pr.rx.IsMatch($plines[$pi])) { continue }
                $pubHits++
                $fail.Add("公开面 [$($pr.id)] $prel`:$($pi + 1) $($pr.why)　→ $($plines[$pi].Trim())")
            }
        }
    }
    if ($pubHits -eq 0) {
        $info.Add("公开面去敏：$($pubFiles.Count) 份公开 md 零本机痕迹（$($pubRules.Count) 条判据）")
    }
}

# ---------- 6b. 公开文档引用的配图得真的在 ----------
# 破图不会让任何门禁红：md 里写着 docs\img\grid-light.png，文件却不在，GitHub 首页就是一块碎图，
# 本地 markdown 预览也看不出来（预览器静默留白）。所以按 md 里的相对引用逐张对文件。基准是 md
# 自己所在的目录（markdown 的规矩），对不上再按仓库根试一次——README 里两种写法都出现过。
$imgRx = [regex]'!\[[^\]]*\]\(\s*([^)\s]+)|<img[^>]*src\s*=\s*["'']([^"'']+)["'']'
$imgSeen = 0
$imgMiss = 0
foreach ($pf in $pubFiles) {
    $prel = $pf.FullName.Substring($root.Length + 1)
    $pdir = Split-Path -Parent $pf.FullName
    $pimg = [IO.File]::ReadAllText($pf.FullName, [Text.Encoding]::UTF8) -split "`r?`n"
    for ($pi = 0; $pi -lt $pimg.Count; $pi++) {
        foreach ($m in $imgRx.Matches($pimg[$pi])) {
            $ref = if ($m.Groups[1].Success -and $m.Groups[1].Value) { $m.Groups[1].Value } else { $m.Groups[2].Value }
            $ref = $ref.Trim()
            if ($ref -match '^(?:[a-z]+:)?//' -or $ref.StartsWith('#')) { continue }
            if ($ref -notmatch '\.(png|jpe?g|gif|svg|webp)(\?.*)?$') { continue }
            $imgSeen++
            $cand = Join-Path $pdir $ref
            if (-not (Test-Path -LiteralPath $cand)) { $cand = Join-Path $root $ref }
            if (-not (Test-Path -LiteralPath $cand)) {
                $imgMiss++
                $fail.Add("公开面 [IMG] $prel`:$($pi + 1) 引用的配图不存在：$ref（开源仓库里就是一块碎图）")
            }
        }
    }
}
if ($imgMiss -eq 0 -and $imgSeen -gt 0) { $info.Add("公开面配图：$imgSeen 处引用全部落地") }

# ---------- 汇总 ----------
Say ('-' * 62) 'DarkGray'
foreach ($m in $info) { Say "  [--]   $m" 'DarkYellow' }

if ($fail.Count -gt 0) {
    Write-Host "许可自检失败，共 $($fail.Count) 项：" -ForegroundColor Red
    $i = 1
    foreach ($m in $fail) { Write-Host ("  {0}. {1}" -f $i, $m) -ForegroundColor Red; $i++ }
    exit 1
}

Say '许可自检通过：0 项错误' 'Green'
exit 0