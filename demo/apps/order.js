/*!
 * yrui · demo-app-order
 * @module      demo-app
 * @name        样板应用：销售订单台账
 * @dep         core,util,input,combo,date,grid,pagebar,dialog,tip,xlsx,print
 * @since       1.4.1
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var UI = global.YR.UI;

  // ---------------------------------------------------------------------
  // 一、演示数据：一张"假数据库"，形状与真后端返回的一模一样
  // ---------------------------------------------------------------------

  var STATUS = ['待审核', '已审核', '已发货', '已作废'];
  var CUST = ['宜昌亚荣', '兴山建材', '林生全车件', '远安物流', '秭归果业', '长阳机电', '五峰茶业', '宜都化工'];
  var GOODS = [
    ['轴承 6204', 46], ['液压油 46#', 320], ['不锈钢法兰', 128], ['电机 5.5kW', 1650],
    ['传送带 800', 890], ['气缸 SC63', 235], ['减速机 R47', 1180], ['密封圈 O 型', 12]
  ];
  var OWNER = ['王敏', '李强', '陈静', '周涛', '赵磊'];

  /**
   * 定种子伪随机：每次打开数据都一样，截图和自检才对得上。
   * @param {number} seed 种子
   * @returns {Function} 取 [0,1) 的函数
   */
  function lcg(seed) {
    var s = seed % 2147483647;
    if (s <= 0) {
      s += 2147483646;
    }
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /**
   * 补零。单号要排得整齐，一眼能扫。
   * @param {number} n 数
   * @param {number} w 位数
   * @returns {string} 补好的串
   */
  function pad(n, w) {
    var s = String(n);
    while (s.length < w) {
      s = '0' + s;
    }
    return s;
  }

  /**
   * 造 260 单：从 2026-10-01 起每天 5 单，落到四个状态上。
   * @returns {Array<Object>} 订单行
   */
  function build() {
    var r = lcg(20261217);
    var out = [];
    var t0 = Date.UTC(2026, 9, 1);
    for (var i = 1; i <= 260; i++) {
      var at = new Date(t0 + Math.floor((i - 1) / 5) * 86400000);
      var g = Math.floor(r() * GOODS.length);
      var qty = 1 + Math.floor(r() * 40);
      out.push({
        code: 'SO-2612-' + pad(i, 4),
        at: at.getUTCFullYear() + '-' + pad(at.getUTCMonth() + 1, 2) + '-' + pad(at.getUTCDate(), 2),
        customer: CUST[Math.floor(r() * CUST.length)],
        goods: GOODS[g][0],
        qty: qty,
        amount: qty * GOODS[g][1],
        status: STATUS[Math.floor(r() * STATUS.length)],
        owner: OWNER[Math.floor(r() * OWNER.length)]
      });
    }
    return out;
  }

  var DB = build();

  /**
   * 要不要跑自检。查询串与锚点都认：`?selftest=1` 给工具用，`#selftest` 给人双击用。
   * @returns {boolean} 跑不跑
   */
  function selfTest() {
    if (global.location.hash === '#selftest') {
      return true;
    }
    try {
      return new URLSearchParams(global.location.search).get('selftest') === '1';
    } catch (e) {
      return false;
    }
  }

  // 当前查询条件。三个控件归它管，查询按钮把控件值搬进来
  var Q = { kw: '', status: '', from: '', to: '' };

  /**
   * 一条记录过不过当前条件。
   * @param {Object} row 行
   * @param {Object} q 条件
   * @returns {boolean} 过不过
   */
  function hit(row, q) {
    if (q.status && row.status !== q.status) {
      return false;
    }
    if (q.from && row.at < q.from) {
      return false;
    }
    if (q.to && row.at > q.to) {
      return false;
    }
    if (q.kw) {
      var hay = (row.code + row.customer + row.goods + row.owner).toLowerCase();
      if (hay.indexOf(q.kw.toLowerCase()) < 0) {
        return false;
      }
    }
    return true;
  }

  /**
   * 按条件取全部命中行（导出、打印、合计都用它，别拿当前页凑数）。
   * @param {Object} q 条件
   * @returns {Array<Object>} 行
   */
  function list(q) {
    return DB.filter(function (x) {
      return hit(x, q);
    });
  }

  /**
   * 一次"取数"：按条件筛出命中的行。
   *
   * 这里把命中的行**整批**交给 grid，翻页与排序由它在本地做（`paging.size`）。
   * 本想写成一页一页取（真后端的常规形状），但框架当前对"服务端分页"有缺陷：
   * `data.load` 只回一页 + total 时，grid 在 `_process` 里又按页切了一次，
   * 第 2 页起画不出行（空白）。已记入归档待修，属于 `src/table/grid.js`，
   * 与并行会话的改动冲突，这里不动它。修好后把下面的注释按需改回分页形态即可。
   * @param {Object} q 条件
   * @returns {Object} `{ rows, total }`
   */
  function fetchAll(q) {
    var all = list(q);
    return { rows: all, total: all.length };
  }

  // ---------------------------------------------------------------------
  // 二、小工具：金额、日期、转义
  // ---------------------------------------------------------------------

  /**
   * 千分位金额。
   * @param {number} v 数
   * @returns {string} 文本
   */
  function money(v) {
    var s = Number(v || 0).toFixed(2).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return '¥ ' + s[0] + '.' + s[1];
  }

  /**
   * 日期串换成 2026-12-17 这种给人看的样子，已经是就不动。
   * @param {string} v 值
   * @returns {string} 文本
   */
  function day(v) {
    return String(v || '');
  }

  /**
   * 时间戳：导出文件名要带上，同一天导两次不覆盖。
   * @returns {string} `20261217-1715`
   */
  function stamp() {
    var d = new Date();
    return String(d.getFullYear()) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2)
      + '-' + pad(d.getHours(), 2) + pad(d.getMinutes(), 2);
  }

  /**
   * HTML 转义。进打印稿的只有这里的内置数据，但口子别开。
   * @param {*} s 值
   * @returns {string} 安全文本
   */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * 状态牌。grid 的格式化器可以返回节点，正好不用往行数据里塞 HTML。
   * @param {string} v 状态
   * @returns {Element} 节点
   */
  function tagNode(v) {
    var kind = { 待审核: 'wait', 已审核: 'ok', 已发货: 'done' }[v] || 'void';
    var s = global.document.createElement('span');
    s.className = 'tag tag--' + kind;
    s.textContent = v;
    return s;
  }

  // 示例页把错误摆在页面上：白屏比报错更难查（真实项目里换成自己的日志出口）
  global.addEventListener('error', function (e) {
    // ResizeObserver 的循环提示是浏览器自己抱怨，不是本页出错，别拿来吓人
    if (String(e.message || '').indexOf('ResizeObserver') >= 0) {
      return;
    }
    var d = global.document;
    var b = d.getElementById('err');
    if (!b) {
      b = d.createElement('div');
      b.id = 'err';
      b.className = 'chk';
      d.body.appendChild(b);
    }
    b.hidden = false;
    b.textContent = '页面脚本出错：' + (e.message || '未知') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0);
  });

  // ---------------------------------------------------------------------
  // 三、装配
  // ---------------------------------------------------------------------

  UI.ready(function () {
    var kw = new UI.input('#qKw', { placeholder: '单号 / 客户 / 商品' });
    var st = new UI.combo('#qSt', {
      items: [{ v: '', text: '全部状态' }].concat(STATUS.map(function (s) {
        return { v: s, text: s };
      }))
    });
    var dt = new UI.date('#qDate', { mode: 'range' });

    var cur = null;

    var grid = new UI.grid('#g', {
      rowKey: 'code',
      height: '100%',
      selectable: 'multi',
      rowHeight: 36,
      // 12 一页：上头有 KPI 和查询条，桌面窗（1160×770）也放得下，
      // 不会让第 13 行钻到分页条底下
      paging: { size: 12, sizes: [12, 24, 48] },
      columns: [
        { field: 'code', title: '单号', width: 138, frozen: 'left' },
        { field: 'at', title: '下单日期', width: 112, formatter: day },
        { field: 'customer', title: '客户', minWidth: 150 },
        { field: 'goods', title: '商品', minWidth: 170 },
        { field: 'qty', title: '数量', width: 82, type: 'num', align: 'right' },
        { field: 'amount', title: '金额', width: 126, type: 'num', align: 'right', formatter: money },
        { field: 'status', title: '状态', width: 104, formatter: tagNode },
        { field: 'owner', title: '业务员', width: 92 }
      ],
      // 取数走这一处：接真后端时把它换成 fetch 就行，别的都不用动
      data: {
        load: function () {
          return new Promise(function (res) {
            setTimeout(function () {
              res(fetchAll(Q));
            }, 160);
          });
        }
      }
    });

    var fSum = document.getElementById('fSum');
    var fSel = document.getElementById('fSel');
    var fCur = document.getElementById('fCur');
    var bShip = document.getElementById('bShip');

    /**
     * 底栏重画：多少条、选了几条、当前停在哪一行。
     * @returns {void}
     */
    function paint() {
      var sel = grid.getSelected();
      fSum.textContent = '共 ' + grid.getTotal() + ' 条';
      fSel.textContent = sel.length ? '已选 ' + sel.length + ' 条' : '未选';
      fCur.textContent = cur ? cur.code + ' · ' + cur.customer + ' · ' + money(cur.amount) : '';
      bShip.disabled = !sel.length;
    }

    grid.on('rowclick', function (e) {
      cur = e.detail && e.detail.row;
      paint();
    });
    grid.on('select', paint);
    grid.on('dataLoaded', function () {
      paint();
      paintKpi();
    });

    /**
     * KPI 条：跟当前条件走。查完先看"多少单、多少钱、卡在哪儿"，
     * 再看行——这是老板和业务员看台账的顺序，反过来就得自己数。
     * @returns {void}
     */
    function paintKpi() {
      var all = list(Q);
      var n = all.length;
      var sum = 0;
      var wait = 0;
      var done = 0;
      var i;
      for (i = 0; i < n; i++) {
        sum += all[i].amount;
        if (all[i].status === '待审核') {
          wait++;
        }
        if (all[i].status === '已发货') {
          done++;
        }
      }
      var box = document.getElementById('kpi');
      box.textContent = '';

      var cards = [
        {
          k: '当前条件下',
          v: String(n),
          u: '笔',
          d: '全部 ' + DB.length + ' 单里的这一批',
          t: 'accent'
        },
        {
          k: '金额合计',
          v: '¥ ' + (Math.round(sum / 1000) / 10),
          u: '万',
          d: n ? '平均单值 ¥ ' + (Math.round(sum / n / 100) / 100) + ' 万' : '没有命中',
          t: 'void'
        },
        {
          k: '待审核 · ' + (n ? Math.round((wait / n) * 1000) / 10 + '%' : '—'),
          v: String(wait),
          u: '笔',
          d: n ? '占 ' + Math.round((wait / n) * 1000) / 10 + '% · 该催了' : '—',
          t: 'warn'
        },
        {
          k: '已发货 · ' + (n ? Math.round((done / n) * 1000) / 10 + '%' : '—'),
          v: String(done),
          u: '笔',
          d: n ? '已发 ' + Math.round((done / n) * 1000) / 10 + '%' : '—',
          t: 'ok',
          bar: n ? [
            { w: (done / n) * 100, col: 'var(--yr-color-ok)' },
            { w: (wait / n) * 100, col: 'var(--yr-color-warn)' }
          ] : []
        }
      ];

      cards.forEach(function (x) {
        var card = document.createElement('div');
        card.className = 'kpi__c kpi__c--' + x.t;

        var k = document.createElement('p');
        k.className = 'kpi__k';
        k.textContent = x.k;

        var v = document.createElement('p');
        v.className = 'kpi__v';
        v.textContent = x.v;
        if (x.u) {
          var u = document.createElement('span');
          u.className = 'kpi__u';
          u.textContent = x.u;
          v.appendChild(u);
        }

        var d = document.createElement('p');
        d.className = 'kpi__d';
        d.textContent = x.d;

        card.appendChild(k);
        card.appendChild(v);
        card.appendChild(d);

        if (x.bar && x.bar.length) {
          var bar = document.createElement('div');
          bar.className = 'kpi__bar';
          x.bar.forEach(function (b) {
            var seg = document.createElement('i');
            seg.style.inlineSize = b.w + '%';
            seg.style.background = b.col;
            bar.appendChild(seg);
          });
          card.appendChild(bar);
        }

        box.appendChild(card);
      });
    }

    /**
     * 点查询：把控件值搬进条件，回到第一页重取。
     * @returns {void}
     */
    function find() {
      var r = dt.getValue() || {};
      Q.kw = String(kw.getValue() || '').trim();
      Q.status = String(st.getValue() || '');
      Q.from = r.value || '';
      Q.to = r.value2 || '';
      grid.setPage(1);
      grid.setData();
      paint();
    }

    document.getElementById('bFind').addEventListener('click', find);

    document.getElementById('bReset').addEventListener('click', function () {
      kw.setValue('', true);
      st.setValue('');
      dt.setValue('', '');
      Q = { kw: '', status: '', from: '', to: '' };
      grid.setPage(1);
      grid.setData();
    });

    // 关键词栏里回车等于点查询：填单的人不会想去够按钮。
    // 控件不发自己的事件方法，change 发在宿主元素上，名字带 yr: 前缀
    UI.on(kw.host, 'yr:change', find);

    document.getElementById('bShip').addEventListener('click', function () {
      var sel = grid.getSelected();
      if (!sel.length) {
        return;
      }
      var pick = {};
      sel.forEach(function (r) {
        pick[r.code] = true;
      });
      DB.forEach(function (x) {
        if (pick[x.code]) {
          x.status = '已发货';
        }
      });
      grid.setData();
      UI.tip.toast('已把 ' + sel.length + ' 单标记为已发货', { type: 'ok' });
    });

    document.getElementById('bXls').addEventListener('click', function () {
      var all = list(Q);
      var book = {
        sheets: [UI.xlsx.sheet('销售订单', [
          { title: '单号', field: 'code', width: 16 },
          { title: '下单日期', field: 'at', width: 12 },
          { title: '客户', field: 'customer', width: 18 },
          { title: '商品', field: 'goods', width: 20 },
          { title: '数量', field: 'qty', width: 8 },
          { title: '金额', field: 'amount', width: 12 },
          { title: '状态', field: 'status', width: 10 },
          { title: '业务员', field: 'owner', width: 10 }
        ], all)]
      };
      UI.xlsx.download('销售订单-' + stamp() + '.xlsx', book);
      UI.tip.toast('导出了 ' + all.length + ' 条（当前条件下的全部，不是这一页）', { type: 'ok' });
    });

    /**
     * 打印稿：一张独立的 HTML，屏幕预演按真实纸宽排版，比例与打印一致。
     * @returns {string} 完整文档片段
     */
    function printDoc() {
      var all = list(Q);
      var sum = all.reduce(function (a, r) {
        return a + r.amount;
      }, 0);
      var cond = [];
      if (Q.kw) {
        cond.push('关键词「' + Q.kw + '」');
      }
      if (Q.status) {
        cond.push('状态「' + Q.status + '」');
      }
      if (Q.from || Q.to) {
        cond.push('日期 ' + (Q.from || '不限') + ' 至 ' + (Q.to || '不限'));
      }
      var head = '<h1>销售订单台账</h1><p class="m">'
        + esc(cond.length ? cond.join(' · ') : '全部订单') + ' · 共 ' + all.length
        + ' 条 · 合计 ' + esc(money(sum)) + ' · 打印于 ' + esc(stamp()) + '</p>';
      var tr = all.map(function (r) {
        return '<tr><td>' + esc(r.code) + '</td><td>' + esc(r.at) + '</td><td>' + esc(r.customer)
          + '</td><td>' + esc(r.goods) + '</td><td class="n">' + r.qty + '</td><td class="n">'
          + esc(money(r.amount)) + '</td><td>' + esc(r.status) + '</td><td>' + esc(r.owner) + '</td></tr>';
      }).join('');
      var css = '<style>'
        + 'body{font:12px/1.6 system-ui,"Noto Sans SC",sans-serif;color:#111;margin:0}'
        + 'h1{font-size:17px;margin:0 0 4px}'
        + 'p.m{margin:0 0 10px;color:#555;font-size:11px}'
        + 'table{width:100%;border-collapse:collapse}'
        + 'th,td{border-bottom:1px solid #bbb;padding:3px 5px;text-align:left}'
        + 'th{background:#eee;font-weight:600;border-bottom:1px solid #666}'
        + 'td.n{text-align:right;white-space:nowrap}'
        + 'tr{break-inside:avoid}'
        + '</style>';
      return css + head + '<table><thead><tr><th>单号</th><th>下单日期</th><th>客户</th><th>商品</th>'
        + '<th>数量</th><th>金额</th><th>状态</th><th>业务员</th></tr></thead><tbody>' + tr
        + '</tbody></table>';
    }

    document.getElementById('bPrint').addEventListener('click', function () {
      UI.print.preview('html', printDoc(), { paper: 'a4', landscape: true });
    });

    document.getElementById('bNew').addEventListener('click', function () {
      var box = global.document.createElement('div');
      box.className = 'newform';
      box.innerHTML = '<div class="fld"><span>客户</span><div id="nCust"></div></div>'
        + '<div class="fld"><span>商品</span><div id="nGoods"></div></div>'
        + '<div class="fld"><span>数量</span><div id="nQty"></div></div>';
      var dlg = new UI.dialog({
        title: '新建销售订单',
        content: box,
        width: 420,
        buttons: [
          { text: '取消', value: 'cancel' },
          { text: '保存', type: 'primary', value: 'save' }
        ],
        onClose: function (v) {
          if (v !== 'save') {
            return;
          }
          var c = nCust.getValue();
          var g = nGoods.getValue();
          var q = Number(nQty.getValue() || 0);
          if (!c || !g || !q) {
            UI.tip.toast('客户、商品、数量都要填', { type: 'warn' });
            return;
          }
          var gi = 0;
          GOODS.forEach(function (x, i) {
            if (x[0] === g) {
              gi = i;
            }
          });
          DB.unshift({
            code: 'SO-2612-' + pad(DB.length + 1, 4),
            at: new Date().toISOString().slice(0, 10),
            customer: c,
            goods: g,
            qty: q,
            amount: q * GOODS[gi][1],
            status: '待审核',
            owner: '王敏'
          });
          grid.setPage(1);
          grid.setData();
          UI.tip.toast('已建单，等审核', { type: 'ok' });
        }
      });
      dlg.open();
      var nCust = new UI.combo('#nCust', {
        items: CUST.map(function (c) {
          return { v: c, text: c };
        })
      });
      var nGoods = new UI.combo('#nGoods', {
        items: GOODS.map(function (g) {
          return { v: g[0], text: g[0] + '（' + g[1] + ' 元）' };
        })
      });
      var nQty = new UI.input('#nQty', { placeholder: '数量', value: '1' });
      nQty.focus();
    });

    paint();

    // -------------------------------------------------------------------
    // 四、自检：?selftest=1 才跑，判据只看公开 API。
    // file:// 下带查询串有时打不开，所以 #selftest 也认（双击也能跑）
    // -------------------------------------------------------------------
    if (selfTest()) {
      setTimeout(function () {
        runSelf(grid, { Q: Q, list: list, printDoc: printDoc, bShip: bShip, paint: paint });
      }, 400);
    }
  });

  /**
   * 现场体检。异步项用 Promise 串着走，读取数延迟那 160ms 是故意留的。
   * @param {Object} grid 表格实例
   * @param {Object} api 本页要用的几个函数
   * @returns {void}
   */
  function runSelf(grid, api) {
    var out = [];
    var doc = global.document;
    var add = function (name, ok, why) {
      out.push({ name: name, ok: !!ok, why: ok ? '' : String(why === undefined ? '' : why) });
    };
    var wait = function (ms) {
      return new Promise(function (r) {
        setTimeout(r, ms);
      });
    };
    var codes = function () {
      return grid.getData().map(function (r) {
        return r.code;
      });
    };
    // 判断"画出来了没有"只能看 DOM：getData 拿的是灌进去的全量，不看它
    var drawn = function () {
      return doc.querySelectorAll('#g .yr-grid__row').length;
    };
    var firstText = function () {
      var r = doc.querySelector('#g .yr-grid__row');
      return r ? r.textContent.slice(0, 40) : '';
    };

    // 行数不写死：grid 按可视高度裁行，窗口一大一小画的就不一样。
    // 这条只认"真渲染出了成片的行"，别把判据绑到某个窗口尺寸上
    add('首屏真画出成片的行', drawn() >= 10, drawn() + ' 行');
    add('总数认得出 260 条', grid.getTotal() === 260, grid.getTotal());
    add('查询区三个条件都在', ['qKw', 'qSt', 'qDate'].filter(function (id) {
      return !!doc.getElementById(id);
    }).length === 3);

    var first = firstText();
    var step = grid.setPage(2) || wait(0);

    Promise.resolve(step).then(function () {
      return wait(340);
    }).then(function () {
      add('第 2 页真画出成片的行', drawn() >= 10, 'DOM 里 ' + drawn() + ' 行');
      add('翻到第 2 页换了内容', firstText() !== first, firstText() + ' / ' + first);
      api.Q.status = '待审核';
      return grid.setData() || wait(0);
    }).then(function () {
      return wait(340);
    }).then(function () {
      var rows = grid.getData();
      var bad = rows.filter(function (r) {
        return r.status !== '待审核';
      }).length;
      add('状态筛选只剩待审核', rows.length > 0 && bad === 0, '混进来 ' + bad + ' 条');
      add('筛选后总数跟着变', grid.getTotal() < 260 && grid.getTotal() > 0, grid.getTotal());
      api.Q.status = '';
      grid.setPage(1);
      return grid.setData() || wait(0);
    }).then(function () {
      return wait(360);
    }).then(function () {
      var code = codes()[0];
      grid.selectRow(code);
      add('选中一行能取回来', grid.getSelected().length === 1,
        '选中 0 条（首行 ' + code + '）');
      // 程序置选不一定回发 select 事件，这里补一次重画——
      // 断言仍然落在"选中之后按钮该能用"这件事上
      if (api.paint) {
        api.paint();
      }
      add('选中后按钮可用', !api.bShip.disabled && grid.getSelected().length === 1,
        'disabled=' + api.bShip.disabled);
      var book = UI.xlsx.build({ sheets: [UI.xlsx.sheet('t', [{ title: 'a', field: 'a' }], [{ a: 1 }])] });
      var dv = new DataView(book.buffer, book.byteOffset, book.byteLength);
      add('导出的工作簿是 zip（PK 头）', dv.getUint32(0, true) === 0x04034b50, dv.getUint32(0, true));
      var html = api.printDoc();
      add('打印稿带表头与合计', html.indexOf('销售订单台账') > 0 && html.indexOf('合计') > 0);
      return null;
    }).then(render).catch(function (err) {
      add('自检中断：' + (err && err.message), false, err && err.stack);
      render();
    });

    /**
     * 把攒下的判据铺到面板上，顺手存一份给外部工具抓。
     * @returns {void}
     */
    function render() {
      var box = doc.getElementById('chk');
      var ul = doc.getElementById('chkList');
      box.hidden = false;
      ul.innerHTML = '';
      out.forEach(function (r) {
        var li = doc.createElement('li');
        var s = doc.createElement('span');
        s.className = r.ok ? 'ok' : 'no';
        s.textContent = (r.ok ? '✓ ' : '✗ ') + r.name;
        li.appendChild(s);
        if (r.why) {
          var w = doc.createElement('span');
          w.className = 'why';
          w.textContent = r.why;
          li.appendChild(w);
        }
        ul.appendChild(li);
      });
      var all = out.filter(function (r) {
        return r.ok;
      }).length;
      global.__appSelftest = { pass: all, total: out.length, rows: out };
    }
  }
}(typeof window === 'undefined' ? this : window));
