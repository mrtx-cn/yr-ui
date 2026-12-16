# =====================================================================
# YRUI 代码风格自检（无 Node 依赖，纯 PowerShell）
#   检查项按 docs\代码风格与命名.md 第七节「禁止清单」、
#   docs\皮肤与令牌.md 第七节「禁止清单」实现。
#   只扫 check-style.config.json 里 roots 列的目录（默认 src\ + editor\），
#   不扫 vendor\ / ref\ / dist\ / dev\（dev\ 是自检页，里头的"坏写法"是样本）。
# 退出码：0 通过 / 1 有违规
# 用法： powershell -File tools\check-style.ps1
#        powershell -File tools\check-style.ps1 -List      # 只列规则，不检查
#        powershell -File tools\check-style.ps1 -MaxLine 100
# 注意：这是"拦明显错误"的粗筛，不是编译器。全过不等于代码一定对。
#
# 两类检查：
#   1. 逐行规则（JS01–JS08、CSS01–CSS10）：正则命中即违规，粗筛。
#   2. 语义校验（JS09–JS13）：HTML 写入点与本地存储。不再一律"人工确认"，能自证
#      的自动放行（模板插值全过 esc()、键前缀在白名单），其余必须在行内写
#      `yr-style-ok <规则号>` 并说明理由。白名单在 tools\check-style.config.json。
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

# ---------------- 语义校验白名单（配置驱动） ----------------
$cfgPath = Join-Path $root 'tools\check-style.config.json'
if (-not (Test-Path -LiteralPath $cfgPath)) {
    Write-Host "找不到语义校验配置：$cfgPath" -ForegroundColor Red
    exit 1
}
$cfg = [IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$escNames = @($cfg.esc.names)
$storageAllow = @($cfg.storageKeys.allow | ForEach-Object { [string]$_.prefix })
$maxExprLines = 24
if ($cfg.maxExprLines) { $maxExprLines = [int]$cfg.maxExprLines }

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
    @{ Id = 'JS08'; Scope = 'js';  Pattern = 'console\.log\s*\(';                  Msg = '源码里不许留 console.log（src\ 与 editor\ 同一规矩；可用 [YRUI] 前缀的 error/warn）' }
    @{ Id = 'JS14'; Scope = 'js';  Pattern = 'style\s*=\s*["'']';                  Msg = 'HTML 字符串里不许拼内联样式（CSP 无 unsafe-inline，写了也不生效）：改用 class 或 el.style.xxx 赋值' }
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

# 语义校验规则：不靠行内正则判死，靠"能不能自证"（见文件头注释）
$SemanticRules = @(
    @{ Id = 'JS09'; Msg = 'localStorage/sessionStorage：键前缀须在 check-style.config.json 的 storageKeys.allow 内，否则要 yr-style-ok + 理由' }
    @{ Id = 'JS10'; Msg = 'innerHTML 赋值：模板插值必须过 esc()；来自变量或常量表的要 yr-style-ok + 理由' }
    @{ Id = 'JS11'; Msg = 'insertAdjacentHTML：同 JS10（插的是 HTML，不能当文本看）' }
    @{ Id = 'JS12'; Msg = 'outerHTML 赋值：同 JS10' }
    @{ Id = 'JS13'; Msg = 'iframe srcdoc 赋值：同 JS10' }
)

if ($List) {
    Write-Host "YRUI 风格自检规则（逐行正则 $($Rules.Count) 条 + 语义校验 $($SemanticRules.Count) 条）：" -ForegroundColor Cyan
    foreach ($r in $Rules) {
        "{0,-6} [{1,-3}] {2}" -f $r.Id, $r.Scope, $r.Msg | Write-Host
    }
    foreach ($r in $SemanticRules) {
        "{0,-6} [语义] {1}" -f $r.Id, $r.Msg | Write-Host
    }
    exit 0
}

# 规则正则预编译并按作用域分组。
# 注意 IgnoreCase：原来逐行用的是 PowerShell 的 -match，它默认大小写不敏感；
# 换成 [regex] 对象时必须把这条补上，否则 `CONSOLE.LOG` 这类会从"命中"变成"放行"，
# 判定悄悄变宽松——门禁变宽松比变严格危险得多。
$icOpt = [Text.RegularExpressions.RegexOptions]::IgnoreCase
$rulesJs = New-Object System.Collections.Generic.List[object]
$rulesCss = New-Object System.Collections.Generic.List[object]
foreach ($r in $Rules) {
    $item = @{ Id = [string]$r.Id; Scope = [string]$r.Scope; Msg = [string]$r.Msg; Rx = [regex]::new([string]$r.Pattern, $icOpt) }
    if ($r.Scope -ne 'css') { $rulesJs.Add($item) | Out-Null }
    if ($r.Scope -ne 'js') { $rulesCss.Add($item) | Out-Null }
}
$tabCh = [char]9

Write-Host "YRUI 风格自检　根目录：$root" -ForegroundColor Cyan
Write-Host ('-' * 62) -ForegroundColor DarkGray

if (-not (Test-Path -LiteralPath $srcDir)) {
    Write-Host '  [--]   src\ 尚未创建（M1 之前正常），无内容可检' -ForegroundColor DarkYellow
    Write-Host '风格自检通过：0 项违规' -ForegroundColor Green
    exit 0
}

# 扫描根由配置给（roots），缺省只扫 src\；写死一个 src\ 的结果就是 editor\ 永远漏检
$scanRoots = @('src')
if ($cfg.roots) {
    $scanRoots = @($cfg.roots | ForEach-Object { [string]$_ } | Where-Object { $_ })
}
$scanDirs = @()
foreach ($r in $scanRoots) {
    $p = Join-Path $root $r
    if (Test-Path -LiteralPath $p) {
        $scanDirs += $p
    }
    else {
        Write-Host "  [!!]   配置里的扫描根不存在：$r" -ForegroundColor DarkYellow
    }
}

$targets = @()
$exclDirs = @()
if ($cfg.excludeDirs) {
    $exclDirs = @($cfg.excludeDirs | ForEach-Object { ([string]$_).Replace('/', '\').TrimEnd('\') } |
            Where-Object { $_ })
}
foreach ($d in $scanDirs) {
    $targets += Get-ChildItem -LiteralPath $d -Recurse -File |
        Where-Object {
            if ($_.Name -match '\.min\.' -or $_.Extension -notin @('.js', '.css')) { return $false }
            $rel = $_.FullName.Substring($root.Length + 1).Replace('/', '\')
            foreach ($e in $exclDirs) {
                if ($rel.StartsWith($e + '\', [StringComparison]::OrdinalIgnoreCase)) { return $false }
            }
            return $true
        }
}

if ($targets.Count -eq 0) {
    Write-Host ('  [--]   ' + ($scanRoots -join ' / ') + ' 内暂无 .js/.css 文件，无内容可检') -ForegroundColor DarkYellow
    Write-Host '风格自检通过：0 项违规' -ForegroundColor Green
    exit 0
}

Write-Host ('  扫描根：' + ($scanRoots -join '、')) -ForegroundColor DarkGray

$violations = New-Object System.Collections.Generic.List[string]
$fileCount = 0
$lineCount = 0
$semanticPass = 0   # 能自证、自动放行的（插值全过 esc / 键前缀在白名单）
$semanticAck = 0    # 靠 yr-style-ok 人工登记放行的

# ---------------- 语义校验用的小工具 ----------------

function Test-Closed([string]$s) {
    # 这段 JS 片段是否"收口"：括号、引号、模板都没开着。用来决定要不要继续往下吃行。
    # 不做完整解析——够用即可，误判的代价是多看几行，不会错判成通过。
    $depth = 0
    $q = [char]0
    $i = 0
    while ($i -lt $s.Length) {
        $ch = $s[$i]
        if ($q -ne [char]0) {
            if ($ch -eq '\') { $i += 2; continue }
            if ($ch -eq $q) { $q = [char]0 }
            $i++
            continue
        }
        if ($ch -eq "'" -or $ch -eq '"' -or $ch -eq '`') { $q = $ch; $i++; continue }
        if ($ch -eq '(' -or $ch -eq '[' -or $ch -eq '{') { $depth++ }
        elseif ($ch -eq ')' -or $ch -eq ']' -or $ch -eq '}') { $depth-- }
        $i++
    }
    return ($depth -le 0 -and $q -eq [char]0)
}

function Get-RhsText {
    # 从 (StartLine, StartCol) 起取一个表达式：直到片段收口或吃满 MaxLines 行
    param([string[]]$Lines, [int]$StartLine, [int]$StartCol, [int]$MaxLines)
    $sb = New-Object Text.StringBuilder
    $i = $StartLine
    $used = 0
    while ($i -lt $Lines.Count -and $used -lt $MaxLines) {
        $chunk = $Lines[$i]
        if ($i -eq $StartLine -and $StartCol -gt 0) {
            $col = [Math]::Min($StartCol, $chunk.Length)
            $chunk = $chunk.Substring($col)
        }
        [void]$sb.Append($chunk)
        if (Test-Closed $sb.ToString()) { break }
        [void]$sb.Append("`n")
        $i++
        $used++
    }
    return $sb.ToString()
}

function Get-SinkVerdict {
    # HTML 写入点能不能自证：插值全过 esc() 或纯字面量 → 通过；否则要人工登记
    param([string]$Expr, [string[]]$EscNames)
    $e = $Expr.Trim()
    if ($e.EndsWith(';')) { $e = $e.Substring(0, $e.Length - 1).Trim() }
    $interps = [regex]::Matches($e, '\$\{((?:[^{}]|\{[^{}]*\})*)\}')
    if ($interps.Count -gt 0) {
        $raw = @()
        foreach ($m in $interps) {
            $inner = $m.Groups[1].Value
            $ok = $false
            foreach ($p in $EscNames) {
                if ([regex]::IsMatch($inner, $p)) { $ok = $true; break }
            }
            if (-not $ok) { $raw += ($inner.Trim()) }
        }
        if ($raw.Count -gt 0) {
            return @{ Ok = $false; Why = ('模板插值没过 esc()：' + ($raw -join ' / ')) }
        }
        return @{ Ok = $true; Why = '插值全部过 esc()' }
    }
    $isPlain = ($e -match "^'(?:[^'\\]|\\.)*'$") -or ($e -match '^"(?:[^"\\]|\\.)*"$')
    if (-not $isPlain -and $e.StartsWith('`') -and $e.EndsWith('`')) { $isPlain = $true }
    if ($isPlain) { return @{ Ok = $true; Why = '纯字面量' } }

    # 字符串拼接：每一段要么是字面量、要么过 esc()，才算自证
    $parts = Split-TopPlus $e
    if ($parts.Count -gt 1) {
        foreach ($seg in $parts) {
            $s2 = $seg.Trim()
            if (-not $s2) { continue }
            $segPlain = ($s2 -match "^'(?:[^'\\]|\\.)*'$") -or ($s2 -match '^"(?:[^"\\]|\\.)*"$')
            if ($segPlain) { continue }
            $segOk = $false
            foreach ($p in $EscNames) {
                if ([regex]::IsMatch($s2, $p)) { $segOk = $true; break }
            }
            if (-not $segOk) {
                return @{ Ok = $false; Why = ('拼接段未过 esc()：' + $s2) }
            }
        }
        return @{ Ok = $true; Why = '拼接各段均为字面量或 esc() 结果' }
    }
    return @{ Ok = $false; Why = '值来自变量或函数返回值，脚本无法证明已转义' }
}

function Split-TopPlus([string]$s) {
    # 按顶层 + 切段（跳过引号、模板、括号内部）
    $out = New-Object System.Collections.Generic.List[string]
    $depth = 0
    $q = [char]0
    $buf = New-Object Text.StringBuilder
    $i = 0
    while ($i -lt $s.Length) {
        $ch = $s[$i]
        if ($q -ne [char]0) {
            [void]$buf.Append($ch)
            if ($ch -eq '\' -and $i + 1 -lt $s.Length) { [void]$buf.Append($s[$i + 1]); $i += 2; continue }
            if ($ch -eq $q) { $q = [char]0 }
            $i++
            continue
        }
        if ($ch -eq "'" -or $ch -eq '"' -or $ch -eq '`') { $q = $ch; [void]$buf.Append($ch); $i++; continue }
        if ($ch -eq '(' -or $ch -eq '[' -or $ch -eq '{') { $depth++ }
        elseif ($ch -eq ')' -or $ch -eq ']' -or $ch -eq '}') { $depth-- }
        if ($ch -eq '+' -and $depth -eq 0) {
            $out.Add($buf.ToString())
            [void]$buf.Clear()
            $i++
            continue
        }
        [void]$buf.Append($ch)
        $i++
    }
    $out.Add($buf.ToString())
    return , $out
}

$textCache = @{}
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
    # 语义校验那一段原来自己又读了一遍盘，这里留一份给后面用
    $textCache[$f.FullName] = $text
    if ($text.Contains("`r`n")) {
        $violations.Add("$rel : 出现 CRLF（规范要求 LF）")
    }

    # 本文件真正要跑的规则：先按作用域与豁免筛，再对整份文件粗筛一次——
    # 整份都不含这个模式，就不必逐行去问（单行命中必然整份命中，判定结果不变）。
    # 原来是无条件 18 条 × 23090 行，且每行都重解析 pattern 字符串。
    $baseRules = if ($scope -eq 'js') { $rulesJs } else { $rulesCss }
    $useRules = New-Object System.Collections.Generic.List[object]
    foreach ($r in $baseRules) {
        if ($isTokenLayer -and $r.Id -in @('CSS01', 'CSS02', 'CSS03', 'CSS04')) { continue }
        if ($isResetLayer -and $r.Id -eq 'CSS06') { continue }
        if (-not $r.Rx.IsMatch($text)) { continue }
        $useRules.Add($r) | Out-Null
    }

    $lines = $text -split "`n"
    $no = 0
    foreach ($line in $lines) {
        $no++
        $lineCount++
        if ($line.IndexOf($tabCh) -ge 0) {
            $violations.Add("$rel`:$no : 出现 Tab（规范要求 2 空格）")
        }
        if ($line.Length -gt $MaxLine) {
            $violations.Add("$rel`:$no : 行长 $($line.Length) 超 $MaxLine 字符")
        }
        foreach ($r in $useRules) {
            if (-not $r.Rx.IsMatch($line)) { continue }
            # !important 例外：.yr-hide
            if ($r.Id -eq 'CSS05' -and $line -match '\.yr-hide') { continue }
            # 行内逃生口：该行注释里写明 yr-style-ok 规则号，视为已人工确认
            if ($line.Contains('yr-style-ok') -and $line.Contains($r.Id)) { continue }
            $violations.Add("$rel`:$no : [$($r.Id)] $($r.Msg)")
        }
    }

    # JS 文件头单独校验（与 check-license.ps1 有重叠，这里只查 @control 与文件名一致）
    if ($scope -eq 'js') {
        $head = (($lines) | Select-Object -First 20) -join "`n"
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

# ---------------- 语义校验（JS09–JS13）：HTML 写入点与本地存储 ----------------
$jsTargets = @($targets | Where-Object { $_.Extension -eq '.js' })
foreach ($f in $jsTargets) {
    $rel = $f.FullName.Substring($root.Length + 1)
    # 复用第一轮已经读进内存的正文，不再重新读盘
    $lines = $textCache[$f.FullName] -split "`n"
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        $trim = $line.TrimStart()
        if ($trim.StartsWith('//') -or $trim.StartsWith('*') -or $trim.StartsWith('/*')) { continue }
        $no = $i + 1

        # --- HTML 写入点：innerHTML / outerHTML / insertAdjacentHTML / srcdoc
        $sinkId = ''
        $startCol = 0
        # 注意：Windows PowerShell 5.1 的 $Matches 没有 Index/Length，必须用 [regex]::Match
        $mSink = [regex]::Match($line, '(?<![=!<>])(innerHTML|outerHTML)\s*=(?!=)\s*')
        if ($mSink.Success) {
            $sinkId = if ($mSink.Groups[1].Value -eq 'outerHTML') { 'JS12' } else { 'JS10' }
            $startCol = $mSink.Index + $mSink.Length
        } else {
            $mIA = [regex]::Match($line, 'insertAdjacentHTML\s*\(\s*(?:''[^'']*''|"[^"]*")\s*,\s*')
            if ($mIA.Success) {
                $sinkId = 'JS11'
                $startCol = $mIA.Index + $mIA.Length
            } else {
                $mSD = [regex]::Match($line, '\.srcdoc\s*=(?!=)\s*')
                if ($mSD.Success) {
                    $sinkId = 'JS13'
                    $startCol = $mSD.Index + $mSD.Length
                }
            }
        }
        if ($sinkId) {
            $rhs = Get-RhsText -Lines $lines -StartLine $i -StartCol $startCol -MaxLines $maxExprLines
            $v = Get-SinkVerdict -Expr $rhs -EscNames $escNames
            if ($v.Ok) {
                $semanticPass++
            } elseif ($line.Contains('yr-style-ok') -and $line.Contains($sinkId)) {
                $semanticAck++
            } else {
                $violations.Add("$rel`:$no : [$sinkId] $($v.Why)")
            }
            continue
        }

        # --- 本地存储：Key 前缀在白名单内自动放行
        if ($line -match '\b(localStorage|sessionStorage)\b') {
            $keyExpr = ''
            $km = [regex]::Match($line, '(?:localStorage|sessionStorage)\s*\.\s*(?:set|get|remove)Item\s*\(\s*(?<k>[^,)]*)')
            if ($km.Success) { $keyExpr = $km.Groups['k'].Value.Trim() }
            $proved = $false
            if ($keyExpr) {
                $lm = [regex]::Match($keyExpr, "'([^']*)'|""([^""]*)""")
                if ($lm.Success) {
                    $lit = if ($lm.Groups[1].Success) { $lm.Groups[1].Value } else { $lm.Groups[2].Value }
                    foreach ($p in $storageAllow) {
                        if ($lit.StartsWith($p)) { $proved = $true; break }
                    }
                }
            }
            if ($proved) {
                $semanticPass++
            } elseif ($line.Contains('yr-style-ok') -and $line.Contains('JS09')) {
                $semanticAck++
            } else {
                $why = if ($keyExpr) { '键 ' + $keyExpr + ' 未在 storageKeys.allow 里登记' } else { '未用 setItem/getItem/removeItem 形式，无法判定用途' }
                $violations.Add("$rel`:$no : [JS09] $why（登记进 tools\check-style.config.json，或行内写 yr-style-ok JS09 + 理由）")
            }
        }
    }
}

# ---------------- 皮肤档位契约：CSS 的选择器与 API 的档位必须是同一套 ----------------
# 2026-12-16 踩过：预览页把档位写成 1.1 / 1.2 / 1.3，而 skin.css 只认 [data-yr-fscale="120"]，
# 于是三个缩放档点了全无反应、页面上也不报错，只有肉眼能发现"点了没变"。
# 这条把两边钉在一起：谁单方面改档位（CSS 少一档、JS 多一档），这里立刻红。
$skinCssPath = Join-Path $root 'src\skin\skin.css'
$skinJsPath = Join-Path $root 'src\skin\skin.js'
if ((Test-Path -LiteralPath $skinCssPath) -and (Test-Path -LiteralPath $skinJsPath)) {
    $cssVals = @([regex]::Matches([IO.File]::ReadAllText($skinCssPath, [Text.Encoding]::UTF8),
            '\[data-yr-fscale="(\d+)"\]') | ForEach-Object { $_.Groups[1].Value })
    $cssVals = @($cssVals | Sort-Object -Unique)
    $jsText = [IO.File]::ReadAllText($skinJsPath, [Text.Encoding]::UTF8)
    $mFs = [regex]::Match($jsText, 'FSCALES\s*=\s*\[([^\]]*)\]')
    # 100 是默认档，CSS 里没有对应规则（不写属性即 100），比较时剔掉
    $jsVals = @()
    if ($mFs.Success) {
        $jsVals = @([regex]::Matches($mFs.Groups[1].Value, '\d+') | ForEach-Object { $_.Value } |
                Where-Object { $_ -ne '100' } | Sort-Object -Unique)
    }
    $cssSet = ($cssVals -join ',')
    $jsSet = ($jsVals -join ',')
    if (-not $mFs.Success -or $cssSet -ne $jsSet) {
        $violations += "SKIN01 缩放档位两处不同：skin.css 选择器 [$cssSet] / skin.js FSCALES [100,$jsSet]"
    } else {
        Write-Host "皮肤档位契约：skin.css 与 skin.js 同为 $($cssVals.Count) 档（$cssSet，另加默认 100）" -ForegroundColor DarkGray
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

$semTotal = $semanticPass + $semanticAck
Write-Host "风格自检通过：$fileCount 个文件 / $lineCount 行，0 项违规" -ForegroundColor Green
Write-Host "语义校验：HTML 写入点与本地存储 $semTotal 处（自证 $semanticPass / 人工登记 $semanticAck）" -ForegroundColor DarkGray
exit 0