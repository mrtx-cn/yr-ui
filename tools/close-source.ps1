# =====================================================================
# YRUI 一键闭源（可演练、可回滚）
#   把 docs\许可与闭源.md 第四节的流程工具化，顺序固定：
#     LICENSE 换商业全文 → src\ 每个 .js 的 @license 行换口径 → 生成 NOTICE
#     → 写回 check-license.config.json（门禁跟着换口径，不会"一闭源就红"）
#   默认动作是**演练**：只打印会改哪几份、改成什么样，一个字节都不动。
#     真写盘： -Apply -Yes（写盘前自动备份到 <仓库>\.git\close-source-backup\<时间戳>\）
#     只查状态： -Check
#     撤销：   -Restore -Yes（从最近一次备份还原）
#   为什么默认不落地：这一步不可逆地改变对外授权口径，误跑一次就得对着 21 个头改回来。
#   法律文本、冻结节点、报告与备份位置全在 tools\close-source.config.json，脚本不写死。
# 退出码：0 正常 / 1 被拦下（前置条件不足、半改状态、参数不对）
# 用法：
#   powershell -File tools\close-source.ps1                 演练（同 -Plan）
#   powershell -File tools\close-source.ps1 -Check          当前是 MIT 态还是商业态
#   powershell -File tools\close-source.ps1 -Apply -Yes     真改盘
#   powershell -File tools\close-source.ps1 -Restore -Yes   回滚到最近一次备份
# 规范来源： docs\许可与闭源.md 第三、四、五节
# =====================================================================
[CmdletBinding()]
param(
    [switch]$Apply,
    [switch]$Yes,
    [switch]$Check,
    [switch]$Restore,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'LICENSE'))) {
    # 允许在子目录运行，向上找两级
    $root = (Get-Location).Path
}

$enc = New-Object System.Text.UTF8Encoding($false)
$fail = New-Object System.Collections.Generic.List[string]
$note = New-Object System.Collections.Generic.List[string]

function Say([string]$msg, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $msg -ForegroundColor $color }
}

# 统一的读 / 写（显式 UTF-8：PS 5.1 的 Get-Content 默认走系统代码页，中文许可行会变乱码）
function Read-Text([string]$path) { return [IO.File]::ReadAllText($path, $enc) }
function Write-Text([string]$path, [string]$text) { [IO.File]::WriteAllText($path, $text, $enc) }

function Find-Git {
    if ($env:YRUI_GIT -and (Test-Path -LiteralPath $env:YRUI_GIT)) { return $env:YRUI_GIT }
    $cands = @()
    if ($env:ProgramFiles) { $cands += (Join-Path $env:ProgramFiles 'Git\cmd\git.exe') }
    if (${env:ProgramFiles(x86)}) { $cands += (Join-Path ${env:ProgramFiles(x86)} 'Git\cmd\git.exe') }
    if ($env:LOCALAPPDATA) { $cands += (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd\git.exe') }
    foreach ($c in $cands) { if (Test-Path -LiteralPath $c) { return $c } }
    if ($env:LOCALAPPDATA) {
        $base = Join-Path $env:LOCALAPPDATA 'GitHubDesktop'
        if (Test-Path -LiteralPath $base) {
            $gh = Get-ChildItem -LiteralPath $base -Filter 'git.exe' -Recurse -ErrorAction SilentlyContinue |
                Where-Object { $_.FullName -match '\\git\\cmd\\git\.exe$' } |
                Sort-Object FullName -Descending | Select-Object -First 1
            if ($gh) { return $gh.FullName }
        }
    }
    $g = Get-Command git -ErrorAction SilentlyContinue
    if ($g) { return $g.Source }
    return $null
}

# ---------- 配置 ----------
$cfgPath = Join-Path $root 'tools\close-source.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "缺配置：tools\close-source.config.json（脚本不内置任何法律文本）" -ForegroundColor Red
    exit 1
}
$cfg = Read-Text $cfgPath | ConvertFrom-Json

$freezeTag = [string]$cfg.freezeTag
$licenseRel = [string]$cfg.licenseFile
$noticeRel = [string]$cfg.noticeFile
$reportRel = [string]$cfg.reportFile
$backupRel = [string]$cfg.backupRoot
$licCfgRel = [string]$cfg.licenseCfgFile
$controlRoots = @($cfg.controlRoots | ForEach-Object { [string]$_ } | Where-Object { $_ })
$licenseKey = [string]$cfg.licenseKey
$mitMarker = [string]$cfg.mitMarker
$commMarker = [string]$cfg.commercialMarker
$headerText = [string]$cfg.headerLicenseText
$licenseTitle = [string]$cfg.afterSwitch.licenseTitle
$mustContain = [string]$cfg.afterSwitch.controlLicenseMustContain
$commercialBody = @($cfg.commercialLicense | ForEach-Object { [string]$_ })
$noticeBody = @($cfg.notice | ForEach-Object { [string]$_ })

$licensePath = Join-Path $root $licenseRel
$noticePath = Join-Path $root $noticeRel
$reportPath = Join-Path $root $reportRel
$licCfgPath = Join-Path $root $licCfgRel
$backupRoot = Join-Path $root $backupRel

Say "YRUI 闭源工具　根目录：$root" 'Cyan'
Say ('-' * 62) 'DarkGray'

if (-not $commercialBody -or ($commercialBody -join '').Trim() -eq '') {
    Write-Host "配置里的 commercialLicense 是空的：不许用空文本替换 LICENSE" -ForegroundColor Red
    exit 1
}
if (-not $headerText) {
    Write-Host "配置里缺 headerLicenseText（源码头 @license 行要换成的正文）" -ForegroundColor Red
    exit 1
}
# 冻结节点必须出现在法律文本里：改 tag 却忘改文本，等于对外少写一句"老版本仍 MIT"
if (($commercialBody -join "`n") -notmatch [regex]::Escape($freezeTag)) {
    Write-Host "commercialLicense 正文里没有出现冻结节点 '$freezeTag'：许可全文必须点名它" -ForegroundColor Red
    exit 1
}

# ---------- 当前状态 ----------
$state = @{ License = 'unknown'; Files = @(); Mit = 0; Comm = 0; Other = @() }

if (Test-Path -LiteralPath $licensePath) {
    $firstLine = (([IO.File]::ReadAllLines($licensePath, $enc)) | Select-Object -First 1)
    if ($firstLine -match [regex]::Escape($licenseTitle)) { $state.License = 'commercial' }
    elseif ($firstLine -match [regex]::Escape($mitMarker)) { $state.License = 'mit' }
}

foreach ($relRoot in $controlRoots) {
    $dir = Join-Path $root $relRoot
    if (-not (Test-Path -LiteralPath $dir)) { $note.Add("$relRoot\ 不存在，跳过"); continue }
    $js = Get-ChildItem -LiteralPath $dir -Recurse -File -Filter *.js |
        Where-Object { $_.Name -notmatch '\.min\.' }
    foreach ($f in $js) {
        $state.Files += $f
        $rel = $f.FullName.Substring($root.Length + 1)
        $head = ([IO.File]::ReadAllLines($f.FullName, $enc) | Select-Object -First 20) -join "`n"
        $m = [regex]::Match($head, '(?m)^\s*\*\s*@license\s+(.+)$')
        if (-not $m.Success) { $state.Other += "$rel ：缺 $licenseKey 行"; continue }
        $val = $m.Groups[1].Value
        if ($val -match [regex]::Escape($commMarker)) { $state.Comm++ }
        elseif ($val -match [regex]::Escape($mitMarker)) { $state.Mit++ }
        else { $state.Other += "$rel ：$val" }
    }
}

$overall = 'unknown'
$mixedWhy = 'LICENSE 与源码头口径不一致'
if ($state.License -eq 'mit' -and $state.Comm -eq 0 -and $state.Other.Count -eq 0) { $overall = 'mit' }
elseif ($state.License -eq 'commercial' -and $state.Mit -eq 0 -and $state.Other.Count -eq 0) {
    $overall = 'commercial'
}
elseif ($state.Files.Count -gt 0) { $overall = 'mixed' }

# 商业态还必须带 NOTICE：漏了它，仓库里只剩一句"见 LICENSE"，
# 第三方组件与编辑器的边界没人交代，老客户也看不到"之前版本仍 MIT"那句
if ($overall -eq 'commercial' -and -not (Test-Path -LiteralPath $noticePath)) {
    $overall = 'mixed'
    $mixedWhy = 'LICENSE 已切商业态，但缺 NOTICE'
}

$stateName = @{
    mit        = 'MIT 态（尚未闭源）'
    commercial = '商业态（已闭源）'
    mixed      = '半改状态'
    unknown    = '无法判定（LICENSE 首行既不是 MIT 也不是商业标题）'
}

# ---------- -Check ----------
function Show-State {
    Say ("  LICENSE 首行：{0}" -f $(if (Test-Path -LiteralPath $licensePath) {
                ([IO.File]::ReadAllLines($licensePath, $enc) | Select-Object -First 1) } else { '（不存在）' }))
    $sample = if ($state.Other.Count -gt 0) { '，首个：' + $state.Other[0] } else { '' }
    Say ("  {0}  个 .js：MIT {1} / 商业 {2} / 其它 {3}{4}" -f
        $state.Files.Count, $state.Mit, $state.Comm, $state.Other.Count, $sample)
    Say ("  NOTICE：{0}" -f $(if (Test-Path -LiteralPath $noticePath) { '存在' } else { '不存在' }))
    $color = if ($overall -eq 'mixed' -or $overall -eq 'unknown') { 'Red' } else { 'Green' }
    Say ("  结论：{0}{1}" -f $stateName[$overall], $(if ($overall -eq 'mixed') { "（$mixedWhy）" } else { '' })) $color
    if ($overall -eq 'mixed') {
        Say '  半改是最危险的状态：对外口径对不齐，门禁和客户都无从判断。' 'Yellow'
        Say '  先把差异补齐（继续 -Apply，或 -Restore 回到上一态），别在这个状态下发版。' 'Yellow'
    }
}

if ($Check) {
    Show-State
    Say ('-' * 62) 'DarkGray'
    if ($overall -eq 'mit' -or $overall -eq 'commercial') { exit 0 }
    exit 1
}

# ---------- -Restore ----------
function Get-LastBackup {
    if (-not (Test-Path -LiteralPath $backupRoot)) { return $null }
    # 按名字排（目录名是 yyyyMMdd-HHmmss，字典序即时间序）
    $dirs = Get-ChildItem -LiteralPath $backupRoot -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending
    if (-not $dirs) { return $null }
    return $dirs[0]
}

if ($Restore) {
    if (-not $Yes) {
        Write-Host '回滚会覆盖工作区里的许可文件。确认无误后加 -Yes 再跑。' -ForegroundColor Yellow
        exit 1
    }
    $bdir = Get-LastBackup
    if (-not $bdir) {
        Write-Host "没有备份可用：$backupRel 为空" -ForegroundColor Red
        exit 1
    }
    $manPath = Join-Path $bdir.FullName 'manifest.json'
    if (-not (Test-Path -LiteralPath $manPath)) {
        Write-Host "备份缺 manifest.json，不知道该还原哪些：$($bdir.FullName)" -ForegroundColor Red
        exit 1
    }
    $man = Read-Text $manPath | ConvertFrom-Json
    $restored = 0
    foreach ($item in @($man.items)) {
        $rel = [string]$item.rel
        $src = Join-Path $bdir.FullName $rel
        $dst = Join-Path $root $rel
        if ([bool]$item.existed) {
            if (-not (Test-Path -LiteralPath $src)) { $fail.Add("备份里缺 $rel"); continue }
            $parent = Split-Path -Parent $dst
            if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force > $null }
            Copy-Item -LiteralPath $src -Destination $dst -Force
            $restored++
        }
        else {
            # 原本不存在的（比如新生成的 NOTICE）：还原就是删掉它
            if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Force; $restored++ }
        }
    }
    Say ("  已从备份还原 {0} 份：{1}" -f $restored, $bdir.FullName) 'Green'
    Say '  备份目录保留着，确认没问题再自行删；报告文件不必删，它记的是历史。' 'DarkGray'
    Say ('-' * 62) 'DarkGray'
    if ($fail.Count -gt 0) {
        foreach ($m in $fail) { Write-Host "  [!] $m" -ForegroundColor Red }
        exit 1
    }
    Say '还原完成。跑一遍 tools\check-license.ps1 确认许可门禁回到绿。' 'Green'
    exit 0
}

# ---------- 演练 / 落地 ----------
$git = Find-Git
$head = ''
$dirty = @()
if ($git) {
    $head = (& $git -C $root rev-parse --short HEAD 2>$null)
    $dirty = @(& $git -C $root status --porcelain 2>$null | Where-Object { $_ })
}
$tags = @()
if ($git) { $tags = @(& $git -C $root tag -l $freezeTag 2>$null | Where-Object { $_ }) }

# 先在内存里算清楚：改哪几行、改成什么
$headerEdits = @()
$newTexts = @{}
foreach ($f in $state.Files) {
    $rel = $f.FullName.Substring($root.Length + 1)
    $text = Read-Text $f.FullName
    $lines = $text -split "`r?`n"
    $done = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '^(\s*\*\s*@license\s+)(.*)$') {
            $before = $lines[$i].Trim()
            $lines[$i] = $Matches[1] + $headerText
            $headerEdits += [pscustomobject]@{
                rel = $rel; line = ($i + 1); before = $before; after = $lines[$i].Trim()
            }
            $done = $true
            break
        }
    }
    if (-not $done) { $fail.Add("$rel 找不到 $licenseKey 行，没法换口径") ; continue }
    $newTexts[$rel] = ($lines -join "`n")
}

Say ("  当前：{0}　HEAD {1}" -f $stateName[$overall], $(if ($head) { $head } else { '（没找到 git）' }))
Say ("  冻结节点：{0}　{1}" -f $freezeTag,
    $(if ($tags.Count -gt 0) { '本地已有该 tag' } else { '本地没有该 tag（落地会被拦）' }))
Say ("  将改：{0} 里的 {1} 份 LICENSE 头 + {2} 份源码头 @license 行，并新建 {3}" -f
    $licenseRel, 1, $headerEdits.Count, $noticeRel)
Say ("  报告：{0}　备份：{1}\<时间戳>\" -f $reportRel, $backupRel)
Say ''
foreach ($e in ($headerEdits | Select-Object -First 3)) {
    Say ("    {0}:{1}" -f $e.rel, $e.line) 'DarkGray'
    Say ("      - {0}" -f $e.before) 'DarkGray'
    Say ("      + {0}" -f $e.after) 'DarkGray'
}
if ($headerEdits.Count -gt 3) { Say ("    …另有 {0} 份同形改动" -f ($headerEdits.Count - 3)) 'DarkGray' }
Say ''
Say '  LICENSE 首行将变为：' 'DarkGray'
Say ("    {0}" -f $commercialBody[0]) 'DarkGray'

if ($fail.Count -gt 0) {
    Say ('-' * 62) 'DarkGray'
    foreach ($m in $fail) { Write-Host "  [!] $m" -ForegroundColor Red }
    Write-Host "演练就查出 $($fail.Count) 处问题，先修好再谈落地。" -ForegroundColor Red
    exit 1
}

if (-not $Apply) {
    Say ('-' * 62) 'DarkGray'
    Say '这是演练：一个字节都没动。' 'Yellow'
    Say '确认要改盘就加 -Apply -Yes；只想看当前处于哪种许可态用 -Check。' 'DarkGray'
    exit 0
}

# ---------- -Apply 前置闸 ----------
if (-not $Yes) {
    Write-Host '闭源会改 LICENSE 与 21 个源码头，属不可逆操作（有备份可回滚）。确认后加 -Yes。' -ForegroundColor Yellow
    exit 1
}
if ($overall -eq 'commercial') {
    Say '已经是商业态了，没有要改的。（要改回 MIT 用 -Restore）' 'Yellow'
    exit 0
}
if ($overall -ne 'mit') {
    Write-Host "当前是「$($stateName[$overall])」，不是干净的 MIT 态：先 -Check 看清楚差异，别在半改状态上再糊一层。" -ForegroundColor Red
    exit 1
}
if (-not $git) {
    Write-Host '找不到 git：无法确认"工作区干净"与"冻结 tag 是否存在"，闭源动作不许在没版本控制的情况下落地。' -ForegroundColor Red
    Write-Host '设 YRUI_GIT 指向 git.exe 再跑。' -ForegroundColor Red
    exit 1
}
if ($dirty.Count -gt 0) {
    Write-Host "工作区不干净（$($dirty.Count) 处改动）：先提交或暂存。闭源改动必须能和「之前的 MIT 版本」干净分开。" -ForegroundColor Red
    exit 1
}
if ($tags.Count -eq 0) {
    Write-Host "本地没有 tag $freezeTag：先把 MIT 边界钉死（git tag $freezeTag），" -ForegroundColor Red
    Write-Host '否则将来对不上「该版本及之前仍 MIT」这句话。' -ForegroundColor Red
    exit 1
}

# ---------- 备份 ----------
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$bdir = Join-Path $backupRoot $stamp
New-Item -ItemType Directory -Path $bdir -Force > $null

$items = @()
$backupRels = @($headerEdits | ForEach-Object { $_.rel }) + @($licenseRel, $licCfgRel, $noticeRel)
foreach ($rel in ($backupRels | Select-Object -Unique)) {
    $src = Join-Path $root $rel
    $exists = Test-Path -LiteralPath $src
    $items += [pscustomobject]@{ rel = $rel; existed = $exists }
    if ($exists) {
        $dst = Join-Path $bdir $rel
        $parent = Split-Path -Parent $dst
        if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force > $null }
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
}
$manifest = [pscustomobject]@{
    schema = 1; switchedAt = (Get-Date).ToString('s'); freezeTag = $freezeTag
    head = $head; items = $items
}
Write-Text (Join-Path $bdir 'manifest.json') ($manifest | ConvertTo-Json -Depth 6 -Compress:$false)
Say ("  备份：{0}（{1} 份）" -f $bdir, @($items | Where-Object { $_.existed }).Count) 'DarkGray'

# ---------- 写盘 ----------
$written = 0
try {
    Write-Text $licensePath (($commercialBody -join "`n") + "`n")
    $written++
    foreach ($e in $headerEdits) {
        Write-Text (Join-Path $root $e.rel) $newTexts[$e.rel]
        $written++
    }
    Write-Text $noticePath (($noticeBody -join "`n") + "`n")
    $written++
}
catch {
    Write-Host "写盘中断：$($_.Exception.Message)" -ForegroundColor Red
    Write-Host "已写 $written 份，属于半改状态。立刻跑 -Restore -Yes 回到 MIT 态。" -ForegroundColor Red
    exit 1
}

# ---------- 门禁跟着换口径 ----------
$cfgTouched = $false
if (Test-Path -LiteralPath $licCfgPath) {
    $cfgText = Read-Text $licCfgPath
    $cfgNew = $cfgText
    if ($cfgNew -match '"licenseTitle"\s*:') {
        $cfgNew = [regex]::Replace($cfgNew, '"licenseTitle"\s*:\s*"[^"]*"', '"licenseTitle": "' + $licenseTitle + '"')
    }
    else {
        $i = $cfgNew.IndexOf('{')
        $cfgNew = $cfgNew.Substring(0, $i + 1) + "`n  `"licenseTitle`": `"$licenseTitle`"," + $cfgNew.Substring($i + 1)
    }
    if ($cfgNew -match '"controlLicenseMustContain"\s*:') {
        $cfgNew = [regex]::Replace($cfgNew, '"controlLicenseMustContain"\s*:\s*"[^"]*"',
            '"controlLicenseMustContain": "' + $mustContain + '"')
    }
    else {
        $i = $cfgNew.IndexOf('{')
        $cfgNew = $cfgNew.Substring(0, $i + 1) +
            "`n  `"controlLicenseMustContain`": `"$mustContain`"," + $cfgNew.Substring($i + 1)
    }
    if ($cfgNew -ne $cfgText) {
        Write-Text $licCfgPath $cfgNew
        $cfgTouched = $true
    }
}

# ---------- 报告 ----------
$report = [pscustomobject]@{
    schema     = 1
    switchedAt = (Get-Date).ToString('s')
    freezeTag  = $freezeTag
    head       = $head
    backup     = $bdir.Substring($root.Length + 1)
    license    = [pscustomobject]@{ file = $licenseRel; title = $commercialBody[0] }
    headers    = @($headerEdits | ForEach-Object {
            [pscustomobject]@{ file = $_.rel; line = $_.line; before = $_.before; after = $_.after }
        })
    created    = @($noticeRel)
    config     = [pscustomobject]@{
        file = $licCfgRel; licenseTitle = $licenseTitle; controlLicenseMustContain = $mustContain
        changed = $cfgTouched
    }
}
Write-Text $reportPath (($report | ConvertTo-Json -Depth 8) -replace "`r`n", "`n")

Say ('-' * 62) 'DarkGray'
Say ("  已写 {0} 份文件：{1} + {2} 份源码头 + {3}" -f $written, $licenseRel, $headerEdits.Count, $noticeRel) 'Green'
if ($cfgTouched) { Say ("  许可门禁口径已切到商业态（{0}）" -f $licCfgRel) 'Green' }
Say ("  报告：{0}　回滚：-Restore -Yes" -f $reportRel) 'DarkGray'
Say ''
Say '  接着还要人做的三件事（脚本不替你做）：' 'Yellow'
Say '    1. 跑 tools\check-license.ps1 与 check-all.ps1，确认门禁在新口径下是绿的；' 'Yellow'
Say '    2. 更新 README 顶部授权标注、docs\许可与闭源.md 的版本节点表；' 'Yellow'
Say '    3. 提交并打新 tag，tag 说明里写明"自本版本起 src\ 不再按 MIT 授权"。' 'Yellow'
exit 0
