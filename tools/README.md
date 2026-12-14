# tools 目录

脚本一律纯 PowerShell，**不依赖 Node**（组包要用压缩器时另说）。所有脚本都在仓库根目录执行。

| 脚本 | 作用 | 状态 |
|---|---|---|
| `check-license.ps1` | 许可与供应链自检：LICENSE 主体、`vendor\SOURCES.md` 登记与 sha256、`src\` 文件头、`dist\` 是否误入库 | **已实现** |
| `check-style.ps1` | 代码风格自检：20 条禁止规则（eval / innerHTML / 硬编码颜色尺寸 / `!important` / 全局选择器 / 左侧属性 / Tab / 行长 / BOM / CRLF 等） | **已实现** |
| `pack.ps1` | 组包：读 `packs\*.json` → 展开 `@dep` 闭包 → 拓扑排序 → 拼接 → terser/esbuild 压缩 → 出分片 → 实测 min/gzip → 判门禁 → 写 `dist\manifest.json`。另外 `-ExportControls` 可从 `src\` 头注释派生 `packer\controls.json` | **已实现** |
| `pack.config.json` | 组包配置：版本号、版权 banner、node/terser/esbuild 的候选路径、压缩参数、单片告警线。**运维改这里，脚本里没有硬编码** | **已实现** |
| `check-size.ps1` | 体积门禁复核：读 `dist\manifest.json`，逐控件比源码头里的 `@size-budget`、逐入口包比 `budgetKB`，并对 **300 KB gzip 全量红线**点名报警（到 90% 提前预警） | **已实现** |
| `check-all.ps1` | 一键自检：风格 → 许可 → 组包 → 体积，四环串起来跑，末尾汇总哪环没过 | **已实现** |
| `gen-api.ps1` | 从 JSDoc 生成 `api\index.json` 与模块页 | 待写 |
| `check-ext.ps1` | 校验已发布扩展点 id 未被移除 | 待写 |
| `bench.ps1` | 跑固定性能场景，与 `bench-out\baseline.json` 比对（劣化 >10% 失败） | 待写 |
| `make-fixtures.ps1` | 生成静态测试 JSON（0 行 / 1 行 / 50 行 / 10000 行 / 脏数据 / 多语言） | 待写 |
| `packer\packer.html` | 分批组包页面（选控件 → 出 `packs\*.json`），单文件自包含 | **已实现** |

## 用法

```powershell
# 提交前跑这一条就够：风格 + 许可 + 组包 + 体积，四环全过才算绿
powershell -File tools\check-all.ps1

# 只查最小包（调样式时最常用）
powershell -File tools\check-all.ps1 -Only desk

# 全量自检（老写法，只跑风格与许可两条）
powershell -File tools\check-license.ps1
powershell -File tools\check-style.ps1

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

## 风格自检的豁免机制（两层底座 + 行内逃生口）

20 条规则默认对 `src\` 下所有 `.js` / `.css` 生效，只有两处按职责豁免，且写死在脚本里、不可配置：

| 文件 | 豁免规则 | 理由 |
|---|---|---|
| `src\skin\skin.css` | CSS01 颜色 / CSS02 rgb / CSS03 hsl / CSS04 px | 令牌的定义处。颜色与基础 px 只能出现在这里，否则 `var(--yr-*)` 无从定义 |
| `src\core\core.css` | CSS06 全局选择器 | 重置层。`*` / `html` / `body` 的重置就是它的工作 |

控件 CSS（`src\<control>\*.css`）一条都不豁免。**不许把令牌往控件 CSS 里挪来"绕过"检查。**

第三类是行内逃生口：某一行确实必须破例时，在该行写上 `yr-style-ok <规则号>` 注释（如 `// yr-style-ok JS09 仅存主题`）。脚本命中该行时视为已人工确认并放行。用在 `innerHTML` 只喂常量表、`localStorage` 只存主题这类"规则无法自证、只能人工看"的地方；没有注释说明理由的逃生口，评审时按违规处理。

## 两个坑（已在本机踩过）

1. **.ps1 必须存成带 BOM 的 UTF-8**。Windows PowerShell 5.1 默认按 ANSI(936) 读脚本，没有 BOM 时中文注释会变乱码，连引号都会被误判成语法错误，报一堆莫名其妙的 `Missing ')'`。改脚本时注意保持 BOM。
2. **读中文文本文件要显式指定 UTF-8**。`Get-Content` 在 5.1 下按系统代码页读，`LICENSE`、`SOURCES.md` 这类 UTF-8 无 BOM 的文件会读成乱码，导致"版权主体找不到"这种假失败。脚本里统一用 `[System.IO.File]::ReadAllLines($p, [Text.Encoding]::UTF8)`。

## 待办

- [ ] `pack.ps1`：需要 `src\` 至少有一个控件才能真跑通，先按 `docs\组包规范.md` 第七节把参数与退出码定好再写
- [ ] 把上面八个脚本串成一个 `tools\check-all.ps1`（全绿才允许提交）
- [ ] `check-style.ps1` 的 JS09/JS10 目前只提示，后续可结合 `util.esc` 调用链做更准的判断