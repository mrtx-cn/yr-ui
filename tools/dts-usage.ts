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

// 请求层：策略层，传输经扩展点，所以这里只有配置与四个动词
const net = YR.UI.net;
net.configure({ base: '/api', timeout: 8000, retries: 2, tokenIn: 'query' });
const nm = net.state();
const req = net.get('/goods', { p: 1 }, { dedupe: false, quiet: true });
const pReq: Promise<unknown> = net.post('/goods', { name: '钢' });
const pReq2: Promise<unknown> = net.put('/goods/1', { name: '钢' });
const pReq3: Promise<unknown> = net.del('/goods/1');
net.cancelAll();
const alive: number = net.pending().length;

// 导出 Excel：四个 API，book 由 sheet() 拼
const book = YR.UI.xlsx.sheet(
  '对账单',
  [{ field: 'name', title: '名称' }, { field: 'at', title: '时间', type: 'date' }],
  [{ name: '宜昌一号仓', at: new Date() }]
);
const bytes: Uint8Array = YR.UI.xlsx.build(book);
const xb: Blob = YR.UI.xlsx.blob(book);
YR.UI.xlsx.download('对账单', book);

// 表单容器：整表取值、校验、定位首个错项
const form = new YR.UI.Form('#box', { labels: { cust: '客户' }, rules: { cust: () => '' } });
const vals: object = form.getValues();
form.setValues({ cust: '宜昌亚荣' });
const vr = form.validate();
form.setError('cust', '请填客户');
form.clearErrors();
form.focusKey('cust');
const first = form.firstInvalid();
form.setDisabled(true);
form.destroy();

// 打印与套打：纸面样式可单取，三个打印入口都回 Promise
const pr = YR.UI.print;
pr.configure({ paper: 'a5', margin: '10mm', footer: '内部资料' });
const pageCss: string = pr.page({ paper: 'a4', landscape: true });
const pv: HTMLElement = pr.preview('html', '<p>预览</p>', { paper: 'a4' });
const pEl = pr.el('#report', { paper: 'a4', inline: 'key' });
const pHtml = pr.html('<p>正文</p>', { autoPrint: false });
const pSheet = pr.sheet({
  paper: 'fp241x140',
  offset: { x: 0.8, y: -0.5 },
  items: [{ text: '宜昌亚荣', x: 8, y: 6, size: 10.5, bold: true }]
});
const probe = pr.probe();
pr.close();

void [req, pReq, pReq2, pReq3, nm, alive, bytes, xb, vals, vr, first, form];
void [pageCss, pv, pEl, pHtml, pSheet, probe];
void [cols, csv, csv2, json, json2, meta, m, dlg];