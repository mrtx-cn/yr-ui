# Third-party sources

第三方文件登记表。**任何进 `vendor\` 的文件都必须在这里有一行**，否则 `tools\check-license.ps1` 失败。

约束来源：`docs\许可合规与浏览器基线.md`（许可白名单）、`docs\安全基线.md` 第六节（供应链）。

| 文件 | 版本 | 许可 | 用途 | 字节 | sha256 |
|---|---|---|---|---|---|
| `framework7\framework7-bundle.min.css` | 8.3.3 | MIT | **仅视觉参照**，不进任何入口包 | 526,185 | `70af2a07f44e7dfc181442782831350ca210a844bb193d7f566ad9afe2967eac` |

## 说明

- **这个库在 v1 里不进运行时**。`vendor\` 存在的意义是"改样式时能对着原文件看"。任何入口包（`yrui.min.js` / `yrui.all.min.js`）都不引用 `vendor\` 下的文件，这一点由 `tools\check-size.ps1` 复核。
- **Tabulator 已于 2026-12-15 移除**（`vendor\tabulator\` 两份文件 + `ref\grid-demo.html` / `ref\treegrid.html` 两个对照页，共约 590 KB）。自研 `grid` 已对齐我们要用的那套 Tabulator 调用面（`getRows` / `getSelected` / `selectRow` / `deselectRow` / `getColumn` / `redraw`），不再需要原件对照；要用时从 npm `tabulator-tables@6.3.1` 或 `https://tabulator.info` 现取，那是 MIT，取回后按本表格式重新登记。
- 升级规则：换版本必须同时更新本表的版本号与 sha256，并在提交说明里写明升级原因；**不许只替换文件不改表**。
- 许可义务：MIT 要求保留版权头。本文件是 `*.min.*`，版权头已在压缩产物首行保留，不得手工删除。
- 来源：npm 官方包（`framework7@8.3.3`），非 CDN、非二次分发站。