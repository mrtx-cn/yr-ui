<#
.SYNOPSIS
    把 docs\*.md 转成文档站的数据：docs\docs.data.js（docs\docs.html 是手写的壳，不参与生成）。

.DESCRIPTION
    为什么自己写转换器：本库零依赖，引不来 markdown 库；而 23 份文档用到的语法就那么几样
    （统计过：行内代码 4928、表格 1305、加粗 1179、列表 664、标题 370、代码块 152、任务项 54、引用 30、
    图片 26、链接 0）——支一个子集比引一个库更省事，也不会哪天库换个版本把排版改得面目全非。
    支持的子集（多一样少一样都得在文档里写清楚，见 docs\项目命名纪要.md 之外的本脚本）：
      · 标题 #~######（生成页内锚点 id）
      · 段落（连续行合并：中文直接接，英文/数字之间补空格）
      · 无序 / 有序列表，两层以上嵌套，任务项 - [ ] / - [x]
      · 代码块 ```lang，四空格缩进代码
      · 表格（含 :---: 对齐，单元格里的行内代码与加粗照常生效）
      · 引用 >，分隔线 --- ***
      · 行内：`code`、**粗**、*斜*、~~删~~、![图](img/x.png)、[链](url)
      · HTML 注释整块剔除（写作时的备注不进产物）
    不支持的：脚注、定义列表、嵌套表格、HTML 块（文档里也没有）。

.PARAMETER Check
    只算不写：现算结果与 docs\docs.data.js 不一致就返回 1，给 check-all 用（md 改了忘了重生成会被咬）。

.EXAMPLE
    powershell -File tools\gen-docs.ps1

.EXAMPLE
    powershell -File tools\gen-docs.ps1 -Check

.NOTES
    退出码：0 通过 / 1 -Check 不一致。产物必须是 UTF-8 无 BOM（二进制差分友好）。
#>
param(
    [switch]$Check
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$docsDir = Join-Path $root 'docs'
$outFile = Join-Path $docsDir 'docs.data.js'
$utf8 = [Text.Encoding]::UTF8
$encNoBom = New-Object System.Text.UTF8Encoding($false)
$SOH = [char]1

function Say($text, $color) {
    if ($color) { Write-Host $text -ForegroundColor $color } else { Write-Host $text }
}

# ---------------------------------------------------------------- 行内

# 行内代码与图片先换成占位符，免得里面的 * _ | 被后面的规则吃掉
$script:hold = New-Object System.Collections.ArrayList
function Hold([string]$html) {
    $i = $script:hold.Count
    [void]$script:hold.Add($html)
    return "$SOH$i$SOH"
}

function Esc([string]$s) {
    return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')
}

# 标题 → 锚点 id：只留字与数字（中文照留），空格与标点折成单横线
function Slug([string]$s) {
    $t = $s -replace '\*\*|`|~~|\*', ''
    $t = $t -replace '\[([^\]]*)\]\([^)]*\)', '$1'
    $t = $t -replace '[\s\u3000]+', '-'
    $t = $t -replace '[^\w\u4e00-\u9fa5\-]', ''
    $t = $t -replace '-{2,}', '-'
    return $t.Trim('-').ToLower()
}

function Inline([string]$s) {
    # 1) 行内代码：`x` 与 ``x``（后者是给含反引号的内容用的）
    $s = [regex]::Replace($s, '``([^`]+)``', { param($m) Hold ('<code>' + (Esc $m.Groups[1].Value) + '</code>') })
    $s = [regex]::Replace($s, '`([^`]+)`', { param($m) Hold ('<code>' + (Esc $m.Groups[1].Value) + '</code>') })
    # 2) 图片（必须在链接之前，否则 ![a](b) 会被当成 [a](b)）
    $s = [regex]::Replace($s, '!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)', {
            param($m)
            $alt = Esc $m.Groups[1].Value
            $src = $m.Groups[2].Value
            $title = $m.Groups[3].Value
            $t = if ($title) { ' title="' + (Esc $title) + '"' } else { '' }
            Hold ('<img src="' + (Esc $src) + '" alt="' + $alt + '"' + $t + ' loading="lazy">')
        })
    # 3) 普通转义
    $s = Esc $s
    # 4) 链接
    $s = [regex]::Replace($s, '\[([^\]]+)\]\(([^)\s]+)\)', '<a href="$2">$1</a>')
    # 5) 强调（先粗后斜；斜体要求标记两侧不是空白，免得把 2*3*4 这种东西当强调）
    $s = [regex]::Replace($s, '\*\*([^\*]+)\*\*', '<strong>$1</strong>')
    $s = [regex]::Replace($s, '(?<![\*\w])\*(?!\s)([^\*]+?)(?<!\s)\*(?!\*)', '<em>$1</em>')
    $s = [regex]::Replace($s, '~~([^~]+)~~', '<del>$1</del>')
    return $s
}

function Restore([string]$s) {
    return [regex]::Replace($s, "$SOH(\d+)$SOH", { param($m) $script:hold[[int]$m.Groups[1].Value] })
}

# ---------------------------------------------------------------- 块级

# 连续行合并成一段：中文直接接，英文/数字之间补一个空格（否则 "yr-" + "ui" 会粘成 "yr-ui"）
function Join-Lines([string[]]$rows) {
    $sb = New-Object System.Text.StringBuilder
    foreach ($r in $rows) {
        $line = $r.Trim()
        if ($sb.Length -eq 0) { [void]$sb.Append($line); continue }
        $prev = $sb.ToString()
        if ($prev -match '[A-Za-z0-9\)\]`]$' -and $line -match '^[A-Za-z0-9\(\[]') { [void]$sb.Append(' ') }
        [void]$sb.Append($line)
    }
    return $sb.ToString()
}

function Convert-Md([string[]]$lines) {
    $out = New-Object System.Text.StringBuilder
    $i = 0
    $n = $lines.Count
    $usedIds = @{}

    while ($i -lt $n) {
        $line = $lines[$i]

        # 空行
        if ($line.Trim() -eq '') { $i++; continue }

        # 代码块
        if ($line -match '^\s*```(.*)$') {
            $lang = $Matches[1].Trim()
            $i++
            $buf = New-Object System.Text.StringBuilder
            while ($i -lt $n -and $lines[$i] -notmatch '^\s*```') {
                [void]$buf.AppendLine((Esc $lines[$i]))
                $i++
            }
            if ($i -lt $n) { $i++ }
            $attr = if ($lang) { ' data-lang="' + (Esc $lang) + '"' } else { '' }
            [void]$out.AppendLine('<pre class="code"' + $attr + '><code>' + $buf.ToString().TrimEnd("`r", "`n") + '</code></pre>')
            continue
        }

        # 四空格缩进代码（前面必须是空行，否则算段落续行）
        if ($line -match '^    \S') {
            $buf = New-Object System.Text.StringBuilder
            while ($i -lt $n -and ($lines[$i] -match '^    ' -or $lines[$i].Trim() -eq '')) {
                if ($lines[$i].Trim() -ne '') { [void]$buf.AppendLine((Esc ($lines[$i] -replace '^    ', ''))) }
                elseif ($i + 1 -lt $n -and $lines[$i + 1] -match '^    ') { [void]$buf.AppendLine('') }
                else { break }
                $i++
            }
            [void]$out.AppendLine('<pre class="code"><code>' + $buf.ToString().TrimEnd("`r", "`n") + '</code></pre>')
            continue
        }

        # 标题
        if ($line -match '^(#{1,6})\s+(.*?)\s*#*\s*$') {
            $lv = $Matches[1].Length
            $text = $Matches[2]
            $id = Slug $text
            if ($usedIds.ContainsKey($id)) { $usedIds[$id]++; $id = $id + '-' + $usedIds[$id] } else { $usedIds[$id] = 1 }
            [void]$out.AppendLine("<h$lv id=`"$id`">" + (Restore (Inline $text)) + "</h$lv>")
            $i++
            continue
        }

        # 分隔线
        if ($line -match '^\s*(---+|\*\*\*+|___+)\s*$') {
            [void]$out.AppendLine('<hr>')
            $i++
            continue
        }

        # 表格
        if ($line -match '^\s*\|' -and ($i + 1) -lt $n -and $lines[$i + 1] -match '^\s*\|?[\s:\-|]+\|?\s*$' -and $lines[$i + 1] -match '-') {
            $cells = { param($r) ($r.Trim().Trim('|') -split '\|') | ForEach-Object { $_.Trim() } }
            $head = & $cells $line
            $align = & $cells $lines[$i + 1]
            $i += 2
            [void]$out.Append('<table><thead><tr>')
            for ($c = 0; $c -lt $head.Count; $c++) {
                $a = if ($c -lt $align.Count) { $align[$c] } else { '' }
                $style = ''
                if ($a -match '^:-+:$') { $style = ' style="text-align:center"' }
                elseif ($a -match '^:-+$') { $style = ' style="text-align:left"' }
                elseif ($a -match '^-+:$') { $style = ' style="text-align:right"' }
                [void]$out.Append("<th$style>" + (Restore (Inline $head[$c])) + '</th>')
            }
            [void]$out.AppendLine('</tr></thead><tbody>')
            while ($i -lt $n -and $lines[$i] -match '^\s*\|') {
                $row = & $cells $lines[$i]
                [void]$out.Append('<tr>')
                for ($c = 0; $c -lt $head.Count; $c++) {
                    $v = if ($c -lt $row.Count) { $row[$c] } else { '' }
                    [void]$out.Append('<td>' + (Restore (Inline $v)) + '</td>')
                }
                [void]$out.AppendLine('</tr>')
                $i++
            }
            [void]$out.AppendLine('</tbody></table>')
            continue
        }

        # 引用块
        if ($line -match '^\s*>\s?') {
            $buf = @()
            while ($i -lt $n -and $lines[$i] -match '^\s*>\s?') {
                $buf += ($lines[$i] -replace '^\s*>\s?', '')
                $i++
            }
            [void]$out.AppendLine('<blockquote>' + (Convert-Md $buf) + '</blockquote>')
            continue
        }

        # 列表（含嵌套与任务项）
        if ($line -match '^\s*([-*+]|\d+[.)])\s+') {
            # 用 ArrayList，不用数组切片：PS 里 $a[0..($a.Count-2)] 在 Count=1 时是 $a[0..-1]
            # ＝ @($a[0], $a[-1]) 两个元素而不是空数组——"收层"永远收不干净，脚本就死在那儿
            $stack = New-Object System.Collections.ArrayList   # 每层：@{indent; tag}
            while ($i -lt $n -and $lines[$i] -match '^(\s*)([-*+]|\d+[.)])\s+(.*)$') {
                $indent = $Matches[1].Length
                $marker = $Matches[2]
                $body = $Matches[3]
                $tag = if ($marker -match '^\d') { 'ol' } else { 'ul' }

                # 收掉比当前更深的层
                while ($stack.Count -gt 0 -and $indent -lt $stack[$stack.Count - 1].indent) {
                    $top = $stack[$stack.Count - 1]
                    [void]$out.AppendLine('</li></' + $top.tag + '>')
                    $stack.RemoveAt($stack.Count - 1)
                }
                if ($stack.Count -gt 0 -and $indent -eq $stack[$stack.Count - 1].indent) {
                    $same = $stack[$stack.Count - 1]
                    [void]$out.AppendLine('</li>')
                    if ($same.tag -ne $tag) {
                        # 同层却换了类型（ul ↔ ol）：收一个开一个
                        [void]$out.AppendLine('</' + $same.tag + '>')
                        $stack.RemoveAt($stack.Count - 1)
                        [void]$stack.Add(@{ indent = $indent; tag = $tag })
                        [void]$out.AppendLine('<' + $tag + '>')
                    }
                }
                else {
                    # 更深一层（子列表），或这是第一个列表
                    [void]$stack.Add(@{ indent = $indent; tag = $tag })
                    [void]$out.AppendLine('<' + $tag + '>')
                }

                # 列表项的折行（续行）：缩进 1–3 空格、又不带列表标记，就是上一项接着写的内容。
                # 不并进来的话，一条要点会被切成"列表项 + 独立段落"两截，正文看着像断了。
                $extra = @()
                $i++
                while ($i -lt $n -and $lines[$i].Trim() -ne '' -and $lines[$i] -notmatch '^\s*([-*+]|\d+[.)])\s+') {
                    $t2 = $lines[$i]
                    if ($t2 -match '^\s*```' -or $t2 -match '^#{1,6}\s' -or $t2 -match '^\s*\|' -or
                        $t2 -match '^    \S' -or $t2 -match '^\s*>\s?' -or $t2 -match '^\s*(---+|\*\*\*+|___+)\s*$') { break }
                    if ($t2 -notmatch '^\s{1,3}\S') { break }   # 顶格的新行是段落，不算续行
                    $extra += $t2
                    $i++
                }
                $body = Join-Lines (@($body) + $extra)

                if ($body -match '^\[([ xX])\]\s+(.*)$') {
                    $on = $Matches[1] -ne ' '
                    $box = if ($on) { [char]0x2611 } else { [char]0x2610 }
                    [void]$out.Append('<li class="task"><span class="cb" aria-hidden="true">' + $box + '</span>' + (Restore (Inline $Matches[2])))
                }
                else {
                    [void]$out.Append('<li>' + (Restore (Inline $body)))
                }
            }
            while ($stack.Count -gt 0) {
                $top = $stack[$stack.Count - 1]
                [void]$out.AppendLine('</li></' + $top.tag + '>')
                $stack.RemoveAt($stack.Count - 1)
            }
            continue
        }

        # 段落：一直吃到空行或下一个块级开头
        $buf = @()
        while ($i -lt $n) {
            $t = $lines[$i]
            if ($t.Trim() -eq '') { break }
            if ($t -match '^\s*```' -or $t -match '^#{1,6}\s' -or $t -match '^\s*\|' -or
                $t -match '^    \S' -or $t -match '^\s*>\s?' -or $t -match '^\s*(---+|\*\*\*+|___+)\s*$') { break }
            if ($t -match '^\s*([-*+]|\d+[.)])\s+') { break }
            $buf += $t
            $i++
        }
        if ($buf.Count -gt 0) {
            [void]$out.AppendLine('<p>' + (Restore (Inline (Join-Lines $buf))) + '</p>')
        }
        else { $i++ }   # 防御：认不出的行直接跳过，别死循环
    }

    return $out.ToString()
}

# ---------------------------------------------------------------- 主流程

$cut = [regex]'(?s)<!--.*?-->'
$docs = @()
# 排序自己来，不靠 Sort-Object Name：它按当前区域文化比中文，Windows 5.1 的 zh-CN
# 排出来和 CI 上 pwsh 7 的 invariant 不是同一个顺序，同一批 md 在两处生成的 docs
# 数组顺序不同，互相比对必有一边判"不一致"。这里按字符码点（ordinal）比，两个
# PowerShell 版本、两个操作系统结果都一样。
# 键先算好存进对象再排序，别写成 Sort-Object -Property @{Expression={...}}：
# 5.1 会在每次比较里重跑那个表达式，22 篇 md 能卡到跑不完（2026-12-18 实测）。
$mdItems = @()
foreach ($m in @(Get-ChildItem $docsDir -Filter *.md)) {
    $key = New-Object System.Text.StringBuilder
    foreach ($ch in $m.Name.ToCharArray()) { [void]$key.Append(([int]$ch).ToString('X4')) }
    $mdItems += [pscustomobject]@{ File = $m; Key = $key.ToString() }
}
foreach ($item in ($mdItems | Sort-Object -Property Key)) {
    $f = $item.File
    $script:hold.Clear()
    $raw = [IO.File]::ReadAllText($f.FullName, $utf8)
    $raw = $cut.Replace($raw, '')
    $lines = $raw -split "`r?`n"

    # 篇名：第一个一级标题；没有就用文件名
    $title = $f.BaseName
    foreach ($l in $lines) { if ($l -match '^#\s+(.+)$') { $title = ($Matches[1] -replace '\*\*|`', '').Trim(); break } }

    $html = Convert-Md $lines
    # 首个 h1 与篇名重复就不显示（左目录已经写着）
    $html = [regex]::Replace($html, '^<h1[^>]*>.*?</h1>\s*', '', 'Singleline')
    # 没有图片的篇：空集合在 5.1 里序列化成 {}、在 7 里变成 null，两版产物对不上。
    # 统一成空数组（@() 包一层，别让单元素被拆成标量），两版才一致。
    $imgList = @([regex]::Matches($raw, '!\[[^\]]*\]\(([^)]+)\)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    $docs += [pscustomobject]@{
        slug  = $f.BaseName
        file  = $f.Name
        title = $title
        html  = $html.Trim()
        chars = $raw.Length
        imgs  = $imgList
    }
}

$data = [pscustomobject]@{
    v         = 1
    generator = 'tools\gen-docs.ps1'
    generated = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    count     = $docs.Count
    docs      = $docs
}
$json = $data | ConvertTo-Json -Depth 6 -Compress
# 转义必须自己来，不能靠 ConvertTo-Json 的默认行为：
#   5.1 会把 < > & ' 转成 \u003c \u003e \u0026 \u0027，7.x 不转。
#   同一份 md 在 Windows 5.1 上生成 746 KB、在 CI 的 pwsh 7 上生成 515 KB，
#   两边各自 -Check 一次，对方的产物都判"不一致"——2026-12-18 就是这么红的。
# 这里把六个字符统一转成 \uXXXX，两个版本产物逐字节相同；
# 顺带解决 </script> 截断外链脚本的问题（\u003c/script 在源码层面不成标签）。
$json = $json.Replace('&', '\u0026').Replace('<', '\u003c').Replace('>', '\u003e').Replace("'", '\u0027')
$json = $json.Replace([string][char]0x2028, '\u2028').Replace([string][char]0x2029, '\u2029')
$text = "// 由 tools\gen-docs.ps1 生成，别手改——改 docs\*.md 再重跑。" + "`n" + "window.YR_DOCS = " + $json + ";`n"

# 图片引用落地检查（图片路径是相对 docs\ 的）
$missed = @()
foreach ($d in $docs) {
    foreach ($img in $d.imgs) {
        $p = Join-Path $docsDir $img
        if (-not (Test-Path -LiteralPath $p)) { $missed += "$($d.file) → $img" }
    }
}

Say ''
Say ("文档站数据：{0} 篇 / 正文 {1:N0} 字 / 图片引用 {2} 处" -f $docs.Count, (($docs | Measure-Object -Property chars -Sum).Sum), (($docs | ForEach-Object { $_.imgs.Count } | Measure-Object -Sum).Sum))
if ($missed.Count -gt 0) {
    Say ("有 {0} 处图片找不到：" -f $missed.Count) 'Red'
    $missed | ForEach-Object { Say "  ✗ $_" 'Red' }
}

if ($Check) {
    $old = if (Test-Path -LiteralPath $outFile) { [IO.File]::ReadAllText($outFile, $utf8) } else { '' }
    # 生成的时刻每次都变，比内容时把它抹平
    $norm = { param($s) ($s -replace '"generated":"[^"]*"', '"generated":"x"') }
    if ((& $norm $old) -ne (& $norm $text)) {
        Say ("docs\docs.data.js 与 docs\*.md 不一致——跑一次 powershell -File tools\gen-docs.ps1。" ) 'Red'
        exit 1
    }
    Say '数据与 md 一致。' 'Green'
}
else {
    [IO.File]::WriteAllText($outFile, $text, $encNoBom)
    Say ("已写 {0}（{1:N1} KB）" -f $outFile, ((Get-Item $outFile).Length / 1KB)) 'Green'
}

if ($missed.Count -gt 0) { exit 1 }
exit 0