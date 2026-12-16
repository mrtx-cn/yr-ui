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
# 1. 自检（十环全过才提交：风格 / 许可 / 现代性 / 扩展点 / 可读性 / 全球化 / 组包 / 编辑器端到端 / 体积 / 类型声明）
powershell -File tools\check-all.ps1

# 改了 testdata\ 或文档注释时，这两条也要绿
powershell -File tools\make-fixtures.ps1 -Check
powershell -File tools\gen-api.ps1 -Check
```

2. 提交信息：中文，首行一句话说清改了什么、为什么（本仓库不强制 `type(scope):` 前缀，但一条提交只做一件事）。
3. 一个 PR 只做一件事。修 bug 的 PR 里夹带重构会被要求拆开。

## 四、提交与推送节奏

**本地每轮一提交，推送一天一次。** 开发期不每改一行就推：CI 一轮要几分钟，等着它跑完只会打断手上的活；攒到当天开发收尾时推一次，顺便看一眼 CI 结果。

但也不要攒一周——分片体积、依赖关系、换行与编码这类问题**越晚发现越贵**（CI 首轮就是栽在换行上，两轮才定位）。所以：

- 动手前、提交前：本地跑 `tools\check-all.ps1`，十环绿了再提交（第十环没装 tsc 时会显示"跳过"，不算绿也不算红）。
- 每天收尾：`git push origin main` 一次，等 CI 结果；红了当天就修，别过夜。
- `.github\workflows\` 下的文件不能用 PAT 推（要 `workflow` scope），改它得走网页端再 `git pull`，见 `tools\README.md` 的 CI 一节。

## 五、代码从哪抄

可以**看**（只作参照，不复制文件）：`vendor\framework7\`，以及 `V30 工程` 下的原始示范页（Tabulator 那份已从本仓库移除，需要时按 `vendor\SOURCES.md` 的说明现取）。
不可以：把它们的 CSS/JS 直接搬进 `src\`，或保留它们的类名。要借鉴就按我们的令牌与命名重写一遍。

## 六、控件新增清单

- [ ] `src\<组>\<id>\<id>.js` + `<id>.css`，文件头写全 `@control @name @group @dep @size-budget @since @license`
- [ ] `describe()` 返回可配属性（编辑器要用）
- [ ] 四态 + 键盘 + ARIA
- [ ] 静态测试页 `dev\<id>.html`，数据走 `data\<id>.json`
- [ ] 体积实测填进 `@size-budget`
- [ ] 更新 `docs\控件清单与规格.md` 的总表
- [ ] 跑打包器页面确认依赖关系正确

## 七、报告安全问题

不要开公开 Issue，见 `SECURITY.md`。