# tools 目录

脚本一律纯 PowerShell，**不依赖 Node**（组包要用压缩器时另说）。所有脚本都在仓库根目录执行。

| 脚本 | 作用 | 状态 |
|---|---|---|
| `check-license.ps1` | 许可与供应链自检：LICENSE 主体、`vendor\SOURCES.md` 登记与 sha256、`src\` 控件头、`editor\` 许可头、`dist\` 是否误入库、**验收口径 5**（`git ls-files` 里零 XUI / CrossUI 痕迹，参考件不许整目录拷进仓库） | **已实现** |
| `check-style.ps1` | 代码风格自检：逐行正则 18 条（eval / 硬编码颜色尺寸 / `!important` / 全局选择器 / 左侧属性 / Tab / 行长 等）+ 语义校验 5 条（HTML 写入点 JS10–JS13、本地存储 JS09）+ 契约校验 1 条（皮肤档位 SKIN01：`skin.css` 选择器与 `skin.js` 的 `FSCALES` 必须同一套）| **已实现** |
| `check-style.config.json` | 语义校验配置 + **扫描根 `roots`**（现 `src` + `editor`）：`esc()` 函数名白名单、`storageKeys.allow` 键前缀、`maxExprLines`。**改配置不改脚本** | **已实现** |
| `check-a11y.ps1` | 可读性门禁：读 `src\skin\skin.css` 的令牌声明，按 WCAG 相对亮度算两主题各 11 对配色的比值；正文 4.5:1、大字号底线 3:1；暗色块里出现纯黑纯白也报 | **已实现（单独跑）** |
| `check-a11y.config.json` | 可读性配置：令牌文件、两条阈值、要比的配色对（用途名 + 前景 + 背景）、暗色禁用色值 | **已实现** |
| `check-modern.ps1` | 现代性门禁：IE 痕迹 / 打包依赖 / 多余前缀，外加"用到的 CSS·JS 特性 → Firefox 最低版本"对照壳内核（现 152）；`-List` 打全表 | **已实现** |
| `check-modern.config.json` | 现代性配置：壳内核版本、禁用规则与例外（文件 + 行内正则 + 理由）、特性版本表。**换内核只改这里** | **已实现** |
| `pack.ps1` | 组包：读 `packs\*.json` → 展开 `@dep` 闭包 → 拓扑排序 → 拼接 → 登记待压产物 → terser/esbuild **单进程批处理**（`packer\minify.js`）→ 出分片 → 实测 min/gzip → 判门禁 → 写 `dist\manifest.json`。另外 `-ExportControls` 可从 `src\` 头注释派生 `packer\controls.json` | **已实现** |
| `pack.config.json` | 组包配置：版本号、版权 banner、node/terser/esbuild 的候选路径（绝对路径，或只写 `node` 这类命令名按 PATH 找）、压缩参数、单片告警线（`chunkWarnKB`）与按控件的告警线覆盖（`chunkWarnOverrides`）。**运维改这里，脚本里没有硬编码** | **已实现** |
| `shot.ps1` | 用本机 Edge 无头截图：`-Url` / `-Out` / `-Width` / `-Height` / `-WaitMs` / `-EdgePath`。内部把输出转成绝对路径、先建目录、等进程真退、再校验产物（见下面「截图的坑」） | **已实现** |
| `six-shot.ps1` | 把一页产物按六档尺寸（375×667 / 402×874 / 430×932 / 568×320 / 667×375 / 812×375）各拍一张，并拼 `index.html` 联络表：`-Page` / `-Out` / `-Sizes` / `-Firefox`。用**真 Firefox** 而不是 Edge——无头 Edge 窗口有最小宽度（传 360 实际是 496），量不了手机档；每档换干净 profile，共用会让后一个进程挤前一个、静默不出图 | **已实现** |
| `six-baseline.ps1` | 六档尺寸**回归**（不是截图）：真 Gecko 里逐档量可见列数 / 完整可见行数 / 分页数 / 任务栏高，跟 `testdata\expected\mobile-six.json` 比，对不上退出 1。`-Record` 实测回填基线、`-Show` 只打印、`-Firefox` 换浏览器路径。数字口径见 `docs\测试与数据.md` 5.3 | **已实现** |
| `six-baseline.js` | 上一条的驱动：最小 marionette 客户端（长度前缀 JSON over TCP 2828，零依赖）+ 逐档把样张塞进精确尺寸 iframe 去量。`--json` 给上层脚本吃。**为什么不用 Playwright**：它的 Firefox 引擎底层就是 marionette，装它要拽上百兆浏览器，量这四个数用不着 | **已实现** |
| `touch-check.ps1` | 触屏**门禁**：真 Gecko 里把设备造成触屏（粗指针、无悬停），验 14 个可点控件的 `:active` 按压态、控件高度 36px，外加一条反向断言「不许把可见性挂在 `:hover` 上」。`-Shot` 顺手截清单配图。口径见 `docs\测试与数据.md` 5.4 | **已实现** |
| `touch-check.js` / `marionette.js` | 上一条的驱动 + 共用 marionette 客户端（`launch` / `sleep` / `pickFirefox`，六档与触屏共用一份，别再各写一套） | **已实现** |
| `shot.config.json` | 截图配置：Edge 候选路径、公共命令行参数、默认虚拟时间预算。`.ps1` 里不写死 | **已实现** |
| `check-size.ps1` | 体积门禁复核：读 `dist\manifest.json`，逐控件比源码头里的 `@size-budget`、逐入口包比 `budgetKB`，并对 **300 KB gzip 全量红线**点名报警（到 90% 提前预警） | **已实现** |
| `check-all.ps1` | 一键自检：风格 → 许可 → 现代性 → 扩展点 → 可读性 → 全球化 → 组包 → 文档数据 → 体积 → 类型声明，十环串起来跑，末尾汇总哪环没过。`-WithTouch` 追加触屏门禁（要起 Firefox），`-WithBench` 再追加性能；`-All` 保留只为旧命令不报错（前两环已默认纳入）。node 位置按 `pack.config.json` 的 `nodeCandidates` 找、tsc 按 `tscCandidates` 找，找不到就把对应那环标成"跳过"（明着打出来，不静默放过） | **已实现** |
| `gen-api.ps1` | 从源码 JSDoc 生成 `api\index.json` / `api\mod\*.json` / `api\api.json.js`（可选 `.d.ts`）；`-Check` 是文档门禁 | **已实现** |
| `check-dts.ps1` | 验 `api\yr-ui.d.ts` 能不能用：`tsc --noEmit --strict` 编声明自身，再编 `tools\dts-usage.ts`（照文档写法的真实用法）。找不到 tsc 返回 2（"没验"≠"验不过"） | **已实现** |
| `check-ext.ps1` | 扩展点门禁：文档白名单 ↔ 注册 ↔ 取用三方对齐，禁 `console`/`fetch` 绕道；`-List` 打清单 | **已实现** |
| `bench.ps1` | 跑固定性能场景（`dev\perf-probe.html` 无头采），与入仓的 `bench-baseline.json` 按"相对 + 绝对"双容差比，劣化超容差失败 | **已实现** |
| `make-fixtures.ps1` | 由 `testdata\**\*.json` 派生 `.json.js` 孪生与 `index.json`；`-Check` 只验是否同步（给 CI） | **已实现** |
| `check-global.ps1` | 全球化门禁（静态）：`src\` 与 `editor\` 里零外部请求、CSS 无绝对路径、无 cookie/session 状态、时间只走 UTC；`-List` 打规则与允许清单 | **已实现** |
| `check-global.config.json` | 全球化配置：扫描目录（`scan.js` / `scan.css` 可给数组）、允许的外部域名、四条规则（id / 说明 / 作用范围 / 正则 / 例外含理由）。**加例外改这里不改脚本** | **已实现** |
| `check-license.config.json` | 许可门禁配置：`controlRoots`（要完整控件头）与 `plainRoots`（只要 `/*!` + `@license`，编辑器属于这类，许可行写 `YRUI Editor`）；`closedRoots`（不许进仓库的目录，默认空）；**许可口径五个字段**（`licenseTitle` / `licenseYear` / `licenseSubjectZh` / `licenseSubjectEn` / `controlLicenseMustContain`）——MIT 态与商业态只差这几个值，门禁不必改代码。**加减目录、换许可口径都改这里不改脚本** | **已实现** |
| `close-source.ps1` | 一键闭源（可演练、可回滚）：`LICENSE` 换商业全文 → `src\` 每个 `.js` 的 `@license` 行换口径 → 生成 `NOTICE` → 写回 `check-license.config.json` 让门禁跟着换口径。默认只演练；`-Apply -Yes` 真写盘（自动备份到 `.git\close-source-backup\<时间戳>\`），`-Check` 判当前是 MIT 态 / 商业态 / 半改，`-Restore -Yes` 回滚 | **已实现** |
| `close-source.config.json` | 上面那条的全部口子：商业许可全文、`NOTICE` 全文、冻结 tag、源码头新正文、报告与备份位置。**一句法律文本都不写在脚本里**（改 tag 忘改文本会被脚本拦下：正文必须点名冻结节点） | **已实现** |
| `selftest.ps1` | 一键盘页面自检：无头打开 19 个自检页（标了 optional 的页缺文件就跳过），抠出"全过"那句与项数，出一张表；`-Only` 过滤、`-List` 只看清单 | **已实现** |
| `selftest.config.json` | 页面清单与判定：每页一条 `ok` 正则（匹配到才算过），外加浏览器候选与等待时间。**加一页只改这里** | **已实现** |
| `packer\packer.html` | 分批组包页面（选控件 → 出 `packs\*.json`），单文件自包含 | **已实现** |

## 用法

```powershell
# 提交前跑这一条就够：风格 + 许可 + 现代性 + 扩展点 + 可读性 + 全球化 + 组包 + 文档数据 + 体积 + 类型声明，十环全过才算绿
powershell -File tools\check-all.ps1

# 只查最小包（调样式时最常用）
powershell -File tools\check-all.ps1 -Only desk

# 十环：再加性能门禁（要起无头浏览器比基线，机器在忙时会抖，日常不必开）
powershell -File tools\check-all.ps1 -WithBench

# 再加触屏门禁（真 Gecko 造一台假手机，验按压态；要起 Firefox）
powershell -File tools\check-all.ps1 -WithTouch -WithBench

# 全量自检（老写法，只跑风格与许可两条）
powershell -File tools\check-license.ps1
powershell -File tools\check-style.ps1

# 扩展点门禁单独跑：白名单 ↔ 注册 ↔ 取用，外加封掉 console / fetch 绕道
powershell -File tools\check-ext.ps1

# 可读性门禁单独跑：读皮肤令牌算 WCAG 对比度（两主题 × 11 对），改配色后必跑
powershell -File tools\check-a11y.ps1

# 现代性门禁单独跑：IE 痕迹 / 打包依赖 / 多余前缀 + 特性版本对照壳内核
powershell -File tools\check-modern.ps1

# 看全部现代性规则与"特性 → Firefox 最低版本"表，不判定
powershell -File tools\check-modern.ps1 -List

# 只看九个扩展点谁在注册、谁被取用、谁还闲着
powershell -File tools\check-ext.ps1 -List

# 看风格规则清单，不检查
powershell -File tools\check-style.ps1 -List

# 放宽行长（默认 120）
powershell -File tools\check-style.ps1 -MaxLine 100
```

退出码：`0` 通过，`1` 有违规。可直接串在 CI 里。

## 组包的用法

```powershell
# 全量组包（两个入口包 + 全部分片 + manifest）
powershell -File tools\pack.ps1

# 只组最小包，调样式时最常用
powershell -File tools\pack.ps1 -Only desk

# 本机没工具链：只拼接不压缩，出 debug 版
powershell -File tools\pack.ps1 -NoMin -NoChunks

# 从 src\ 头注释重新派生打包器用的控件清单
powershell -File tools\pack.ps1 -ExportControls
```

退出码：`0` 通过 / `1` 门禁失败（产物保留在 `dist\`）/ `2` 控件缺失或声明错 / `3` 环形依赖。

找压缩器的顺序写死在 `pack.config.json` 的 `nodeCandidates` / `terserCandidates` / `esbuildCandidates` 里，脚本本身不含任何路径。找不到就**降级为只拼接并告警**，不中断——这条是 `组包规范.md` 第七节第 5 步的要求。

两个已经踩过的雷，改脚本时别改回去：

1. **`[ordered]@{ packs = @($list) }` 在 PowerShell 5.1 会抛 `Argument types do not match`**，把 `List<object>` 塞进有序字典必须用 `$list.ToArray()`。
2. **`@dep` 只认逗号分隔**。写成 `@dep core util` 会被解析成一个依赖 `core util`，然后报"依赖不存在"。多个依赖写 `core,util`。
3. **读中文 JSON 一律显式 UTF-8**：PS 5.1 的 `Get-Content -Raw` 对无 BOM 的 UTF-8 走 ANSI，中文变乱码后可能吞掉引号，`ConvertFrom-Json` 报 `Invalid object passed in`。用 `[IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)`。

包清单里的 `_skipMissing: true` 是开发期开关：清单可以先按最终形态写全，没实现的控件跳过并记进 manifest 的 `skipped`，落地一个自动多打一个。全部实现后删掉这个开关就回到严格模式。

单片告警线（`chunkWarnKB`，默认 40 KB）只是提示"这个分片有点大，要不要拆"，不进退出码。个别控件天生就大（`grid` 一整套表格 52.18 KB），拆不拆属架构决定，定了再说，所以 `pack.config.json` 里留了按控件覆盖：

```json
"chunkWarnKB": 40,
"chunkWarnOverrides": { "grid": 56 }
```

覆盖表只影响那一个控件的告警，其余 20 个分片照样守 40 KB 的线，信号不会被整体抬高掩盖。

## 组包提速：单进程批处理

组包曾经是整轮自检里唯一的耗时大头：**55 s / 整轮 80 s**。慢的不是压缩，是**起了 51 次进程**——4 个入口包 + 21 个分片 + 展示主题 + 装饰动效，每份产物各 `Start-Process node` 一次 terser/esbuild，每次都要重新起 node、重新加载压缩器，光加载就几百毫秒。

改法是把"压"从"压一份测一份"的流式结构里拆出来，变成两段式。原来压缩和测量是粘在一起的（压完立刻算 gzip 记账），所以不拆开就永远只能一份一份调。

| 阶段 | 做什么 |
| --- | --- |
| 登记 | 拼接、分片、主题全部走完，只把 `{src, dst, kind}` 记进 `$minJobs` 队列，不压 |
| 一次压完 | 整个队列写成一个任务 JSON 交给 `tools\packer\minify.js`，**一个 node 进程压完全部 51 份** |
| 加头 / 测量 / 记账 | 分片换 banner → 逐份算 min / gzip / brotli / hash → 写 `dist\manifest.json` |

实测 **55 s → 8 s**，八环整轮 **80 s → 29 s**。

**先证明再动手**：批处理的前提是产物逐字节不变，否则体积、`ver`、manifest 跟着全漂。落码前先拿同一份文件对过 terser 5.51.4 与 esbuild 0.28.2 的 CLI 与 Node API 输出——`src\core\core.js`（12145 字节）与 `src\skin\skin.css`（3149 字节）两边 sha256 完全相同（CLI 本来就是把同一套选项转给 API）。验收方式是**用旧法（逐份 CLI）独立重算一遍，与 `dist\` 逐字节比对**，而不是"跟上一版 dist 比"——上一版 dist 有可能本身就早于某些源码改动，那样比对会得出假红。

几条别改回去的理由：

1. **选项两处并存，必须同步**：`pack.config.json` 的 `terserArgs` / `esbuildArgs` 是**降级路径**的命令行参数，`terserOptions` / `esbuildOptions` 是批处理用的 API 选项。改一处必须同时改另一处，否则"批量成功"与"降级"两条路的产物会不一样。
2. **`format.comments` 在 JSON 里只能写字符串**：写 `"^!"`，由 `minify.js` 转成正则，等价 CLI 的 `--comments /^!/`。JSON 写不了正则字面量。
3. **失败必须能退回去**：`minify.js` 退出码 `2` = 压缩器载入不了（模块目录没认出来），`1` = 某一份压失败；两种都退回逐份 CLI（`Invoke-MinJsCli` / `Invoke-MinCssCli`），再不行退回 copy 原文。省时间不能省兜底。
4. **模块目录靠推导，不写死**：从 `terserCandidates` 选中的 bin 路径反推 `<...>\node_modules\terser`（`Get-PackModuleDir`），认不出就降级。装在哪由配置决定，脚本里不含安装位置。
5. **分片 banner 必须在压缩之后写**：源码里的 JSDoc 已被 terser 剥掉，压之前写会被一起压掉。这个顺序原来靠"压完立刻写"隐含保证，现在显式排在同一段里，别把它挪到压缩前面。
6. **`-NoMin` 现在对所有产物一致生效**：此前展示主题与装饰动效用的是 `$toolsReady`，而那个变量从来没被定义过（恒为空 → 恒走 copy），所以 `dist\skin.ios.min.css` 与 `dist\yrui.anim.min.css` 长期是**源码原样改名**，名字里的 `.min` 并不成立。改成统一走 `$canMin` 后它们真的被压了：5.42 KB → 3.31 KB、1.96 KB → 0.73 KB，产物与 esbuild CLI 输出逐字节一致。

## 门禁提速：同一份文件只读一次

八环里有几处纯粹的重复劳动：**同一份文件被反复读、同一串正则被反复编译**。三处已经改掉，改法一致，且判定结果必须逐字不变。

| 门禁 | 改前 | 改后 | 病灶 |
| --- | --- | --- | --- |
| `check-global` | 6.2 s | 2.0 s | 4 条规则各自把每个文件从头读一遍，每行还调两次 PowerShell 函数 |
| `check-modern` | 4.4 s | 2.0 s | M3 的 41 条特性（23 CSS + 18 JS）各自把 21 个文件重读重切一遍 = **861 次 ReadAllText + 861 次 split** |
| `check-style` | 4.8 s | 2.6 s | 18 条规则 × 23090 行无条件跑正则（每行还重解析一次 pattern 字符串）；JS 文件被读两遍 |

八环整轮 **80 s → 24 s**（其中组包 8 s，其余七环合计约 16 s，含七次 PowerShell 启动各约 1 s）。

共用的三条手法：

1. **先整份粗筛，再逐行**：整份文件里连这个模式都不出现，就没有任何一行能命中——这是严格的逻辑蕴含，不是近似取舍。命中率高的规则（`check-style` 的 CSS04 这类）照样逐行走，省下来的是那些"21 个文件里只命中 3 个"的规则。
2. **正则只编译一次**：`[regex]::new($pattern, $opts)` 提到循环外，别让每行的 `-match` / `[regex]::IsMatch` 去查缓存。
3. **正文只读一次**：读进来的 `$text` 与切出来的 `$lines` 给多个检查点共用（`check-style` 的语义校验段原先自己又读了一遍盘，`check-modern` 的 M1/M2 与 M3 也是各读各的）。

**一个差点把门禁改松的坑**：`check-style` 原来逐行用的是 PowerShell 的 `-match`，它**默认大小写不敏感**。换成 `[regex]` 对象时若不显式给 `IgnoreCase`，判定会立刻变严格——`CONSOLE.LOG(` 从"命中"变成"放行"。门禁变宽松比变严格危险得多，所以编译时一律写 `[Text.RegularExpressions.RegexOptions]::IgnoreCase`，并用大写 `CONSOLE.LOG(` 做探针确认抓得住。

等价性怎么验：改前改后 stdout 逐行比对（`Compare-Object -SyncWindow 0`——默认不比较顺序，漏了这个参数会看不出顺序漂移），`-List` 分支单独再比一次；再用探针文件造违规（`-ms-` 前缀、`attachEvent`、`View Transitions`、大写 `CONSOLE.LOG(`、`eval`、写死 `#fff` 与 `13px`、带 `yr-style-ok` 的逃生口行），确认该报的都报、该放行的仍放行，最后删探针复查回到 0 违规。

## 生成 API 元数据（`gen-api.ps1`）

```powershell
# 生成 api\index.json + api\mod\*.json + api\api.json.js（api\ 是产物，别手改）
powershell -File tools\gen-api.ps1

# 文档门禁：公开成员缺说明、@param 缺说明就返回 1（可串进 CI）
powershell -File tools\gen-api.ps1 -Check

# 顺带出 api\yr-ui.d.ts（给用 TypeScript 的第三方）
powershell -File tools\gen-api.ps1 -Dts
```

源码是唯一真相（`docs\API文档与查询.md`）：成员从代码结构里认（`X.prototype.m = function` / `X.m = function`），
事件从 `emit(self, 'name', { payload })` 里认，说明与参数含义只取紧贴在成员上面的 JSDoc 块。只认七个子集标签：
`@param` / `@returns` / `@fires` / `@example` / `@since` / `@deprecated` / `@internal`。下划线开头的成员和 `@internal` 的不进公开文档。

三件踩过的坑：

1. **文件头是 `/*!` 不是 `/**`**，正则只写 `/**` 会把 21 个控件的文件头全扫空，报「没扫到任何控件模块」。
2. **PowerShell 的 `-match` 默认不分大小写**，`[A-Z]\w*` 会匹配到 `pad2` 这种小写工具函数，构造器名得写 `(?-i:...)`。
3. **`@param` 的类型可以跨行**（对象字面量常写成三行），解析到半截要留着、把后续行拼回来重试，否则参数直接丢。

另外 JSDoc 的续行不能一股脑当描述——`@example` 下面的示例代码就这么混进过 `desc`。

关键词倒排（`kw`）在生成期切好，运行期只查表：中文按**二字滑窗**（只在连续汉字段内切，不跨标点），英文按词转小写，
停用词读 `i18n\stopwords.zh-CN.json`，同义词读 `i18n\synonyms.zh-CN.json` 并**在生成期双向展开一次**（文本里出现「对话框」也挂「弹窗」，
否则搜「弹窗」打不中）。切词范围只取**成员名 + 说明的第一句**（按 `。；` 切），**不再按词频剪枝**：
早先试过「只出现一次的二字词删掉」，省 2 KB 却把「滚到」「顶部」这种唯一而精确的词剪了，语义查询直接废掉——
1021 个词、gz 12.42 KB，按实测认这个数，功能优先于体积。

产物落地后自检：`api\api.html?selftest=1` 跑 16 项断言（`file://` 与 http 两条通路各 16/16）。改了切词或排序逻辑必须两边各跑一次，
光跑 `file://` 不够——注水版已把 `MODS` 填满，走 `fetch` 的那条路才会暴露异步时序问题。
`.d.ts` 光"生成出来了"不算数，得让 tsc 说它能用：

```powershell
npm i typescript@5 --prefix $env:TEMP\yrui-ts          # 临时装，不进仓库、不进构建链
powershell -File tools\check-dts.ps1 -TscPath $env:TEMP\yrui-ts\node_modules\.bin\tsc.cmd
```

脚本跑两道：声明自身（`--strict`，不 `skipLibCheck`）、`tools\dts-usage.ts` 照文档写法真编一遍。
**找不到 tsc 时退出码 2**——本库不引构建链，TypeScript 是外部工具，装不装由人决定，
不能因为机器上没装就把门禁弄红。`dts-usage.ts` 里只放能编过的写法，故意写错的那种不放（免得永远红着）。

2026-12-16 头一次真验，当场揪出两处：可选参数全成必填（`sort(field, dir, add)` 三个参数谁都躲不掉）、
`Array<string>` 一律退成 `any[]`。都是生成器的问题，不是源码的。

## 截图（`shot.ps1`）



```powershell
# 自检页截图，输出路径写相对仓库根目录即可（脚本自己转绝对路径）
powershell -File tools\shot.ps1 -Url 'file:///E:/2027/YRUI/dev/table-test.html?only=fmt&theme=dark' `
    -Out 'docs\img\grid-fmt.png' -Width 1565 -Height 700

# 换浏览器
powershell -File tools\shot.ps1 -Url '...' -Out 'docs\img\x.png' -EdgePath 'D:\Edge\msedge.exe'

# 页面里有异步渲染，等久一点
powershell -File tools\shot.ps1 -Url '...' -Out 'docs\img\x.png' -WaitMs 10000
```

退出码：`0` 成功 / `1` 失败（找不到浏览器、页面加载失败、产物为空）。失败时把 Edge 的原始输出一并打出来，先看那几行。

**两个坑，别改回去**（2026-12-15 逐条实测出来的，此前一直误判成"E 盘写不进去"）：

1. **`--screenshot` 必须给绝对路径。** 给相对路径时 Chromium 按**自己的**当前目录去落盘（不是调用方的 cwd），落点普通用户没有写权限，`CreateFile` 直接返回 `0x5 拒绝访问`，文件也不会出现在任何显眼的地方——换到完全可写的 `%TEMP%` 用相对路径**同样失败**，所以这跟盘符、权限、文件系统都没关系。`shot.ps1` 一律先 `[IO.Path]::GetFullPath` 成绝对路径再传。
2. **`& $exe` 调 GUI 程序不等它跑完。** `msedge.exe` 是 GUI 子系统程序，PowerShell 发出去就往下走（实测 25ms 返回，而截图要 ~1.3 秒），紧接着查文件必然"没生成"，看起来就像时成时败。`shot.ps1` 改用 `Start-Process -Wait -PassThru` 并重定向输出到临时文件，等进程真退了再查。

顺带两条经验：每次截图用独立的 `--user-data-dir`（临时目录，截完删），免得撞上正在运行的 Edge 实例；`--virtual-time-budget` 管的是页面内的虚拟时间，页面里 `requestAnimationFrame`、字体、图片都靠它等齐，抓断言页给 6000 起。

## 扩展点门禁（`check-ext.ps1`）

`docs\扩展接口约定.md` 第一节的唯一硬纪律是"框架内部只能经 `ext(id)` 取实现"。这条靠人盯不住（谁少打一个 `ext` 都不会报错，只是替换了不生效），所以做成门禁，串进 `check-all` 第四环。

```powershell
powershell -File tools\check-ext.ps1         # 判定，有违规返回 1
powershell -File tools\check-ext.ps1 -List   # 只打清单：谁注册、谁被取用、谁还闲着
```

六条规则：R1 文档白名单 ↔ `src\core\util.js` 的 `UI._def(...)` 双向一致；R2 `_def` 只许在默认实现文件里；R3 `ext('id')` 的 id 必须在白名单；R4 每个扩展点至少一处真实取用（没有消费方的必须在配置 `unusedOk` 里写理由，接上后要把这条删掉，否则也报红）；R5 除默认实现文件外不许直调 `console.*`；R6 `fetch(` / `new XMLHttpRequest` 只许在配置允许的文件里。

配置在 `tools\check-ext.config.json`：`consoleAllowed` / `netAllowed`（每条带 why）/ `unusedOk`（每条带理由）。两个实现取舍：

1. **注释行整行跳过，字符串字面量先剥掉再匹配。** 否则文档示例里写的 `fetch('/api/…')`、选择器里的 `console` 都会误报；但**取用计数要拿未剥的原行**，因为 id 本身就在字符串里，剥完就永远数不到（第一版就这么全 0 过）。
2. **`unusedOk` 是双向的。** 登记了却已经有人取用，同样报红——提醒把过期登记删掉，否则这份清单会慢慢变成"豁免垃圾场"。

## 现代性门禁（`check-modern.ps1`）

`docs\许可合规与浏览器基线.md` 第二节写了浏览器基线，壳是 GeckoView（Firefox 152 内核）。纸面基线靠人记不住，做成门禁，串进 `check-all` 第三环。

```powershell
powershell -File tools\check-modern.ps1         # 判定，有违规返回 1
powershell -File tools\check-modern.ps1 -List   # 打全部规则 + 特性版本表，不判定
```

三件事一起卡：

1. **禁用痕迹**：`X-UA-Compatible`、`<!--[if`、`-ms-` 前缀、`attachEvent` / `document.all` / `MSIE` 嗅探、`jquery` / `core-js` / `regeneratorRuntime` / `__babel`。
2. **前缀死代码**：`-webkit-` / `-moz-` 只留确实没有标准等价物的（`::-webkit-scrollbar`、`-webkit-text-size-adjust`、字形平滑），其余在 Firefox 里就是死代码。
3. **特性版本**：把源码里用到的 CSS / JS 特性对上 Firefox 最低版本，与配置里的壳内核版本比。标注 `unsupported` 的直接报错——**View Transitions 就属于这一类**（第二节 2.4 那条：Chrome 里试出来的效果，壳里直接失效）。

配置在 `tools\check-modern.config.json`：`shell.firefox` / `rules`（每条带 why 与 allow）/ `cssFeatures` / `jsFeatures`（每条带 minFirefox）。三个实现取舍：

1. **例外必须写进配置，不许在脚本里开口子。** 一条 allow = 文件（可通配）+ 行内正则 + 理由，缺理由的例外在评审时一眼能看见。
2. **按行扫，不按整文件扫。** 早先按整文件跑正则时，`var(--yr-color-mask)` 会被 `mask:` 误命中；改成逐行匹配并跳过注释行后误报归零。
3. **`unsupported` 与 `minFirefox` 分两路判定。** 前者是"壳里根本没有，必须换实现"，后者是"版本不够才轮得到"，报错文案分开写；`unsupported` 那条的 `minFirefox` 只是填表占位，不参与比较。

当前实测：9 项特性在用（最高的 `color-mix()` 要 Firefox 113），例外放行 5 处，0 违规。

## 全球化门禁（`check-global.ps1`）

`docs\全球化约定.md` 第四节把"全天候部署"列成一张表，其中四条能静态查，做成门禁。只扫 `src\`——`dev\` 与 `tests\` 里的 `https://` 是样本数据与断言串，不是真请求。

```powershell
powershell -File tools\check-global.ps1         # 判定，有违规返回 1
powershell -File tools\check-global.ps1 -List   # 打四条规则与允许清单
```

| 规则 | 查什么 | 为什么 |
|---|---|---|
| G1 零外部请求 | `src\` 里出现的 `http(s)://` 域名必须在 `urlAllow`（现只有 `www.w3.org`，SVG 命名空间） | 不引 CDN 的字体/图标/脚本/样式，断网或被墙都不影响首屏 |
| G2 相对路径 | CSS `url(/…)` | 产物要能部署在 `/` 或 `/app/` 任意子路径 |
| G3 无状态 | `document.cookie` / `sessionStorage` / `window.name =` | 前端不靠 session/cookie 存状态（`localStorage` 的键前缀另有 `check-style` 的 JS09） |
| G4 时间只走 UTC | 裸 `getFullYear/getMonth/getDate/getHours/getMinutes/getSeconds/getDay`、`toLocale*` | 显示与日志一律 UTC，否则跨机房排查对不上 |

三个实现取舍：

1. **注释行整行跳过**——文档里写 `https://mrtx.cn` 当例子是正常的，不该报。
2. **例外带理由**：`allow` 一条 = 文件（可通配）+ 行内正则 + 理由，脚本里不开口子。现在 3 条，全是 SVG 命名空间与一个 `https://` 占位提示。
3. **`urlAllow` 按域名放行**，不是按字符串——同一条违规行里只要有一个域名不在清单里就报。

当前实测：**四条全 0 违规**（首跑即绿，说明既有代码本来就守住了）；用探针验过能咬——故意写 `cdn.example.com`、`url(/img/x.png)`、`document.cookie`、`getHours()`、`toLocaleDateString()` 五个点位，报到 5 处并 `exit 1`，而同一行里的 `www.w3.org` 命名空间正确放行。

**已进默认八环**（2026-12-16 起）。此前它挂在 `-All` 下，理由写着"要改散在 6 个文档与 CI 里的六环口径"——一句话拖着等于平时没人跑。事实是这两条纯静态、不开浏览器，各 1.7–1.9 s，相对整轮 24 s 可以忽略。**顺带把它从 6.2 s 压到 2.0 s**：原实现每条规则各自把文件从头读一遍（4 条规则 = 同一文件读 4 次、逐行迭代近十万次），每行还调两次 PowerShell 函数；现在正则只编译一次、判据内联、文件级先粗筛（整份不含该规则模式就跳过逐行），输出的每一行（连顺序）与改前逐字相同。

## 页面自检一键盘（`selftest.ps1`）

仓库里有 21 个自检页、合计 **699 条断言**（编辑器那页只在本地有），以前得一页页手动打开、自己看页头那行字，触发参数还各不相同（`?selftest=1`、`?run=1&report=1`、有的不带参数自动跑）。现在一条命令：

```powershell
powershell -File tools\selftest.ps1           # 全跑，出一张表，有败项返回 1
powershell -File tools\selftest.ps1 -Only '表格*'   # 只跑名字匹配的
powershell -File tools\selftest.ps1 -List      # 只列清单与判定规则，不起浏览器
```

```
  ✓ fixture 全量       76 项  tests/runner.html
  ✓ 内核 core           7 项  dev/core-test.html
  ✓ 表格 grid          94 项  dev/table-test.html
  ✓ 表单 form          45 项  dev/form-test.html
  ✓ 容器 container     57 项  dev/container-test.html
  ✓ 桌面 desk          21 项  dev/desk-test.html
  ✓ 页面 schema        20 项  dev/page-test.html
  ✓ 元数据 meta         18 项  dev/meta-test.html
  ✓ 属性面板 panel       31 项  dev/panel-test.html
  ✓ 增量更新 update      70 项  dev/update-test.html
  ✓ 画布 canvas        95 项  dev/canvas-test.html
  ✓ 工程多页 pages       18 项  dev/pages-test.html
  ✓ 图层列表 layers      12 项  dev/layers-test.html
  ✓ 编辑器壳 ed-shell    16 项  dev/ed-shell-test.html
  ✓ 编辑器画布页            9 项  editor/canvas.html
  ✓ 富文本 XSS          23 项  dev/editor-xss.html
  ✓ 全球化 i18n         20 项  dev/i18n-test.html
  ✓ API 文档           16 项  api/api.html
  ✓ 装饰动效 anim        11 项  dev/anim-test.html
  ✓ 分批加载 require     10 项  dev/require-test.html
  ✓ Gecko 门禁         10 项  dev/gecko-gate.html
  ✓ 打包器              23 项  tools/packer/packer.html
页面自检全绿：23 页、739 项断言。
```

三个实现取舍：

1. **只认绿句**，不去猜"红没红"。每页在 `selftest.config.json` 里写一条 `ok` 正则，**匹配到才算过**；没匹配到一律当失败，并顺手捞页面里最近的失败行（`有 N 项不过`、`✗…`、`Uncaught`）。页面白屏、断言没跑完、正则写错，全都表现为红，不会假绿。
2. **项数从页面里读，不写死**（`共 (\d+) 项` 这类），加断言不用改脚本，只改页面自己。
3. **每页独立临时 profile**。无头模式下复用正在运行的 Edge 实例会让 `--virtual-time-budget` 失效、dump 出半成品；`Start-Process -Wait` + 重定向到文件再读，是老坑（见 `shot.ps1` 注释）。

门禁能咬验过：临时加一条"绝不存在的绿句"的探针页，跑出 `✗ + 没找到"全过"那句` 并 `exit 1`，探针与配置随即还原。

**不串 `check-all`**：要起浏览器、跑一轮 20 秒上下，属"想跑的时候跑"，与 `bench`、`check-a11y` 同一类。

## 发布端到端（`publish-e2e.js`）

```powershell
node tools\publish-e2e.js        # 14 项，全过 exit 0（build\ 没打包时 3 项自动跳过）
node tools\publish-e2e.js -v     # 额外打印产物清单
```

编辑器"发布整站"这条链原本只有一条判据：**要人双击一次 `YRUI Editor.exe`**。但链子里真正会咬人的部分全都在壳之外——`ED.exportSite` 是纯函数（工程进、文件清单出），`ED.shell.create` 的 `fs` 是从外面递进去的。于是用 node + vm 给这两段搭最小垫片（`window` / `YR` / `nw` / 一个空 `document`），把壳之外的部分全部量出来：

| 判据 | 咬什么 |
| --- | --- |
| 导出 inline | 目录页 + 每页一份，页数对得上，`index.html` 排第一 |
| 文件名规整 | 纯中文页 id 折成 `page-N.html`，产物里不出现非 ASCII 文件名 |
| 页头三件 | 每份页自带 doctype、`viewport` meta、版权标识 |
| 导出 linked | 额外落 `src/` 运行时，且页面里真的引用了 `src/` |
| 落盘 | 深层目录自动建；内容与产物**逐字**一致（不是空文件、不是编码走样） |
| 空目录 | 直接报错，不往盘根或当前工作目录乱写 |
| 回写 | `publish` 段改了，`browsers` / `args` 一个字不动 |
| 重发 | 工程少一页后重发同一目录，旧页被清掉（**不留幽灵页**） |
| 清单外 | 发布目录里别人的文件一个都不碰 |
| 壳层：运行时读取 | 打包放在 exe 旁边的 `src\` 读得到；编辑器目录下没有时能退到包根（`editor\..\src`） |
| 壳层：读不到给 `null` | 不给空串——空串会被下游当成"读到了一个空文件"，运行时无声残缺 |
| 壳层：配置落磁盘 | exe 旁边的 `shell.config.json` 存在且能回写，`browsers` 段不动（在副本上写，不碰运维那份） |

后三项是照着**真机上的实际故障**补的，不是想出来的：收运行时原来走 XHR，打 `chrome-extension://…/editor/../src/…` 这种越级路径时既不 `onload` 也不 `onerror`，一份挂住整条发布链就无声卡死；配置原来跟着 `location` 落在 zip 内，必然写不进去。`editor\build\` 还没打包（干净克隆）时这三项自动跳过并打印 `[--]`，不会硬红。

**"幽灵页"是这条判据第一次跑出来的真缺陷**：原来的 `writeInto` 只写不删，工程删掉一页再发一次，旧页 HTML 还躺在交付目录里——目录页上看不见它，客户却能用旧链接打开，比缺页更难解释。现在发布目录会留一份 `.yrui-publish.json`，记下本次写了哪几份；下次往同一目录发布时，按旧清单把"上次有、这次没有"的删掉。

三条不越界的做法：**先写新的再删旧的**（反过来会先删除、后写失败，交付目录直接空）、**只删清单登记过的路径**（发布目录常被指到人家自己的 `wwwroot`，清单外的文件一个都不碰）、**删不掉就留着**（多一份旧文件不影响本次交付，绝不能让发布整体失败）。

**已串进 `check-all` 第八环**（2026-12-16 起，与 `sync-e2e.js` 同环）：早先不串的理由是"它依赖 node，八环里除组包外都不碰 node"，但 node 的位置本来就是配置项（`pack.config.json` 的 `nodeCandidates`），组包已经在用它，没有"多一个写死路径"的问题；而这条链一红就代表编辑器发不出站，只靠"想跑的时候跑"等于让它红着过夜。脚本放在组包之后——它要看 `editor\build\` 里装了什么。

**vm 垫片的坑**：脚本跑在 vm 自己的 realm 里，它的 `Error` 跟外面的不是同一个构造器，所以判据不能写 `e instanceof Error`（永远 false，等于这条判据白写），要看 `e && e.message`。

## 文件 ↔ 画布同步（`sync-e2e.js`）

```powershell
node tools\sync-e2e.js        # 9 项，全过 exit 0
node tools\sync-e2e.js -v     # 额外打印临时目录与逐项名称
```

需求是用户的一句话："点了保存文件要更新；在外面改了文件，界面要跟着刷新。"这两句听上去是两件事，落到代码里其实是同一件事的两个方向，收在**"当前工程文件"**这一个概念上：保存不再是"每次都弹另存为、存完就忘"，而是记住那个路径，之后按保存就写回它；同时盯着这个路径，外面改了就重画布。

**为什么不用 `fs.watch`**：Rider、VS Code 这类编辑器保存一次是"写临时文件 → rename 覆盖"，监听句柄挂在旧 inode 上，第一次能收到，之后**再也不响**——这种失效不报错，只是悄悄不刷新，比一眼就红的错更难查。改成 `statSync` 取 `mtime + size` 轮询（默认 800 ms）：原子保存、删了重建、换成别的工具写，只要文件真的变了就逃不掉；代价是最多 800 ms 的延迟。

**怎么防止自己写的把自己刷一遍**：轮询发现自己刚写进去的那份，就吸收掉这一次。原来用"写入后 2 个间隔内不回放"的时间窗，有两个洞——用户存完立刻在外面改会被当成自己写的（漏检），慢写盘落在窗口外又会自己刷一遍（误判）。现在记的是**上次写进去的正文**，逐字比对，比时间窗准；而且这个记录在"回调过一次外部改动"后立刻作废，否则"在外面把文件改回上次保存的原样"会被误吃（画布停在中间那一版上）。

**冲突怎么办**：画布上有没保存的改动时不自动覆盖，摆一条提示让用户选「载入磁盘版 / 保留画布」；磁盘那份解析失败（语法错、缺 `root`）时**一个节点都不动**，只在状态栏报原因。工程被一份坏 JSON 冲掉，比晚刷新几秒糟得多。

| 判据 | 咬什么 |
| --- | --- |
| 写盘 | 按路径直写，落盘内容与传入**逐字**一致，当前文件跟着换 |
| 读回 | 按路径读回原文，并认成当前文件 |
| 防回环 | 自己写了两次，轮询一次都不许回调 |
| 外部改动 | 回调**恰好一次**，内容是新的那份，路径对 |
| 原子保存 | 写 `.tmp` 再 `rename` 也要检出（`fs.watch` 在这条路上会静默失效） |
| 文件消失 | 中途删掉不许抛、不许误报；写回来能重新检出 |
| 停表 | `unwatch()` 之后外部再改，一次都不许回调 |
| 同内容回流 | 外部把文件改回上次保存的原样，也要刷新（吸附只吃一次） |
| 读不到 | `openAt` 给 `null` 而不是抛（路径写错不该把编辑器拖崩） |

判据用 node + vm 加载 `editor\` 里真实的 `main.js`，`fs` 是真的，落盘目录是 `%TEMP%\yrui-sync-e2e`，轮询压到 120 ms 加速，跑完删掉。**不为它单独起 nw.js**：同步这条链里没有一行 nw API，能测的部分全在壳之外。

**vm 里没有计时器**：`vm.runInNewContext` 的新 context 只有 JS 内置对象，`setInterval` / `clearInterval` 是宿主提供的，必须显式递进去（`publish-e2e.js` 用不到所以没暴露，这一条是新踩的）。

## 编辑器打包（`nw-pack.ps1`）

```powershell
powershell -File tools\nw-pack.ps1 -DryRun          # 只核输入、报计划，不动文件
powershell -File tools\nw-pack.ps1 -FetchRuntime   # 运行时没装时按 SOURCES.md 的版本下载（约 215 MB，可续传）
powershell -File tools\nw-pack.ps1                 # 正式打
```

产物在 `editor\build\`（`.gitignore` 排除）：改名后的 `YRUI编辑器.exe`、旁边的 `package.nw`（编辑器 16 片 +
`vendor\ace`、截图、品牌图标三整个目录 + `src\` MIT 运行时，共 **80 项**）、以及
`YRUI编辑器-1.0.0-win-x64.zip` 整包（约 215 MB）。

**清单与产品信息全在 `tools\pack.config.json` 的 `editor` 段**：`appFiles` 是逐片白名单，`dirs` 是整目录搬的
（`vendor` / `shots` / `brand`），`srcFromRoot` 是仓库根的运行时目录，`exeName` / `productName` / `copyright` /
`nwVersion` / `rceditUrl` / 输出目录也都在那儿。脚本里不留第二份，运维改配置就能换名字、换版本、加文件；
命令行参数仍然优先（`-OutDir` 之类临时改一次用）。

**漏登记的报错发生在用户打开编辑器那一刻**：白名单少一片，打包不报错、判据页不报错、十环也不报错，是
`ED.layersDock is not a function` 整条初始化断掉。这一轮 `prefs.js` / `layers-dock.js` 就这么漏进包过。
所以有了 `tools\pack-manifest.ps1`：拿 `canvas.html` 里点名的每个本地文件去对白名单，**凡事前咬住**——
它既被 `nw-pack.ps1` 当前置条件（`-DryRun` 也咬），也是十环里「文档数据」那一环的第一步。

```powershell
powershell -File tools\pack-manifest.ps1           # 登记 16 片、入口引用 11 处、整目录 3 个 —— 齐全
powershell -File tools\pack-manifest.ps1 -Quiet    # 只吐结论；不齐时仍把漏的都列出来，退出码 1
```

四类判定：入口文件在不在、登记的每片是否真在盘上、入口引用的本地文件是否都登记、整目录与 `src\` 是否都在。
外链、`?v=1` 查询串、`vendor/`·`shots/`·`brand/` 前缀、`../src/` 前缀会自动跳过，不用往白名单里塞。

四个实现取舍：

1. **只改 exe 的名字，不动 dll**。`nw.exe` 是入口壳，改名后照旧加载同目录的 `nw.dll`；连 `nw.dll`、`locales\` 一起改名属于自找麻烦。
2. **图标与版本信息交给 rcedit**（PE 资源改写）。手搓 PE 资源目录能写，但两百行只为改一张图，不值；rcedit 放 `%LOCALAPPDATA%\yrui-tools\`，不进仓库、不给用户分发。
3. **包内保持 `editor\` 与 `src\` 的上下级关系**。`canvas.html` 里全是 `../src/xxx` 这种相对路径，摊平到根目录就全断；所以包内是 `package.json`（main 指到 `editor/canvas.html`）+ `editor\` + `src\`。
4. **下载带 `-C -` 续传**。`dl.nwjs.io` 国内慢得离谱（单连接实测 0.6～6 MB/分），断了从头再来会把人逼疯；急的时候 12 路 `curl -r` 分段并发能到 30 MB/分。

打包路上踩到三个坑，都写进脚本注释了：

| 坑 | 表现 | 正解 |
|---|---|---|
| 包名 | 应用包叫 `package.nw.zip` 时窗口停在标题 `nw.js`、白屏 | nw.js 只认**没有扩展名**的 `package.nw`（内容是 zip） |
| 条目分隔符 | 叫对了名，却报 `ERR_FILE_NOT_FOUND`，地址栏是 `chrome-extension://<id>/editor/canvas.html` | PS 5.1 的 `Compress-Archive` 与 .NET Framework 的 `ZipFile::CreateFromDirectory` 都写反斜杠；只有 .NET Core 写正斜杠 → 逐条 `CreateEntryFromFile` 自己写 `/` |
| 目录锁 | 重打时 `Remove-Item $out` 报"正被另一进程使用" | 上次试跑的编辑器还有残留进程（`YRUI编辑器` / `nw`），先 `Stop-Process` |

版本号、产品名、公司名、版权都从 `editor\package.json`、`tools\pack.config.json` 的 `editor` 段与脚本参数取，
不写死在代码里；换一版改配置一处即可。

### 两个必须一起改的地方

打包按**文件名白名单**复制 `editor\*.js`，清单在 `tools\pack.config.json` 的 `editor.appFiles`。原来它是写在
`nw-pack.ps1` 里的 `$appFiles`，挪进配置的理由与上面"配置放配置文件"那条一致：这类"运维要跟着加一行"的东西
不该钉在脚本里。加文件时改两处——`appFiles` 与 `editor\canvas.html` 的 `<script src>`，然后跑一次
`tools\pack-manifest.ps1`，绿了才算登记完（它会把"引用了没登记""登记了盘上没有"分别列出来）。

`editor.dirs` 里的三个目录是 `Copy-Item -Recurse` 整目录搬：`vendor`（Ace）、`shots`（帮助页截图）、
`brand`（品牌图标）。**`brand` 必须整目录搬、不能只搬那个 `.ico`**：包内 `package.json` 的 `window.icon` 指
`editor/brand/icon-256.png`，早先只搬 ico，于是窗口图标静默退回 nw 的默认图标——不报错、也不白屏，只是
"看着不像自己的软件"。现在包里 `brand\` 八件齐（16/24/32/48/64/128/256 与 ico）。

查包对不对别靠猜，直接看条目：

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::OpenRead('E:\2027\YRUI\editor\build\package.nw').Entries |
  Where-Object { $_.FullName -like '*vendor*' -or $_.Name -eq 'code-panel.js' } | Select-Object FullName, Length
```

## 代码抽屉与 `editor\vendor\`（第三方怎么进仓库）

编辑器底部那条代码抽屉用 Ace（`ace-builds@1.45.2`，BSD-3-Clause），放在 `editor\vendor\ace\`，不进 `src\`、不算运行时预算——它是本地辅助工具，唯一的上限是别让仓库无谓变大。四条约定：

1. **是第三方就走登记通道**：`editor\vendor\SOURCES.md` 逐文件记版本 / 许可 / 用途 / 字节 / sha256，`check-license.ps1` 的 `Test-VendorRoot()` 对根 `vendor\` 与 `editor\vendor\` 各跑一遍，白名单 `MIT|ISC|0BSD|BSD|Apache-2.0|CC0|OFL`、黑名单 `GPL/AGPL/LGPL`，字节与 sha256 对不上就红。
2. **三条门禁都要排除它**，理由各不相同：风格与许可的 `excludeDirs` 加 `editor\vendor`（min 单行几十万字符会爆行长、BSD 文件头会报"出现 BSD"）；`check-global.config.json` 的 `scan.exclude` 加它（`ace.js` 自带 CDN 兜底地址，会把 G1「零外部请求」咬红——那是编辑器自己的资产，不是页面在发请求）。
3. **Ace 用静态 `<script>` 引入**，不要动态插。nw 的 `chrome-extension://` 下 `createElement('script')` 既不 `onload` 也不 `onerror`，抽屉展开后一片空白、控制台干净得像没事。
4. **换版本要连 sha256 一起改**，`SOURCES.md` 里那六个格子是一体的。

抽屉本身的三条守则（敲字不重画 / 语法错不覆盖 / 撤销不打架）写在 `editor\code-panel.js` 文件头，改之前先读。

## 真 Gecko 门禁（`gecko-gate.ps1`）

框架要对齐 APP 的 GeckoView 152 壳，光在 Edge 上绿不算数，得让真 Gecko 跑一遍同一份样式表与组件脚本。

```powershell
powershell -File tools\gecko-gate.ps1                  # 出图到 docs\img\gecko-gate.png
powershell -File tools\gecko-gate.ps1 -Width 1280 -Height 800
```

Firefox 的 `--screenshot` **只在 load 之后拍一次，没有"再等 N 毫秒"的开关**（不像 Edge 的 `--virtual-time-budget`）。所以 `dev\gecko-gate.html` 的 10 条断言全部**同步**做完、load 之前就把结论写进 DOM，静态快照里读得到"全部通过 / 共 10 项"。异步的 693 项仍在 Edge 侧跑。

判定走两条腿：

1. **真 Gecko**：本脚本出图，结论在图上那行字（内核 rv、18 个控件是否全注册、样式表是否解析、现代 CSS/JS 是否齐、`PointerEvent`/`elementFromPoint` 在不在——编辑器拖拽全指望这两个）。
2. **Edge 自动回归**：同一页在 `selftest.config.json` 里登记为 `?any=1`，把"必须跑在 Gecko 上"这条放宽，其余 9 条进一键自检，断了会红。

浏览器路径从 `editor\shell.config.json` 的 `browsers.firefox` 取，**字符串或候选数组都认**（按顺序挑第一个存在的）：这台机器塞 D 盘、那台在 Program Files，不用改代码。

## 六档尺寸回归（`six-baseline.ps1`）

截图管"看着对不对"，这个管"数字有没有变"。`docs\项目目标.md` 验收口径 2 要求六档逐一核对列数 / 行数 / 分页数 / 任务栏高度，以前基线里那几列是 `null`，等于空转。

```powershell
powershell -File tools\six-baseline.ps1            # 量一遍 + 跟基线比（有差退出 1）
powershell -File tools\six-baseline.ps1 -Record    # 量一遍 + 回填基线（形态真变了才用）
powershell -File tools\six-baseline.ps1 -Show      # 只打印
```

链路：`six-baseline.ps1`（命令行与比对）→ `six-baseline.js`（手写 marionette 客户端）→ `dev\six-baseline.html`（量尺）→ `dev\mobile-six.html`（样张：6 列 60 行、每页 20、任务栏）。

三个坑：

1. **不装 Playwright**。它的 Firefox 引擎底层就是 marionette——同一套协议，装它要拽上百兆浏览器。手写一个长度前缀 JSON 的客户端（TCP 2828）就能 `WebDriver:NewSession` / `Navigate` / `ExecuteScript`。
2. **无头 Firefox 的窗口有最小宽度**（实测传 375 得到 500），手机档根本设不进去。所以样张装在**精确尺寸的 iframe** 里量，媒体查询照样按框宽生效。`file://` 下父子页不同源，数字靠 `postMessage` 递出来，父页不去读 `contentWindow`。
3. **marionette 的响应是 `[1, id, error, result]`**，结果在**第 4 个元素**。按 `msg[2]` 取会一直拿到 `null`，表现为"六档全没量到"——第一次就这么栽的。另外同一页里连换 iframe 地址，第二档起拿不到回报，干脆**每档整页重开一次**，慢几百毫秒但不会假阴性。

客户端已抽到 `tools\marionette.js`（`launch` / `sleep` / `pickFirefox`），六档与触屏两件量具共用一份，别再各写一套。

## 触屏门禁（`touch-check.ps1`）

验收口径 4：`:hover` 被屏蔽的环境下，圆点、小条、窗口控件仍要有反馈。桌面看不出来的东西，得有一台"假手机"盯着。

```powershell
powershell -File tools\touch-check.ps1              # 跑 18 项（有项不过退出 1）
powershell -File tools\touch-check.ps1 -Shot a.png  # 顺手截一张清单配图
```

链路：`touch-check.ps1` → `touch-check.js`（起无头 Firefox 带触屏首选项）→ `dev\touch-test.html`（18 项断言，回报 `window.__touch()`）。

两个坑：

1. **触屏首选项是位标志**，`1` 粗指针、`2` 精指针、`4` 有悬停；鼠标 `6`、手机 `1`。写 `0` 是"没有指针"（`pointer: none`），`(pointer: coarse)` 照样不匹配，还会连带控件高度抬不起来。
2. **首选项必须在启动前写进 profile 的 `user.js`**。会话建立时塞 `moz:firefoxOptions.prefs` 是 geckodriver 干的活，marionette 自己不理，静默不生效——会误以为"模拟成功了"。

## 图标（`make-icon.ps1`）

```powershell
powershell -File tools\make-icon.ps1        # 读 editor\icon.svg → editor\brand\
```

产物：`icon-16/24/32/48/64/128/256.png`（透明底）+ `yrui-editor.ico`（7 个尺寸一个文件）。两个实现取舍：

1. **光栅化借 Edge 无头截图**，`--screenshot` 必须给绝对路径，透明底靠 `--default-background-color=00000000`；SVG 由浏览器按目标像素重绘，不是放大位图。
2. **小尺寸走精简版**：`< 32 px` 时自动剔掉外框与四个把手、笔画 21 → 27。16 px 下那些细节只会糊成噪点，笔画得顶上去才认得出是"Y"。
3. **ICO 直接装 PNG 段**（Vista 起支持），不引第三方库，`BinaryWriter` 拼 22 字节头 + 目录项即可。

## 测试数据（`make-fixtures.ps1`）

`docs\测试与数据.md` 定的双通路：http 下测试页 `fetch` 取 `.json`，`file://` 下 `fetch` 被 CORS 拦掉，所以每份 fixture 旁边要有一份 `.json.js`（`YR_FIXTURES['id'] = {...}`）。两份文件**绝不许手工维护**，都由本脚本从 json 派生。

```powershell
# 改了 testdata\ 下任何 json 之后跑一次：生成 .json.js + index.json + index.json.js
powershell -File tools\make-fixtures.ps1

# 只检查是否同步（CI 用），不同步返回 1
powershell -File tools\make-fixtures.ps1 -Check
```

顺手校验三件事，任一不满足就返回 1：`id` 字段必须等于路径点分名（`grid/multi-page.json` → `grid.multi-page`）、必须有 `schema`、`index.json` 必须与目录一致。

**换行归一化**：生成物一律按 LF 落盘，`-Check` 比对前两边都 `CRLF → LF`，`index.json` 的 `bytes` 也按 LF 归一化后的 UTF-8 字节数算。不这么做，开发机（CRLF 检出）与 CI（`eol=lf` 检出）会得出两个结论——2026-12-15 CI 首轮就红在这上面，连红两轮。验证姿势：`git clone` 到临时目录跑 `-Check`，干净克隆就是 CI 的检出形态。

两个实现取舍：

1. **内嵌原始 json 文本，不重新序列化。** 省掉大文件的解析与重排，中文也不会被转成 `\uXXXX`；`huge.json` 1.1 MB，这一步省得实在。
2. **`-Check` 不比字节数比 id 集合。** `index.json` 里带着 `bytes`（给人看体量），但比对只认 `id:bytes` 拼串，避免时间戳类字段让每次跑都"不同步"。

测试页入口：`tests\runner.html`（`?run=1` 全跑、`?run=1&report=1` 出全量报告给 CI 抓 `data-test`）。

## 性能门禁（`bench.ps1`）

`docs\性能基线.md` 第六节定的是"不许拍脑袋"，6.1 定的是一条硬门禁：与基线比，指标劣化超阈值就是失败。本脚本是执行者：无头打开 `dev\perf-probe.html` 的各场景，从结果表按指标名取值，写一份流水，再与基线逐项比。

```powershell
# 采一次当基线（发版时用，会改 tools\bench-baseline.json，改动要写进提交说明）
powershell -File tools\bench.ps1 -Update

# 与基线比，劣化超阈值返回 1（可串进 CI）
powershell -File tools\bench.ps1

# 换一份基线比对（试跑、或跟另一台机器的基线比）
powershell -File tools\bench.ps1 -Baseline 'D:\baseline.json'

# 少打几行
powershell -File tools\bench.ps1 -Quiet
```

配置全在 `tools\bench.config.json`：场景列表、采样时长、`repeats`（每场景采样几次）、`gateKeys`（哪些指标进门槛，逐条带 `rel` 相对容差与 `abs` 绝对容差）、`ignoreKeys`（只记录不判定）、基线路径、输出目录、全局 `regress`。浏览器路径与公共参数复用 `shot.config.json`，不重复维护。

产物：历史流水写 `bench-out\YYYYMMDD-HHmmss.json`（`.gitignore` 已排除）；**基线入仓**在 `tools\bench-baseline.json`，这样基线改动能在 diff 与评审里看见——原文档写的 `bench-out\baseline.json` 与 `.gitignore` 冲突，按"基线必须可评审"改成放 `tools\` 下。

四条设计取舍，别改回去：

1. **每场景采 3 次取最优，不是"多跑几次取平均"。** 2026-12-15 实测：同一份代码连跑三次「grid 首屏」是 22.0 / 22.4 / 30.8 ms，换一版（改动根本不在首屏路径上）是 23.5 / 24.6 / 34.9 ms，两版分布完全重叠。取平均只会把噪声照抄进基线，取最优才回答"这套代码能做到多快"；真劣化时最优值一样抬高，漏判不了。合并规则：耗时类（原值带 `ms`）取最小、CLS 取最大、其余取首次值。
2. **帧类指标不进无头门禁。** 无头与后台标签页把 `requestAnimationFrame` 掐到每秒一两帧，平均/掉帧率算出来是噪声，进门禁就是天天红。它们在配置里列进 `ignoreKeys`，输出里带 `·` 只记录；帧耗时只能在前后台真机上量。
3. **`abs` 绝对容差不是放水。** 无头下 FCP/LCP 对齐到帧，84→92 就是一次抖动；主题切换本身 0.1 ms 级，10% 才 0.01 ms，比计时器分辨率还小。两个容差**都超**才判失败，具体数值在配置里可调。
4. **结果表的行必须稳定。** 探针在拿不到帧时也照样输出那几行（值记 `-1` 显示"未采到"），否则同一页两次 dump 出的行数不同，比对会退化成"新增/缺失"的噪声。

## 风格自检的豁免机制（两层底座 + 语义自证 + 行内逃生口）

逐行正则 18 条默认对 `src\` 下所有 `.js` / `.css` 生效，只有两处按职责豁免，且写死在脚本里、不可配置：

| 文件 | 豁免规则 | 理由 |
|---|---|---|
| `src\skin\skin.css` | CSS01 颜色 / CSS02 rgb / CSS03 hsl / CSS04 px | 令牌的定义处。颜色与基础 px 只能出现在这里，否则 `var(--yr-*)` 无从定义 |
| `src\core\core.css` | CSS06 全局选择器 | 重置层。`*` / `html` / `body` 的重置就是它的工作 |

控件 CSS（`src\<control>\*.css`）一条都不豁免。**不许把令牌往控件 CSS 里挪来"绕过"检查。**

### 语义校验（JS09–JS13）：能自证就放行

原来 `localStorage`（JS09）和 `innerHTML =`（JS10）只是"命中就提示、要人看一眼"。现在改成看**表达式本身能不能证明安全**，白名单在 `tools\check-style.config.json`：

| 落点 | 自动放行的条件 | 不放行时 |
|---|---|---|
| JS09 `localStorage/sessionStorage` | 键前缀在 `storageKeys.allow` 里（现为 `yr-theme` / `yr-fscale` / `yr-palette` / `yrui.grid.`，即 `skin.js` 里 `KEY_*` 的真实值） | 报违规，先登记用途或行内写 `yr-style-ok JS09 + 理由` |
| JS10 `innerHTML =` | 模板插值全部过 `esc()`；拼接每段是字面量或 `esc()` 结果；纯字面量 | 同上（JS10） |
| JS11 `insertAdjacentHTML(pos, html)` | 同 JS10 | 同上 |
| JS12 `outerHTML =` | 同 JS10 | 同上 |
| JS13 `iframe.srcdoc =` | 同 JS10 | 同上 |

`esc()` 的具体函数名（`esc` / `escHtml` / `UI.util.esc` / `util.esc`）也在配置里，加新别名改 `esc.names` 即可。多行模板会一直读到括号引号收口，最多 `maxExprLines`（默认 24）行。

跑完会多打一行：`语义校验：HTML 写入点与本地存储 N 处（自证 X / 人工登记 Y）`。**Y 涨了就说明又多了人工豁免，要复盘。**

### 皮肤档位契约（SKIN01）：CSS 与 API 不许各写一套

`skin.css` 的缩放档位是三条选择器（`[data-yr-fscale="110"]`、`[data-yr-fscale="120"]`、`[data-yr-fscale="130"]`，100 是默认档不写属性），`skin.js` 里是 `FSCALES = [100, 110, 120, 130]`。这两处**必须同一套值**，脚本每次跑都从两边提值比对，并打一行：

```
皮肤档位契约：skin.css 与 skin.js 同为 3 档（110,120,130，另加默认 100）
```

**为什么要设这条**：2026-12-16 出现过一次真实故障——预览页把档位写成 `1.1 / 1.2 / 1.3`（乘数），而选择器只认百分数整数，于是三个缩放档点了毫无反应、页面不报任何错，只有人肉眼发现"点了没变"。这类"两处各写一套枚举"的错误不会触发任何异常，只能靠契约钉住。CSS 少一档、JS 多一档、或有人再引入小数写法，这里立刻红。

第三类是行内逃生口：某一行确实必须破例时，在该行写上 `yr-style-ok <规则号> <理由>`（如 `// yr-style-ok JS09 仅存主题`）。用在 `innerHTML` 只喂常量表、存储键由调用方传入这类"规则无法自证"的地方；没有理由的逃生口，评审时按违规处理。

## 可读性门禁（`check-a11y.ps1`）

静态算，不开浏览器：读 `src\skin\skin.css` 里 `:root`（亮色）与 `[data-yr-theme="dark"]`（暗色）两个块的 `--yr-color-*` 声明，`var()` 会顺着解析，然后按 WCAG 相对亮度算对比度。

- 判定分两级，都写在 `check-a11y.config.json`：**正文 4.5:1**（低于它但 ≥3 → 记「仅够大字号」，黄字提示）、**大字号底线 3:1**（低于它 → 红字失败、退出码 1）。这条两级线是承认"状态徽标用小字但字重加粗"这种既有用法，不是放宽标准。
- 要比哪些配色也是配置：`label` + `fg` + `bg`，现在 11 对（正文/次文/链接/主按钮文字/三组状态色压自身弱底）。加一对不用改脚本。
- 暗色块里直接写 `#000` / `#fff` 也报错（刺眼，`皮肤与令牌.md` 第六节）。
- 只算令牌声明值：半透明叠色、渐变、遮罩压在别的东西上都不在范围内，那类只能靠人眼。
- **已进默认八环**（2026-12-16 起，此前挂在 `-All` 下）：纯静态、开一次约 1.9 s，改配色、改文案、动令牌都必须过它——它首跑就抓出过"暗色主按钮文字只有 2.82:1"这种真硬伤，挂在可选开关下等于让这条硬伤可以躺到发版。

配套的肉眼版是 `dev\skin-preview.html`：色块 + 文字层级 + 状态色 + 间距/圆角/阴影 + 页内对比度表，切主题与缩放当场变。

## 一键闭源（`close-source.ps1`）

`docs\许可与闭源.md` 第四节写了"真要闭源时的落地顺序"，这里把它变成可执行的一步，但**默认一步都不走**。

```
powershell -File tools\close-source.ps1                 演练：只打印会改哪几份、改成什么样
powershell -File tools\close-source.ps1 -Check          现在到底是 MIT 态、商业态，还是半改
powershell -File tools\close-source.ps1 -Apply -Yes     真改盘（LICENSE + 21 份源码头 + NOTICE + 门禁配置）
powershell -File tools\close-source.ps1 -Restore -Yes   从最近一次备份还原
```

为什么默认只演练：它改的是**对外授权口径**，误跑一次就得对着 21 个源码头改回来。所以 `-Apply` 要过四道闸，缺一道就红：

1. 必须显式 `-Yes`（没人手一抖就落地）；
2. 工作区必须干净（闭源改动要能和"之前的 MIT 版本"干净分开）；
3. 本地必须有冻结 tag（默认 `v1.0-mit`）——没有它，LICENSE 里"该版本及之前仍 MIT"这句话就没有对象；
4. 当前必须是干净的 MIT 态；半改状态一律拦下，不让在半改之上再糊一层。

改动内容按固定顺序：`LICENSE` 换商业全文 → 21 份源码文件的 `@license` 行换口径（保留原对齐空格）→ 新建 `NOTICE` → 改 `check-license.config.json` 的 `licenseTitle` 与 `controlLicenseMustContain`。最后这一步是关键：**门禁跟着许可口径换，而不是"一闭源就必然红，然后被人绕过"**——一个必然失败的检查等于没有检查。

写盘前自动备份所有涉及的文件（含"原本不存在"这个事实）到 `.git\close-source-backup\<yyyyMMdd-HHmmss>\`，同目录一份 `manifest.json`；`-Restore` 就是照它反向走一遍：改过的还原、新建的删掉。`-Apply` 成功后写 `tools\close-source.report.json`，逐份记录改前改后的 `@license` 行，这份报告**是审计凭据，不要删**（回滚靠备份，追溯靠报告）。

脚本不替人做的三件事，它会在结尾打出来：跑 `check-license.ps1` 与 `check-all.ps1` 确认新口径下是绿的、更新 README 顶部授权标注与版本文档、提交并打新 tag（tag 说明要写明"自本版本起 `src\` 不再按 MIT 授权"）。

## 公开面去敏（`check-license.ps1` 第 6 节）

`docs\` 与根目录的 md 随仓库开源，所以"作者本机的东西"不能留在里面。这一节咬三类**零误报**的痕迹，扫 `docs\*.md` 与根 `*.md`：

| 判据 | 抓什么 | 改成什么 |
| --- | --- | --- |
| `PUB01` | 工程盘路径（`E:` 盘） | `本仓库根\…`，或外部参考件的工程代称（`V30 工程`、`CrossUI 参考仓库`） |
| `PUB02` | 计算机名（`DESKTOP-XXXX`、`LAPTOP-XXXX`） | 删掉，或写"本机" |
| `PUB03` | 内网 IP（`10.x`、`192.168.x`、`172.16–31.x`） | 写 `127.0.0.1` 或直接删（本文档里的 `tools\marionette.js` 就是回环，放行） |

规则与扫描范围在 `check-license.config.json` 的 `pubScan` / `pubForbid` 里，不在脚本里——换台机器、换个盘符只改配置。

**为什么只咬这三类**：`C:\Program Files`、`C:\nodejs`、`D:\nodejs` 是文档里讲"别写死绝对路径""别把 node 装到 D 盘"的必要举例，一刀切拦掉会让门禁变成"必然红，然后被绕过"。同理，`E:\out`、`D:\out` 这类模拟数据留在 `dev\` 里不扫。

**正则的坑**：第一版 PUB01 写成 `[Ee]:[\\/]`，跑出来 70 项红——全是 `file://` 里的 `e:/`。改成 `(?<![A-Za-z])[Ee]:[\\/]`（前面不许是字母）才对。任何"匹配盘符"的正则都要先过这一关，否则满仓 `file://` 全中。

## 公开面配图（`check-license.ps1` 第 6b 节）

同一批 md 里 `![](docs/img/xxx.png)` 这类相对引用，逐张对文件是否存在。**破图不会让任何门禁红**：md 里写着、文件不在，GitHub 首页就是一块碎图，本地 markdown 预览也看不出来（预览器静默留白）。

这条判据第一次跑就抓到一个真的：`README.md:122` 与 `README.zh-CN.md:117` 一起引着 `docs/img/grid-light.png`，而那份图在 `5c63a74`（清亮色对比度欠账）里被删掉、打算重截，README 没跟着改——从这个提交起首页一直是一块碎图。已按 `grid-dark.png` 同尺寸（1330×470）重截补齐。

引用基准是 md 自己所在的目录（markdown 的规矩），对不上再按仓库根试一次（README 里两种写法都出现过）；`http(s)://` 与 `#锚点` 跳过。反证：把图临时改名，门禁 `exit 1` 并精确报出两处引用。

验法与前几节一致：造一份 `docs\zz-probe-pub.md` 写上 `E:\…`、`DESKTOP-ABCD1234`、`192.168.1.10` 三个钩子，门禁必须一次报三条；删掉文件后回绿，耗时不变（2.3 s）。

## 启动器不写死（`check-all.ps1` / `check-license.ps1`）

有些机器 PATH 里没有 `powershell`、`git` 这两个命令（本机就踩到过：`The term 'powershell' is not recognized`），所以：

- `check-all.ps1` 依次找 `$PSHOME\powershell.exe` → `$PSHOME\pwsh.exe` → `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` → `Get-Command`；要指定就设环境变量 `YRUI_PS`。
- `check-license.ps1` 找 `git` 的顺序是 `YRUI_GIT` → `%ProgramFiles%\Git\{cmd,bin}\git.exe` → `%ProgramFiles(x86)%` → `Get-Command`；都没有就退回查 `.gitignore` 有没有排除 `dist\`，并打一条 `[--]` 说明，不硬失败。
- `pack.ps1` 同理，`pack.config.json` 的 `nodeCandidates` 里就带一条裸 `node` 走 PATH。

**原则**：工具位置属于"这台机器的环境"，属于配置；脚本里只留解析顺序。

## 三个坑（已在本机踩过）

1. **.ps1 必须存成带 BOM 的 UTF-8**。Windows PowerShell 5.1 默认按 ANSI(936) 读脚本，没有 BOM 时中文注释会变乱码，连引号都会被误判成语法错误，报一堆莫名其妙的 `Missing ')'`。改脚本时注意保持 BOM。
2. **读中文文本文件要显式指定 UTF-8**。`Get-Content` 在 5.1 下按系统代码页读，`LICENSE`、`SOURCES.md` 这类 UTF-8 无 BOM 的文件会读成乱码，导致"版权主体找不到"这种假失败。脚本里统一用 `[System.IO.File]::ReadAllLines($p, [Text.Encoding]::UTF8)`。
3. **5.1 的 `$Matches` 没有 `Index` / `Length`**。想拿"命中在第几列"必须用 `[regex]::Match($s, $pat)` 的 `.Index` / `.Length`；用 `-match` 再读 `$Matches.Index` 在 5.1 下取到 `$null`，等于从第 0 列切，切片位置会整体错位（语义校验第一版就这么错的：`el.innerHTML` 被从 `HTML` 处切开）。

## CI（`.github\workflows\gates.yml`）

已生效，徽章在 README 顶部。**这个文件不能用 PAT 推**：GitHub 要求 token 带 `workflow` scope，否则整次推送被拒（`refusing to allow a Personal Access Token to create or update workflow ... without workflow scope`），所以它是网页端新建的。改了要让 git 认账，得用带该权限的 token 或继续走网页端。

`main` 的 push / PR / 手动触发，跑在 `windows-latest`：

```
npm install --no-save terser esbuild   →  check-all.ps1（十环）
                                       →  make-fixtures.ps1 -Check
                                       →  gen-api.ps1 -Check
                                       →  dist\ 作为 artifact 存 7 天
```

十环进 CI 是白捡的：工作流里调的就是 `check-all.ps1`，默认口径一变，CI 跟着变，不用改工作流（也就绕开了"工作流只能用网页端改"这个坑）。代价是 runner 上多跑两条静态门禁、外加两条 node 判据，各 2 s 上下。

压缩器装在仓库根 `node_modules`，正好是 `pack.config.json` 里的相对候选，所以 CI 不必改配置。**`node` 那一项写成裸命令名**（`Get-Command` 按 PATH 找）：runner 上 Node 的位置与开发机不同，写死绝对路径等于把组包绑死在一台机器上。

两条刻意不进 CI：性能门禁（`bench.ps1`，受 runner 机型影响，发版前在固定机器上单独跑）、六档尺寸回归（要 Playwright 的 Firefox 引擎才贴近 GeckoView，等移动形态定稿再做）。

## 待办

- [x] 把上面几个脚本串成一个 `tools\check-all.ps1`（十环全绿才允许提交）
- [x] 现代性门禁 `check-modern.ps1`：IE 痕迹 / 多余前缀 / 特性版本对照壳内核，规则与版本表在 `check-modern.config.json`
- [ ] 性能门禁目前只接在 `bench.ps1` 里**手动/CI 调用**，还没串进 `check-all.ps1`：无头采集一轮要十几秒，日常十环不该为它变慢，发版前单独跑
- [x] `check-style.ps1` 的 JS09/JS10 从"只提示"升级成语义校验（插值过 `esc()` / 键前缀白名单自动放行，JS11–JS13 补齐 `insertAdjacentHTML`/`outerHTML`/`srcdoc` 三个同类落点），白名单落在 `check-style.config.json`
- [x] 可读性门禁 `check-a11y.ps1` + `dev\skin-preview.html`（令牌肉眼版），清出一处真硬伤：暗色主按钮文字只有 2.82:1
- [x] 可读性与全球化并进默认（六环 → 八环），并顺手把全球化门禁从 6.2 s 压到 2.0 s
- [x] **编辑器端到端进默认（2026-12-16）**：`publish-e2e.js` 与 `sync-e2e.js` 串成第八环，八环 → 九环（2026-12-18 编辑器出仓，这两条脚本随之离开，此环只剩文档校验，改名「文档数据」）
- [x] **类型声明进默认（2026-12-16）**：`check-dts.ps1` 作第十环，九环 → 十环。`tsc` 是外部工具，找不到时这一环记"跳过"（退出码 2），不算失败但会明着打出来
- [x] **组包提速（2026-12-16 已做）**：原来 50 份产物各起一次 terser/esbuild，整轮组包 55 s；改成 `packer\minify.js` 单进程批处理后 **8 s**，八环整轮 80 s → 24 s。做法与坑见下文"组包提速：单进程批处理"