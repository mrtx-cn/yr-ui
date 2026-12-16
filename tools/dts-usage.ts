/// <reference path="../api/yr-ui.d.ts" />

// 给 api\yr-ui.d.ts 当"真实用法"样例：写 TS 的人照文档敲，就该是下面这些形状。
// 由 tools\check-dts.ps1 编译（--strict --noEmit）。改公开 API 时顺手补一行，
// 让类型声明跟着代码走，而不是等第三方报"属性不存在"。
//
// 只放能编过的写法；故意写错的那种（类型该拦住却放过）不放在这里，
// 免得这条检查永远红着。

const host = document.createElement('div');
const g = new YR.UI.Grid(host, { storageKey: 'demo', colMenu: true });

// 排序：dir 与 add 都是可选的
g.sort('qty', 'desc');
g.sort('qty');
g.sort('qty', 'asc', true);
g.clearSort();

// 过滤、选择、编辑
g.setFilter('name', '钢');
g.clearFilters();
g.selectRow(0);
g.edit(g.getRows()[0], g.getColumn('name'));

// 列菜单与列偏好（拆包之后补上的三个）
g.hideColumn('memo');
g.showColumn('memo');
const cols: string[] = g.getVisibleCols();

// 报表片（gridreport）—— 类名相同，方法并进 Grid
const csv: string = g.exportCsv({ delimiter: ';' });
const csv2: string = g.exportCsv();
const json: string = g.exportJson({ pretty: true });
const json2: string = g.exportJson();
g.toggleGroup('a', true);
g.toggleAllGroups(false);

// 静态元数据
const meta = YR.UI.Grid.describe();

// 其它控件的基本形状
const m = new YR.UI.Menu([{ text: '升序', id: 'asc' }]);
m.openAt(10, 20);
m.close();

const dlg = new YR.UI.Dialog({ title: '确认' });
dlg.close();

void [cols, csv, csv2, json, json2, meta, m, dlg];