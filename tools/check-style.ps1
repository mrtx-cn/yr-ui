# =====================================================================
# YRUI 代码风格自检（无 Node 依赖，纯 PowerShell）
#   检查项按 docs\代码风格与命名.md 第七节「禁止清单」、
#   docs\皮肤与令牌.md 第七节「禁止清单」实现。
#   只扫 src\，不扫 vendor\ / ref\ / dist\。
# 退出码：0 通过 / 1 有违规
# 用法： powershell -File tools\check-style.ps1
#        powershell -File tools\check-style.ps1 -List      # 只列规则，不检查
#        powershell -File tools\check-style.ps1 -MaxLine 100
# 注意：这是"拦明显错误"的粗筛，不是编译器。全过不等于代码一定对。
# =====================================================================
[CmdletBinding()]
param(
    [switch]$List,
    [int]$MaxLine = 120
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not (Test-Path -LiteralPath (Join-Path $root 'docs'))) { $root = (Get-Location).Path }
$srcDir = Join-Path $root 'src'

# ---------------- 规则表 ----------------
# Scope: js / css / both
$Rules = @(
    @{ Id = 'JS01'; Scope = 'js';  Pattern = '(?<![\w$.])eval\s*\(';               Msg = '禁用 eval（CSP 与 XSS 双重理由）' }
    @{ Id = 'JS02'; Scope = 'js';  Pattern = 'new\s+Function\s*\(';                Msg = '禁用 new Function' }
    @{ Id = 'JS03'; Scope = 'js';  Pattern = 'document\.write';                    Msg = '禁用 document.write' }
    @{ Id = 'JS04'; Scope = 'js';  Pattern = 'set(Timeout|Interval)\s*\(\s*[''"]'; Msg = '禁用字符串定时器（等于 eval）' }
    @{ Id = 'JS05'; Scope = 'js';  Pattern = 'jQuery|(?<![\w$])\$\(\s*[''"]|Vue\.|React\.'; Msg = '禁止引入 jQuery / Vue / React' }
    @{ Id = 'JS06'; Scope = 'js';  Pattern = '\b(Array|Object|String|Number|Boolean|Function|Date|RegExp|Promise|Map|Set|WeakMap|WeakSet|Element|HTMLElement|Node|Event|EventTarget|Document|Window|Math|JSON)\.prototype\s*\.?\s*\w*\s*='; Msg = '禁止修改原生原型（自家构造器的 prototype 不算）' }
    @{ Id = 'JS07'; Scope = 'js';  Pattern = '\balert\s*\(|\bconfirm\s*\(';        Msg = '禁用 alert/confirm（APP 壳不支持，用 dialog 控件）' }
    @{ Id = 'JS08'; Scope = 'js';  Pattern = 'console\.log\s*\(';                  Msg = 'src\ 里不许留 console.log（可用 [YRUI] 前缀的 error/warn）' }
    @{ Id = 'JS09'; Scope = 'js';  Pattern = 'localStorage';                       Msg = 'localStorage 只允许存主题/列宽/语言，此处需人工确认' }
    @{ Id = 'JS10'; Scope = 'js';  Pattern = 'innerHTML\s*=';                      Msg = 'innerHTML 赋值需人工确认：插值必须过 util.esc()' }
    @{ Id = 'CSS01'; Scope = 'css'; Pattern = '#[0-9a-fA-F]{3,8}\b';                Msg = '控件 CSS 不许写死颜色，用 var(--yr-*)' }
    @{ Id = 'CSS02'; Scope = 'css'; Pattern = 'rgba?\s*\(';                        Msg = '控件 CSS 不许写死 rgb/rgba，用令牌' }
    @{ Id = 'CSS03'; Scope = 'css'; Pattern = 'hsla?\s*\(';                        Msg = '控件 CSS 不许写死 hsl/hsla，用令牌' }
    @{ Id = 'CSS04'; Scope = 'css'; Pattern = '(?<![\d.])(?!0px|1px)\d+(\.\d+)?px'; Msg = '不许写死 px（0/1px 边框除外），用 --yr-* 或 calc(var(--fscale))' }
    @{ Id = 'CSS05'; Scope = 'css'; Pattern = '!important';                        Msg = '!important 只允许出现在 .yr-hide 工具类' }
    @{ Id = 'CSS06'; Scope = 'css'; Pattern = '^\s*(html|body|\*)\s*[,{]';          Msg = '控件 CSS 不许出现全局选择器' }
    @{ Id = 'CSS07'; Scope = 'css'; Pattern = '\b(margin|padding)-(left|right)\s*:'; Msg = 'RTL 预留：改用 margin-inline-* / padding-inline-*' }
    @{ Id = 'CSS08'; Scope = 'css'; Pattern = '^\s*(left|right)\s*:';               Msg = 'RTL 预留：改用 inset-inline-start/end' }
    @{ Id = 'CSS09'; Scope = 'css'; Pattern = '@import';                             Msg = '禁用 @import（阻塞且不可缓存）' }
    @{ Id = 'CSS10'; Scope = 'css'; Pattern = 'expression\s*\(';                     Msg = 'CSS 表达式属历史漏洞，禁用' }
)

if ($List) {
    Write-Host "YRUI 风格自检规则（共 $($Rules.Count) 条）：" -ForegroundColor Cyan
    foreach ($r in $Rules) {
        "{0,-6} [{1,-3}] {2}" -f $r.Id, $r.Scope, $r.Msg | Write-Host
    }
    exit 0
}

Write-Host "YRUI 风格自检　根目录：$root" -ForegroundColor Cyan
Write-Host ('-' * 62) -ForegroundColor DarkGray

if (-not (Test-Path -LiteralPath $srcDir)) {
    Write-Host '  [--]   src\ 尚未创建（M1 之前正常），无内容可检' -ForegroundColor DarkYellow
    Write-Host '风格自检通过：0 项违规' -ForegroundColor Green
    exit 0
}

$targets = Get-ChildItem -LiteralPath $srcDir -Recurse -File |
    Where-Object { $_.Extension -in @('.js', '.css') -and $_.Name -notmatch '\.min\.' }

if ($targets.Count -eq 0) {
    Write-Host '  [--]   src\ 内暂无 .js/.css 文件，无内容可检' -ForegroundColor DarkYellow
    Write-Host '风格自检通过：0 项违规' -ForegroundColor Green
    exit 0
}

$violations = New-Object System.Collections.Generic.List[string]
$fileCount = 0
$lineCount = 0

foreach ($f in $targets) {
    $fileCount++
    $scope = if ($f.Extension -eq '.js') { 'js' } else { 'css' }
    $rel = $f.FullName.Substring($root.Length + 1)

    # 两层 CSS 底座按职责豁免（不是"允许乱写"，是它本职就得这么写）：
    #   skin.css  令牌定义处，颜色与基础 px 只能出现在这里，否则令牌无从定义
    #   skin.*.css 主题包（ios 展示主题）也是令牌定义处，同一套理由
    #   core.css  重置层，必须能写 * / html / body 全局选择器
    # 其它 CSS 一律不豁免。
    $isTokenLayer = $rel -match 'skin[\\/]skin(\.\w+)?\.css$'
    $isResetLayer = $rel -match 'core[\\/]core\.css$'

    # 统一读字节，先判编码与换行
    $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
    if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
        $violations.Add("$rel : 文件带 UTF-8 BOM（规范要求无 BOM）")
    }
    $text = [System.Text.Encoding]::UTF8.GetString($bytes)
    if ($text -match "`r`n") {
        $violations.Add("$rel : 出现 CRLF（规范要求 LF）")
    }

    $no = 0
    foreach ($line in ($text -split "`n")) {
        $no++
        $lineCount++
        if ($line -match "`t") {
            $violations.Add("$rel`:$no : 出现 Tab（规范要求 2 空格）")
        }
        if ($line.Length -gt $MaxLine) {
            $violations.Add("$rel`:$no : 行长 $($line.Length) 超 $MaxLine 字符")
        }
        foreach ($r in $Rules) {
            if ($r.Scope -ne $scope -and $r.Scope -ne 'both') { continue }
            if ($isTokenLayer -and $r.Id -in @('CSS01', 'CSS02', 'CSS03', 'CSS04')) { continue }
            if ($isResetLayer -and $r.Id -eq 'CSS06') { continue }
            if ($line -match $r.Pattern) {
                # !important 例外：.yr-hide
                if ($r.Id -eq 'CSS05' -and $line -match '\.yr-hide') { continue }
                # 行内逃生口：该行注释里写明 yr-style-ok 规则号，视为已人工确认
                if ($line.Contains('yr-style-ok') -and $line.Contains($r.Id)) { continue }
                $violations.Add("$rel`:$no : [$($r.Id)] $($r.Msg)")
            }
        }
    }

    # JS 文件头单独校验（与 check-license.ps1 有重叠，这里只查 @control 与文件名一致）
    if ($scope -eq 'js') {
        $head = (($text -split "`n") | Select-Object -First 20) -join "`n"
        if ($head -match '@control\s+(\S+)') {
            $declared = $Matches[1]
            $expected = [System.IO.Path]::GetFileNameWithoutExtension(
                ([System.IO.Path]::GetFileNameWithoutExtension($f.Name)))
            if ($declared -ne $expected) {
                $violations.Add("$rel : @control '$declared' 与文件名 '$expected' 不一致")
            }
        }
    }
}

Write-Host ('-' * 62) -ForegroundColor DarkGray
if ($violations.Count -gt 0) {
    Write-Host "风格自检失败：$fileCount 个文件 / $lineCount 行，$($violations.Count) 项违规" -ForegroundColor Red
    $show = $violations | Select-Object -First 60
    foreach ($v in $show) { Write-Host "  $v" -ForegroundColor Red }
    if ($violations.Count -gt $show.Count) {
        Write-Host ("  … 另有 {0} 项未显示（修完再跑一次）" -f ($violations.Count - $show.Count)) -ForegroundColor DarkYellow
    }
    exit 1
}

Write-Host "风格自检通过：$fileCount 个文件 / $lineCount 行，0 项违规" -ForegroundColor Green
Write-Host '提示：JS09/JS10 两类命中需人工确认，脚本只提示不判断语义。' -ForegroundColor DarkGray
exit 0