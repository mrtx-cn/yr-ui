# Changelog

本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/)。格式参照 Keep a Changelog。

## [Unreleased]

### Changed
- `src\core\core.js`：**`UI.meta` 的类型映射补齐 `list` / `enum` / `color`**，并把 `options`（候选值）与 `min` / `max` / `unit`（数值范围与单位）跟着属性带出来。此前 `META_TYPE` 只认三种粗类型，其余一律落 `json`——`describe()` 里写了 `type:'list'` 的字符串清单、写了 `enum` 的枚举都会被面板当成 JSON 框，候选值还得面板运行时反问控件（第三节明写"不允许运行时才去查"）。现 18 个控件没人声明这三种，所以这次改映射零影响，纯属把接口缺口先堵上；`options` 字段每条属性都有（没候选值是 `null`），`min`/`max`/`unit` 有才带、不留空键。

- `src\table\grid.js`：**排序语言从写死 `zh-CN` 改成读宿主 `<html lang>`**（没写才回退），并把"每行调一次 `localeCompare(lang)`"换成**每次排序建一个 `Intl.Collator(lang, {numeric:true})`**——一万行下建 Collator 的次数差三个数量级，顺带让德语变音、瑞典语 `Ä` 这类词序按宿主语言走。验法：同一份数据在 `lang="sv"` 下 `Zebra` 排前（瑞典语 `Ä` 在 `Z` 之后），切 `lang="de"` 再排 `Äpfel` 排前。`grid` 52.21 → 52.5 左右，`full` 62.65 → 62.73。

### Fixed
- `src\table\grid.js`：**正文单元格截断补 `title`**（`全球化约定.md` 6.1 第二条）。做法不是渲染时每格挂属性（虚拟滚动下白花内存），而是宿主上一条 `mouseover`：量到 `scrollWidth > clientWidth`（真被裁）才把文本写进 `title`，没裁不挂。与表头那次的 `title` 兜底同一套口径。

### Added
- `UI.renew(inst, next)` + 18 个控件统一拿到 `update(nextProps)`：**第四节的生命周期约定从纸面落地**。16 个控件由 `UI.define` 在注册时补默认实现（`ctor.prototype.update = next => UI.renew(this, next)`），两个自己写。`renew` 五步：记焦点（宿主到焦点元素的**元素下标路径** + 输入框选区）→ 没显式改 `value` 就沿用当前值 → 宿主管一条捕获期 `yr:change` 拦截、更新期间整段静音 → `destroy()` 后按合并选项**重走一遍构造** → 按快照还回焦点与选区（结构变了就放弃）。**第 4 步第一版写错了**：只调 `mount()`，于是 pagebar / layout / tree 这几个"mount 建骨架 + 构造里再填一次"的控件留下一副空架子，自检页当场报"连更二十次宿主 8→0"——改成重新走构造才全绿，这条坑写进了文档。`dialog` 与 `tip` 自己写：对话框就地换标题/按钮/宽度/正文（它已经开在用户眼前，关了重开会打断人），提示只合并选项、正显示着按新文字重画（`bind()` 每次都 `addEventListener`，重绑会让监听越积越多）。判据 `dev\update-test.html` **70 项全过**，一键自检 **14 页 505 项**。体积：`core` 8.45 → **9.71**（预算 12），`tip` 按实修订 3.6 → **3.8**（实测 3.67），`full` 64.19 → **64.72** / 300。
- `editor\panel.js` + `dev\panel-test.html`：**属性面板生成器（E2 落地）**。两个工厂：`YR.ED.panel(host, meta, props, onChange)` 一条属性一行、七种类型各有编辑器（`string` 单行框 / `number` 数字框带 `min`/`max` 校验 / `boolean` 开关 / `enum` 下拉 / `color` 原生取色器 / `list` 一行一项 / `json` 多行框），`YR.ED.preview(host)` 用同一份运行时按节点渲染。四条硬口径：① **零手写**——面板里没有一句 `if (id === 'grid')`，18 个控件 + 1 个只为自检挂的演示件逐个比过"行数 = 属性条数"；② **只写 schema**——等于默认值就把这个键删掉，于是"改回原样"与"没改过"序列化一模一样；③ **不丢焦点**——改属性只动数据、面板不重排自己，行里的编辑控件始终是同一个节点（不是"重建后把焦点抢回来"）；换选中节点才整块重排；④ **非法值不落库**——数字超范围、JSON 语法错，行标红给原因、`props` 不动，绝不把 `'abc'` 悄悄写成 0。预览 `set()` 串行排队 + 代次号，连点两次不会叠两套控件。判据 `dev\panel-test.html` **26 项全过**，已进一键自检（**13 页 435 项**）。欠账照记：`update(nextProps)` 只有 `shell` 实现，其余 17 个控件仍是重建，所以预览里正在输入的控件会丢焦点——面板层不丢，控件层待补，不糊假增量。
- `UI.meta(id)` / `UI.metas()` / `UI.ids()` + 18 个控件的注册元数据：**编辑器属性面板的数据源落地**（`编辑器适配约定.md` 第三节从纸面变成接口）。注册时多传第三个参数——`title` / `group` / `icon` / `container` / `layout` / `slots` / `events` / `defs`；`props` 仍只由 `describe()` 派生，不另抄一份，翻成编辑器要的 `{key,label,type,default,defaultFrom,required,desc}`。三条取舍：① `label` 取描述首句（也可在 `describe()` 里直接给）；② `array`/`object`/`function` 与联合类型一律映射成 `json`——光看类型分不出"字符串列表"还是"列定义"，宁可给 JSON 编辑器也不猜错；③ **默认值不假装知道**：`defs` 里声明过的记 `defaultFrom:'declared'`，没声明的按类型给零值并记 `type`，面板据此提示"未声明"，不静默塞假值。现状：18 控件 / **114 条属性 / 104 条已声明**默认值 / `container` 与 `slots` 全对齐（`layout`、`tabs`、`dialog`、`shell` 四个容器）。判据 `dev\meta-test.html` 18 项（title 不是回退成 id、group 在五组内、props 键与 `describe()` 逐个对得上、每条都带 `options` 字段、类型落在七种内、事件不重名、纯数据可 JSON 往返、连调两次相同、未注册返回 null），已进 `selftest.ps1`；一键自检随之变成 **13 页 435 项全绿**。体积：三个控件因元数据小幅超预算，按"不许砍功能、按实修订"的既定政策上调——`tree` 9.5→**10**（实测 9.64）、`menu` 6.5→**7**（6.61）、`pagebar` 4.5→**4.9**（4.66），`full` 62.73 → **64.19** / 300。
- `tools\selftest.ps1` + `tools\selftest.config.json`：**页面自检一键盘**。仓库里 11 个自检页、**391 条断言**，以前得一页页手开、自己看页头那行字（触发参数还不一样：`?selftest=1` / `?run=1&report=1` / 不带参数自动跑）。现在一条 `powershell -File tools\selftest.ps1` 出表：`11 页、391 项断言`（fixture 76 / grid 94 / container 57 / form 45 / xss 23 / packer 23 / desk 21 / i18n 20 / api 13 / page 12 / core 7），有败项退出 1。判定只认配置里每页一条 `ok` 正则——**匹配到才算过**，没匹配到一律红并顺手捞最近的失败行（`有 N 项不过`、`✗…`、`Uncaught`），所以白屏、断言没跑完、正则写错都不会假绿；项数从页面现读不写死，加断言不用改脚本。`-Only '表格*'` 只跑一页，`-List` 只看清单。每页独立临时 profile + `Start-Process -Wait` 重定向到文件再读（无头模式复用运行中实例会让 `--virtual-time-budget` 失效，老坑见 `shot.ps1`）。能咬验过：加一条"绝不存在的绿句"的探针页 → `✗ 没找到"全过"那句` + `exit 1`，随即还原。**不串 `check-all`**（要起浏览器，一轮 20 秒上下，与 `bench`、`check-a11y` 同类）。
- `tools\check-all.ps1` 加 **`-All` / `-WithBench` 两个开关**：默认仍是六环（CI 与各文档的"六环"口径不动），`-All` 追加可读性门禁与全球化门禁（八环），`-WithBench` 再追加性能门禁（九环）。改配色、改文案、改排序这类容易伤到对比度/外链/时区的改动，一条 `-All` 就够了，不必记四个脚本名。实测 `-All` 八环全绿。
- `tools\check-global.ps1` + `tools\check-global.config.json`：**全球化门禁**（`全球化约定.md` 第四节的兑现）。四条规定静态查，只扫 `src\`（`dev\`/`tests\` 里的 `https://` 是样本串）：**G1 零外部请求**（出现的域名必须在 `urlAllow`，现只有 `www.w3.org`——SVG 命名空间）、**G2 相对路径**（CSS `url(/…)`）、**G3 无状态**（`document.cookie` / `sessionStorage` / `window.name =`）、**G4 时间只走 UTC**（裸 `getFullYear/getMonth/getDate/getHours/getMinutes/getSeconds/getDay` 与 `toLocale*`）。注释行整行跳过，例外按"文件 + 行内正则 + 理由"写进配置，脚本里不开口子。**首跑即 0 违规**（既有代码本来就守住了）；再用探针验过能咬：故意写 `cdn.example.com`、`url(/img/x.png)`、`document.cookie`、`getHours()`、`toLocaleDateString()` 五个点位，报到 5 处并 `exit 1`，同一行的 `www.w3.org` 命名空间正确放行。**不串 `check-all`**：并进去成七环，要动散在 6 个文档与 CI 工作流里的口径，等业主拍板（与 `check-a11y`、`bench` 同处理）。
- `tools\packer\packer.html` + `tools\pack.ps1`：**打包器页面接上源码与实测**（`组包规范.md` 14.5 三条待办全清）。① `-ExportControls` 从"只出 `controls.json`"变成出两份：`controls.json`（人看 / http 下 fetch）与 `controls.json.js`（`window.YR_PACKER_CONTROLS`，给"双击打开"用——`file://` 下 fetch 被 CORS 拦，与 `testdata\` 的双通路同构），且**每次跑 `pack.ps1` 都顺手重派生**，页面数据不可能落后于源码；② 派生时若 `dist\manifest.json` 在，把上次组包的 `gzipJs / gzipCss / minJs` 一并写进去，双击场景也有实测列（页面标注来源是"上次组包派生"还是"本次读到的 manifest"）；③ 每个控件挂 `↑N` 标签，悬停列出"依赖它的控件"——改内核前先看这一格；④ 体积列改两行：上行 gzip（实测优先、缺的用估算，并注明"实测 N / 估算 M"），下行灰字是源码里的压缩前预算。另支持把 `dist\manifest.json` 直接拖进页面读实测（`file://` 免服务器）。实测：双击打开即 21/21 项来自源码、默认选中 16 个控件合计 **71.4 KB gzip（全部实测）**。
- `dev\i18n-test.html` + `docs\img\i18n-test.png`：**全球化自检页**（`全球化约定.md` 第六节验收清单里能自动断言的五条，**20 项全过 + 3 条说明**）。① 伪本地化：伪文本生成器把原文套 `⟦!!! … !!!⟧` 并按原长补 `·` 到 **+40%**（德语/俄语实测膨胀幅度），样本喂进标签页标题、表格表头、对话框标题与按钮，逐格量 `scrollWidth ≤ clientWidth + 1`，标签条溢出要求 `overflow-x` 是 auto/scroll（设计就是横向滚动不换行）；② 缺键可见：`i18n.miss@1` 原样返回入参，再拼"当前语言 → en-US → 键名"最小回退链，断漏翻的键显示为键名；③ 排序走 `grid` 真实比较器（不另写一个）：中文拼音序 阿→李→王→张、数字混合 A1→A2→A10、空值不抛错；④ 零外部请求：11 个引用逐个断言本地，另看 `performance` 实际请求；⑤ 无绝对路径（子路径部署）。`?theme=light|dark` 与其它自检页同一套 query，对话框量完即关（模态遮罩会盖住整页）。**语言切换不刷新没验**——框架还没有 `t()` 运行时。顺带把 `grid` 排序语言写死 `zh-CN`、正文格截断无 `title` 两条欠账记进 `全球化约定.md` 6.1（未改，等业主定）。
- `tools\packer\packer.html`：**打包器页面自检**（`?selftest=1`，14.5 最后一条清空）。断的是页面自己的逻辑而不是控件：清单 id 唯一、依赖无悬空、必选三项齐全、三个预设引用的控件都存在、`grid` 闭包带齐 core/util/skin、最小包闭包正好等于必选集、排序分组单调、体积可算且非零、实测项 + 估算项 = 控件数、**体积优先取实测而不把预算当 gzip**、实测 gzip 不超源码预算、清空勾选后必选仍被并入、反查依赖覆盖全部依赖边、列表行数 = 控件数、锁定复选框数、产物是合法 JSON 且控件数 = 当前闭包、拖入 manifest 能覆盖实测值且不动预算（测完还原）、数据来源标注与实际项数一致、汇总数字与 `picks()` 同源。**项数一律从 `CONTROLS` 现算，不写死**（api 页曾因写死 336 红过一次，同一个坑不踩第二遍）。两种形态都验过：有派生清单 **23 项全过**；干净克隆（无 `controls.json.js`）**20 项过、2 项跳过**——没有实测数时那两条本就无从断言，页面上单列跳过、不混进通过数。自查首跑抓出一处自己写的错断言（拿默认 16 项的产物去比全选 21 项），改成比 `closure(picks())` 后全绿。不串 `check-all`（要起浏览器，与 `check-a11y`、`bench` 同类）。
- `src\form\upload.js`：**危险类型拦收**（`安全基线.md` 第九节最后一条空了半年的勾的兑现）。两条判据：① 扩展名黑名单 `exe scr com pif dll msi bat cmd ps1 vbs hta jar js mjs html htm xhtml svg sh`；② 内容类型嗅探 `x-ms(download|dos|i)` / `x-bat` / `x-sh` / `javascript` / `html`——专门抓"叫 `Photo.jpg`、浏览器嗅出来是网页"这种改扩展名的。命中默认拦下：框下打一行「“x.exe”是危险类型，已拦下」，`reject` 事件带 `reason:'danger'`；确实要收这类文件的业务加 `allowDanger: true`，文件放行但发 `yr:warn`，不静默。**体积一度超预算**（10.06 → 10.55，预算 10.5），先砍了正则里几个罕见后缀（`vbe` `jse` `wsf` `apk` 等）与提示文案，落到 10.49 / 3.07，预算未动、只余 0.01 KB——下次再往里加东西得先挪预算，不是硬挤。`dev\form-test.html` 加两项断言（拦下 + 理由 + 有提示；改扩展名的认得出、`allowDanger` 时发 warn），表单页 43 → **45 项全过**，全仓断言 234 → 236、`full` 62.39 → **62.62 KB**。
- `testdata\security\xss-cases.json` + `dev\editor-xss.html`：**XSS 样本集**（`安全基线.md` 2.2 与第九节那条一直空转的验收项的兑现）。此前 2.2 写着"净化器通过 `data\xss-cases.json` 样本集"，但那份文件根本不存在——清单勾了也等于没验。现在按现有 fixture 机制落在 `testdata\security\`（`cases` 数组形态，与 `expected\mobile-six.json` 同类，`tests\runner.html` 的 `cases` 分支直接认），23 条用例，形状是 `{id, title, input, forbid, keep}`：攻击串一类（`<img onerror>`、`<svg/onload>`、`javascript:` 里夹制表符与实体、`data:text/html`、MathML 夹带、`<base>` 劫持、`<iframe srcdoc>`、嵌套编码），正常富文本一类（`<ul>`、`<table colspan/rowspan>`、外链、`data:image` 头像）——后一类是防"净化器下手太重把内容也删了"的反向事故，光测"该删的删了"会一路往严里加白名单。自检页逐条 `setValue(input, true)` → `getValue()`，`forbid` 任一片段出现即失败、`keep` 任一片段丢失也失败，另加三条全局不变量（无 `on*` 属性、无脚本/框架/表单/媒体标签、无 `javascript:` 与内联 `style=`）。**首轮 23/23 全过**，说明现有白名单（`TAG` + `DROP` 整棵丢弃 + 只复制 `a[href,title]/img[src,alt]/td,th[colspan,rowspan]` + `safe()` 协议表）本身够严；截图 `docs\img\editor-xss.png`。样本经 `make-fixtures.ps1` 生成 `.json.js` 孪生并入 `index.json`（fixture 14 → **15** 份），`tests\runner.html` 全量报告随之变为 **15/15 份、通过 76、失败 0、人工 15**（`security.xss-cases` 贡献 4 项通过）。
- `tools\check-a11y.ps1` + `tools\check-a11y.config.json`：**可读性门禁**（`皮肤与令牌.md` 第十节最后一项的兑现）。静态算、不开浏览器：读 `src\skin\skin.css` 里 `:root`（亮色）与 `[data-yr-theme="dark"]`（暗色）两个块的 `--yr-color-*`，`var()` 顺着解析，按 WCAG 相对亮度算对比度，两主题各 11 对配色。判定两级：正文 4.5:1（低于它但 ≥3 记「仅够大字号」并黄字提示）、大字号底线 3:1（低于即失败、退出码 1）；暗色块里直接写 `#000`/`#fff` 也报。要比哪些配色、倍数值全在配置里，加一对不用改脚本。**首跑就抓出一处真硬伤**（见 Fixed 第一条），现在 22 对全过硬底线，最低 3.14:1，另 5 对只够大字号的欠账已记进 `皮肤与令牌.md` 第六节。目前**不串 `check-all`**：并进去就成七环，`六环` 的口径散在 6 个文档与 CI 工作流里（工作流还得走网页端改），要不要并等业主一句话。
- `dev\skin-preview.html` + `docs\img\skin-preview.png`：**皮肤令牌肉眼版**（第十节倒数第二项）。一页看全令牌——18 个颜色块（色块直接吃 `var(--yr-*)`，下注变量名与当前计算值）、文字层级、状态徽标、按钮态、间距/圆角/控件高/图标、三层阴影、动效位移演示，外加**页内对比度表**（同一份配对口径，切主题后现算现显示）。顶部可切亮/暗与 100/110/120/130% 缩放，选完记进 `yr-theme`/`yr-fscale`，与自检页共用同一套键。
- `src\skin\skin.css`：接上 RTL 的方向开关 `[dir="rtl"] { --yr-dir: -1; }`（`皮肤与令牌.md` 第八节第 2 条要求"`1.0.0` 只验接口在、写法对"，此前只有 `:root` 的默认值 `1`，取反规则没写，等于开关是假接的）。只接开关，不带任何 RTL 样式，1.2.0 的 `skin.rtl.css` 照旧只做方向翻转。
- `tools\check-style.ps1`：新增 **JS14**——HTML 字符串里出现 `style="…"` 即失败。CSP 基线里 `style-src 'self'` 没有 `unsafe-inline`，写进 HTML 的内联样式在页面上根本不生效，却常被当成"能生效的写法"抄来抄去；动态样式只能走 `el.style.width = …` 属性赋值。现库内 0 命中，用探针验过能命中。

- `tools\check-style.config.json` + `check-style.ps1` 的**语义校验（JS09–JS13）**：把原来"命中只提示、要人看一眼"的两类改成"表达式能自证就放行"。JS09 看存储键前缀是否在 `storageKeys.allow`（`yr-theme` / `yr-fscale` / `yr-palette` / `yrui.grid.`，前三个就是 `skin.js` 里 `KEY_THEME` / `KEY_FSCALE` / `KEY_PALETTE` 的真实值——第一版配置里写成 `yrui.theme` 这类臆造键，门禁永远命不中，已改回真实键），JS10–JS13 看 HTML 写入点——`innerHTML =`、`outerHTML =`、`insertAdjacentHTML(pos, html)`、`iframe.srcdoc =`，共 5 条。放行判据是表达式本身：模板插值全部过 `esc()`（别名表在配置里，`esc` / `escHtml` / `UI.util.esc` / `util.esc`）、字符串拼接每段是字面量或 `esc()` 结果、或纯字面量赋值；值来自变量或常量表的仍要行内 `yr-style-ok <规则号> + 理由`。多行模板会一直读到括号引号收口（上限 `maxExprLines`，默认 24），所以整段模板不用挤一行。**同时补上了 JS11–JS13 三个此前完全没有检查的同类落点**——以前 `insertAdjacentHTML` 能直接绕过 JS10。现库内 7 处命中：2 处自证（表格列宽的 `yrui.grid.` 前缀）、5 处人工登记（主题读写 4 处、图标常量表 2 处里的 `ICONS[name] || ''`）；跑完多打一行 `语义校验：… N 处（自证 X / 人工登记 Y）`，Y 涨了就是要复盘的地方。用假探针验过 7 种写法：拼接无 esc、模板无 esc、`insertAdjacentHTML`、`outerHTML`、`srcdoc`、非白名单存储键各报 1 条，拼接带 esc、单行模板带 esc、跨 5 行模板带 esc 全部放行。
- `docs\代码风格与命名.md` 第七节重写：禁止清单里"`innerHTML =` 后接接口数据 → 人工审 + 正则提示"这条落成 7.1（本地存储四类前缀表）、7.2（四个 HTML 写入点的放行/登记判据）、7.3（逃生口怎么写理由、命中数为什么要盯）；第九节自检表补 `check-style.config.json` 一行。

- `.github\workflows\gates.yml` + 两处 README 门禁徽章：**CI 落地**（`docs\开源准备.md` 第五节的兑现）。`main` 的 push / PR / 手动触发，`windows-latest` 上依次跑 `npm install --no-save terser esbuild` → `check-all.ps1` 六环 → `make-fixtures.ps1 -Check` → `gen-api.ps1 -Check`，`dist\` 无论红绿都存 artifact（7 天）。性能门禁与六档尺寸回归刻意不进 CI（前者受 runner 机型影响，后者要 Playwright 的 Firefox 引擎）。**踩到的坑**：当前 PAT 没有 `workflow` scope，`git push` 会把含该文件的整次推送拒掉（不只是这一个文件），改走网页端新建后本地 `git pull` 同步；以后改工作流同样需要带 `workflow` 权限的 token 或继续走网页端，已写进 `docs\开源准备.md` 与 `tools\README.md`。
- `tools\pack.ps1`：`Resolve-Tool` 补 PATH 回退——候选只写命令名（如 `node`）时走 `Get-Command`。CI 上 Node 装在 `C:\Program Files\nodejs`，别处机器又各不同，硬编码绝对路径等于把组包绑死在一台机器上；`pack.config.json` 的 `nodeCandidates` 因此加了裸 `node` 兜底。实测把候选只留 `node` 后 `pack -Only lite` 仍出 8.11 KB gzip（压缩真的走了 PATH 里的 node）。
- `tools\check-modern.ps1` + `tools\check-modern.config.json`：**现代性门禁**（`docs\许可合规与浏览器基线.md` 第二节的兑现，串进 `check-all` 第三环）。三件事：① 禁用痕迹——`X-UA-Compatible`、`<!--[if`、`-ms-` 前缀、`attachEvent` / `document.all` / `MSIE` 嗅探、`jquery` / `core-js` / `regeneratorRuntime` / `__babel`；② 前缀死代码——`-webkit-` / `-moz-` 只留确实无标准等价物的（`::-webkit-scrollbar`、`-webkit-text-size-adjust`、字形平滑共 5 处登记放行），其余在 Firefox 里就是死代码；③ 特性版本表——把源码用到的 CSS / JS 特性对上 Firefox 最低版本，高于壳内核（152）报错，标 `unsupported` 的直接报错（**View Transitions 属于这一类**，正是第二节 2.4 要防的事）。壳内核版本、规则、例外（文件 + 行内正则 + 理由）、两张版本表全在配置里，换内核只改配置。按行匹配并跳过注释行——按整文件跑正则时 `var(--yr-color-mask)` 会被 `mask:` 误命中，改逐行后误报归零。实测：9 项特性在用（最高 `color-mix()` 要 Firefox 113）、例外 5 处、0 违规；用假探针（`-ms-overflow-style` + `view-transition-name`）验过能正确报 2 处并返回 1。
- `tools\check-ext.ps1` + `tools\check-ext.config.json`：**扩展点门禁**（`docs\扩展接口约定.md` 第一节那条"只能经 ext() 取实现"的纪律，串进 `check-all`（现第四环））。六条规则：R1 文档第二节白名单 ↔ `src\core\util.js` 的 `UI._def(...)` 双向一致；R2 `_def` 只许在默认实现文件里；R3 `ext('id')` 的 id 必须在白名单内；R4 每个扩展点至少一处真实取用（暂时没消费方的在 `unusedOk` 写理由，接上后过期登记也报红）；R5 除默认实现文件外不许直调 `console.*`；R6 `fetch(` / `new XMLHttpRequest` 只许在 `netAllowed` 列出的文件里。`-List` 打清单（id / 注册 / 取用次数 / 在用·登记未用）。注释行整行跳过、字符串字面量先剥再匹配，但取用计数用未剥的原行——id 本身在字符串里，剥完就永远数不到。
- `docs\扩展接口约定.md`：第一节补"已落地"与六条规则表、`-List` 实测输出、落地时揪出的问题与修法；`tools\README.md` 补「扩展点门禁」一节并把"四环"改"五环"（本轮再加现代性，现六环）。
- `testdata\` + `tests\`：**静态测试数据与测试入口落地**（`docs\测试与数据.md` 的兑现，14 份 fixture）。`grid\` 八份（空表 / 20 行单页 / 500 行 25 页 / 10000 行 1.1 MB / 5 层树 / 30 列 / 中文长文本 / 特殊字符含 emoji·零宽·组合符·RTL 混排·HTML 片段）、`form\` 两份（正常态与 4 项全错的校验失败）、`error\` 三份（超时 / 500 带 traceId / 403 不提示重试）、`expected\mobile-six.json`（六档结构已落，数字 `null` + `state: pending`——形态没定稿，手填就是假基线）。
- `tools\make-fixtures.ps1`：把每份 `.json` 派生 `.json.js`（`YR_FIXTURES['id'] = {...}`）+ 清单 `index.json` / `index.json.js`，`-Check` 只比对不落盘（CI 用）。生成物**内嵌原始 json 文本、不重新序列化**（中文不会变 `\uXXXX`，1.1 MB 的 huge 也省一遍解析），并顺手校验 `id` 等于路径点分名、`schema` 存在、清单与目录一致。
- `tests\loader.js`：双通路加载器——http 走 `fetch('testdata/<path>.json')`，`file://` 注入 `<path>.json.js` 读注水对象（`fetch` 在 `file://` 下被 CORS 拦，而"测试页双击能开、不起服务器"是定死的原则）。接口 `YR.Test.load(path)` / `YR.Test.index()` / `YR.Test.clear()`。
- `tests\runner.html`：测试入口。左按目录分组列 fixture、右出元信息与逐项判定；`?run=1` 全跑、`?run=1&report=1` 出全量报告（每份的通过/失败/人工与失败明细，CI 抓 `data-test="ok|fail"`）。自动判 9 类：`schema` / `id` 与清单一致 / `title` 非空 / `payload` 存在 / `expect` 的 `rowCount`·`topRows`·`firstPageRows`·`columnCount`·`fieldCount`·`pageCount`·`pagerVisible`，其余（`noScriptExecuted`、`ariaInvalid` 这类要跑控件才验的）老实标「人工核对」。`file://` 与 http 两通路各 **14/14 份、72 项通过、0 失败、15 项人工**。
- `docs\img\test-runner.png`：全量报告实机截图；`docs\测试与数据.md` 第二/三/四/五/七节按落地情况改写（含基线类 fixture 用 `cases` 代替 `payload` 的例外、`pending` 基线的处置、CI 的两个新门禁）；`tools\README.md` 补「测试数据」一节。

- `tools\bench.ps1` + `tools\bench.config.json`：**性能回归门禁**（`docs\性能基线.md` 6.1 的落地）。无头打开 `dev\perf-probe.html` 的 `grid` / `theme` 场景，用 `--dump-dom` 按指标名从结果表取值，写流水 `bench-out\YYYYMMDD-HHmmss.json`（不入仓），再与基线 `tools\bench-baseline.json` 逐项比，**进门槛的指标劣化超容差即返回 1**。容差分 `rel`（相对）与 `abs`（绝对）两条，两条都超才判失败——无头下 FCP/LCP 对齐到帧（84→92 只是抖动）、主题切换本身 0.1 ms 级，只看百分比等于拿噪声判失败。帧类指标（平均 / p50 / p95 / 最大 / 掉帧率 / 采样帧数）列进 `ignoreKeys` **只记录不判定**：无头与后台标签页把 `requestAnimationFrame` 掐到一两帧，这些数字没有意义。`-Update` 认新基线、`-Baseline` 换基线比对、`-Quiet` 少打几行；浏览器路径与公共参数复用 `shot.config.json`，不重复维护。基线入仓可 diff、可评审，历史流水留 `bench-out\`（原文档写的 `bench-out\baseline.json` 与 `.gitignore` 冲突，按"基线必须可评审"改到 `tools\` 下）。
- `dev\perf-probe.html`：**性能探针页**（性能基线第六节的取证工具）。FCP / LCP / CLS 走 `PerformanceObserver`（`layout-shift` 过滤 `hadRecentInput`），帧耗时用 `requestAnimationFrame` 采样后出均值 / `p50` / `p95` / 最大 / 掉帧率（>16.7 ms 记掉帧，样本 < 30 标「样本不足」不做判定），请求数读 `PerformanceResourceTiming` 按 `initiatorType` 分组（`file://` 下浏览器不给条目，显示「不适用」）。场景 `?case=grid` 测万行 × 6 列的首屏构造 + 强制布局耗时、DOM 节点数、滚动帧耗时；`?case=theme` 交替切主题并 `UI.token.clear()` + 读一次 `offsetHeight` 逼重算，跑 200 次取平均（单次低于计时器分辨率）；`?ms=` 改采样时长、`?flat=1` 收起挂载区只留结果表（截图用）。每条结果直接与红线比，判定打在表里。
- `docs\性能基线.md`：第六节改成实测口径的工具表 + 探针用法 + 帧耗时只能在前后台真机上量的告警 + 2026-12-15 无头冒烟数字与插图；6.1 重写成 `bench.ps1` 的真实规则（容差双条件、帧类不进无头门禁、基线入仓位置）并列出首次落地的基线与三次实测抖动范围。
- `docs\img\perf-probe.png`：探针结果表实机截图（`?case=all&ms=600&flat=1`，1280×640）；`tools\README.md` 补「性能门禁」一节（用法、配置项、三条设计取舍）与待办订正。
- `src\core\core.js`：**页面 schema 解释器 `YR.UI.page(tree, host)`**（M4 / E0，契约见 `docs\编辑器适配约定.md` 第五节与 8.3.1）。只认 `id` / `type` / `props` / `children` 四个字段，`props` 原样交给控件构造器——解释器不认识任何控件的私有属性，加控件不用改这里。不带 `type` 的节点是纯分组容器（`div.yr-node--group`），带 `type` 的节点直接把 div 当宿主交给构造器、**不额外挂 class**，所以渲染结果与手工 `new` 逐字相同；未加载的控件先整树扫一遍再一次 `UI.require()` 补齐；`id` 重复只告警不中断；带 `type` 的节点若还挂着 `children`，告警并忽略（容器插槽是 E1）。返回 `{ el, nodes, destroy }`，`destroy()` 逆序销毁并注销实例。
- `dev\page-test.html`：**E0 判据页**。同一份 props 一边走 schema、一边直接 `new`（input / combo / check / date / grid 五件），逐个节点比 `outerHTML`（先抹掉自增 id / `for` / `aria-*`），并验 props 生效、分组顺序、未实现插槽时子节点被忽略、`destroy` 后 DOM 清空与实例注销，**12 项全过**；不一致时把第一处分歧的位置与两侧片段打出来。
- `docs\编辑器适配约定.md`：加 8.3.1「E0 已落地」，写清六条渲染规则与体积账（`core` 5.98 → 7.26 KB，全量包 61.88 → 62.38 KB）；`docs\项目目标.md` 的 M4 行标注 E0 已完成、插槽随 E1。
- `api\api.html`：**API 文档站**。单文件、零外部请求，`file://` 双击即用。左侧 248px 模块树（按分组、带成员数）、顶部两个搜索框、中栏模块详情（参数表 / 返回类型 / 触发事件 / 废弃提示）、右栏 340px 查询结果。取数双通路：`file://` 用 `api.json.js` 注水，http 走 `fetch('index.json')` + 点开才取模块分片。深链 `#<mod>` 直开模块、`?q1=` / `?q2=` 直接跑查询（贴链接、复现问题用）。`?selftest=1` 跑 13 项断言，`file://` 与 http 两条通路各 **13/13**。
- `docs\img\api-mod.png` / `docs\img\api-search.png`：文档站两张实机截图（模块详情参数表、描述查询 16 条命中）；`README.md` 补「API site」一节、`Numbers` 表加首开体积行、仓库结构补 `api\` 与 `i18n\`。
- `tools\gen-api.ps1`：**API 元数据生成器**（`docs\API文档与查询.md` 的落地）。读 `src\<group>\<id>.js` 的 JSDoc 与代码结构，产出 `api\index.json`（模块清单 + 成员名 + 生成期切好的关键词倒排）、`api\mod\<id>.json`（单模块完整说明，点开才取）、`api\api.json.js`（`file://` 注水版），`-Dts` 另出 `api\yr-ui.d.ts`，`-Check` 是文档门禁（公开成员缺说明、`@param` 缺说明即返回 1）。成员从 `X.prototype.m = function` / `X.m = function` 认，**事件从 `emit(self, 'name', { payload })` 认**（payload 的键就是事件携带字段），只认七个子集标签 `@param` / `@returns` / `@fires` / `@example` / `@since` / `@deprecated` / `@internal`，下划线成员与 `@internal` 不进公开文档。
- `i18n\stopwords.zh-CN.json` / `i18n\synonyms.zh-CN.json`：中文切词的停用词表与同义词表，都是数据文件，改完重跑脚本即可；同义词在**生成期展开一次**，运行期不查表。中文按二字滑窗切（只在连续汉字段内切，不跨标点），英文按词转小写。
- `api\` 产物：**21 个模块 / 336 条成员 / 1021 个关键词**，hash `515cbe82`。`index.json` 62.3 KB（gz **12.42 KB**）、21 个模块分片原始 49.55 KB（逐个 gzip 合计 21.89 KB，最大 `grid` 3.21 KB）、`api.json.js` 112.18 KB（gz 25.29）、`yr-ui.d.ts` 515 行 gz 7.81 KB、`api.html` 22.16 KB（gz **7.56**）。文档站首次打开 = 7.56 + 12.42 + 3.21 = **23.04 KB**（预算 30 KB）。
- 索引口径两次修订（写进 `docs\API文档与查询.md` 5.2 与第六节）：① 全量描述切词 → 1849 个词、gz 19.2 KB 太重；② 「只出现一次的二字词剪掉」→ 587 个词、gz 10.3 KB，但把「滚到」「顶部」这类唯一而精确的词剪了，语义查询废掉；③ **定案：只取成员名 + 说明第一句（按 `。；` 切）建倒排、不剪枝**，召回与体积都站得住。同义词同时改为**双向展开**，否则搜「弹窗」打不中文本里只写「对话框」的成员。
- `src\core\core.js` / `util.js` / `src\skin\skin.js`：文件头各补一句模块说明。这三个是命名空间模块，原先只有 `yrui · core` 这种标题行，文档门禁判「模块缺说明」——按「源码是唯一真相」的原则补在源码里，不在生成器里塞特例。
- `tools\README.md`：`gen-api.ps1` 从「待写」转「已实现」，补用法、七标签范围与三个踩过的坑（文件头是 `/*!` 不是 `/**`、PowerShell 的 `-match` 默认不分大小写、`@param` 类型可跨行）；`docs\API文档与查询.md` 第六节换成实测数字、5.2 改写成「首句切词 + 不剪枝 + 同义词双向」、第七节补文档站实现要点与两张截图、第八节文档站侧清单全部勾上、第九节把「文档站改吃自己狗粮」列为待定。

### Changed
- `upload` 预算 **10.5 / 3.2 → 11.5 / 3.4**（业主 2026-12-15 定"先挪预算"）。加完危险类型拦收只剩 0.01 KB 余量，后面统一事件方法（`on`/`off`）与继续补安全提示一分钱都塞不进去。上调的 1 KB 是**给已知待做留位置**，不是把门禁调到实测值上——顺手把这条规矩写进 `组包规范.md` 第八节：预算要动必须三处同步（源码 `@size-budget`、控件清单总表、落地段的"为什么 / 留给什么"），且禁止"实测多少就写多少"（那样门禁永远绿，等于废除），单次上调只给 0.5–1 KB 量级。实测仍是 10.49 / 3.07，现在是 1.01 KB 头寸。
- `docs\安全基线.md` 第九节 8 条检查清单从"全是空框"改成**逐条落到谁验**：能脚本验的标「门禁」并写明是哪条规则（JS01–JS04 / JS09 / JS10–JS13 / JS14 / `check-license`），验不了的标「手工」并写明为什么拦不住，没做的照旧留空并写清现状。2.2 补"样本集"一条，路径指向 `testdata\security\xss-cases.json`——原文写的是 `data\xss-cases.json`，那份文件从来没存在过。CSP 那条明确拆开：前端能管的只是"不往 HTML 里写内联样式/不写 eval"，响应头的 CSP 由部署侧配。
- 第九节最后那条空勾（上传控件危险扩展名提示）已落地并勾上；`docs\控件清单与规格.md` 的 `upload` 行与体积段同步（实测 10.49 / 3.07，余量 0.01 KB 写进正文当警示）；两份 README 的 `full` 体积 62.39 → 62.62、断言 234 → 236（表单 43 → 45）；`api\` 重生成，21 模块 **337 条成员**（新增 `allowDanger` 一条）。
- `docs\测试与数据.md` 新增 5.2.1「富文本净化（安全）」：样本形状（`cases` 而非 `payload`，与 `expected\mobile-six.json` 同类的例外）、`forbid`/`keep` 双向断言口径、三条全局不变量、"为什么样本要留一半正常富文本"；第二节目录树补 `security\` 分支、`index.json` 改 15 份；第四节与第七节的两处实测数字改 15/15 份、76 项通过。
- `README.md` / `README.zh-CN.md`：fixture 数字 14 → 15、断言 72 → 76；`docs\img\test-runner.png` 换成 15 份版本的全量报告截图（旧的还印着 14 份、72 通过）。

- `tools\README.md`：风格一节改成"两层底座 + 语义自证 + 行内逃生口"，补 JS09–JS13 的放行条件表、`esc()` 别名与 `maxExprLines`、`Y` 计数要复盘；新增「启动器不写死」一节（`YRUI_PS` / `YRUI_GIT` 与各自的解析顺序）；工具表里 `check-style.ps1` 由"20 条禁止规则"改成"18 条逐行 + 5 条语义"并补 `check-style.config.json` 一行；待办里"JS09/JS10 只提示"改成已完成。
- `README.md` / `README.zh-CN.md` 与全仓文档收口：中英两份的 Status 同改现状（21 控件全落、`UI.page` E0、API 站、fixture 双通路、六道门禁，剩余 M5/E1/RTL）；体积表换实测值（full 62.36 / lite 8.11 KB，补 API 站首开 23.04 KB）并补自检与门禁口径；Time 章节改 `YR.UI.ext('time.fmt@1')`（原写 `util.fmtUTC()`）；Data 章节补 `testdata\`、`.json.js` 孪生与 `tests\runner.html`；目录补 `api\`、`i18n\`、`dev\`、`tests\`、`testdata\`。中文版此前还停在"桌面壳四件"的状态，这次一并补齐。另把全仓"四环""五环""三道门禁"这类与现状不符的提法统一（`tools\README.md`、`docs\控件清单与规格.md`、`docs\测试与数据.md`、`docs\开源准备.md`、`docs\项目目标.md`、`docs\扩展接口约定.md`）。

### Fixed
- `src\table\grid.js`：**表头被 ellipsis 截掉却没有 `title` 兜底**（`全球化约定.md` 1.2 的硬规定："截断用 `text-overflow: ellipsis`，但必须给 `title` 或 tooltip 兜底，否则用户永远看不到全称"）。是伪本地化自检当场抓到的：`⟦!!! 编号· !!!⟧` 塞进 110px 的列，`.yr-grid__ht` 被 `overflow:hidden; text-overflow:ellipsis` 吃掉，悬停没有任何提示。现在叶子表头的标题元素和分组表头格都挂 `title`（标题为空不挂，省属性）。代价：`grid` JS 实测 52.15 → **52.21**（预算 53，余 0.79）、全量包 62.62 → **62.65 / 300**。正文格 `.yr-grid__tv` 同样是纯 ellipsis，没动——补的代价是每屏几十个属性，已记进 `全球化约定.md` 6.1 待业主定。
- `tools\packer\packer.html`：**把"压缩前预算"当成了 gzip 下载量**。旧代码 `mergeReal()` 拿 `controls.json` 的 `budgetJs/budgetCss`（`@size-budget` 口径，压缩前 KB）直接覆盖页面上的 `gz/css`（gzip 估算），于是 `upload` 在页面上显示成"11.5 KB gzip"，实际 gzip 只有 3.95——差了三倍，看到这个数去调包必错。现在两个口径分开存、分开显示（上行 gzip、下行预算），实测值只从 `manifest.json` 的 `chunks[].gzipKB` 来；合计也按 gzip 算，并注明"实测 N 项 / 估算 M 项"，不让两种数混着不说明。
- `api\api.html` 自检把模块数与成员数**写死在页面里**（`=== 21`、`=== 336`），这轮给 `upload` 加了个 `allowDanger` 成员，自检立刻变成 **12/13 红**——加一个成员就要改测试页面，这种自检迟早被人改松了事。改成生成期自报：`gen-api.ps1` 在 `index.json` 里写 `counts:{mods,members}`，页面断言"实际长度 == 清单声明"，成员涨到多少都不用动页面。重生成后 21 模块 / **337 条成员**，hash `e02a2570`，自检回到 13/13。
- `src\form\upload.js` 的 `@example` 教人写 `up.on('yr:done', …)`——**这方法不存在**，`upload` 从来没有 `.on()`。写自检时照示例抄了一遍才发现（`up.on is not a function`）。`docs\事件与数据绑定.md` 2.1 定的是 `YR.UI.on(target, type, fn)`，事件挂在宿主上，现在示例改成 `YR.UI.on(up.host, 'yr:done', …)` 并注明"控件本身不提供 on 方法"。顺带记一笔：`grid` / `tree` / `menu` / `shell` / `pagebar` 各自带了个 `on()` 便捷方法（内部就是 `host.addEventListener('yr:'+type)`），而表单系控件一个都没有——**同一个框架两套写法，等业主拍板统一**（要么给全部控件补齐 `on`/`off`，要么把这 5 处的便捷方法删掉只留 `YR.UI.on`），这次不动，避免又开一条没定案的口子。
- `src\skin\skin.css`：**暗色主题的主按钮文字只有 2.82:1**，连大字号底线 3:1 都不到。原因很朴素——暗色块里没重声明 `--yr-color-accent-fg`，沿用了亮色的白，而暗色的强调色是亮蓝 `#4d9bff`，白字压上去糊成一片。现在暗色块显式写 `#0c1016`（= 同块的 `--yr-color-fg-invert`），比值 6.76:1。这处是 `check-a11y.ps1` 首跑抓出来的，`dev\skin-preview.html` 上也肉眼可见。
- `tools\check-all.ps1` / `tools\check-license.ps1`：**门禁在一台 PATH 不全的机器上整轮假红**。`check-all` 用裸 `powershell` 调各环，本机 PATH 里没有这个命令，六环全报 `The term 'powershell' is not recognized`；`check-license` 用裸 `git` 查 `dist\` 是否入库，同样报错并让许可门禁退出码非 0。现在两个启动器都按顺序解析：`check-all` → `$PSHOME\powershell.exe` → `$PSHOME\pwsh.exe` → `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` → `Get-Command powershell/pwsh`，可用 `YRUI_PS` 指定；`check-license` → `YRUI_GIT` → `%ProgramFiles%\Git\{cmd,bin}\git.exe` → `%ProgramFiles(x86)%` → `Get-Command git`，都没有就退回查 `.gitignore` 有没有排除 `dist\` 并打一条 `[--]` 说明，不硬失败。工具装在哪个盘属于"这台机器的环境"，不该写进脚本，更不该让门禁看天吃饭。
- `tools\make-fixtures.ps1`：**生成物换行跨平台漂移，CI 连红两轮**。`.json.js` 与 `index.json` 用 CRLF 写，而 `.gitattributes` 是 `eol=lf`，CI 检出成 LF 后逐份"与 json 不一致"；修完 `.json.js` 又栽在 `index.json` 的 `bytes`——它记的是 CRLF 长度。现在生成物一律 LF 落盘、`-Check` 两边都归一化、`bytes` 按 LF 归一化后的 UTF-8 字节数算；13 份源 json 也一并从 CRLF blob 转成 LF。验证方式：`git clone` 到临时目录跑 `-Check`（干净克隆 = CI 检出形态）。
- `src\table\grid.js`：9 处告警直调 `global.console.warn/error`，绕过 `log@1`——业务把日志接到自己的上报系统时，这些"超出 maxRows""格式化器出错""拖拽不支持"的告警全都收不到。统一改走 `UI.ext('log@1')(level, msg, data)`，前缀 `[YRUI]` 由默认实现加，不再手写。
- `src\table\grid.js` / `src\shell\taskbar.js`：**三个扩展点此前是空转的**——金额列与数字列直调 `util.fmtNum`、时间列直调 `util.fmtUTC` / `util.parseUTC`、任务栏时钟直调 `UI.util.fmtUTC`，等于 `num.fmt@1`、`time.fmt@1`、`time.parse@1` 替换了也不生效。全部改走 `UI.ext(...)`；实测替换成 UTC+8 与自定义数字串后，表格金额列、时间列、任务栏时钟同步跟随，`null` 恢复默认后回到 UTC 与千分位。
- `dev\perf-probe.html`：无头/后台一帧 rAF 都不给时，帧耗时那几行**整个不输出**，导致同一页两次 `--dump-dom` 的行数不同（6 行 / 12 行），回归门禁按指标名取值就退化成"新增 / 缺失"的噪声。现在无论有没有帧都照常输出这六行，取不到记 `-1` 显示「未采到」；掉帧率在样本 < 30 时一并记 `-1`——它是比例，一两帧就能凑出 100%，报出来只会误导。
- `tools\bench.ps1`：结果表里的 `>` 在 DOM 里是 `&gt;`，指标名不解码与基线对不上；取值前统一过 `[Net.WebUtility]::HtmlDecode`。
- `tools\gen-api.ps1`：`api\api.json.js` 注水版漏 `lang` / `hash` 两个头字段，导致 `file://` 双开时页头显示「21 个模块 · undefined · undefined」。注水版与 `index.json` 头字段现在同源同值。
- `api\api.html`：自检在 http 通路误报 3 项失败——`openMod()` 走 `fetch` 是异步的，`selftest()` 在 Promise 没 resolve 时就同步查 DOM（`file://` 下注水版已填好 `MODS`，所以没暴露）。改成 `Promise.resolve(openMod(...)).then(...)` 再断言参数表 / 事件 / 锚点三项，两条通路现在都 13/13。
- `api\api.html`：查询结果面板的签名一栏渲染成 `[object Object]`（把成员对象直接塞进 `textContent`），改用成员上的 `sig` 字段。
- `tools\shot.ps1` + `tools\shot.config.json`：**Edge 无头截图脚本**，入参 `-Url` / `-Out` / `-Width` / `-Height` / `-WaitMs` / `-EdgePath`，浏览器候选路径与公共参数读配置（脚本里不写死）。`-Out` 可以写相对仓库根目录的路径，脚本自己转绝对路径、先建目录、删旧图、独立 `--user-data-dir`、等进程真退、再按「文件在不在、字节数是否为零」判成败，失败时把 Edge 原始输出一并打出来。退出码 `0` / `1`。
- `tools\pack.config.json`：新增 `chunkWarnOverrides`（按控件的单片告警线覆盖），`grid` 定 56 KB；`tools\pack.ps1` 取覆盖值判告警，其余 20 个分片仍守 `chunkWarnKB` 的 40 KB 线。grid 一整套表格 52.18 KB 是天生大，拆不拆属架构决定，不能天天红一次把信号耗掉。
- `tools\README.md`：补截图用法与两条实测坑（`--screenshot` 只认绝对路径、`&` 调 GUI 程序不等进程），补 `chunkWarnOverrides` 的说明。
- `src\form\upload.js` / `upload.css`：**上传（v1.1）**——拖拽区 + 多文件 + 逐文件进度。`accept` 认 `.png` 后缀 / `image/*` 大类 / 完整 MIME 三种写法，`maxSize` / `maxCount` 超了就在框下打一行提示并拒收（同时发 `reject`，带 `reason`）；文件名先净化再显示（剥路径、去控制字符、超长缩中段保扩展名），显示名不参与拼地址。发送走 XHR 是为了 `upload.onprogress`（`fetch` 没有上传进度）；进度条卡在 99、100 留给服务端回话。`url` 不给就只收不发，`auto: true` 选完即传，`beforeupload` 可拦。API：`addFiles` / `upload` / `abort` / `remove` / `clear` / `getFiles` / `validate` / `setDisabled` / `reset`；事件 `add` `remove` `reject` `beforeupload` `progress` `success` `error` `abort` `done` `change`。前端校验只当体验，服务端必须再校验（`docs\安全基线.md`）。
- `src\form\editor.js` / `editor.css`：**轻量富文本（v1.1）**——粗体 / 斜体 / 无序 / 有序 / 链接五个按钮，全部用 `Range` 手动拼节点，不碰已废弃的 `document.execCommand`，也没引 GPL 编辑器。粘贴与 `setValue` / `getValue` 都过 DOM 白名单重建，白名单照 `docs\安全基线.md` 2.2 那份定案：`p br strong em u s ol ul li a code pre blockquote table thead tbody tr th td h1-h6 img`，属性只留 `href src alt title colspan rowspan`；`script/style/iframe/object/embed/form/input/svg/audio/video` 整棵扔，`on*` 全部丢掉，`javascript:` / `data:` 不给 `href`（图片单独放行 `data:image/*`，服务端仍须二次校验）。表格留表格、`colspan` / `rowspan` 带过来，图片补 `loading=lazy`。`Ctrl/Cmd+B`、`Ctrl/Cmd+I` 快捷键，占位文字用 `is-empty` 伪元素顶，`required` 校验、`setDisabled`、`reset`、`destroy` 齐全。工具栏刻意只做五个按钮：放开字号字色，下一个需求就是"跟 Word 一模一样"。
- `packs\pack.full.json`：`upload`、`editor` 进全量包（21 个控件）；`dev\form-test.html` 新增两块实机与 9 项断言（文件名净化、超限与类型拦收、条目摘除、外部 HTML 过白名单、选中加粗、纯文本按段粘贴、链接只认白名单、表格与合并格数保留、图片只认 http(s) 与 `data:image`），自检 34 → **43 项全过**（暗 dm + 亮 ios 各一遍）；新增 `?only=up|edit` 与 `?demo=1` 供截图，出图 `docs\img\form-upload.png`、`form-editor.png`。
- 预算按实测改：`upload` **10.06 / 3.07**（预算 10.5 / 3.2，原估 6.0 / 1.5）、`editor` **13.16 / 4.70**（预算 13.5 / 4.8，原估 12.0 / 3.5），全量包 **61.88 / 300 KB**（余量 79%）。
- `docs\img\grid-range.png`：补上区域选择截图（v1.2 那批当时因 Edge 写盘被拒没出图；改成先写到 C 盘临时目录再拷进仓库就好了）。
- `dev\table-test.html`：`?pose=range` 摆选区姿势（点左上角再 `Shift` 点右下角），给上面的截图用。
- `src\table\grid.js` / `grid.css`：**区域选择与剪贴板**——`Shift+方向键` / `Shift+点格子` 拉矩形选区、`Ctrl+A` 全选、`Esc` 收掉，选中格挂 `is-rng`（光标格 `is-rng.is-cur` 再加一圈描边）。选区只存**锚点**，另一头永远是光标格，不另存一张格子清单。`getRange()` / `clearRange()` / `selectAllCells()` / `getRangeData()` / `copyRange()` / `paste()` 都可脚本调用；`Ctrl+C` 出制表符分列、换行分行的纯文本，先走 `navigator.clipboard`，被拦了退回 `execCommand`，`beforecopy` 可拦。`Ctrl+V` 走原生 `paste` 事件里的 `clipboardData`（不申请读剪贴板权限，`file://` 下也能用），从选区左上角铺开，序号列 / 勾选列 / `readOnly` 列跳过，每格各自过校验、坏值只跳那一格，数字型列转 `Number`、多选按逗号拆数组、勾叉认 `1/true/是`；落值走 `_set()` 记撤销（**撤销粒度到格**，不是到整块），发 `paste`（带 `cells` / `count`）以及每格 `change`（`source: 'paste'`）。指针拖过格子**不拉框**——那会跟拖行、文字选区抢同一个手势，选区只走键盘与 `Shift` 点击。
- `dev\table-test.html`：新增 5 项断言（`Shift` 拉出 2 行 3 列矩形、`Ctrl+A` 全选、`Ctrl+C` 出 TSV 文本、2×2 粘贴按列类型落值、`Esc` 收掉选区），自检 89 → **94 项全过**（暗 dm + 亮 ios 各一遍）；新增 `?pose=range` 摆选区姿势（`docs\img` 这轮没加图——Edge 无头往 E: 写截图一直报拒绝访问，与代码无关）。
- 预算按实测修订：`grid` **52.18 / 10.20**（预算 53 / 10.5），全量包 **54.55 / 300 KB**（余量 82%）。
- `src\table\grid.js`：**撤销 / 重做**（`Ctrl+Z` / `Ctrl+Y`，也认 `Ctrl+Shift+Z`）——格内提交与弹窗提交合并到同一个 `_set()`，值真变了才记一步 `{ 行, 字段, 原值, 新值 }`（数组按元素比，多选不会被当成每次都是新值）。默认留 100 步，`history: 0` 关掉；撤销 / 重做后重画并把光标落回改过的那一格、滚到可见；`setData()` 换数据时整栈清空（旧行对象已经不在表里）。新增 `history()` / `clearHistory()`，发 `undo` / `redo` / `history`，`change` 带上 `source: 'undo' | 'redo'`。Tabulator 没有这个模块，是 grid 自己的扩展。
- `dev\table-test.html`：新增 3 项断言（`Ctrl+Z` 撤回原值 / `Ctrl+Y` 再重做、撤销后光标落在改过的那一格、改一格只记一步且重做栈清空），自检 86 → **89 项全过**（暗 dm + 亮 ios 各一遍）。
- `src\table\grid.js`：**格式化器补齐七种，名字照抄 Tabulator**——`money`（千分位走 `Intl`，`precision` / `symbol` / `thousand` 可配）、`progress`（宽度按值算，带 `role=progressbar` 与三个 aria 值）、`star`（`★☆` 字符拼，不引图标）、`tickCross`（复用内置 `check` / `close` 图标 + `is-ok` / `is-no`）、`color`（色块 + 色值，非法写法不上背景）、`link`（`urlField` / `labelField`，点链接不触发选行）、`image`（`loading=lazy`，`urlPrefix` / `height` / `width`）。列上写 `formatter: 'money'` 即可，从 V30 平移的列定义不用改写成函数。
- `src\table\grid.js` / `grid.css`：**格式化器可以返回 DOM 节点**——带结构的格子由脚本造节点挂进 `.yr-grid__tv`，行数据永远不进 `innerHTML`（安全基线 2.1）。`javascript:` / `data:text/html` 之类地址直接降级成纯文本：链接不给 `href`、图片不给 `src`，只在 `title` 里说明原因（协议白名单 `http/https/mailto/tel` 与站内相对路径）。函数式格式化器抛错时退回纯文本并 `console.error`，不把整张表拖死。
- `src\table\grid.js`：**编辑器补齐到八种**——`textarea`（浮层加 `is-tall` 跟着长高，回车打新行、`Ctrl+Enter` 提交）、`tickCross`（复用 `check` 的开关形态，写回布尔）、`star`（一排可点的星，点第 n 颗给 n 分，再点同一颗清零）、`range`（原生 `input[type=range]` + 等宽读数）、以及 `select` 的**多选**（`multiple: true`，值存数组，格子里按顿号连）。下拉一进编辑就把列表摊开——格子只有一行高，不点开不知道有哪些选项；多选不在每次 `change` 时提交，落值点放在收起列表那一刻，否则"选完第一项就关框"。`check` 与 `dialog` 同属可选依赖，包里没有就退回文本编辑。
- `src\form\input.js` / `input.css`：`input` 新增 `textarea` 类型（`rows` 可配、`Ctrl+Enter` 提交、`Enter` 打新行），换行输入的备注 / 地址不用再另写控件。
- `src\form\combo.js`：**选项写法归一**——`{ v, text }`、`{ value, label }`、`{ value, text }`、裸值、`{ 值: 显示名 }` 全认。原先 grid 把列上的 `{ value, text }` 直接塞给 combo，而 combo 只认 `it.v`，选中项的值会变成 `undefined`，这次一并修掉。
- `dev\table-test.html`：新增「格式化器与编辑器」一块表（金额 / 完成率 / 评分 / 合格 / 色值 / 链接 / 图片 / 换行 / 标签多选 / 滑杆），数据里故意混了不合法的色值与 `javascript:` 链接；新增 16 项断言（七种格式化器的渲染结果、坏值降级、换行编辑器回车与 `Ctrl+Enter` 的分界、星标点击写 3 分、滑杆读数与提交、勾叉写回布尔、多选摊开列表并提交成两项数组、多选值按顿号显示），自检 70 → **86 项全过**（暗 dm + 亮 ios 各一遍）；`?only=fmt` 供截图；新增 `docs\img\grid-fmt.png`。
- 预算按实测修订：`grid` **48.10 / 9.93**（预算 49 / 10）、`input` **6.11 / 2.06**（预算 7 / 2.5），全量包 **53.19 / 300 KB**（余量 82%）。按用户定的政策「功能 > 体积」，不为一两个 KB 砍功能。
- `src\table\grid.js` / `grid.css`：**拖影不再挡住落点线**——原先拖影与落点线分属两个层（拖影挂 `body`、线在 canvas 内），层级不可比，线天然被拎起来那行盖住。现在建了一个 `.yr-grid__draglayer`（`position: fixed` 铺满视口）把两者装进同一层，线排在拖影之后，一定画在拖影上面；拖影再挂到**指针下方半行**，落点线正好露在拖影上沿之外，既不遮挡也不横穿行里的数字。
- `src\table\grid.js` / `grid.css`：**拖到表格外不再出滚动条、表格不跳**——拖拽视觉层 `inset: 0` + `overflow: hidden`，拖影被拖出视口时多出来的部分直接裁掉，撑不出横向/纵向滚动条；`destroy()` 一并回收该层（拖到一半控件被销毁时，挂在 `body` 上的东西不会自己消失）。
- `dev\table-test.html`：新增「落点线压在拖影上面」「拖到表格外，拖拽层自己裁掉溢出」两条断言，「跟手」那条改按"指针 + 半行"校验，自检 68 → **70 项全过**。
- `src\table\grid.js` / `grid.css`：**修拖行时顺手拉出文字选区**——按住行不放，浏览器默认行为会一路划出一片 `::selection`，整片字变色，看着像框选了一块区域。现在 `pointerdown` 里压掉默认行为并清一次选区，行上 `user-select: none`（编辑框里的 `input` / `textarea` 仍可选中）。自检加「整行按住拖动不会拉出文字选区」。
- `src\table\grid.js` / `grid.css`：**拖行改为整行跟手**——按下后把行克隆一份挂进拖拽视觉层（`position: fixed` + `transform` 跟随指针，不改 `top` 免得每帧重排），原行留原位淡成占位；克隆时摘掉固定列的 sticky 与内联偏移，否则拖影里几列会挤在一处。落点判定改用"已渲染的行当尺子"反推，不再猜表头高——之前 canvas 的 rect 跟数据区顶差小半行，落点线比指针偏一行，看着就不跟手。自动滚也从"数据区顶 + 表头高"改成"指针真出数据区"，早先那算法把表头算了两遍，指针还在表里表格就自己滚一行，落点跟着飘。
- `src\table\grid.js`：新增 `clearSort()`（Tabulator 同名 API），清空排序并重排；排序态下拖行本来就不接，以前只能点表头点到三态才算清干净。
- `dev\table-test.html`：新增「拖行时被拖的行挂在指针上跟手走，松手才散」断言（按 `_ghost` 的 top 与指针位移比对、松手后必须消失），自检 66 → **67 项**；「拖行换位」改用 `clearSort()` 不再依赖前序排序状态；「重复键」改按数据层计数 + DOM 确认有标红（浏览器视口外那几行本来就不渲染，数 DOM 会误判）。`docs\img\grid-drag.png` 重截，能看见被拎起来的那一行。
- `src\table\grid.js` / `grid.css`：**键盘录入**——整表用一个可聚焦整体（宿主 `tabindex=0`），不给每格加 `tabindex`（万行等于给浏览器塞一万个台阶）。`方向键` 走格（夹范围、跟着滚、光标格 `is-cur` 带 accent 底与内描边、`:focus-within` 一离开就撤）、`Tab` / `Shift+Tab` 顺次跳格（行尾绕到下一行首格，**走到首末格放行**，不把键盘用户困在表里）、`Home` / `End` 到行首行尾、`Enter` / `F2` 开编辑、空格切换选择、`Esc` 收光标；`Ctrl/Meta/Alt` 组合一律放行不抢。编辑器里 `Enter` 提交、`Tab` 先提交再挪格（校验没过就原地不动）。
- `src\table\grid.js` / `grid.css`：**校验钩子**——列上给 `validate(val, row)` 函数、`required: true`，或 Tabulator 那套 `validator: [{ type: 'required'|'integer'|'number'|'min'|'max'|'minLength'|'maxLength'|'string', parameters }]`（`parameters` 或 `value` 都认）。`commit()` 与弹窗「确定」都先过一遍：没过就**原地留着**——编辑框不关、标红 `is-invalid`、`aria-invalid`、焦点退回并全选、发 `yr:invalid`（带 `message`），不写数据也不发 `beforechange`；弹层另在正文下方补一行文案。`commit()` 返回值改为 boolean，`false` 也按"格式不对"处理。
- `dev\table-test.html`：新增 12 项键盘 / 校验断言（方向键下移右移、`Tab` 跳格与行尾绕行、`Shift+Tab` 回退、`Home`、`End`、`Enter` 开编辑、`Esc` 收编辑、校验拦负数不写回、必填拦空值、通过才写回），自检 53 → **65 项全过**（暗 dm + 亮 ios 各一遍）；`#c-extra` 表加 `qty` 列（`editor:'number'` + `required` + `min: 0`），列字母期望改 `ABCD`；新增 `?pose=nav|invalid` 摆姿势；新增 `docs\img\grid-nav.png` / `grid-invalid.png`。
- `src\table\grid.js` / `grid.css`：**对齐 Tabulator 那套表格语义**（参照件是 `E:\2026\V30` 的 `yr-grid.js`，内核本来就是 Tabulator 6.3.1）。新增序号列（`rowNo`，默认开，跨页连续、配 `⋮⋮` 抓手按住即拖）、表头列字母（`colLetter`，压在标题前不另起一行）、重复键标红（`dupKey`，`_process` 里一次计数 `Map`，不每格全表扫）、弹窗编辑（列上 `editorPopup`，编辑器构造抽成 `_makeEditor` 供格内与弹窗共用，`beforechange` 拦得住就不关弹层，没装 `dialog` 时自动退回格内）、`moveUp` / `moveDown`（只改本层兄弟数组）、`setSelectable('cbx')`（点单元格不动选择，只认勾选框）；兼容 API `getRows` / `getSelected` / `selectRow` / `deselectRow` / `getColumn` / `redraw` 可直接顶替旧调用名。
- `dev\table-test.html`：新增「序号 · 抓手 · 重复键 · 弹窗编辑」一块小表与 11 项断言（序号列位置、跨页连续、列字母、重复键计数、抓手拖行、`cbx` 语义、弹窗写回、上下移、兼容 API），自检 43 → **53 项全过**（亮 / 暗 + ios / dm 两套都过）；`?only=extra` 供截图；新增 `docs\img\grid-more.png`。
- `src\table\grid.js` / `grid.css`：**拖列换位**——表头按住过 5px 阈值才进拖拽（否则点排序会被吃掉），落点半边决定插前插后并画竖条提示；只允许同组内、同类列（都固定或都不固定）之间换，跨组会打烂分组表头跨度、固定与非固定混排会让 sticky 偏移算不出来，两种情况都忽略并 `console.warn`；换完发 `yr:colmove`。
- `src\table\grid.js` / `grid.css`：**拖行重排**（`rowDrag: true`，默认关）——竖向过 6px 才算拖，行淡出 + 行缝一条落点线，贴边自动滚；只动本层兄弟数组，跨层不接；排序态直接不接（拖完会被排序覆盖）；落定前 `yr:beforemove` 可拦，落定后发 `yr:rowmove`。
- `dev\table-test.html`：新增 5 项断言（编辑中滚动不丢值、表头拖拽换列序、跨组拖列被拒、拖行换位、排序态不接拖行），自检 26 → 43 项全过；新增 `?pose=edit|row` 摆姿势参数供文档截图；新增 `docs\img\grid-edit.png` / `grid-drag.png` 两图。
- `src\table\grid.js` / `grid.css`：数据表格。虚拟滚动（行池 + `transform` 复用，万行 DOM 只留十几行）、固定列（`sticky` + 算偏移，不拼第二张表）、两层分组表头（CSS grid 跨列）、本地/服务端排序（`shift` 多列，树形行按兄弟递归排）、列内过滤行与全局搜索、四种编辑器（文本 / 数字 / 下拉 / 日期，复用表单控件）、行选择含全选半选、树形行含异步子节点、列宽拖拽与双击自适应（可落 `localStorage`，默认关）、空 / 错 / 载三态（载入态骨架行数与终态一致）、与 `pagebar` 联动分页。实测 30.01 / 5.80，预算按实测记 31 / 6.0。
- `dev\table-test.html`：表格实机页扩成万行主表 + 树形表 + 服务端分页表 + 分页器四块，26 项断言 + 框架自检共 38 项全过；`?only=` / `?expand=` / `?y=` / `?fail=` 供截图与错态演示；`docs\img\grid-light.png` / `grid-dark.png` / `grid-tree.png` 三图。
- `packs\pack.full.json`：`_skipMissing` 开发期开关已删，清单转严格模式——`grid` 落地后包内不再有缺件。


- `src\table\pagebar.js` / `pagebar.css`：分页器。总条数 / 页码 / 每页条数 / 跳转四件；页码列"首末常在 + 当前页左右各一页 + 省略号"，64 页只画五个数字；跳转框超过 7 页才出现；越界夹住、`setTotal()` 变小自动回落、`total: 0` 算 1 页。实测 4.42 / 1.35，预算按实测记 4.5 / 1.4。
- `dev\table-test.html`：表格实机页（本轮先落地分页器），11 项断言 + 框架自检共 19 项全过；`docs\img\pagebar-light.png` / `pagebar-dark.png` 两图。
- `src\container\tip.js` / `tip.css`：提示。悬停 / 聚焦气泡与 `UI.tip.toast()` 提示条同一份代码；气泡全站共用一个元素、位置夹回视口、顶部放不下翻到下方；提示条 `role="status"` + `aria-live="polite"`、最多五条、点一下提前收；`UI.tip.scan()` 一行扫全站 `[data-tip]`。实测 3.46 / 1.31，预算按实测记 3.6 / 1.4。
- `dev\container-test.html`：新增提示区块与 6 项断言，自检 57 项全过；`?tip=1` 供截图；`docs\img\tip-light.png` / `tip-dark.png` 两图。容器组六件至此全部落地。
- `src\container\menu.js` / `menu.css`：菜单。右键菜单与下拉菜单同一个类（`openAt(x, y)` / `attach(el)`）；多级子菜单、禁用项、分隔线；位置一律夹回视口、子菜单右侧放不下往左翻；`↑↓` 跳过禁用项、`→` 进子层、`←` 退回上层、`Home` / `End`、`Enter` / 空格选中、`Esc` 连子层一起收；点外面 / 滚动 / 改尺寸自动关。实测 6.41 / 1.32，预算按实测记 6.5 / 1.5。
- `dev\container-test.html`：新增菜单区块与 7 项断言，自检 50 项全过；`?menu=1` 供截图；`docs\img\menu-light.png` / `menu-dark.png` 两图。
- `src\container\tree.js` / `tree.css`：树。异步子节点（`loadChildren` 首次展开才取，取回缓存）、复选半选（子推父 `_rollup`，父勾整枝落值）、拖拽改层级（上 / 中 / 下三档落点，`beforemove` 可拦）、`role=tree/treeitem/group` 与全键盘（`↑↓` 走可见行、`←` 先跳上层再收起、`→` 展开或进子层、`Home` / `End`、空格勾选、`Enter` 激活）。实测 9.38 / 1.84，预算按实测记 9.5 / 2.2。
- **修复 `dialog` 遮罩不吃事件的 bug**：关掉的对话框只写了 `opacity: 0`，`display` 仍是 `flex`、铺满全屏，整页鼠标事件全被这层看不见的遮罩吃掉。补 `.yr-dlg[hidden] { display: none; }`。这个 bug 让拖拽类交互永远失效，光看截图发现不了。
- `dev\container-test.html`：新增树区块与 8 项断言，自检 42 项全过；`?treedemo=1` 供截图；`docs\img\tree-light.png` / `tree-dark.png` 两图。
- `src\container\layout.js` / `layout.css`：分栏布局。可拖分隔条（热区比视觉宽一倍，两块最小宽度都拖不破）、面板可折叠成竖标题窄轨、容器窄于断点自动改上下堆叠（`ResizeObserver` 看宿主自身宽度，不用全局媒体查询，同页面里宽窄两档可并存）；分隔条可聚焦，`←→` / `↑↓` 调 16px、按住 `Shift` 调 40px；折叠改内联 `flex` 前先存 `dataset.flex`，否则拖过的面板折不动。实测 6.59 / 2.70，预算按实测记 6.8 / 3.0。
- `src\container\tabs.js` / `tabs.css`：标签页。可关闭（`beforeclose` 可拦）、可拖拽排序（`pointerdown` 记位置，动过 8px 才算拖，`elementFromPoint` 找目标并按左右半区决定插前插后，抬手回写 `items` 并发 `reorder`）；`role="tablist"` / `role="tab"` / `role="tabpanel"` 与 `aria-selected`、`aria-controls` 齐全；`←→` 自动激活切换、`Home` / `End` 到头尾、`Delete` 关当前；标签溢出横向滚动不换行（换行会让内容区上下跳，点第二行容易错位）。实测 6.16 / 1.61，预算按实测记 6.5 / 2.0。
- `dev\container-test.html`：新增标签页与布局两个区块；自检 33 项全过（含布局 7 项：分隔条、拖拽改宽、超界被最小宽挡住、折叠与展开复原、`aria-expanded`、窄容器堆叠、`flex-direction`）；`?collapse=nav` 供截图。新增 `docs\img\tabs-light.png` / `tabs-dark.png` / `layout-light.png` / `layout-dark.png` / `layout-collapse.png` 五图。
- `src\container\dialog.js` / `dialog.css`：对话框，容器组第一件。模态 / 确认 / 抽屉三形态一套实现；遮罩与容器同一层 DOM（`e.target === el` 判是否点在遮罩上）；正文滚动锁用计数（两层叠着关掉上面那层不解下面的锁）；焦点三件——打开同步聚焦到 `type: 'primary'` 的按钮、`Tab` / `Shift+Tab` 面板内循环、关闭后焦点还给打开前的元素；`Esc` / 点遮罩 / × / 按钮四种关法，`beforeclose` 可拦；正文按纯文本插入（要结构就传 `Element`），不引原生弹窗。静态方法 `ask()` / `notice()` 返回 Promise。
- `dev\container-test.html`：对话框实机页，六种形态（模态 / 确认 / 提示 / 抽屉 / 无遮罩 / 拦关闭），`?selftest=1` 跑 9 项断言 + 框架自检（17 项全过），`?open=modal|drawer` 供截图。
- `docs\img\dialog-light.png` / `dialog-dark.png` / `dialog-drawer.png`：对话框预览三图。
- `src\form\date.js` / `date.css`：日期时间。三模式一套实现——`date` 选日、`datetime` 到分、`range` 两次点击定起止；日历全部按 UTC 自算（首日星期、当月天数都用 `Date.UTC`），不引日期库；标题可钻取 日 → 月 → 年（十年一屏）；`min` / `max` 逐格判可选，键盘方向键跨月移动、`Enter` 选、`Esc` 关；接口与 `input` / `combo` 对齐，事件 `input` / `beforechange` / `change` / `open` / `close`。实测 13.16 / 3.85，**明显超出原估 7.0 / 2.2**，按政策不砍功能，预算按实测登记 13.5 / 4.2（理由写进 `docs\控件清单与规格.md` 第六节）。
- `src\core\util.js`：内置图标表补 `calendar`，日期控件直接用 `util.iconEl('calendar')`，不再自绘小方块。
- `src\form\combo.js` / `combo.css`：下拉框。单选与多选一套实现，`items` 本地数组或 `adapter(query, done)` 远程取数（带 180ms 防抖）；`filter` 开键入筛选，本地筛选保留全量副本，删完关键字能退回完整列表；多选把已选项画成标签，标签上的 × 摘除单项；浮层 `position:fixed` 挂 body（窗口自带 `overflow:hidden`，放宿主里必被裁），下沿不够就翻到上方，页面滚动与窗口缩放时重摆；键盘收起态 `↑↓`/`Enter`/空格 打开，展开态移动跳过禁用项、`Enter` 选、`Esc` 关并回焦、`Tab` 直接收；接口与 `input` 对齐（`getValue` / `setValue` / `validate` / `reset` / `setDisabled` / `focus` / `destroy`），事件 `input` / `beforechange` / `change` / `open` / `close`；`a11y` 走 `role=combobox/listbox/option` 与 `aria-activedescendant`。实测 10.75 / 3.23，预算按实测登记 11.5 / 3.4。
- `dev\form-test.html`：新增下拉框三形态（可筛选单选、多选标签、含禁用项）与 4 项交互断言，自检 26 项全过；另加 `?open=combo`（截图时自动展开）与 `?scroll=<id>`（headless 下 `#hash` 滚动不可靠）。
- `docs\img\form-combo.png` / `form-combo-dark.png`：下拉框展开态亮暗两图。
- `src\core\core.js`：内核。九扩展点注册表（`_def` / `ext` / `extend`）、DOM 三件（`$` / `$$` / `el`）、事件（`on` / `off` / `offAll`，基于 `AbortController` 一次性回收）、`ready` / `nextTick` / `raf` 合帧、`token()` 令牌读取带缓存与 `token.clear()`、控件注册 `define` / `get` / `instanceOf` / `scan`（`data-yr-options` 只吃 JSON，绝不 eval）、`require` 分批加载器（并发 4、失败重试一次、CSS 先于 JS、路径只认 `manifest.chunks`）、`selfTest` 与 `selfTest.extend`。
- `src\core\util.js`：工具与九个扩展点的默认实现。时间三件（`fmtUTC` / `parseUTC` / `rel`）全部走 `getUTC*`，裸串直接判非法；`fmtNum` 走 `Intl`；`clamp` / `px` / `num`、`esc`、`isPlain` / `deepMerge`、`uid`、`debounce` / `throttle`（带 `cancel`）；10 个内置 24×24 SVG 图标与 `iconEl`；`UI._defLoad` 双通路（`file://` 下给可操作提示而不是空等）。
- `src\core\core.css`：CSS 第一层。盒模型重置、滚动条与焦点环基线、结构工具类（含唯一允许的 `!important`：`.yr-hide`）。
- `src\skin\skin.css`：CSS 第二层。`--yr-*` 令牌全表（亮/暗）、`--fscale` 四档联动、触控增高、高对比与减弱动效跟随、RTL 预留 `--yr-dir`。
- `src\skin\skin.js`：主题与缩放管理（`theme` / `setTheme` / `toggle` / `fscale` / `setFScale`），跟随系统亮暗，换肤后主动清令牌缓存；`localStorage` 只存这两项偏好。
- `dev\core-test.html`：中文自检页。用页内 `<script type="application/json">` 提供样本，**零请求**，可直接双击打开；覆盖框架自检、JSON 固定样本、令牌读取、未注册控件的优雅跳过，并提供主题/缩放/扩展点替换的交互实验区。
- `dev\core-test.en.html`：英文自检页。除文案外额外验证 `time.rel@1` 被英文实现**整体替换**（`zh-CN` 的「5 分钟前」被换掉而不是打补丁）、`i18n.load@1` 走 `__YRU_I18N__` 注入字典（仍是零请求）。实浏览器 21 项全过。
- `tools\pack.ps1`：组包脚本。读 `packs\*.json` → 展开 `@dep` 闭包 → 拓扑排序（检出环即 `exit 3`）→ 拼接出 `*.debug.js/.css` → terser 压 JS、esbuild 压 CSS → 逐控件出 `yrui.ctl.<id>.min.js/.min.css` → 实测 min 与 gzip → 判两套门禁 → 写 `dist\manifest.json`（含 `ver` / `cssVer` 的 hash8）。参数 `-Only` / `-NoChunks` / `-NoMin` / `-Keep` / `-Quiet` / `-ExportControls`；工具链缺失自动降级为只拼接并告警。
- `tools\pack.config.json`：组包配置（版本号、版权 banner、node/terser/esbuild 候选路径、压缩参数、单片告警线）。脚本内无任何硬编码路径与版本号。
- `src\shell\shell.js`：桌面壳（窗口管理器）。`open` / `close` / `closeAll` / `get` / `active` / `activate` / `minimize` / `restore` / `maximize` / `unmaximize` / `cascade` / `tile` / `update` / `mount` / `destroy`；14 个事件，`beforeopen` / `beforemaximize` / `beforeclose` 可 `preventDefault` 拦下。标题栏拖拽走 `pointerdown` + `setPointerCapture` + `transform` 位移，抬手只落一次 `left/top`；八向缩放柄；`title` 双击切最大化；手机档单窗 + 返回栈、不拖不缩。容器尺寸变化时把窗口重新钳进边界——窗口尺寸记的是用户意图，钳制只落在渲染值 `win.rect` 上，所以容器放大后窗口能自己长回去。压缩后 12.95 KB JS，预算 24 KB。
- `src\shell\shell.css`：窗口三层（`.yr-win` > `__bar` / `__body` > `__frame`）、八柄、加载骨架与错误态、手机档；活动窗口用「投影 + 标题栏底色 + 标题字色」三处一起区分，只靠一处时暗色下会糊成一片。
- `dev\shell-test.html`：窗口管理器自检页。12 个操作按钮 + 事件日志 + 窗口清单 JSON 岛（零请求）；`?auto=all|cascade` 直接铺好三个窗口，`?theme=light|dark` 固定主题，供截图与回归。
- `dev\win-demo.html`：被 iframe 载入的示例页，跟随壳的主题（同源读父文档 `data-yr-theme`），每秒更新计时验证 iframe 隔离。
- `docs\img\shell-light.png`、`docs\img\shell-dark.png`、`docs\img\shell-mobile.png`：由无头 Edge 从真实源码渲染（1280×860 亮/暗、680×872 手机档），README 预览用。
- `src\shell\taskbar.js`：任务栏。`pick` / `refresh` / `clock` / `mount` / `destroy`，事件 `pick` / `clock`；一窗一钮、活动窗口高亮、点击在「恢复 / 收起 / 置顶」之间切换；UTC 时钟对齐整秒走（`util.fmtUTC` + ` UTC`），不是每秒 `setInterval` 漂移。窗口清单从 `shell.list()` 读，不去碰私有字段。压缩后 4.45 KB JS。
- `src\shell\taskbar.css`：扁条布局、按钮区横向滚不换行、活动/最小化两态、等宽时钟。压缩后 1.43 KB CSS。
- `packs\pack.desk.json`：桌面壳最小包（core + util + skin + shell + taskbar），预算 60 KB，实测 12.92 KB gzip——用来量 M2 期的真实体积。
- `src\shell\pager.js`：分屏器。`mode: 'dots' | 'bars'` 两形态、`setIndex` 越界自动夹住、`setCount` 重建点、`beforechange` 可拦（`change` / `pick` 各发一次）、`←→` 换页且焦点跟着走。压缩后 3.54 KB JS（预算 4.0）。
- `src\shell\pager.css`：胶囊底 + 圆点 / 三根小条两形态、动效跟 `prefers-reduced-motion` 走。压缩后 1.34 KB CSS（预算 1.4）。
- `src\shell\icons.js`：图标分区（桌面图标网格）。列数按容器**宽高比**判（竖版 3 列、横版 4 列）并写进 CSS 变量 `--yr-icons-cols`，样式不硬编码阈值；拖拽超过 8px 才算排序（轻点不会误触）；右键与长按（500ms）都发 `menu`，排序结果发 `order`。压缩后 4.99 KB JS（预算 5.5）。
- `src\shell\icons.css`：网格按 `--yr-icons-cols` 排布、图标格触摸区不小于 44px、排序中的浮起态、手机档底部留出任务栏高度。压缩后 1.31 KB CSS（预算 1.5）。格子是**固定宽度从左侧排**（`--yr-icons-cell`，默认 5.25rem），不是 `1fr` 摊满一屏——图标该聚在边上，摊开就不像桌面了。
- `dev\desk-test.html`：产品形态展示页——图标铺底（三页图标切屏）+ 窗口管理器 + 任务栏 + 分屏器，点图标开窗，`?windows=0` 只留桌面、`?theme=` 固定主题，零请求。
- `src\core\util.js` 内置图标 10 → **22** 个：补 `list` / `user` / `chart` / `file` / `gear` / `lock` / `clock` / `download` / `truck` / `wallet`，桌面图标与后续表单控件都够用；规格不变（24×24、描边走 `currentColor`、2px 线宽），10 个图标合计约 1 KB。
- `dev\shell-test.html` 接入 `taskbar`（底部）与 `pager`（桌面下沿居中），自检 11 项全过。
- `tools\check-size.ps1`：体积门禁复核。读 `dist\manifest.json`，预算从**源文件头**取（不抄文档），逐控件比 `@size-budget`、逐包比 `budgetKB`；300 KB gzip 是用户定的硬红线，撞线就 `exit 2` 并点名，脚本不自行处理；到 90% 提前预警。控件散在 `src\core` / `src\shell` 等目录，按文件名找，不假设目录名等于控件名。
- `tools\check-all.ps1`：一键自检，风格 → 许可 → 组包 → 体积四环串跑，末尾汇总哪环没过；`-Only desk` 只组一个包，`-SkipPack` 只查现成 manifest。
- `dev\desk-test.html` 内置现场体检（`?selftest=1`）：9 项交互断言（图标格数、列数变量、任务栏按钮数、分屏换页换整屏图标、点图标开窗、窗体标题、任务栏收起/前置交接、再点恢复）外加框架自身登记的全部自检项，结果摊在右上角。
- `src\form\input.js`：表单组第一个控件。文本 / 密码 / 搜索 / 数字四类一套实现；`getValue` / `setValue` / `validate` / `reset` / `setDisabled` / `focus` 六件套接口（后面五件表单控件按同一套写）；事件 `input` / `beforechange`（可拦）/ `change`。外层 `.yr-input` 负责边框与焦点环、原生 input 只负责打字；搜索类带清除按钮，空值自动收起；`maxlength` 既显示字数，粘贴超长就地截断并给 2 秒提示——不让浏览器默默吞掉后半截。压缩后 5.69 KB JS（预算 6.0）。
- `src\form\input.css`：外层框体、焦点环、禁用态、清除按钮、字数、悬浮提示条（绝对定位，不撑高度）。压缩后 2.11 KB CSS（预算 2.5）。
- `dev\form-test.html`：六种形态实机页，`?selftest=1` 跑 7 项交互断言 + 框架自检（15 项全过）。
- `packs\pack.form.json`：表单最小包（内核 + input + check），预算 25 KB，实测 10.89 KB gzip。
- `src\form\check.js` / `check.css`：复选、单选、开关三形态一套实现。原生 `<input>` 保留（键盘、无障碍、表单提交都靠它），视觉交给自绘的 `.yr-check__mark`，靠父级类切勾选框 / 圆点 / 开关轨道；单选没给 `name` 时按实例自动生成，避免两个 radio 各选各的；`beforechange` 被拦时把界面回滚到上一个值，不让界面和值各说各话。`getValue` / `setValue` / `validate`（支持「至少选 N 项」）/ `reset` / `setDisabled` / `focus` 与 `input` 同款接口。实测 5.02 / 3.27，预算按实测记 **5.5 / 3.5**——CSS 比原估的 1.2 大，是因为三形态共用一套标记元素、开关还要单独画滑块，按政策不为省体积砍掉开关形态。
- `docs\img\form-input.png`：输入框预览图，README 双语版都已引用。
- **主题拆成两套**：`dm`（生产，出厂默认，算进所有入口包预算）与 `ios`（展示，圆角更大、标题栏毛玻璃、按压回弹，独立文件按需加载，**不设预算但按可上生产写**）。主题包与亮暗正交：`<html data-yr-theme="light|dark" data-yr-palette="dm|ios">`，任意组合成立。
- `UI.skin` 新增 `palette()` / `setPalette('dm'|'ios')`（首次切 ios 才注入 `<link id="yr-skin-ios">`，路径三级回退：`<html data-yr-ios>` → `skin.js` 同目录 → 当前目录），`pref()` 仍返回亮暗偏好，`iso` 作为旧写法被认下（当 `auto`／当 `ios`），老页面不抛错。
- `src\skin\skin.css`（dm）重做配色与质感：冷中性灰底（亮 `#f2f4f8` / 暗 `#0f1319`）、系统蓝主色（`#0b6bff` / `#4d9bff`）、圆角 6/10/14、阴影改三层、暗档焦点环改用 `accent-weak`。实测 5.25 / 3.13，预算 6 / 7。
- `src\skin\skin.ios.css`（ios 展示主题）：iOS 系统蓝 `#007aff`／`#0a84ff`、底色 `#f2f2f7`／纯黑、圆角 10/18/26、回弹曲线、窗口标题栏与任务栏毛玻璃（先给不透明兜底）、图标方圆形贴片（34%）悬停抬起按下回缩、窗口按钮按下缩 0.9、开关滑块与分屏圆点慢一档弹性过渡；`prefers-reduced-motion` 全量降级。压后 5.27 KB / gzip 2.05 KB，独立请求。
- `tools\pack.ps1` 额外产出 `dist\skin.ios.min.css` 并在 `manifest.json` 的 `optional` 段登记（`budgeted: false`），**不进任何入口包**；客户真要拿 ios 上生产，直接部署这个文件即可。
- `src\core\core.css` 补页面基线：`html` / `body` 的字体、字号、行高、前景/背景色、字体平滑全部取自令牌。少了这层，宿主页得自己抄一遍排版，抄漏一处业务页就和控件不在一个体系里。
- dm 生产主题精修：非活动窗口补 `--yr-shadow-1` 贴地投影（亮色下窗口与桌面同白时边界消失）、标题栏高度加一档 `space-1`（32px 太挤）、任务栏补投影把它从桌面上抬起来、图标贴片 32 → 36px 并改成白底 + 描边 + 投影。
- 修一个状态失效：图标贴片底与 hover 都用 `accent-weak`，鼠标移上去等于没反应；底改回 `surface`，hover 才看得出深浅差。- `tools\check-style.ps1` 令牌层豁免扩到 `skin\skin.*.css`（主题包同属令牌定义处），控件 CSS 仍一条不豁免。
- `docs\img\` 新增 `desk-ios.png` / `desk-ios-dark.png` / `form-ios.png` 三张展示主题图；其余八张按 dm 新配色重截；README 双语版说明双主题定位。

### Fixed
- **纠正「Edge 无头截图往 E: 盘写被拒」这个结论**：逐条对照实验后确认与盘符、ACL、文件系统都无关（E: 是 NTFS 固定盘、ACL 正常、PowerShell 自己能写），真因有两条。① `--screenshot` 收到**相对路径**时，Chromium 按自己的 cwd 落盘，落点无写权限 → `CreateFile` 返回 `0x5`，文件不生成；在同一路径换绝对路径连跑 3 次 3/3 成功，换到完全可写的 `%TEMP%` 用相对路径照样 `0x5`。② 用 `& $exe` 调 `msedge.exe`（GUI 子系统程序）PowerShell **不等待**，实测 25ms 就返回、截图要 ~1.3 秒，紧接着查文件必然"没生成"，这才是"时成时败"的来源。前两条里"先写 C 盘临时目录再拷进仓库"的经验只是绕开了①的表面现象。
- `grid`：**编辑中滚动会把用户打的字弄丢**。编辑框原来是格子的子节点，虚拟滚动一回收行池，框和字一起没了（实测：双击首行「名称」→ 改成别的 → 滚走 4000px → 滚回来，值还原）。改为挂在画布坐标系的浮层 `.yr-grid__edlayer` 上，位置按画布坐标算（表头、过滤行、固定列、横向滚动都不用手算），行滚出窗口时先 `visibility:hidden`，滚回来原位显出来；编辑结束即收浮层，画布里除了行不留别的东西。
- `grid`：树形行配了 `paging` 时改为**显式忽略并告警**，也不再挂分页条。树按需展开，父行翻到第二页、子行留在第一页，层级就断了——这种组合不该"看起来能用"。
- `grid`：大数据防崩四道闸。① 可视区一次最多铺 `maxRender`（默认 300，最小 30）行，宿主没给高度时 `clientHeight` 跟着内容涨会把标签页拖死，截住后照样能滚（行位置靠 `transform`）；② 画布高度封顶 800 万像素（Chrome 元素高度上限约 3300 万，百万行 × 34px 会越界把布局搞崩）；③ 一次灌入超过 `maxRows`（默认 20 万）行时告警，提示改走服务端分页；④ 列过滤输入压 160ms 防抖，不再每敲一个字全表过一遍。
- `grid`：表头全选框的选中数改成按选择版本号缓存，此前每帧都对全表 `filter` 一遍。
- `dev\table-test.html`：`ResizeObserver loop` 告警不再盖掉体检框——它只是浏览器嫌一帧里改得太多，不是页面出错。
- `tools\check-all.ps1` 直接读无 BOM 的 UTF-8 manifest 会炸：PowerShell 5.1 的 `Get-Content -Raw` 对无 BOM 的 UTF-8 走 ANSI，中文标题解成乱码后偶尔把引号吞掉，`ConvertFrom-Json` 报 `Invalid object passed in`。改为显式 `[IO.File]::ReadAllText($path, UTF8)`。这条时灵时不灵，早先是「运气好」才过的。
- `tools\pack.ps1 -ExportControls` 一跑就抛 `Argument types do not match`：PowerShell 5.1 里 `ConvertTo-Json -InputObject @($list)` 对「List 里装 OrderedDictionary」会炸，改 `$list.ToArray()` 才对。已派生 `tools\packer\controls.json`（7 项，全部来自源文件头）。
- `tools\packer\packer.html` 体积不再全是估算：能读到同目录 `controls.json` 就用实测预算覆盖，并在行上标「已实现」；读不到（`file://` 双击）仍按估算跑，不报错。依赖表也按真实 `@dep` 重建，取消主控件时的连带取消才不会算漏。
- `src\shell\icons.js` 两处真 bug（实浏览器里跑出来的）：`render()` 原来只在格子数变化时重建 DOM，`move()` 换了状态却没换画面——排序看着没反应；现在每次都重建，自检也改成同时核对 `ids()` 与 DOM 顺序。另一处是拖拽抬手后紧接着的 `click` 会再发一次 `pick`，等于每排一次序就顺手开个窗；加了一次性抑制标记。
- `src\shell\icons.css` 图标贴片换 `accent-weak` 浅底 + `shadow-1`：dm 底色是灰的，纯白贴片与桌面只有约 5% 明度差，远看等于没有图标框；浅底贴片在亮暗两档都立得住。
- `src\skin\skin.js`：`init()` 之前若已有人调 `setTheme()`（dev 页读 `?theme=` 就是这种情况），`media` 还是空，`resolve()` 会返回亮色再被 init 改回暗色，页面先闪一下。改成 `resolve()` 里补建 `matchMedia`。


- `src\table\pagebar.js`：`sizes` 传 `undefined` 时不再炸（原来 `Object.assign` 会把默认值盖成 `undefined`），空数组也回落到默认四档。
- `src\table\grid.css`：`.yr-grid__state{display:flex}` 会盖过 `hidden` 的默认 `display:none`，有数据时"没有数据"浮层仍挂在那儿；补 `[hidden]` 规则——与 `dialog` 遮罩同一个坑。

### Changed
- `grid` 预算再按实测重订：**41 / 7.6 → 42 / 8**（实测 **40.36 / 7.73**）。拖影、落点尺子、`clearSort` 加起来 JS 涨 1.1 KB、CSS 涨 0.36 KB，照旧改预算不砍功能；全量 gzip 50.20 KB（门禁 300 KB，余量 83%），`控件清单与规格.md` 第二节与第八节、README 双语体积表同步。
- `grid` 列字母改回**参照件那套两行表头**：上行列字母、下行标题，字母换等宽字体（`ui-monospace` / `Consolas`）、`line-height: 1`、字距 1px、`fg-weak` 六五成不透明度；列定义 `align: right` 时两行一起靠右，不出现「标题靠右、字母贴左」像两列的样子。两行总高仍压在 `--g-hh` 里，表头不因加字母长高（`yr-grid__hbox` 竖排 + `__ht` 行高 1.15）。自检 65 → **66 项**（新增「列字母在标题上一行」）。预算 CSS 7.4 → **7.6**（实测 39.24 / 7.37），全量 **49.92 KB**。
- `grid` 预算再按实测重订：**36 / 7.0 → 41 / 7.4**（实测 **39.18 / 7.06**）。键盘录入与校验钩子落地后 JS 涨 4.36 KB、CSS 涨 0.40 KB，按既定政策改预算、不砍功能；全量包 gzip 48.45 → **49.83 KB**（门禁 300 KB，余量 83%），`控件清单与规格.md` 第二节与第八节、README 双语体积表同步。
- `grid` 预算按实测重订：**31 / 6.0 → 36 / 7.0**（实测 34.82 / 6.66）。补齐序号列、列字母、重复键、弹窗编辑、上下移与兼容 API 后超了 4.5 KB，按既定政策改预算、不砍功能；全量包 gzip 46.70 → **48.45 KB**（门禁 300 KB，余量 84%），`控件清单与规格.md` 第二节与 README 双语体积表同步。
- **正文字号回到 14**：表格单元格与表头、分页条、菜单项、树节点、分栏标题、任务栏、窗口标题、日历日格全部从 `sm`（12）改回 `--yr-font-size-base`（14）。12 只留给附属信息（字数计数、输入提示、角标、日历星期缩写）。表格行高仍是 32，字号大了反而更清楚。
- `grid`：过滤行去掉上下内边距（输入框自己有高度，再包一层就是白吃一行像素），筛选带 35 → 27。
- `dev\table-test.html`：树形块改用 `height: 'auto'` 按内容撑开——几行就多高，不留白也不出滚动条，展开子节点时自己长。- **密度收紧（定版规矩）**：屏幕空间按稀缺资源处理，`皮肤与令牌.md` 第二节新增「密度规矩」——密集面垂直留白只到 `space-1`、横向 `space-2`；行高取 `--yr-size-ctl-h`；分级表头不等高；视觉尺寸可以小，但触控热区必须用伪元素补回 `ctl-h`。
- `grid`：默认 `rowHeight` 32（原来 34），`headRowHeight` 32，新增 `groupRowHeight` 26——分组表头只驮一个组名，跟叶子行一样高就是白占屏幕。一行表头 + 过滤行 + 两级表头的固定开销从 103px 降到 94px，448px 高的表格里可视行从 13 行涨到 14 行。
- `grid`：过滤行的吸附偏移改为只算表头高（`_hHeadOnly`），改表头高度时如果跟着把过滤行高度也算进去，过滤行会压住第一行数据——本轮一并校正。
- `pagebar`：上下留白 `space-2` → `space-1`，条高 42 → 34；翻页钮视觉仍是 `ctl-h-sm`，加伪元素把热区补回 `ctl-h`，手指按得准比多占 4 像素值。CSS 实测 1.45 KB，预算按实测 1.4 → 1.5。
- `dev\table-test.html`：示例行高改回令牌档 32，树形块高度按内容收到六行（原来留着一大块空白）。
- `tools\pack.ps1` 支持包清单里的 `_skipMissing`：`full` 包按最终形态把 19 个控件写全，还没实现的（combo / date / check / dialog / tabs / layout / tree / menu / tip / grid / pagebar）跳过并告警，manifest 里记进 `skipped`。落地一个就自动多打进一个，全部到齐时删掉这个开关即可回到严格模式；不带这个开关的包仍然按「缺控件就报错」处理。
- 控件预算按实测重订（`控件清单与规格.md` 第二节新增「预算怎么来」一段）：`taskbar` 4.0/1.2 → **5.0/1.6**、`pager` 5.0/1.0 → **4.0/1.4**、`icons` 4.0/1.0 → **5.5/1.5**、`shell` 保持 24/6。原则是表里的数字服务于实现，**不为压体积砍功能**；唯一硬红线是全量包 gzip 超 300 KB 必须上报。
- 体积口径定版：`@size-budget` 与 `控件清单与规格.md` 的 JS/CSS 两列按**压缩后产物**判，包级门禁仍按 gzip 判。`控件清单与规格.md`、`组包规范.md` 第八节同步改写，`manifest.json` 同时写 `minKB` 与 `gzipKB`。
- RTL 定版到 **`1.2.0`**：`项目目标.md` 第六节新增版本排期表，`皮肤与令牌.md` 第八节写明 `1.0.0` 只验收「接口在、写法对」，不验收实际显示。
- `tools\check-style.ps1`：新增按职责的文件级豁免（`skin.css` 免 CSS01–CSS04、`core.css` 免 CSS06）与行内逃生口 `yr-style-ok <规则号>`；修正 JS05 会把 `$$('...')` 误判成 jQuery 取值的假阳性。`tools\README.md` 同步写明豁免边界——控件 CSS 一条都不豁免。
- `src\skin\skin.js`：`@dep` 改成逗号分隔（`core,util`），组包脚本按规范只认逗号。
- `tools\check-style.ps1`：JS06 原来只按 `prototype.x =` 判，把自家构造器的原型也网了进去（`Shell.prototype.open = function` 被报违规）。规则本意是禁改**原生**原型，改成只匹配 `Array|Object|String|Number|Element|HTMLElement|Event|...` 这些内置对象的 `prototype`。
- `src\shell\shell.js` 三处真 bug（实浏览器里跑出来的，不是预想）：
  1. `active()` 原来取「z 最大」的窗口，最小化的窗口 `display:none` 但 z 还在，会被当成前台 → 任务栏点一下就误判成「点在活动窗上」。现在最小化的窗口不参与。
  2. `minimize()` 原来无条件把 `_order` 最后一个窗口提上来，收掉后台窗口会抢走别人的激活态。现在只有收的是前台窗口才交班。
  3. `_applyMode()` 从手机档回桌面档时没摘 `is-behind`，窗口会全留在「藏起来」的状态。现在回桌面档清掉。
  另加 `list()` 公开取窗口顺序、手机档 `_showMobile` 同一窗口不重复发 `activate`。

### 待做
- `tools\gen-api.ps1`、`tools\check-ext.ps1`、`tools\bench.ps1`、`tools\make-fixtures.ps1`
- 控件层（M2 续）：表单其余五件、容器、表格

## [0.1.0] - 2026-12-14

立项文档基线首次入库。**此版本没有任何框架代码**，只有规范、工具与参考件。

### Added
- `LICENSE`：MIT，版权主体宜昌亚荣软件开发有限公司。
- `docs\项目命名纪要.md`：项目定名 YRUI 的过程记录（含 YUI 方案被否决的理由）。
- `docs\项目目标.md`：目标、硬约束表、里程碑 M1–M6。
- `docs\组包规范.md`：源码结构、入口包（`lite` / `full`）、产物命名（稳定名 + `?v=hash8`）、`manifest.json`、脚本行为、体积门禁、加载优先级（P0/P1/P2）、分批加载，13.8 节定 CSS 随控件加载，第十四节记录打包器页面。
- `docs\控件清单与规格.md`：21 个控件的职责、API、事件、依赖、JS/CSS 体积预算；表格自研的完整规格与明确不做清单。
- `docs\皮肤与令牌.md`：`--yr-*` 令牌全表（亮/暗）、`--fscale` 尺寸联动、禁止硬编码清单、RTL 预留写法。
- `docs\事件与数据绑定.md`：事件模型、统一请求/响应契约、竞态取消、不引模板引擎的理由。
- `docs\性能基线.md`：加载与运行时指标红线、允许/禁止的技术、真机档位、回归门禁（劣化 10% 即失败）。
- `docs\安全基线.md`：XSS 默认路径与富文本例外、CSP 基线、令牌存储规则、供应链与许可、发版检查清单。
- `docs\代码风格与命名.md`：ES2022 纯 JS + JSDoc、机器可读文件头（`@control/@dep/@size-budget`）、命名规则、禁止清单、自检脚本约定。
- `docs\编辑器适配约定.md`、`docs\参考资料与来源.md`、`docs\前端库参考.md`、`docs\许可合规与浏览器基线.md`、`docs\开源准备.md`、`docs\测试与数据.md`、`docs\全球化约定.md`、`docs\API文档与查询.md`、`docs\版权与署名.md`、`docs\扩展接口约定.md`、`docs\压缩工具选型.md`。
- `tools\packer\packer.html`：分批组包页面。列出全部控件、必选项锁定不可取消、依赖自动补全并随主控件联动、JS/CSS 体积分列、生成 `packs\*.json` 与打包命令。
- `vendor\`：Framework7 8.3.3 与 Tabulator 6.3.1，**仅作视觉参照，不进任何入口包**；`vendor\SOURCES.md` 登记版本与 sha256。
- `ref\`：表格与树表的对照页，供实现时比对。
- `README.md` / `README.zh-CN.md`：项目说明（英/中）。
- `CONTRIBUTING.md`、`SECURITY.md`、`THIRD-PARTY-NOTICES.txt`、`.gitattributes`、`.gitignore`。

### Decided
- 许可：MIT（放弃 Apache-2.0）。
- 表格引擎：自研，弃用 Tabulator。
- 首批语言：只做 `zh-CN`；RTL 不做但留接口。
- 与 `E:\2023\YRUI`、`E:\2025\YR-ECMS-7.0\UI\YR.UI` 无版本关系，二者视为历史工程。
- 首次提交形态：文档基线起步，`src\` 留空。
- 拖拽编辑器：**自研**（nw.js 专用编辑器），不复用 CrossUI Builder、不写 XUI 转换器；CrossUI 只作交互参照。详见 `docs\编辑器适配约定.md` 第八节。
- npm v1 不发布。
- minify：JS 用 terser、CSS 用 esbuild（实测 gzip 后再省 49% / 52%）。
- 时间：纯 UTC，无时区机制。
- 浏览器基线：IE 全系不支持。

### Notes
- 体积基线实测（2026-12-14）：`windows.html` 60.9 KB gzip、`yr-grid.js` 30.3、F7 CSS 74.5、Tabulator 98.8，现状全量合计 338.3 KB，超 300 预算；按本规范抽离后估算 222 KB。
- 打包器页面里控件体积为估算值，真实数字以 `tools\pack.ps1` 实测的 `manifest.json` 为准。
