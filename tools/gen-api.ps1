<#
.SYNOPSIS
    从源码 JSDoc 生成 api\ 元数据：index.json / mod\*.json / api.json.js（可选 .d.ts）。

.DESCRIPTION
    源码是唯一真相，文档只能是产出的，一行都不手写（docs\API文档与查询.md 第二节）。
    本脚本只读 src\<group>\<id>.js：
      · 成员从代码结构里认（`X.prototype.m = function` / `X.m = function`），不靠人写清单；
      · 事件从 `emit(self, 'name', { payload })` 里认，payload 的键就是事件携带的字段；
      · 说明文字与参数含义取自紧贴在成员上面的那个 JSDoc 块，只认七个子集标签
        （@param / @returns / @fires / @example / @since / @deprecated / @internal）。
    关键词倒排（kw）在生成期用二字滑窗切好，运行期只查表、不切词（同一份文档 5.2）。
    停用词表 i18n\stopwords.zh-CN.json、同义词表 i18n\synonyms.zh-CN.json 都是数据文件，改完重跑即可。

.PARAMETER Dts
    另外生成 api\yr-ui.d.ts（给用 TypeScript 的第三方）。

.PARAMETER Check
    只查不写：公开成员缺描述、@param 缺说明、模块缺说明就返回 1，给 CI 门禁用。

.PARAMETER DtsCheck
    只核对 `api\yr-ui.d.ts` 是否与当前源码一致，不写任何文件；不一致返回 1。
    给 `tools\check-dts.ps1` 用：原来只看时间戳、只提醒不判红，d.ts 能落后一整天没人发现。

.EXAMPLE
    powershell -File tools\gen-api.ps1

.EXAMPLE
    powershell -File tools\gen-api.ps1 -Check

.EXAMPLE
    powershell -File tools\gen-api.ps1 -Dts

.EXAMPLE
    powershell -File tools\gen-api.ps1 -DtsCheck

.NOTES
    退出码：0 通过 / 1 -Check 查出问题、或 -DtsCheck 发现 d.ts 不同步。
#>
param(
    [switch]$Dts,
    [switch]$Check,
    [switch]$DtsCheck
)

# -DtsCheck 要把 d.ts 算出来才能比，所以生成分支照走，只是不落盘
if ($DtsCheck) { $Dts = $true }
$dtsStale = $false

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$srcDir = Join-Path $root 'src'
$apiDir = Join-Path $root 'api'
$utf8 = [Text.Encoding]::UTF8
$encNoBom = New-Object System.Text.UTF8Encoding($false)

function Say($text, $color) {
    if ($color) { Write-Host $text -ForegroundColor $color } else { Write-Host $text }
}

function Read-Text($path) { return [IO.File]::ReadAllText($path, $utf8) }

function Read-Json($path) {
    # 中文 JSON 必须显式 UTF-8：PS 5.1 的 Get-Content -Raw 会按 ANSI 读，中文一乱就可能吞引号
    return (Read-Text $path) | ConvertFrom-Json
}

# ---------------------------------------------------------------- 解析工具

# 取文件开头那个注释块里的 @tag（@control / @name / @group / @dep / @since ...）
# 块后面紧跟的普通 `//` 注释也算模块说明：普通注释会被压缩器剥掉，不占分片体积，
# 而 `/*!` 块里的字是会被原样打进 min.js 的（版权 banner 就靠这个），所以长说明不该塞进块里
function Get-FileHeader($lines) {
    $head = @{}
    $text = @()
    $inHead = $false
    $afterHead = $false
    for ($i = 0; $i -lt $lines.Count -and $i -lt 40; $i++) {
        # 首行可能带 BOM，先摘掉，否则 `/**` 认不出来，整份文件头都扫空
        $line = $lines[$i].TrimStart([char]0xFEFF)
        if ($line -match '^\s*/\*[*!]') { $inHead = $true; continue }
        if ($inHead -and $line -match '\*/') { $inHead = $false; $afterHead = $true; continue }
        if ($afterHead) {
            if ($line -match '^\s*//\s*(.+)$') { $text += $Matches[1].Trim(); continue }
            if ($line.Trim() -eq '') { continue }
            break
        }
        if (-not $inHead) { continue }
        $body = ($line -replace '^\s*\*\s?', '').Trim()
        if ($body -match '^@(\S+)\s+(.*)$') {
            $head[$Matches[1]] = $Matches[2].Trim()
        # `yrui · upload` 是标题不是说明；`@dep` 这种没带值的标签也不能当说明文字
        } elseif ($body -and $body -notmatch '^yrui ·' -and $body -notmatch '^@') {
            $text += $body
        }
    }
    $head['desc'] = ($text -join ' ')
    return $head
}

# 从 $idx 往上找一个完整的 JSDoc 块（空行也允许，但中间夹代码就不算）
function Get-DocBlock($lines, $idx) {
    $end = $idx - 1
    while ($end -ge 0 -and $lines[$end].Trim() -eq '') { $end-- }
    if ($end -lt 0 -or $lines[$end] -notmatch '\*/') { return $null }
    $start = $end
    while ($start -ge 0 -and $lines[$start] -notmatch '^\s*/\*\*') { $start-- }
    if ($start -lt 0) { return $null }
    return ($lines[$start..$end] -join "`n")
}

# 解析一条 @param。类型里可能套对象字面量（{{a?:boolean,b?:string}}），花括号允许一层嵌套；
# 类型本身可能是多行的，调用方负责把后续行拼回 $rest 再重试
function Add-Param($doc, $rest) {
    if ($rest -notmatch '^\{((?:[^{}]|\{[^{}]*\})*)\}\s*(\[[^\]]+\]|\S+)\s*(.*)$') { return $null }
    $type = $Matches[1]
    $name = $Matches[2]
    $desc = $Matches[3]
    $optional = $false
    $default = ''
    if ($name -match '^\[(.*)\]$') {
        $optional = $true
        $name = $Matches[1]
        if ($name -match '^([^=]+)=(.*)$') { $name = $Matches[1]; $default = $Matches[2] }
    }
    $p = @{
        name = $name.Trim(); type = $type.Trim(); desc = $desc.Trim()
        optional = $optional; default = $default
    }
    [void]$doc.params.Add($p)
    return $p
}

# 只认七个子集标签；其余标签忽略（不做 jsdoc 全家桶）
function Parse-Doc($block) {
    $doc = @{
        desc       = ''
        params     = New-Object System.Collections.ArrayList
        returns    = ''
        fires      = New-Object System.Collections.ArrayList
        example    = ''
        since      = ''
        deprecated = ''
        internal   = $false
    }
    if (-not $block) { return $doc }
    $text = @()
    $lastParam = $null
    # 当前正在收的标签：@example / @returns 的续行不能算进成员说明，
    # 否则示例代码会被当成"描述"塞进 JSON（第一版就是这么错的）
    $cur = 'desc'
    $pendingParam = ''
    foreach ($raw in ($block -split "`n")) {
        # 先剥尾部的 */，再剥前导的 /** 与 *：顺序反了的话"   */"会被剥成孤零零一个 /
        $line = $raw -replace '\*/\s*$', '' -replace '^\s*/\*[*!]', '' -replace '^\s*\*', ''
        $line = $line.Trim()
        if (-not $line) { continue }
        if ($line -match '^@(\S+)\s*(.*)$') {
            $tag = $Matches[1]
            $rest = $Matches[2].Trim()
            $cur = $tag
            $lastParam = $null
            switch ($tag) {
                'param' {
                    # 类型可能是多行（对象字面量常写成三行），先存着，后续行拼回来再解析一次
                    $pendingParam = $rest
                    $lastParam = Add-Param $doc $rest
                }
                'returns' {
                    if ($rest -match '^\{([^}]*)\}\s*(.*)$') {
                        $doc.returns = ($Matches[1].Trim() + ' ' + $Matches[2].Trim()).Trim()
                    } else {
                        $doc.returns = $rest
                    }
                }
                'fires' { [void]$doc.fires.Add($rest.Trim()) }
                'example' { if (-not $doc.example) { $doc.example = $rest } }
                'since' { $doc.since = $rest }
                'deprecated' { $doc.deprecated = $rest }
                'internal' { $doc.internal = $true }
                default { }
            }
        } else {
            switch ($cur) {
                'desc' { $text += $line }
                'param' {
                    if ($lastParam) {
                        $lastParam.desc = ($lastParam.desc + ' ' + $line).Trim()
                    } elseif ($pendingParam) {
                        # 类型还没闭合，把这一行拼回去再试
                        $pendingParam = $pendingParam + ' ' + $line
                        $lastParam = Add-Param $doc $pendingParam
                    }
                }
                'returns' { $doc.returns = ($doc.returns + ' ' + $line).Trim() }
                'example' { if (-not $doc.example) { $doc.example = $line } }
                default { }
            }
        }
    }
    $doc.desc = ($text -join ' ')
    return $doc
}

# 签名：优先用 JSDoc 的 @param（带默认值就是默认值），没有就退回代码里的形参名
function Get-Signature($doc, $codeParams) {
    $names = @()
    if ($doc.params.Count -gt 0) {
        foreach ($p in $doc.params) {
            $n = $p.name
            if ($p.default -ne '') { $n = $n + '=' + $p.default }
            elseif ($p.optional) { $n = $n + '?' }
            $names += $n
        }
    } elseif ($codeParams) {
        foreach ($one in ($codeParams -split ',')) {
            $n = $one.Trim()
            if ($n) { $names += $n }
        }
    }
    return '(' + ($names -join ', ') + ')'
}

function Convert-Params($list) {
    $out = New-Object System.Collections.ArrayList
    foreach ($p in $list) {
        # 第 4 位是可选项标记：JSDoc 的 `@param {T} [name]` 生成 `.d.ts` 时要变成
        # `name?: T`，否则整库所有可选参数全成必填，用 TS 的人每个调用都得硬凑参数
        $one = @([string]$p.name, [string]$p.type, [string]$p.desc)
        if ($p.optional) { $one += 1 }
        [void]$out.Add($one)
    }
    # 前置逗号阻止 PowerShell 返回时把数组拆开（空数组会退化成 null，JSON 就变成 p:null）
    return , ($out.ToArray())
}

# ---------------------------------------------------------------- 关键词切词

$stopPath = Join-Path $root 'i18n\stopwords.zh-CN.json'
$synPath = Join-Path $root 'i18n\synonyms.zh-CN.json'
if (-not (Test-Path -LiteralPath $stopPath)) {
    Say "缺停用词表：$stopPath（中文切词要用它，先补文件）" 'Red'
    exit 1
}
$stopWords = @{}
foreach ($w in (Read-Json $stopPath).words) { $stopWords[$w] = $true }
$synonyms = @{}
if (Test-Path -LiteralPath $synPath) {
    $raw = Read-Json $synPath
    foreach ($prop in $raw.PSObject.Properties) {
        if ($prop.Name -like '$*') { continue }
        $synonyms[$prop.Name] = @($prop.Value)
    }
}

# 中文按二字滑窗切，英文按非字母切、转小写；停用词丢掉；同义词在生成期就展开
function Get-Tokens($text) {
    $out = New-Object System.Collections.ArrayList
    if (-not $text) { return $out }
    $seen = @{}
    $s = [string]$text

    # 同义词**双向**展开：文本里出现"对话框"，也把"弹窗"挂上；反过来同理。
    # 只做单方向的话，用户搜"弹窗"就永远打不中写"对话框"的描述
    $extra = ''
    foreach ($key in $synonyms.Keys) {
        $hit = $s.Contains($key)
        if (-not $hit) {
            foreach ($alt in $synonyms[$key]) { if ($alt -and $s.Contains($alt)) { $hit = $true; break } }
        }
        if ($hit) { $extra = $extra + ' ' + $key + ' ' + ($synonyms[$key] -join ' ') }
    }
    $s = $s + ' ' + $extra

    # 英文/数字词
    foreach ($m in [regex]::Matches($s, '[A-Za-z][A-Za-z0-9]+')) {
        $w = $m.Value.ToLower()
        if ($w.Length -ge 2 -and -not $stopWords.ContainsKey($w) -and -not $seen.ContainsKey($w)) {
            $seen[$w] = $true
            [void]$out.Add($w)
        }
    }
    # 中文二字滑窗：只在连续汉字段内切，不跨标点，也不会切出跨词的假词
    foreach ($m in [regex]::Matches($s, '[\u4e00-\u9fa5]{2,}')) {
        $run = $m.Value
        for ($i = 0; $i -le $run.Length - 2; $i++) {
            $t = $run.Substring($i, 2)
            if ($stopWords.ContainsKey($t) -or $seen.ContainsKey($t)) { continue }
            $seen[$t] = $true
            [void]$out.Add($t)
        }
    }
    return $out
}

# 驼峰拆词：setValue -> set value，让英文搜索也能命中
function Split-Camel($name) {
    $s = [regex]::Replace($name, '([a-z0-9])([A-Z])', '$1 $2')
    return $s.ToLower()
}

# ---------------------------------------------------------------- 扫源码

$files = Get-ChildItem -Path $srcDir -Recurse -Filter *.js | Sort-Object FullName
$mods = New-Object System.Collections.ArrayList
$problems = New-Object System.Collections.ArrayList

foreach ($file in $files) {
    $lines = [IO.File]::ReadAllLines($file.FullName, $utf8)
    $header = Get-FileHeader $lines
    $modId = $header['control']
    if (-not $modId) {
        # core/util/skin 这类没有文件头的，不算控件模块，跳过
        continue
    }

    $srcText = ($lines -join "`n")

    # 类名：优先取 UI.define('id', Ctor) 里的那个构造器，其次取第一个 function X(
    $className = ''
    if ($srcText -match "UI\.define\(\s*'$([regex]::Escape($modId))'\s*,\s*(\w+)") { $className = $Matches[1] }
    # PowerShell 的 -match 默认不分大小写，构造器名必须 (?-i) 才认得出，否则 pad2 这种小写函数会被当成类名
    if (-not $className -and $srcText -match '(?m)^\s*function\s+(?-i:([A-Z]\w*))\s*\(') { $className = $Matches[1] }
    # 扩展片（拆包之后才有）：文件里既没有 UI.define、也没有 function X()，只有一串
    # `Grid.prototype.m = function`——它补的是别的模块声明的那个类。认出来并过去，
    # 否则文档里会多出一个并不存在的 `gridreport` 类，而 exportCsv 这些真正要用的
    # 方法全挂在它名下，写 TS 的人一个也找不着。
    if (-not $className -and $srcText -match '(?m)^\s*(?-i:([A-Z]\w*))\.prototype\.\w+\s*=\s*function') { $className = $Matches[1] }
    if (-not $className) { $className = $modId }
    $isComponent = [bool]($srcText -match "UI\.define\(\s*'$([regex]::Escape($modId))'")

    $mem = New-Object System.Collections.ArrayList

    # 构造函数
    $ctorDoc = $null
    $ctorParams = ''
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^\s*function\s+$([regex]::Escape($className))\s*\(([^)]*)\)") {
            $ctorParams = $Matches[2]
            $ctorDoc = Parse-Doc (Get-DocBlock $lines $i)
            break
        }
    }
    if ($ctorDoc) {
        $ctorEntry = [ordered]@{
            k    = 'ctor'
            n    = $className
            sig  = (Get-Signature $ctorDoc $ctorParams)
            desc = $ctorDoc.desc
            p    = (Convert-Params $ctorDoc.params)
            r    = $className
        }
        if (-not $ctorDoc.since) { $ctorEntry.Remove('since') } else { $ctorEntry['since'] = $ctorDoc.since }
        [void]$mem.Add($ctorEntry)
        if (-not $ctorDoc.desc) { [void]$problems.Add("$modId#$className 构造函数缺说明") }
    }

    # 实例方法与静态方法
    # `$className -eq $modId` 说明这个文件里没有真类，是 core 这种"模块文件本身就是挂载点"
    # 的写法：`UI.el = function`、`UI.token.clear = function`。不认这条的话，core.js 里
    # 33 个带 JSDoc 的公开 API 一个也进不来——API 里 core 只剩一条不相干的 update，
    # 而文档到处在写 `UI.el()` / `UI.token()` / `UI.require.config()`。
    $mountStyle = ($className -eq $modId)
    # 另一种挂载风格：文件里先 `var R = {}`，逐个 `R.req = function` 往上挂，最后 `UI.rules = R`。
    # 不认这条的话 rules 那 21 个工厂一个也进不来，而文档与 demo 到处在写 `UI.rules.req`——
    # check-dts 反过来会把这些用法全判成悬空 API。只认"空对象 + 整体赋给 UI.x"这一种写法，
    # 免得把随便哪个局部变量上的赋值也算成公开成员。
    $aliasOf = ''
    if ($srcText -match ('UI\.' + [regex]::Escape($modId) + '\s*=\s*(\w+)\s*;')) {
        $aliasCand = $Matches[1]
        if ($srcText -match ('var\s+' + [regex]::Escape($aliasCand) + '\s*=\s*\{\s*\}')) { $aliasOf = $aliasCand }
    }
    $seenNames = @{}
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        $kind = ''
        $name = ''
        $codeParams = ''
        if ($line -match '^\s*(\w+)\.prototype\.(\w+)\s*=\s*function\s*\(([^)]*)\)') {
            # X 必须是本文件认出来的那个类。不校验的话，`UI.define` 里给"任意控件"补的默认
            # `ctor.prototype.update` 会被算成 core 自己的方法——API 里就多出一条并不存在的
            # `core.update`，而真正的归属是"每个控件都有"。
            if ($Matches[1] -ne $className) { continue }
            $kind = 'method'
            $name = $Matches[2]
            $codeParams = $Matches[3]
        } elseif ($mountStyle -and $line -match '^\s*UI\.([\w$]+(?:\.[\w$]+)*)\s*=\s*function\s*\(([^)]*)\)') {
            # 必须排在下面那条 `X.m = function` 前面：`UI.el = function` 也符合 `(\w+)\.(\w+)`，
            # 先撞上的话会因为"X 不是类名"被 continue 掉，一级成员全丢（只剩 token.clear 这种二级名）。
            # `[\w$]` 是为了 `UI.$` / `UI.$$` 这两个选择器快捷方式。
            $kind = 'smethod'
            $name = $Matches[1]
            $codeParams = $Matches[2]
        } elseif ($line -match '^\s*(\w+)\.(\w+)\s*=\s*function\s*\(([^)]*)\)') {
            # 两类认：本文件的类名，或上面认出来的"整体挂到 UI.x 上的那个别名对象"。
            $owner = $Matches[1]
            $isAlias = ($aliasOf -and $owner -eq $aliasOf)
            if (($owner -ne $className -and -not $isAlias) -or $Matches[2] -eq 'prototype') { continue }
            $kind = 'smethod'
            $name = $Matches[2]
            $codeParams = $Matches[3]
        } else {
            continue
        }
        if ($name.StartsWith('_')) { continue }
        $doc = Parse-Doc (Get-DocBlock $lines $i)
        if ($doc.internal) { continue }
        $entry = [ordered]@{
            k    = $kind
            n    = $name
            sig  = (Get-Signature $doc $codeParams)
            desc = $doc.desc
            p    = (Convert-Params $doc.params)
        }
        if ($doc.returns) { $entry['r'] = $doc.returns }
        if ($doc.fires.Count -gt 0) { $entry['fire'] = @($doc.fires) }
        if ($doc.example) { $entry['ex'] = $doc.example }
        if ($doc.since) { $entry['since'] = $doc.since }
        if ($doc.deprecated) { $entry['dep'] = $doc.deprecated }
        [void]$mem.Add($entry)
        $seenNames[$name] = $true
        if (-not $doc.desc) { [void]$problems.Add("$modId#$name 缺说明") }
        foreach ($p in $doc.params) {
            if (-not $p.desc) { [void]$problems.Add("$modId#$name 的参数 $($p.name) 缺说明") }
        }
    }

    # 字面量导出：`UI.skin = { setTheme: setTheme, ... }` 这种写法，公开名在字面量里、
    # 实现在前面的裸函数声明里。上面两条正则只认 `X.m = function`，于是 `src\skin\skin.js`
    # 的 9 个方法一条都进不来——API 里 skin 模块只剩一条 event，而文档与自检页到处在用
    # `UI.skin.setTheme` / `setPalette` / `setFScale`，写 TS 的人和查 API 的人都找不着。
    # 补一遍：先读导出映射，再把裸函数声明按公开名挂上去（JSDoc 照样从函数头上取）。
    if ($srcText -match ("UI\." + [regex]::Escape($modId) + "\s*=\s*\{([^}]*)\}")) {
        $mapText = $Matches[1]
        foreach ($pair in [regex]::Matches($mapText, '(?<pub>\w+)\s*:\s*(?<fn>\w+)')) {
            $pub = $pair.Groups['pub'].Value
            $fn = $pair.Groups['fn'].Value
            if ($seenNames.ContainsKey($pub) -or $pub.StartsWith('_')) { continue }
            $fnLine = -1
            for ($i = 0; $i -lt $lines.Count; $i++) {
                if ($lines[$i] -match ('^\s*function\s+' + [regex]::Escape($fn) + '\s*\(([^)]*)\)')) { $fnLine = $i; break }
            }
            if ($fnLine -lt 0) { continue }
            $codeArgs = $Matches[1]
            $doc = Parse-Doc (Get-DocBlock $lines $fnLine)
            if ($doc.internal) { continue }
            $entry = [ordered]@{
                k    = 'smethod'
                n    = $pub
                sig  = (Get-Signature $doc $codeArgs)
                desc = $doc.desc
                p    = (Convert-Params $doc.params)
            }
            if ($doc.returns) { $entry['r'] = $doc.returns }
            if ($doc.fires.Count -gt 0) { $entry['fire'] = @($doc.fires) }
            if ($doc.example) { $entry['ex'] = $doc.example }
            if ($doc.since) { $entry['since'] = $doc.since }
            if ($doc.deprecated) { $entry['dep'] = $doc.deprecated }
            [void]$mem.Add($entry)
            $seenNames[$pub] = $true
            if (-not $doc.desc) { [void]$problems.Add("$modId#$pub 缺说明") }
            foreach ($p in $doc.params) {
                if (-not $p.desc) { [void]$problems.Add("$modId#$pub 的参数 $($p.name) 缺说明") }
            }
        }
    }

    # 事件：从 emit(x, 'name', { a: ..., b: ... }) 里认，payload 的键就是携带的字段
    $events = [ordered]@{}
    foreach ($m in [regex]::Matches($srcText, "emit\(\s*[\w.]+\s*,\s*'([\w:-]+)'(?:\s*,\s*\{([^{}]*))?")) {
        $evName = $m.Groups[1].Value
        if (-not $events.Contains($evName)) {
            $keys = New-Object System.Collections.ArrayList
            if ($m.Groups[2].Success) {
                foreach ($k in [regex]::Matches($m.Groups[2].Value, '(?:^|,)\s*(\w+)\s*:')) {
                    if (-not $keys.Contains($k.Groups[1].Value)) { [void]$keys.Add($k.Groups[1].Value) }
                }
            }
            $events[$evName] = $keys
        }
    }
    foreach ($evName in $events.Keys) {
        $keys = $events[$evName]
        [void]$mem.Add([ordered]@{
            k    = 'event'
            n    = $evName
            sig  = '(' + ($keys -join ', ') + ')'
            desc = '事件：' + $evName
            p    = @()
        })
    }

    $modDesc = $header['desc']
    if (-not $modDesc -and $ctorDoc -and $ctorDoc.desc) {
        # 文件头只写了 `yrui · upload` 的模块，模块说明退回构造函数说明的第一句，
        # 至少保证文档站上有句人话，而不是空着
        $first = ($ctorDoc.desc -split '。')[0]
        $modDesc = ($first + '。').Trim()
    }
    if (-not $modDesc) { [void]$problems.Add("$modId 模块缺说明（文件头注释第一段）") }

    [void]$mods.Add([ordered]@{
        id      = $modId
        cls     = $className
        name    = $header['name']
        group   = $header['group']
        sup     = $(if ($isComponent) { 'Component' } else { '' })
        since   = $header['since']
        file    = ('src\' + $header['group'] + '\' + $modId + '.js')
        desc    = $modDesc
        mem     = $mem
    })
}

if ($mods.Count -eq 0) {
    Say '没扫到任何控件模块：src\ 下 .js 的文件头是不是缺 @control？' 'Red'
    exit 1
}

# ---------------------------------------------------------------- -Check：只查不写

if ($Check) {
    Say "YRUI 文档门禁　根目录：$root" 
    Say ('-' * 62)
    if ($problems.Count -eq 0) {
        Say ("  [OK]   {0} 个模块、{1} 条成员，描述齐全" -f $mods.Count, (($mods | ForEach-Object { $_.mem.Count }) | Measure-Object -Sum).Sum) 'Green'
        Say ('-' * 62)
        Say '文档门禁通过：0 项缺失'
        exit 0
    }
    foreach ($p in $problems) { Say "  [缺失] $p" 'DarkYellow' }
    Say ('-' * 62)
    Say ("文档门禁失败：{0} 项缺描述或参数说明" -f $problems.Count) 'Red'
    exit 1
}

# ---------------------------------------------------------------- 写产物

New-Item -ItemType Directory -Path $apiDir -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $apiDir 'mod') -Force | Out-Null

# PS 5.1 的 ConvertTo-Json 会把中文全转成 \uXXXX，一个汉字六字节；这里转回原字符再落盘
function To-JsonText($obj) {
    $json = $obj | ConvertTo-Json -Depth 12 -Compress
    return [regex]::Replace($json, '\\u([0-9a-fA-F]{4})', {
            param($m)
            return [string][char][Convert]::ToInt32($m.Groups[1].Value, 16)
        })
}

$cfg = Read-Json (Join-Path $root 'tools\pack.config.json')
$verText = 'YRUI ' + $cfg.version

$indexMods = New-Object System.Collections.ArrayList
$indexMembers = New-Object System.Collections.ArrayList
# 倒排表用显式泛型字典，不用 `@{}` + `$kw[$t] = New-Object ArrayList`：
# 那种写法在 PS 里会踩"索引赋值把 ArrayList 展开"的坑，整个表会退化成一个值数组，
# 生成出来的 kw 只剩两三个键（api.html 的语义检索断言当场红）。类型写死，行为才可预期。
$kw = New-Object 'System.Collections.Generic.Dictionary[string, System.Collections.Generic.List[string]]'
$nameHit = @{}
$hashParts = New-Object System.Collections.ArrayList

foreach ($mod in $mods) {
    $modJson = [ordered]@{
        id   = $mod.cls
        name = $mod.name
        grp  = $mod.group
        sup  = $mod.sup
        desc = $mod.desc
        mem  = $mod.mem
    }
    $modPath = Join-Path $apiDir ('mod\' + $mod.id + '.json')
    if (-not $DtsCheck) { [IO.File]::WriteAllText($modPath, (To-JsonText $modJson), $encNoBom) }

    [void]$indexMods.Add([ordered]@{
        id = $mod.id
        n  = $mod.cls
        cn = $mod.name
        g  = $mod.group
        c  = $mod.mem.Count
        f  = ('mod/' + $mod.id + '.json')
    })

    $slot = 0
    foreach ($m in $mod.mem) {
        [void]$indexMembers.Add([ordered]@{
            i = ($mod.id + '#' + $m.n)
            m = $mod.id
            k = $m.k
            s = $slot
        })
        $slot++
        [void]$hashParts.Add($mod.id + '#' + $m.n)
        # 倒排只吃成员名 + 说明的第一句：长描述整段切进去，二字碎片会从几百个涨到一千八百个，
        # 索引 gzip 从 10 KB 涨到 19 KB，而多出来的多半是"The 的 的"这类噪声。
        # 第一句已经足够定位（说明的写法本来就是第一句讲干什么、后面讲为什么）
        $first = ([string]$m.desc -split '[。；]')[0]
        foreach ($t in (Get-Tokens ($m.n + ' ' + (Split-Camel $m.n)))) { $nameHit[$t] = $true }
        $tokens = Get-Tokens ($m.n + ' ' + (Split-Camel $m.n) + ' ' + $first)
        foreach ($t in $tokens) {
            if (-not $kw.ContainsKey($t)) {
                $kw[$t] = New-Object 'System.Collections.Generic.List[string]'
            }
            $bucket = $kw[$t]
            $id = $mod.id + '#' + $m.n
            if (-not $bucket.Contains($id)) { $bucket.Add($id) }
        }
    }
}

$hashText = ($hashParts -join '|')
$sha = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($hashText))
$hash8 = (($sha[0..3] | ForEach-Object { $_.ToString('x2') }) -join '')

$kwOrdered = New-Object System.Collections.Specialized.OrderedDictionary
# 用 .Add() 而不是 `$kwOrdered[$key] = ...`：对 OrderedDictionary 的索引赋值在 PS 5.1 里
# 会先撞上 Item[int index] 那个重载，字符串键被当序号处理，一千多个键最后只剩两三个
# （踩过：探针里 kw=1048，填完只剩 2，索引的语义检索当场全空）。
foreach ($key in @($kw.Keys | Sort-Object)) {
    # 不剪枝。早先试过"只出现一次的二字词删掉"，一来省不了多少（多数滑窗词本来就在多条描述里出现），
    # 二来把「滚到」「顶部」这种唯一但精确的词删了，语义查询就废了——召回比那几 KB 值钱
    $kwOrdered.Add($key, @($kw[$key]))
}

# 倒排表规模自检：正常是八百到一千二百个键。掉到几十个以内说明切词或收集坏了
# （踩过一次：索引照生成，"描述查询"全空，api.html 三项断言红——不设下限就一直静默退化）
# 注意：这个数要在这里就地量。放到后面再量的话，拿到的未必是填表刚完成时的样子
# ——踩过一次，索引里明明一千多个键，结尾那行却打出"2 个关键词"，白查半天。
$kwCount = @($kwOrdered.Keys).Count
if ($kwCount -lt 100) {
    Say ('倒排表只有 ' + $kwCount + ' 个键，正常是八百以上：切词或收集坏了，先修再发布') 'Red'
    exit 1
}

$index = [ordered]@{
    schema = 1
    ver    = $verText
    lang   = 'zh-CN'
    hash   = $hash8
    counts = [ordered]@{
        mods    = $mods.Count
        members = $indexMembers.Count
    }
    mods   = $indexMods
    idx    = $indexMembers
    kw     = $kwOrdered
}

$indexPath = Join-Path $apiDir 'index.json'
if (-not $DtsCheck) { [IO.File]::WriteAllText($indexPath, (To-JsonText $index), $encNoBom) }

# api.json.js：index + 全部模块的注水版，供 file:// 双击直开（与测试与数据.md 双通路一致）
$allMods = [ordered]@{}
foreach ($mod in $mods) {
    $allMods[$mod.id] = [ordered]@{
        id = $mod.cls; name = $mod.name; grp = $mod.group; sup = $mod.sup; desc = $mod.desc; mem = $mod.mem
    }
}
# 注水版要和 index.json 头字段保持一致，否则 file:// 下头部会显示 undefined
$noteSize = To-JsonText ([ordered]@{
        schema = 1; ver = $verText; lang = 'zh-CN'; hash = $hash8
        mods = $indexMods; idx = $indexMembers; kw = $kwOrdered; m = $allMods
    })
$jsPath = Join-Path $apiDir 'api.json.js'
$jsText = "/* YRUI API 注水版，由 tools\gen-api.ps1 生成，不要手改。file:// 下双击 api.html 时用它。 */`nwindow.YRUI_API = " + $noteSize + ";`n"
if (-not $DtsCheck) { [IO.File]::WriteAllText($jsPath, $jsText, $encNoBom) }

# ---------------------------------------------------------------- 可选 .d.ts

# JSDoc 的类型写法 → .d.ts 能用的类型。认不出的统一 any：宁可声明宽一点，
# 也不要生成一份过不了 tsc 的文件（-Dts 的产出要能直接给第三方引）
function Get-TsType($raw) {
    $t = ([string]$raw).Trim()
    if (-not $t) { return 'any' }
    $l = $t.ToLower()
    if ($l -eq 'void' -or $l -eq 'number' -or $l -eq 'boolean' -or $l -eq 'string') { return $l }
    if ($l -eq 'function') { return '(...args: any[]) => any' }
    # 集合：`Array<string>` / `string[]` 两种写法都见过，元素类型认得出来就带上。
    # 一律退成 any[] 的话，写 TS 的人拿到 `getVisibleCols(): any[]` 等于没有类型
    if ($l -match '^array<(.+)>$') { return (Get-TsType $Matches[1]) + '[]' }
    if ($t -match '^(.+)\[\]$') { return (Get-TsType $Matches[1]) + '[]' }
    if ($l -eq 'array') { return 'any[]' }
    if ($l -eq 'object') { return 'object' }
    if ($l -eq 'element' -or $l -eq 'htmlelement') { return 'HTMLElement' }
    return 'any'
}

if ($Dts) {
    $dtsLines = New-Object System.Collections.ArrayList
    [void]$dtsLines.Add('// 由 tools\gen-api.ps1 -Dts 生成，不要手改。源码改了重跑一次即可。')
    [void]$dtsLines.Add('declare namespace YR {')
    [void]$dtsLines.Add('  namespace UI {')
    # 一个类可能由几个模块拼成：基础片 `grid.js` 声明类，扩展片 `gridreport.js`
    # 只往 `Grid.prototype` 上补方法（拆包那套做法）。按类名归堆再出，扩展片的方法
    # 才不会整段从 .d.ts 里消失——否则写 TS 的人看不到 `exportCsv`，只能翻源码。
    # 判据不是 `sup`（那只是"声明了类"），是"这个模块认出了类名"。
    $clsOrder = New-Object System.Collections.ArrayList
    $clsDesc = @{}
    $clsMem = @{}
    # 只给"真声明了类"的模块出 class（`sup` 有值 = 走 UI.define 那套）。core / util /
    # skin 这类工具模块的类名是兜底出来的模块 id，不该在 .d.ts 里变成 class core。
    $declaredCls = @{}
    foreach ($mod in $mods) { if ($mod.sup -and $mod.cls) { $declaredCls[$mod.cls] = $true } }
    foreach ($mod in $mods) {
        if (-not $mod.cls -or -not $declaredCls.ContainsKey($mod.cls)) { continue }
        if (-not $clsMem.ContainsKey($mod.cls)) {
            [void]$clsOrder.Add($mod.cls)
            $clsMem[$mod.cls] = New-Object System.Collections.ArrayList
            $clsDesc[$mod.cls] = ''
        }
        if (-not $clsDesc[$mod.cls] -and $mod.desc) { $clsDesc[$mod.cls] = [string]$mod.desc }
        foreach ($m in $mod.mem) { [void]$clsMem[$mod.cls].Add($m) }
    }
    foreach ($cls in $clsOrder) {
        [void]$dtsLines.Add('    /** ' + ($clsDesc[$cls] -replace '\*/', '*') + ' */')
        [void]$dtsLines.Add('    class ' + $cls + ' {')
        foreach ($m in $clsMem[$cls]) {
            if ($m.k -ne 'ctor' -and $m.k -ne 'method' -and $m.k -ne 'smethod') { continue }
            $desc = ($m.desc -replace '\*/', '*')
            if ($desc) { [void]$dtsLines.Add('      /** ' + $desc + ' */') }
            $ret = 'void'
            if ($m.k -eq 'ctor') {
                $ret = ''
            } elseif ($m.r) {
                $head0 = ($m.r -split ' ')[0]
                if ($head0 -ieq 'this' -or $head0 -ieq $cls) { $ret = $cls } else { $ret = Get-TsType $head0 }
            }
            $params = @()
            foreach ($p in $m.p) {
                # 可选参数带 `?`：JSDoc 里写的是 `[name]`，生成器在 Convert-Params 时
                # 已经把标记落到数组第 4 位，这里只负责拼成 TS 语法
                $opt = ($p.Count -gt 3 -and $p[3])
                $params += ($p[0] + $(if ($opt) { '?: ' } else { ': ' }) + (Get-TsType $p[1]))
            }
            if ($m.k -eq 'ctor') {
                [void]$dtsLines.Add('      constructor(' + ($params -join ', ') + ');')
            } elseif ($m.k -eq 'smethod') {
                [void]$dtsLines.Add('      static ' + $m.n + '(' + ($params -join ', ') + '): ' + $ret + ';')
            } else {
                [void]$dtsLines.Add('      ' + $m.n + '(' + ($params -join ', ') + '): ' + $ret + ';')
            }
        }
        [void]$dtsLines.Add('    }')
    }
    # 工具模块（sup 为空）：util / net / xlsx 这类"挂在 UI 上的一个对象"，成员全是静态方法。
    # 它们不是类，出 class 会写成 `new UI.net()` 这种假 API；但整份不出也不行——写 TS 的人
    # 拿不到 `UI.net.get(...)`、`UI.util.fmtUTC(...)` 的签名。所以出成 `const xxx: { ... }`。
    # 只认源码里真写了 `var xxx = UI.xxx` 的模块：core / skin 这类没有这个对象的不会凭空冒出来。
    foreach ($mod in $mods) {
        if ($mod.sup) { continue }
        $objName = [string]$mod.cls
        if (-not $objName) { continue }
        # mod.file 里的目录用的是显示名（`src\内核\net.js`），拿它找文件找不到；
        # 直接按文件名在 src\ 下扫一份。
        $hit = @(Get-ChildItem -LiteralPath (Join-Path $root 'src') -Recurse -File -Filter ($objName + '.js') |
            Where-Object { $_.Name -eq ($objName + '.js') })
        if ($hit.Count -eq 0) { continue }
        $srcText = [IO.File]::ReadAllText($hit[0].FullName, $utf8)
        # 两种挂法都认：`var net = UI.net = {...}`（多数字面量自己回填）与
        # `UI.skin = { setTheme: setTheme }`（皮肤这种先在内部攒函数、最后一次挂上去的写法）。
        # 只认前一种的话，`UI.skin.setTheme` 在 d.ts 里根本不存在，写 TS 的人一调就报错。
        $onUI = [bool]($srcText -match ('(?m)^\s*var\s+' + [regex]::Escape($objName) + '\s*=\s*UI\.' + [regex]::Escape($objName) + '\b')) -or
                [bool]($srcText -match ('(?m)^\s*UI\.' + [regex]::Escape($objName) + '\s*=\s*\{'))
        if (-not $onUI) {
            # 第三种挂法：没有 UI.core 这个对象，成员直接挂在 UI 上（`UI.el = function`、
            # `UI.token.clear = function`）。这种要出成"扁平成员"——一级 `function`、
            # 二级 `namespace token { function clear }`，与运行时形状一致。
            $methods = @($mod.mem | Where-Object { $_.k -eq 'smethod' })
            if ($mod.id -ne $objName -or $methods.Count -eq 0) { continue }
            foreach ($m in @($methods | Where-Object { $_.n -notmatch '\.' })) {
                $desc = ($m.desc -replace '\*/', '*')
                if ($desc) { [void]$dtsLines.Add('    /** ' + $desc + ' */') }
                $ret = 'void'
                if ($m.r) { $ret = Get-TsType (($m.r -split ' ')[0]) }
                $ps = @()
                foreach ($p in $m.p) {
                    $opt = ($p.Count -gt 3 -and $p[3])
                    $ps += ($p[0] + $(if ($opt) { '?: ' } else { ': ' }) + (Get-TsType $p[1]))
                }
                [void]$dtsLines.Add('    function ' + $m.n + '(' + ($ps -join ', ') + '): ' + $ret + ';')
            }
            foreach ($grp in @($methods | Where-Object { $_.n -match '\.' } | Group-Object { $_.n.Split('.')[0] })) {
                [void]$dtsLines.Add('    namespace ' + $grp.Name + ' {')
                foreach ($m in $grp.Group) {
                    $sub = $m.n.Split('.')[1]
                    $desc = ($m.desc -replace '\*/', '*')
                    if ($desc) { [void]$dtsLines.Add('      /** ' + $desc + ' */') }
                    $ret = 'void'
                    if ($m.r) { $ret = Get-TsType (($m.r -split ' ')[0]) }
                    $ps = @()
                    foreach ($p in $m.p) {
                        $opt = ($p.Count -gt 3 -and $p[3])
                        $ps += ($p[0] + $(if ($opt) { '?: ' } else { ': ' }) + (Get-TsType $p[1]))
                    }
                    [void]$dtsLines.Add('      function ' + $sub + '(' + ($ps -join ', ') + '): ' + $ret + ';')
                }
                [void]$dtsLines.Add('    }')
            }
            continue
        }
        $methods = @($mod.mem | Where-Object { $_.k -eq 'smethod' })
        if ($methods.Count -eq 0) { continue }
        [void]$dtsLines.Add('    /** ' + ([string]$mod.desc -replace '\*/', '*') + ' */')
        [void]$dtsLines.Add('    const ' + $objName + ': {')
        foreach ($m in $methods) {
            $desc = ($m.desc -replace '\*/', '*')
            if ($desc) { [void]$dtsLines.Add('      /** ' + $desc + ' */') }
            $ret = 'void'
            if ($m.r) { $ret = Get-TsType (($m.r -split ' ')[0]) }
            $ps = @()
            foreach ($p in $m.p) {
                $opt = ($p.Count -gt 3 -and $p[3])
                $ps += ($p[0] + $(if ($opt) { '?: ' } else { ': ' }) + (Get-TsType $p[1]))
            }
            [void]$dtsLines.Add('      ' + $m.n + '(' + ($ps -join ', ') + '): ' + $ret + ';')
        }
        [void]$dtsLines.Add('    };')
    }
    [void]$dtsLines.Add('  }')
    [void]$dtsLines.Add('}')
    $dtsPath = Join-Path $apiDir 'yr-ui.d.ts'
    $newText = (($dtsLines -join "`n") + "`n")
    if ($DtsCheck) {
        # 只比对不落盘。判据是"同一份生成器的输出"，所以不会假阳性：
        # 源码 JSDoc 动过（加方法、改签名、改描述）就会不同。
        $oldText = ''
        if (Test-Path -LiteralPath $dtsPath) { $oldText = [IO.File]::ReadAllText($dtsPath, $utf8) }
        if ($newText -ne $oldText) {
            $oldSet = @{}
            foreach ($l in ($oldText -split "`n")) { $oldSet[$l] = $true }
            $added = @(($newText -split "`n") | Where-Object { $_.Trim() -and -not $oldSet.ContainsKey($_) })
            Say ('  api\yr-ui.d.ts 与源码不同步（应为 {0} 行，现值 {1} 行）' -f ($newText -split "`n").Count, ($oldText -split "`n").Count) 'Red'
            Say '    应重跑： powershell -File tools\gen-api.ps1 -Dts' 'DarkYellow'
            $show = @($added | Where-Object { $_ -match '\(' })
            if ($show.Count -eq 0) { $show = $added }
            foreach ($l in ($show | Select-Object -First 10)) { Say ('      + ' + $l.Trim()) 'DarkYellow' }
            if ($show.Count -gt 10) { Say ('      … 另有 {0} 行' -f ($show.Count - 10)) 'DarkYellow' }
            $dtsStale = $true
        } else {
            Say '  [OK]   api\yr-ui.d.ts 与源码一致' 'Green'
        }
    } else {
        [IO.File]::WriteAllText($dtsPath, $newText, $encNoBom)
    }
}

# ---------------------------------------------------------------- 汇总

$memCount = (($mods | ForEach-Object { $_.mem.Count }) | Measure-Object -Sum).Sum
# -DtsCheck 不落盘，文件可能是旧的、也可能第一次就没有，取大小要容错
$idxSize = if (Test-Path -LiteralPath $indexPath) { (Get-Item -LiteralPath $indexPath).Length } else { 0 }
$jsSize = if (Test-Path -LiteralPath $jsPath) { (Get-Item -LiteralPath $jsPath).Length } else { 0 }
# 数键别写 $kwOrdered.Keys.Count：PS 5.1 对 OrderedDictionary 的 Keys 集合
# 有时候拿不到真数（踩过：索引里明明一千多个键，这行打出"2 个关键词"，
# 白让我怀疑了半天数据）。@() 先落成数组再数，稳。


# -DtsCheck 是给门禁用的：只吐结论，不吐"生成了什么"的汇总，免得和 check-dts 的标题打架
if ($DtsCheck) {
    if ($dtsStale) {
        Say '类型声明不同步：先跑 gen-api.ps1 -Dts 重生成，再跑 check-dts.ps1。' 'Red'
        exit 1
    }
    exit 0
}

Say "YRUI API 生成　根目录：$root"
Say ('-' * 62)
Say ("  {0} 个模块 / {1} 条成员 / {2} 个关键词，hash {3}" -f $mods.Count, $memCount, $kwCount, $hash8)
Say ("  api\index.json    {0:N1} KB" -f ($idxSize / 1KB))
Say ("  api\mod\*.json    {0} 个文件" -f $mods.Count)
Say ("  api\api.json.js   {0:N1} KB（file:// 注水版）" -f ($jsSize / 1KB))
if ($Dts) { Say ("  api\yr-ui.d.ts    已生成") }
Say ('-' * 62)
if ($problems.Count -gt 0) {
    Say ("提醒：{0} 处缺描述（gen-api.ps1 -Check 会因此判失败，先补齐注释）" -f $problems.Count) 'DarkYellow'
}
Say 'API 元数据生成完成。'
exit 0
