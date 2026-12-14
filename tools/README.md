# tools 目录

脚本一律纯 PowerShell，**不依赖 Node**（组包要用压缩器时另说）。所有脚本都在仓库根目录执行。

| 脚本 | 作用 | 状态 |
|---|---|---|
| `check-license.ps1` | 许可与供应链自检：LICENSE 主体、`vendor\SOURCES.md` 登记与 sha256、`src\` 文件头、`dist\` 是否误入库 | **已实现** |
| `check-style.ps1` | 代码风格自检：20 条禁止规则（eval / innerHTML / 硬编码颜色尺寸 / `!important` / 全局选择器 / 左侧属性 / Tab / 行长 / BOM / CRLF 等） | **已实现** |
| `pack.ps1` | 组包：按 `packs\*.json` 拼 JS/CSS、出分片、压缩、写 `manifest.json`、判体积门禁 | 待写（依赖 `src\`） |
| `check-size.ps1` | 体积门禁复核：按页面实际引用的文件清单实测 gzip 总量 | 待写 |
| `gen-api.ps1` | 从 JSDoc 生成 `api\index.json` 与模块页 | 待写 |
| `check-ext.ps1` | 校验已发布扩展点 id 未被移除 | 待写 |
| `bench.ps1` | 跑固定性能场景，与 `bench-out\baseline.json` 比对（劣化 >10% 失败） | 待写 |
| `make-fixtures.ps1` | 生成静态测试 JSON（0 行 / 1 行 / 50 行 / 10000 行 / 脏数据 / 多语言） | 待写 |
| `packer\packer.html` | 分批组包页面（选控件 → 出 `packs\*.json`），单文件自包含 | **已实现** |

## 用法

```powershell
# 全量自检（提交前跑这两条）
powershell -File tools\check-license.ps1
powershell -File tools\check-style.ps1

# 看风格规则清单，不检查
powershell -File tools\check-style.ps1 -List

# 放宽行长（默认 120）
powershell -File tools\check-style.ps1 -MaxLine 100
```

退出码：`0` 通过，`1` 有违规。可直接串在 CI 里。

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