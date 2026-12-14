# Changelog

本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/)。格式参照 Keep a Changelog。

## [Unreleased]

### Added
- `src\core\core.js`：内核。九扩展点注册表（`_def` / `ext` / `extend`）、DOM 三件（`$` / `$$` / `el`）、事件（`on` / `off` / `offAll`，基于 `AbortController` 一次性回收）、`ready` / `nextTick` / `raf` 合帧、`token()` 令牌读取带缓存与 `token.clear()`、控件注册 `define` / `get` / `instanceOf` / `scan`（`data-yr-options` 只吃 JSON，绝不 eval）、`require` 分批加载器（并发 4、失败重试一次、CSS 先于 JS、路径只认 `manifest.chunks`）、`selfTest` 与 `selfTest.extend`。
- `src\core\util.js`：工具与九个扩展点的默认实现。时间三件（`fmtUTC` / `parseUTC` / `rel`）全部走 `getUTC*`，裸串直接判非法；`fmtNum` 走 `Intl`；`clamp` / `px` / `num`、`esc`、`isPlain` / `deepMerge`、`uid`、`debounce` / `throttle`（带 `cancel`）；10 个内置 24×24 SVG 图标与 `iconEl`；`UI._defLoad` 双通路（`file://` 下给可操作提示而不是空等）。
- `src\core\core.css`：CSS 第一层。盒模型重置、滚动条与焦点环基线、结构工具类（含唯一允许的 `!important`：`.yr-hide`）。
- `src\skin\skin.css`：CSS 第二层。`--yr-*` 令牌全表（亮/暗）、`--fscale` 四档联动、触控增高、高对比与减弱动效跟随、RTL 预留 `--yr-dir`。
- `src\skin\skin.js`：主题与缩放管理（`theme` / `setTheme` / `toggle` / `fscale` / `setFScale`），跟随系统亮暗，换肤后主动清令牌缓存；`localStorage` 只存这两项偏好。
- `dev\core-test.html`：中文自检页。用页内 `<script type="application/json">` 提供样本，**零请求**，可直接双击打开；覆盖框架自检、JSON 固定样本、令牌读取、未注册控件的优雅跳过，并提供主题/缩放/扩展点替换的交互实验区。
- `dev\core-test.en.html`：英文自检页。除文案外额外验证 `time.rel@1` 被英文实现**整体替换**（`zh-CN` 的「5 分钟前」被换掉而不是打补丁）、`i18n.load@1` 走 `__YRU_I18N__` 注入字典（仍是零请求）。实浏览器 21 项全过。
- `tools\pack.ps1`：组包脚本。读 `packs\*.json` → 展开 `@dep` 闭包 → 拓扑排序（检出环即 `exit 3`）→ 拼接出 `*.debug.js/.css` → terser 压 JS、esbuild 压 CSS → 逐控件出 `yrui.ctl.<id>.min.js/.min.css` → 实测 min 与 gzip → 判两套门禁 → 写 `dist\manifest.json`（含 `ver` / `cssVer` 的 hash8）。参数 `-Only` / `-NoChunks` / `-NoMin` / `-Keep` / `-Quiet` / `-ExportControls`；工具链缺失自动降级为只拼接并告警。
- `tools\pack.config.json`：组包配置（版本号、版权 banner、node/terser/esbuild 候选路径、压缩参数、单片告警线）。脚本内无任何硬编码路径与版本号。

### Changed
- 体积口径定版：`@size-budget` 与 `控件清单与规格.md` 的 JS/CSS 两列按**压缩后产物**判，包级门禁仍按 gzip 判。`控件清单与规格.md`、`组包规范.md` 第八节同步改写，`manifest.json` 同时写 `minKB` 与 `gzipKB`。
- RTL 定版到 **`1.2.0`**：`项目目标.md` 第六节新增版本排期表，`皮肤与令牌.md` 第八节写明 `1.0.0` 只验收「接口在、写法对」，不验收实际显示。
- `tools\check-style.ps1`：新增按职责的文件级豁免（`skin.css` 免 CSS01–CSS04、`core.css` 免 CSS06）与行内逃生口 `yr-style-ok <规则号>`；修正 JS05 会把 `$$('...')` 误判成 jQuery 取值的假阳性。`tools\README.md` 同步写明豁免边界——控件 CSS 一条都不豁免。
- `src\skin\skin.js`：`@dep` 改成逗号分隔（`core,util`），组包脚本按规范只认逗号。

### 待做
- `tools\check-size.ps1`、`tools\gen-api.ps1`、`tools\check-ext.ps1`、`tools\bench.ps1`、`tools\make-fixtures.ps1`
- 控件层（M2 起）：桌面壳、表单、容器、表格

## [Unreleased]

### Added
- `src\core\core.js`：内核。九扩展点注册表（`_def` / `ext` / `extend`）、DOM 三件（`$` / `$$` / `el`）、事件（`on` / `off` / `offAll`，基于 `AbortController` 一次性回收）、`ready` / `nextTick` / `raf` 合帧、`token()` 令牌读取带缓存与 `token.clear()`、控件注册 `define` / `get` / `instanceOf` / `scan`（`data-yr-options` 只吃 JSON，绝不 eval）、`require` 分批加载器（并发 4、失败重试一次、CSS 先于 JS、路径只认 `manifest.chunks`）、`selfTest` 与 `selfTest.extend`。
- `src\core\util.js`：工具与九个扩展点的默认实现。时间三件（`fmtUTC` / `parseUTC` / `rel`）全部走 `getUTC*`，裸串直接判非法；`fmtNum` 走 `Intl`；`clamp` / `px` / `num`、`esc`、`isPlain` / `deepMerge`、`uid`、`debounce` / `throttle`（带 `cancel`）；10 个内置 24×24 SVG 图标与 `iconEl`；`UI._defLoad` 双通路（`file://` 下给可操作提示而不是空等）。
- `src\core\core.css`：CSS 第一层。盒模型重置、滚动条与焦点环基线、结构工具类（含唯一允许的 `!important`：`.yr-hide`）。
- `src\skin\skin.css`：CSS 第二层。`--yr-*` 令牌全表（亮/暗）、`--fscale` 四档联动、触控增高、高对比与减弱动效跟随、RTL 预留 `--yr-dir`。
- `src\skin\skin.js`：主题与缩放管理（`theme` / `setTheme` / `toggle` / `fscale` / `setFScale`），跟随系统亮暗，换肤后主动清令牌缓存；`localStorage` 只存这两项偏好。
- `dev\core-test.html`：中文自检页。用页内 `<script type="application/json">` 提供样本，**零请求**，可直接双击打开；覆盖框架自检、JSON 固定样本、令牌读取、未注册控件的优雅跳过，并提供主题/缩放/扩展点替换的交互实验区。
- `dev\core-test.en.html`：英文自检页。除文案外额外验证 `time.rel@1` 被英文实现**整体替换**（`zh-CN` 的"5 分钟前"被换掉而不是打补丁）、`i18n.load@1` 走 `__YRU_I18N__` 注入字典（仍是零请求）。实浏览器 21 项全过。
- `tools\pack.ps1`：组包脚本。读 `packs\*.json` → 展开 `@dep` 闭包 → 拓扑排序（检出环即 `exit 3`）→ 拼接出 `*.debug.js/.css` → terser 压 JS、esbuild 压 CSS → 逐控件出 `yrui.ctl.<id>.min.js/.min.css` → 实测 min 与 gzip → 判两套门禁 → 写 `dist\manifest.json`（含 `ver` / `cssVer` 的 hash8）。参数 `-Only` / `-NoChunks` / `-NoMin` / `-Keep` / `-Quiet` / `-ExportControls`；工具链缺失自动降级为只拼接并告警。
- `tools\pack.config.json`：组包配置（版本号、版权 banner、node/terser/esbuild 候选路径、压缩参数、单片告警线）。脚本内无任何硬编码路径与版本号。

### Changed
- 体积口径定版：`@size-budget` 与 `控件清单与规格.md` 的 JS/CSS 两列按**压缩后产物**判，包级门禁仍按 gzip 判。`控件清单与规格.md`、`组包规范.md` 第八节同步改写，`manifest.json` 同时写 `minKB` 与 `gzipKB`。
- RTL 定版到 **`1.2.0`**：`项目目标.md` 第六节新增版本排期表，`皮肤与令牌.md` 第八节写明 `1.0.0` 只验收"接口在、写法对"，不验收实际显示。
- `tools\check-style.ps1`：新增按职责的文件级豁免（`skin.css` 免 CSS01–CSS04、`core.css` 免 CSS06）与行内逃生口 `yr-style-ok <规则号>`；修正 JS05 会把 `$$('...')` 误判成 jQuery 取值的假阳性。`tools\README.md` 同步写明豁免边界——控件 CSS 一条都不豁免。
- `src\skin\skin.js`：`@dep` 改成逗号分隔（`core,util`），组包脚本按规范只认逗号。

### 待做
- `tools\check-size.ps1`、`tools\gen-api.ps1`、`tools\check-ext.ps1`、`tools\bench.ps1`、`tools\make-fixtures.ps1`
- 控件层（M2 起）：桌面壳、表单、容器、表格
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
