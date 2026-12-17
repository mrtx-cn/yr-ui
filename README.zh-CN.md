# YRUI　前端框架

<p>
  <a href="LICENSE"><img alt="许可证：MIT" src="https://img.shields.io/badge/license-MIT-3da639.svg"></a>
  <a href="https://github.com/mrtx-cn/yr-ui/actions/workflows/gates.yml"><img alt="门禁" src="https://github.com/mrtx-cn/yr-ui/actions/workflows/gates.yml/badge.svg"></a>
  <a href="https://github.com/mrtx-cn/yr-ui/releases"><img alt="版本" src="https://img.shields.io/badge/version-v0.1.0%20pre--alpha-orange.svg"></a>
  <img alt="全量体积：≤300 KB gzip" src="https://img.shields.io/badge/bundle-%E2%89%A4300%20KB%20gzip-blue.svg">
  <img alt="第三方依赖：0" src="https://img.shields.io/badge/dependencies-0-brightgreen.svg">
  <img alt="浏览器：ES2022" src="https://img.shields.io/badge/browsers-ES2022-brightgreen.svg">
  <img alt="语言：zh-CN | en" src="https://img.shields.io/badge/lang-zh--CN%20%7C%20en-lightgrey.svg">
</p>

> 同一套代码，PC 上是桌面，手机上是 App。不用再为会员端单独做一套后台。

**在线试玩：<https://mrtx-cn.github.io/yr-ui/>** —— 不用装、不用建，点开就能点图标开窗：桌面演示、API 文档（每页带「看案例」，一键在桌面里打开对应实物）、文档手册。

![YRUI 桌面：图标上的角标随消息连跳成 99+，点一下，窗口就从那个图标的位置张开](docs/img/desk-demo.gif)

**当前状态：pre-alpha。** 设计已在 `docs\` 定稿。已落地：内核（`core` / `util` / `net` / `xlsx` / `skin`）、**26 个控件全部落地**（桌面壳、表单、容器、表格）、页面 schema 解释器 `YR.UI.page()`（M4 / E0）、自动生成的 API 文档站、静态测试数据与双通路加载器，、RTL 补丁（1.2.0），以及十道脚本门禁（风格 / 许可 / 现代性 / 扩展点 / 可读性 / 全球化 / 组包 / 编辑器端到端 / 体积 / 类型声明）。拖拽编辑器是独立商业产品，不在本仓库。剩余：容器插槽（M4 / E1）。

## 预览

按产品该有的样子铺的桌面：最底层是图标网格，窗口压在上面，分屏器贴桌面下沿，任务栏垫底。全部由 `src\` 里的真实源码渲染、无头 Edge 截图，不是效果图：

主题分两套并行。**`dm` 是生产主题，也是出厂默认**：克制、省体积，算进每个入口包的预算。**`ios` 是展示主题**：圆角更大、标题栏毛玻璃、按压带弹性，独立一个样式文件，切过去时才请求——生产包里一个字节都不带它。两套都跟着系统亮暗走，用户也可自行锁定 `light` / `dark`。

![YRUI 桌面：图标网格与任务栏](docs/img/desk-light.png)

同一页面开两个窗口、暗色主题（只切一套令牌，没多写一行 CSS）：

![YRUI 桌面：暗色](docs/img/desk-dark.png)

同一份代码在 680 px 下——图标从 4 列降为 3 列，壳切到手机档（一次一窗、标题栏带返回箭头）：

![YRUI 桌面：手机档](docs/img/desk-mobile.png)

单看窗口管理器，三窗平铺：

![YRUI 窗口管理器：亮色](docs/img/shell-light.png)

暗色下活动窗口靠「下划线 + 投影」两处一起区分：

![YRUI 窗口管理器：暗色](docs/img/shell-dark.png)

手机档的窗口管理器——一次一窗、标题栏返回箭头、任务栏不动：

![YRUI 窗口管理器：手机档](docs/img/shell-mobile.png)

同一个桌面换 `ios` 展示主题——方圆形图标贴片、毛玻璃标题栏、按压回弹，样式表在生产环境里一个字节都不会被下载：

![YRUI 桌面：ios 展示主题](docs/img/desk-ios.png)

![YRUI 桌面：ios 展示主题，暗色](docs/img/desk-ios-dark.png)

表单三件 `input` / `check` / `combo`——四类输入形态、搜索带清除、实时字数、粘贴超长就地截断（不默默吞字）；下拉框单选与多选一套实现，带键入筛选、禁用项、键盘上下与 Esc。亮暗两套主题同一批令牌出图：

![YRUI 输入框](docs/img/form-input.png)

![YRUI 表单控件：深色主题](docs/img/form-dark.png)

![YRUI 下拉框：展开态](docs/img/form-combo.png)

![YRUI 下拉框：深色展开态](docs/img/form-combo-dark.png)

日期控件 `date`——日历自己算（不引日期库）、全程 UTC、标题可钻取到月与十年、可选到分、区间两次点击定起止：

![YRUI 日期控件](docs/img/form-date.png)

![YRUI 日期控件：深色主题](docs/img/form-date-dark.png)

![YRUI 区间选择](docs/img/form-range.png)

上传 `upload`——拖拽区 + 多文件 + 逐文件进度；文件名先净化再显示，超限、类型不对在框下直接说；`url` 不给就只收不发：

![YRUI 上传](docs/img/form-upload.png)

富文本 `editor`——粗体 / 斜体 / 列表 / 链接，全部用 `Range` 手拼节点（不用已废弃的 `execCommand`）；粘什么都过一遍白名单，`script`、`javascript:`、外链样式进不来：

![YRUI 富文本](docs/img/form-editor.png)

容器组第一件 `dialog`——模态、确认、抽屉三形态；`Esc` 关、焦点陷阱、关完焦点还给原处、`beforeclose` 可拦。不用原生弹窗：

![YRUI 对话框](docs/img/dialog-light.png)

![YRUI 对话框：深色主题](docs/img/dialog-dark.png)

![YRUI 抽屉](docs/img/dialog-drawer.png)

标签页 `tabs`——可关闭、可拖拽排序，`←→` 换标签、`Home` / `End` 到头尾、`Delete` 关当前，标签溢出横向滚动不换行：

![YRUI 标签页](docs/img/tabs-light.png)

![YRUI 标签页：深色主题](docs/img/tabs-dark.png)

布局 `layout`——分隔条可拖、面板可折成窄轨、容器窄了自动上下堆叠（断点看容器自身宽度，不看视口）：

![YRUI 分栏布局](docs/img/layout-light.png)

![YRUI 分栏布局：折叠成窄轨](docs/img/layout-collapse.png)

树 `tree`——异步子节点、复选半选、拖拽改层级、全键盘（`↑↓` 走行、`←` 上跳或收起、`→` 展开或进子层、空格勾选）：

![YRUI 树](docs/img/tree-light.png)

![YRUI 树：深色主题](docs/img/tree-dark.png)

菜单 `menu`——右键菜单与下拉菜单同一个类，多级子菜单、禁用项、`Esc` 逐层退：

![YRUI 菜单](docs/img/menu-light.png)

![YRUI 菜单：深色主题](docs/img/menu-dark.png)

提示 `tip`——悬停气泡与提示条一套代码，气泡自动避开视口边缘，提示条走 `aria-live` 读屏播报：

![YRUI 提示](docs/img/tip-light.png)

![YRUI 提示：深色主题](docs/img/tip-dark.png)

数据表格 `grid`——虚拟滚动（一万行 DOM 里只留十几行）、左右固定列、两层分组表头、列内过滤与全局搜索、`shift` 多列排序、八种编辑器（文本 / 数字 / 下拉含多选 / 日期 / 换行 / 勾叉 / 星标 / 滑杆）、行选择含半选、树形行异步子节点、空 / 错 / 载三态。Tabulator 那套常用调用名（`getRows` / `getSelected` / `selectRow` / `deselectRow` / `getColumn` / `redraw`）原样可用，照着 Tabulator 写的代码基本不用改：

![YRUI 数据表格](docs/img/grid-light.png)

![YRUI 数据表格：深色主题](docs/img/grid-dark.png)

树形行（展开后缩进、异步取子节点）：

![YRUI 表格树形行](docs/img/grid-tree.png)

双击进编辑，编辑框挂在画布浮层上，滚多远都不丢字；表头可拖拽换列序，行可拖拽重排——整行拎起来挂在指针下面跟手走，落点线压在拖影上沿，拖出表格也不会撑出滚动条：

![YRUI 表格编辑](docs/img/grid-edit.png)

![YRUI 表格拖行重排](docs/img/grid-drag.png)

序号列（跨页连续）配 `⋮⋮` 抓手按住即拖、表头列字母（上行字母、下行标题，跟参照件同版式）、重复键标红、长文本弹窗编辑；列上给 `editorPopup: true` 就行：

![YRUI 表格序号列与重复键](docs/img/grid-more.png)

![YRUI 表格序号列与重复键（亮色）](docs/img/grid-more-light.png)

键盘直接走格：方向键移动、`Tab` 顺次跳格、`Enter` 开编辑、`Ctrl+Z` 撤销改过的值（`Ctrl+Y` 重做）；`Shift` 加方向键或 `Shift` 点格子拉一块矩形选区，`Ctrl+A` 全选、`Ctrl+C` 复制、`Ctrl+V` 粘贴——从 Excel 里拷一片过来直接铺进表格，每格按列的类型落值，粘错一格单独退。列上给 `required` 或 `validator` 就能拦住坏值，没过不写数据、编辑框原地留着并标红：

![YRUI 表格键盘光标](docs/img/grid-nav.png)

![YRUI 表格校验拦截](docs/img/grid-invalid.png)

列上写 `formatter: 'money'` 就是千分位金额，`'progress'` 是进度条，`'star'` / `'tickCross'` / `'color'` / `'link'` / `'image'` 同理——名字照 Tabulator，旧列定义不用改写成函数。带结构的格子由框架造节点，行数据永远不进 `innerHTML`；`javascript:` 这类地址直接降级成纯文本，不给 `href`：

![YRUI 表格格式化器](docs/img/grid-fmt.png)

分页器 `pagebar`——独立小控件，表格装不装它都行：

![YRUI 分页器](docs/img/pagebar-light.png)

---

## 这是什么

YRUI 不是重写，是从一个已经在跑的多窗口桌面壳里抽离出来的前端框架。它只赌一件事：**一套代码既是 PC 上的真桌面，也是手机上的真 App**，而不是做两个产品。

- **零第三方运行时**：没有 jQuery、没有 React/Vue、没有 polyfill、没有日期库。
- **预算是硬的，不是口号**：全量 ≤ 300 KB gzip，真实压缩实测，构建门禁拦。
- **按控件加载**：每个控件一片 JS + 一片自己的 CSS，`YR.UI.require(id)` 一起取。
- **PC 与手机同一份产物**：形态按容器宽度定，不按 UA 判断。

## 体积

| | 体积（gzip） |
|---|---|
| 全量 26 个控件（实测） | 85.14 KB |
| 轻量入口（引导/登录页） | 13.08 KB（门禁 30 KB）|
| 全量入口（桌面） | 门禁 300 KB，余量 72% |
| API 文档站首开（页面 + 索引 + 最大模块） | 29.56 KB（门禁 30 KB）|

对照：本项目替代的 XUI，`xui-all.js` gzip 410 KB；借观感的 Framework7，光 CSS 就 74.5 KB；弃用的 Tabulator 98.8 KB。

无头实测的自检量：**25 个自检页、约 770 项断言**，`powershell -File tools\selftest.ps1` 一条命令跑完并出一张表（页 / 项数 / 判定）。这里**故意不写死逐页明细**：项数是每页运行时自己报的，而且少数页会随本机状态浮动（打包器页有 `dist\` 派生清单时 23 项、干净克隆 20 项），总数因此有几项出入。配置里每一页都必须匹配自己的 `ok` 正则才算过，否则整轮退出 1。另有 15 项人工核对。门禁：`check-all.ps1` 默认十道（风格 60 文件 / 26576 行 0 违规（`src\`）、许可、现代性——用到的 CSS/JS 特性逐项对壳内核 Firefox 152、扩展点、可读性（WCAG 对比度）、全球化（零外部请求 / 相对路径 / 无 cookie 状态 / 时间只走 UTC）、组包、编辑器端到端（编辑器工具不在时明着打印跳过）、体积、类型声明），`-WithTouch` 追加触屏门禁（真 Gecko 造一台假手机，验按压态 18 项），`-WithBench` 追加性能门禁，`-All` 保留只为旧命令不报错。

## 长什么样

```html
<link rel="stylesheet" href="dist/yrui.all.min.css?v=a1b2c3d4">
<script src="dist/yrui.all.min.js?v=a1b2c3d4"></script>
<script>
  var grid = new YR.UI.grid('#host', {
    columns: [
      { field: 'code', title: '编号', width: 120, sortable: true },
      { field: 'name', title: '名称', minWidth: 160, editor: 'text' }
    ],
    height: '100%',
    data: { adapter: 'static', url: 'data/grid.json' }
  });
</script>
```

分批加载（桌面用，按需）：

```js
await YR.UI.require('grid');   // 自动带依赖，先到 CSS 再挂 JS
```

**想直接看效果**：`demo\index.html`——表单 6 个、容器 6 个、表格 2 个控件的可点示例，直接引 `src\`，clone 下来双击就开，不需要先构建。

## 浏览器基线

只支持常青浏览器：Chromium 100+、Firefox 100+、Safari 15.4+。**IE 全系不支持**，不写 polyfill、不写兼容分支。这是刻意的取舍：用它换体积。

## 时间

只认 UTC。框架里没有时区机制，`YR.UI.ext('time.fmt@1')` 是唯一格式化入口，默认实现输出 `2026-12-11 12:43:28 UTC`。业务要显示 `UTC+8` 就替换这一个函数（`YR.UI.extend('time.fmt@1', fn)`），表格的时间列与任务栏时钟会一起跟随，不必 fork。

## 数据

只认 JSON，不支持 XML。测试与演示全部跑 `testdata\` 下的静态 JSON，不需要服务器、不需要 mock；`file://` 下 `fetch` 被 CORS 拦，所以每份 json 旁边带一份生成的 `.json.js` 孪生（孪生文件不许手改）。入口：`tests\runner.html`。

## 目录

```
docs\            规范文档（中文），先看这里
demo\            可点的示例页：表单、容器、表格，直接引 src\，双击即开
src\             框架源码：core\ skin\ shell\ 每个控件一个目录
api\             生成的 API 元数据 + API 文档站（生成物，不许手改）
i18n\            构建搜索索引用的停用词与同义词表
dev\             零请求自检页，任意浏览器直接打开
tests\           测试入口（静态 JSON，file:// 可跑）
testdata\        15 份 fixture + 生成的 .json.js 孪生 + 清单（孪生不许手改）
packs\           组包清单
tools\           构建/自检脚本 + 打包器页面
vendor\          第三方参照文件（不进产物），见 vendor\SOURCES.md
ref\             对照用参考页
dist\            组包产物（tools\pack.ps1 生成，不入库）
```

> 拖拽编辑器（YRUI Editor）是亚荣的独立商业产品，**源代码不在本仓库**，见 <https://www.mrtx.cn/yrui>。本仓库只有框架。

## 文档索引

| 文件 | 内容 |
|---|---|
| `项目目标.md` | 目标、硬约束、里程碑 |
| `进展与下一步.md` | 当前状态、待办与待拍板 |
| `组包规范.md` | 组包、入口包、分片加载、体积门禁 |
| `控件清单与规格.md` | 26 个控件的 API、事件、依赖、体积预算 |
| `皮肤与令牌.md` | 设计令牌、主题、RTL 预留 |
| `事件与数据绑定.md` | 事件模型、数据适配契约 |
| `性能基线.md` | 可量化的性能红线与门禁 |
| `安全基线.md` | XSS、CSP、存储、供应链（对标等保 2.0） |
| `代码风格与命名.md` | 风格、命名、机器可读文件头 |
| `全球化约定.md` | 语言机制、纯 UTC 规则 |
| `扩展接口约定.md` | 扩展点（已发布 id 永久不移除） |
| `编辑器适配约定.md` | 可视化编辑器的接入契约 |
| `API文档与查询.md` | 自动生成的 API 文档 |
| `开源准备.md` | 开源清单 |
| `许可合规与浏览器基线.md` | 许可边界、浏览器与内核基线 |
| `许可与闭源.md` | MIT 与编辑器自有许可的分界、闭源选项 |
| `版权与署名.md` | 版权主体、署名与文件头 |
| `测试与数据.md` | 自检页清单、测试数据口径 |
| `参考资料与来源.md` | 来源工程、只读参照清单 |
| `项目命名纪要.md` | 命名、称呼与路径约定 |
| `压缩工具选型.md` | terser / esbuild 选型实测 |
| `前端库参考.md` | F7、Tabulator 的取舍记录 |

## 许可

MIT，见 `LICENSE`（授权范围与不覆盖的部分见 `LICENSE-SCOPE.md`）。具体是：`src\` 那 26 个控件永久 MIT。**拖拽编辑器是独立商业产品，源代码不在本仓库**，不适用本许可，见 `LICENSE-SCOPE.md` 与 <https://www.mrtx.cn/yrui>。`v1.0-mit`（2026-12-15）是最后一个 MIT 版本节点，此后的版本若改授权，不影响此前已发布的版本。
版权所有 (c) 2026 宜昌亚荣软件开发有限公司
项目主页：https://www.mrtx.cn/yrui

第三方声明见 `THIRD-PARTY-NOTICES.txt`。