# 参与贡献

先读完这四份，再动代码：`docs\项目目标.md`（目标与硬约束）、`docs\代码风格与命名.md`（怎么写）、`docs\组包规范.md`（怎么打包）、`docs\许可合规与浏览器基线.md`（能不能用）。

## 一、能提什么

| 类型 | 欢迎度 | 说明 |
|---|---|---|
| 修 bug | 很欢迎 | 带复现步骤和最小样例 |
| 新控件 | 先讨论 | 新控件要吃体积预算，须先在本仓库 Issue 里说清体积与用法 |
| 性能优化 | 很欢迎 | 必须带前后对比数字（同一台机器、同一场景） |
| 文档纠错 | 很欢迎 | 中文文档，直说哪里错 |
| 换构建链（webpack/vite/TS） | 不接受 | 见 `组包规范.md` 第一节：刻意不引构建链 |
| 引第三方运行时库 | 基本不接受 | 例外须说明体积与许可，且不得破 300 KB |

## 二、硬性要求（PR 会被打回的项）

1. **体积**：新增代码后 `lite` ≤ 30 KB、`full` ≤ 300 KB gzip；单分片 ≤ 40 KB（JS）/ 15 KB（CSS）。
2. **许可**：只允许 MIT / ISC / 0BSD / BSD / Apache-2.0 / CC0 / OFL。GPL / AGPL / LGPL 一律不收。
3. **无 polyfill、无 IE 兼容分支**。
4. **不硬编码**：CSS 里不许出现颜色/尺寸字面量，只能 `var(--yr-*)`。
5. **中文注释**，公共 API 必须有 JSDoc，且注明取舍理由。
6. **四态齐全**：空 / 加载 / 错误 / 禁用。
7. **键盘可达**，`focus` 环可见。
8. **`destroy()` 清干净**：监听、定时器、`objectURL`、`WeakMap` 键。

## 三、流程

```powershell
# 1. 自检（全过才提交）
powershell -File tools\check-style.ps1
powershell -File tools\check-license.ps1
# 本机装了 Node 时再跑组包与体积门禁
powershell -File tools\pack.ps1
```

2. 提交信息格式：`type(scope): 中文简述`，type 取 `feat/fix/docs/style/perf/refactor/chore`。
3. 一个 PR 只做一件事。修 bug 的 PR 里夹带重构会被要求拆开。

## 四、代码从哪抄

可以**看**（只作参照，不复制文件）：`vendor\framework7\`，以及 `E:\2026\V30` 下的原始示范页（Tabulator 那份已从本仓库移除，需要时按 `vendor\SOURCES.md` 的说明现取）。
不可以：把它们的 CSS/JS 直接搬进 `src\`，或保留它们的类名。要借鉴就按我们的令牌与命名重写一遍。

## 五、控件新增清单

- [ ] `src\<组>\<id>\<id>.js` + `<id>.css`，文件头写全 `@control @name @group @dep @size-budget @since @license`
- [ ] `describe()` 返回可配属性（编辑器要用）
- [ ] 四态 + 键盘 + ARIA
- [ ] 静态测试页 `dev\<id>.html`，数据走 `data\<id>.json`
- [ ] 体积实测填进 `@size-budget`
- [ ] 更新 `docs\控件清单与规格.md` 的总表
- [ ] 跑打包器页面确认依赖关系正确

## 六、报告安全问题

不要开公开 Issue，见 `SECURITY.md`。