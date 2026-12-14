# YRUI　前端框架

<p>
  <a href="LICENSE"><img alt="许可证：MIT" src="https://img.shields.io/badge/license-MIT-3da639.svg"></a>
  <a href="https://github.com/mrtx-cn/yr-ui/releases"><img alt="版本" src="https://img.shields.io/badge/version-v0.1.0%20pre--alpha-orange.svg"></a>
  <img alt="全量体积：≤300 KB gzip" src="https://img.shields.io/badge/bundle-%E2%89%A4300%20KB%20gzip-blue.svg">
  <img alt="第三方依赖：0" src="https://img.shields.io/badge/dependencies-0-brightgreen.svg">
  <img alt="浏览器：ES2022" src="https://img.shields.io/badge/browsers-ES2022-brightgreen.svg">
  <img alt="语言：zh-CN | en" src="https://img.shields.io/badge/lang-zh--CN%20%7C%20en-lightgrey.svg">
</p>

> 同一套代码，PC 上是桌面，手机上是 App。不用再为会员端单独做一套后台。

**当前状态：pre-alpha。** 设计已在 `docs\` 定稿，源码 `src\` 尚未开始。本仓库目前是规范基线。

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
| 全量 21 个控件（估算） | ≈ 222 KB |
| 轻量入口（引导/登录页） | ≤ 30 KB |
| 全量入口（桌面） | ≤ 300 KB |

对照：本项目替代的 XUI，`xui-all.js` gzip 410 KB；借观感的 Framework7，光 CSS 就 74.5 KB；弃用的 Tabulator 98.8 KB。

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

## 浏览器基线

只支持常青浏览器：Chromium 100+、Firefox 100+、Safari 15.4+。**IE 全系不支持**，不写 polyfill、不写兼容分支。这是刻意的取舍：用它换体积。

## 时间

只认 UTC。框架里没有时区机制，`YR.UI.util.fmtUTC()` 是唯一格式化入口；要显示 `UTC+8` 由业务自己加偏移。

## 数据

只认 JSON，不支持 XML。测试与演示全部跑静态 JSON 文件，不需要服务器。

## 目录

```
docs\            规范文档（中文），先看这里
src\             框架源码（M1 之前为空）
packs\           组包清单
tools\           构建/自检脚本 + 打包器页面
vendor\          第三方参照文件（不进产物），见 vendor\SOURCES.md
ref\             对照用参考页
```

## 文档索引

| 文件 | 内容 |
|---|---|
| `项目目标.md` | 目标、硬约束、里程碑 |
| `组包规范.md` | 组包、入口包、分片加载、体积门禁 |
| `控件清单与规格.md` | 21 个控件的 API、事件、依赖、体积预算 |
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

## 许可

MIT，见 `LICENSE`。
版权所有 (c) 2026 宜昌亚荣软件开发有限公司
项目主页：https://www.mrtx.cn/yrui

第三方声明见 `THIRD-PARTY-NOTICES.txt`。