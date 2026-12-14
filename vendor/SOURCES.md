# Third-party sources

第三方文件登记表。**任何进 `vendor\` 的文件都必须在这里有一行**，否则 `tools\check-license.ps1` 失败。

约束来源：`docs\许可合规与浏览器基线.md`（许可白名单）、`docs\安全基线.md` 第六节（供应链）。

| 文件 | 版本 | 许可 | 用途 | 字节 | sha256 |
|---|---|---|---|---|---|
| `framework7\framework7-bundle.min.css` | 8.3.3 | MIT | **仅视觉参照**，不进任何入口包 | 526,185 | `70af2a07f44e7dfc181442782831350ca210a844bb193d7f566ad9afe2967eac` |
| `tabulator\tabulator.min.js` | 6.3.1 | MIT | **仅视觉/交互参照**，v1 弃用（自研 grid 取代） | 442,820 | `e952272c3b2afa4ebb60cef5db8cbe9cbaabaa52b50c3cd3d22993ca5215a6ff` |
| `tabulator\tabulator_simple.min.css` | 6.3.1 | MIT | 同上 | 29,653 | `d8b6486425c8d7c3f273a16250b4917d15dd61b2935ca64edd70108b07cdc3ff` |

## 说明

- **这两个库在 v1 里都不进运行时**。`vendor\` 存在的意义是"改样式时能对着原文件看"，以及给 `ref\` 的对照页提供素材。任何入口包（`yrui.min.js` / `yrui.all.min.js`）都不引用 `vendor\` 下的文件，这一点由 `tools\check-size.ps1` 复核。
- 升级规则：换版本必须同时更新本表的版本号与 sha256，并在提交说明里写明升级原因；**不许只替换文件不改表**。
- 许可义务：MIT 要求保留版权头。这两个文件是 `*.min.*`，版权头已在压缩产物首行保留，不得手工删除。
- 来源：npm 官方包（`framework7@8.3.3`、`tabulator-tables@6.3.1`），非 CDN、非二次分发站。