# YRUI

<p>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-3da639.svg"></a>
  <a href="https://github.com/mrtx-cn/yr-ui/actions/workflows/gates.yml"><img alt="gates" src="https://github.com/mrtx-cn/yr-ui/actions/workflows/gates.yml/badge.svg"></a>
  <a href="https://github.com/mrtx-cn/yr-ui/releases"><img alt="Version" src="https://img.shields.io/badge/version-v0.1.0%20pre--alpha-orange.svg"></a>
  <img alt="Bundle: <= 300 KB gzip" src="https://img.shields.io/badge/bundle-%E2%89%A4300%20KB%20gzip-blue.svg">
  <img alt="Dependencies: 0" src="https://img.shields.io/badge/dependencies-0-brightgreen.svg">
  <img alt="Browsers: ES2022" src="https://img.shields.io/badge/browsers-ES2022-brightgreen.svg">
  <img alt="Languages: zh-CN | en" src="https://img.shields.io/badge/lang-zh--CN%20%7C%20en-lightgrey.svg">
</p>

> A front-end UI framework that runs the same code on PC and mobile.
> Same source, one desktop, no separate admin for mobile users.

**Try it online: <https://mrtx-cn.github.io/yr-ui/>** — nothing to install, nothing to build: click the icons and windows open. Desktop demo, API site (every module has a "see the live sample" button that opens the real thing in the desktop), and the handbook.

![YRUI desktop: badges tick up to 99+ on the icons, and a window grows out of the icon you clicked](docs/img/desk-demo.gif)

**Status: pre-alpha.** Specs are locked in `docs\`. Landed so far: the kernel (`core` / `util` / `net` / `xlsx` / `skin`), all **26 controls** (desktop shell, form, container, table), the page-schema interpreter `YR.UI.page()` (M4 / E0), the generated API site, a static fixture set with a two-path loader, the RTL patch (1.2.0), and **ten scripted gates** (style, license, browser baseline, extension points, readability, globalization, pack, editor end-to-end, size, type declarations). The drag-and-drop editor is a separate commercial product and is not part of this repository. Remaining: container slots (M4 / E1).

## Preview

A desktop laid out the way an app actually ships: icon grid at the bottom layer, windows above it, pager at the bottom edge, taskbar under everything. Rendered from the real code in `src\` by headless Edge — no mockups:

Two themes ship side by side. **`dm` is the production theme and the default** — restrained, counted in every bundle budget. **`ios` is the showcase theme** — rounder radii, glass title bars, springy press feedback — and it lives in its own stylesheet that is only fetched when you switch to it, so production bundles carry none of it. Both follow the OS light/dark setting; `light` and `dark` can be pinned per user.

![YRUI desktop, icon grid and taskbar](docs/img/desk-light.png)

Same page with two windows open, dark theme (one token switch, no extra CSS):

![YRUI desktop, dark theme](docs/img/desk-dark.png)

Same code at 680 px — the grid drops from 4 columns to 3, the shell switches to phone form (one window at a time, back button in the title bar):

![YRUI desktop, phone form](docs/img/desk-mobile.png)

Window manager alone, three windows tiled:

![YRUI shell, light theme](docs/img/shell-light.png)

Dark theme, active window marked by underline plus shadow:

![YRUI shell, dark theme](docs/img/shell-dark.png)

Phone form of the window manager — one window, back button, taskbar stays:

![YRUI shell, phone form](docs/img/shell-mobile.png)

The same desktop under the `ios` showcase theme — rounder squircle tiles, glass title bars, springy press feedback, and a stylesheet production never downloads:

![YRUI desktop, ios showcase theme](docs/img/desk-ios.png)

![YRUI desktop, ios showcase theme, dark](docs/img/desk-ios-dark.png)

The form trio, `input` / `check` / `combo` — four input types, clear button on search, live character count, paste that truncates instead of silently dropping; the select handles single and multi selection in one implementation, with type-to-filter, disabled options and keyboard `↑` `↓` / `Esc`. Both themes ship from the same tokens:

![YRUI input control](docs/img/form-input.png)

![YRUI form controls, dark theme](docs/img/form-dark.png)

![YRUI select, expanded](docs/img/form-combo.png)

![YRUI select, expanded, dark theme](docs/img/form-combo-dark.png)

The date control `date` — the calendar is computed by hand (no date library), everything in UTC, drill down from day to month to decade, optional time to the minute, and a range mode where two clicks set start and end:

![YRUI date control](docs/img/form-date.png)

![YRUI date control, dark theme](docs/img/form-date-dark.png)

![YRUI date range](docs/img/form-range.png)

Upload `upload` — drop zone, multiple files, per-file progress. Names are sanitised before they are shown, oversize and wrong-type files are refused with a line of plain text, and with no `url` it collects files without sending them:

![YRUI upload](docs/img/form-upload.png)

Rich text `editor` — bold, italic, lists and links, all built with `Range` by hand (no deprecated `execCommand`). Everything pasted goes through a whitelist, so `script`, `javascript:` links and foreign styles never land:

![YRUI rich text editor](docs/img/form-editor.png)

First container control, `dialog` — modal, confirm and drawer in one implementation: `Esc` closes, focus is trapped inside and handed back to the opener, `beforeclose` can veto. No native popups:

![YRUI dialog](docs/img/dialog-light.png)

![YRUI dialog, dark theme](docs/img/dialog-dark.png)

![YRUI drawer](docs/img/dialog-drawer.png)

Tabs `tabs` — closable and drag-reorderable; `←` `→` switch, `Home` / `End` jump to the ends, `Delete` closes the active one, overflow scrolls sideways instead of wrapping:

![YRUI tabs](docs/img/tabs-light.png)

![YRUI tabs, dark theme](docs/img/tabs-dark.png)

Layout `layout` — draggable splitters, panes that collapse into a labelled rail, and automatic stacking when the *container* (not the viewport) gets narrow:

![YRUI split layout](docs/img/layout-light.png)

![YRUI split layout: collapsed rail](docs/img/layout-collapse.png)

Tree `tree` — lazy children, tri-state checkboxes, drag to re-parent, full keyboard (`↑↓` walk, `←` up or collapse, `→` expand or dive in, space checks):

![YRUI tree](docs/img/tree-light.png)

![YRUI tree, dark theme](docs/img/tree-dark.png)

Menu `menu` — one class for both context menus and dropdowns, nested submenus, disabled items, `Esc` backs out level by level:

![YRUI menu](docs/img/menu-light.png)

![YRUI menu, dark theme](docs/img/menu-dark.png)

Tips `tip` — hover bubbles and toasts from one implementation; bubbles auto-flip at the viewport edge, toasts announce through `aria-live`:

![YRUI tips](docs/img/tip-light.png)

![YRUI tips, dark theme](docs/img/tip-dark.png)

Pager `pagebar` — a small standalone control; the grid can ship with or without it:

![YRUI pager](docs/img/pagebar-light.png)

Data grid `grid` — virtual scrolling (10,000 rows keep a dozen DOM rows), frozen columns on both sides, two-level grouped headers, per-column filters and global search, `shift` multi-column sort, eight editors (text / number / select with multi-select / date / textarea / tick-cross / star / range), row selection with an indeterminate header, tree rows with lazy children, and empty / error / loading states. The common Tabulator call names (`getRows` / `getSelected` / `selectRow` / `deselectRow` / `getColumn` / `redraw`) work as-is, so code written against Tabulator moves over with little rewriting:

![YRUI data grid](docs/img/grid-light.png)

![YRUI data grid, dark theme](docs/img/grid-dark.png)

Tree rows inside the grid (indented, children fetched on demand):

![YRUI grid tree rows](docs/img/grid-tree.png)

Double-click to edit — the editor lives on a canvas-level layer, so scrolling never loses what you typed. Columns can be dragged to reorder, rows can be dragged to move: the whole row is lifted and follows the pointer a half-row below it, the drop line sits above the ghost so it is never hidden, and dragging out of the table no longer grows a scrollbar:

![YRUI grid cell editing](docs/img/grid-edit.png)

![YRUI grid row drag](docs/img/grid-drag.png)

Row numbers (continuous across pages) with a `⋮⋮` grab handle, column letters (letter on top, title below — same layout as the reference build), duplicate keys marked red, and popup editing for long text — set `editorPopup: true` on the column:

![YRUI grid row numbers and duplicate keys](docs/img/grid-more.png)

![YRUI grid row numbers and duplicate keys (light)](docs/img/grid-more-light.png)

Full keyboard grid: arrow keys move the cursor cell, `Tab` walks the cells, `Enter` opens the editor, `Ctrl+Z` undoes the last edit (`Ctrl+Y` redoes it). Hold `Shift` with the arrows or `Shift`-click a cell to pull a rectangular range, then `Ctrl+A` / `Ctrl+C` / `Ctrl+V` — paste a block straight out of Excel and each cell takes its column's type, with undo still stepping one cell at a time. Add `required` or `validator` on a column and bad values are rejected — nothing is written, the editor stays open and turns red:

![YRUI grid keyboard cursor](docs/img/grid-nav.png)

![YRUI grid validation reject](docs/img/grid-invalid.png)

`formatter: 'money'` gives a thousands-separated amount, `'progress'` a bar, and `'star'` / `'tickCross'` / `'color'` / `'link'` / `'image'` likewise — the names follow Tabulator, so existing column definitions do not need rewriting into functions. Structured cells are built as DOM nodes, row data never goes through `innerHTML`, and `javascript:` style URLs are degraded to plain text instead of getting an `href`:

![YRUI grid formatters](docs/img/grid-fmt.png)

The API site `api\api.html` — built from the JSDoc in `src\` by `tools\gen-api.ps1`, one file, zero external requests, usable offline straight off the disk. Module tree by group on the left, module detail with parameter tables, return types and emitted events in the middle:

![YRUI API site, module detail](docs/img/api-mod.png)

Plain-language search on the right: the query is cut into Chinese bigrams at runtime and matched against an inverted index generated at build time, so "怎么选中行" resolves to `grid#getSelected` instead of needing the exact name:

![YRUI API site, plain-language search](docs/img/api-search.png)

`?selftest=1` runs 19 assertions — index size, exact/prefix/fuzzy name match, `Grid.` member listing, three plain-language queries, detail rendering, anchor jumps — over both the `file://` and http paths, 19/19 each.

---

## What it is

YRUI is a from-scratch UI framework extracted from a working multi-window desktop shell, not a rewrite. It targets one thing most UI kits do not attempt: **one codebase that is a real desktop on a PC and a real app on a phone**, without shipping two products.

- **Zero third-party runtime.** No jQuery, no React/Vue, no polyfill, no date library.
- **Budgeted, not aspirational.** Full build ≤ 300 KB gzip, measured with real compression, enforced by a build gate.
- **On-demand by control.** Each control ships as a JS chunk and its own CSS chunk, loaded together by `YR.UI.require(id)`.
- **PC and mobile are one build.** Form factor is decided by container width, not user agent.

## Numbers

| | Size (gzip) |
|---|---|
| Full bundle, all 26 controls (measured) | 85.14 KB |
| Light entry (`yrui.min.js` + `.css`), boot/login pages | 13.08 KB (gate 30 KB) |
| Full entry (`yrui.all.min.js` + `.css`), desktop | gate 300 KB, 72% headroom |
| API site, first open (page + index + largest module) | 29.56 KB (gate 30 KB) |

For reference, the two libraries this project replaces or borrows visuals from: Framework7 CSS alone is 74.5 KB gzip, Tabulator is 98.8 KB gzip.

Self-tests, run headless against the real code: **25 pages, ~770 assertions** — `powershell -File tools\selftest.ps1` runs every page and prints one table (page / count / verdict). The count is read from each page at run time and is not hard-coded here on purpose: a few pages vary with local state (the packer page reports 23 items when `dist\` has a manifest, 20 on a clean clone), so the total moves by a few items. Every page listed in `tools\selftest.config.json` must match its `ok` pattern, otherwise the run exits 1. Plus 15 manual-review items from `tests\runner.html`. Gates: `check-all.ps1` runs ten on every commit — style (60 files / 26,576 lines, 0 violations, src\), license, browser baseline (no IE traces; every CSS/JS feature checked against the shell's Firefox 152 kernel), extension points, readability (WCAG contrast), globalization (no external requests / relative paths / no cookie state / UTC-only time), pack, editor end-to-end (skips loudly when the editor tools are absent), size, and type declarations; `-WithTouch` adds the touch gate (needs Firefox), `-WithBench` the performance gate, `-All` is kept only so older commands still parse.

## Quick look

```html
<link rel="stylesheet" href="dist/yrui.all.min.css?v=a1b2c3d4">
<script src="dist/yrui.all.min.js?v=a1b2c3d4"></script>
<script>
  var grid = new YR.UI.grid('#host', {
    columns: [
      { field: 'code', title: 'Code', width: 120, sortable: true },
      { field: 'name', title: 'Name', minWidth: 160, editor: 'text' }
    ],
    height: '100%',
    data: { adapter: 'static', url: 'data/grid.json' }
  });
</script>
```

Split loading (desktop, on demand):

```js
await YR.UI.require('grid');   // pulls grid JS + grid CSS, deps first
```

**Want to see it running**: `demo\index.html` — 6 form controls, 6 container controls and 2 table controls on one clickable page. It links `src\` directly, so a fresh clone opens it by double-click, no build step.

## Browser baseline

Evergreen only: Chromium 100+, Firefox 100+, Safari 15.4+. **Internet Explorer is not supported at all** — no polyfills, no conditional comments, no legacy branch. This is a deliberate trade: it buys the smaller bundle.

## Time

UTC only. The framework has no timezone machinery; `YR.UI.ext('time.fmt@1')` is the single formatting entry, and the default implementation prints `2026-12-11 12:43:28 UTC`. Business layers that must show `UTC+8` replace that one function with `YR.UI.extend('time.fmt@1', fn)` — the table's time columns and the taskbar clock then follow it, no fork needed.

## Data

JSON only. No XML support. Tests and demos run against static JSON files under `testdata\` — no server, no mock, works from `file://` (each `.json` ships a generated `.json.js` twin, because `fetch` is blocked by CORS on `file://`). Entry point: `tests\runner.html`.

## Repository layout

```
docs\            specification (Chinese) — read this first
demo\            clickable demo page: forms, containers, table — links src\, no build
src\             framework source: core\, skin\, shell\ (one folder per control)
api\             generated API metadata + the API site (generated, do not hand-edit)
i18n\            stop words and synonym tables used to build the search index
dev\             zero-request self-test pages, opened in any browser
tests\           fixture runner (static JSON, works from file://)
testdata\        15 fixtures + generated .json.js twins + index (do not hand-edit the twins)
packs\           pack manifests
tools\           build / check scripts, and the packer page
vendor\          third-party reference files (NOT shipped), see vendor\SOURCES.md
ref\             reference demos kept for comparison
dist\            build output from tools\pack.ps1 (not committed)
```

> The drag-and-drop editor (YRUI Editor) is a separate commercial product of Yarong. **Its source is not in this repository** — see <https://www.mrtx.cn/yrui>. This repository is the framework only.

## Documentation

All specs are in Chinese, under `docs\`:

| File | Contents |
|---|---|
| `项目目标.md` | goals, hard constraints, milestones |
| `进展与下一步.md` | current status, pending work, open decisions |
| `组包规范.md` | packaging, entry bundles, chunk loading, size gate |
| `控件清单与规格.md` | all 26 controls with API, events, deps, size budget |
| `皮肤与令牌.md` | design tokens, themes, RTL readiness |
| `事件与数据绑定.md` | event model, data adapter contract |
| `性能基线.md` | measurable performance budgets and gates |
| `安全基线.md` | XSS, CSP, storage, supply chain (compliance-oriented) |
| `代码风格与命名.md` | style, naming, machine-readable file header |
| `全球化约定.md` | language mechanism, UTC-only rule |
| `扩展接口约定.md` | extension points (ids never removed) |
| `编辑器适配约定.md` | contract for visual editors |
| `API文档与查询.md` | generated API docs |
| `开源准备.md` | open-source checklist |
| `许可合规与浏览器基线.md` | license boundaries, browser and engine baseline |
| `许可与闭源.md` | where MIT ends and the editor license begins, closed-source options |
| `版权与署名.md` | copyright holder, attribution, file headers |
| `测试与数据.md` | self-test pages, test data conventions |
| `参考资料与来源.md` | source projects, read-only reference inventory |
| `项目命名纪要.md` | naming, how things are called, paths |
| `压缩工具选型.md` | minifier selection (terser / esbuild), measured |
| `前端库参考.md` | what we took or dropped from F7 and Tabulator |

## License

MIT — see `LICENSE` (scope and the part it does not cover: `LICENSE-SCOPE.md`). Concretely: `src\` (26 controls) is MIT for good. **The drag-and-drop editor is a separate commercial product whose source is not in this repository** — it is not covered by this license, see `LICENSE-SCOPE.md` and <https://www.mrtx.cn/yrui>. `v1.0-mit` (2026-12-15) is the last tag under MIT; versions after it may change terms, which never affects what was already published.
Copyright (c) 2026 宜昌亚荣软件开发有限公司 (Yichang Yarong Software Development Co., Ltd.)
Project home: https://www.mrtx.cn/yrui

Third-party notices: `THIRD-PARTY-NOTICES.txt`.