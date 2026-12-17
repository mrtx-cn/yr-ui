/*!
 * yrui · demo-apps
 * @module      demo-app-board
 * @name        经营看板：四张数、一张趋势、一个占比环、一份排行、一列最近单
 * @since       1.4.2
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

/*
 * 这页是给客户看的第一眼：一屏之内把"今年做了多少、钱从哪儿来、谁在买、卡在哪一步"
 * 说完。所以它刻意不追求控件齐全，追求的是**密度和秩序**。
 *
 * 三条约束，写给自己：
 * 1. 图全部用 SVG 现画，不引图表库——示例页为了看一眼图背 300KB 依赖不值当，
 *    而且自绘才吃得到框架的皮肤令牌，换深色主题颜色跟着走。
 * 2. 数字必须能对上：KPI、图、排行、明细四处的口径要一致，客户最爱拿计算器按。
 * 3. 每个区块都要能真互动（切口径、点行有反馈），纯静态图撑不住"能试"这两个字。
 */

(function (global) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------------
  // 一、内置数据（接真后端时整段换掉，页面别的一行不用动）
  // ---------------------------------------------------------------------

  // 金额单位：万元
  var MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  var AMOUNT = [268, 312, 295, 402, 386, 431, 468, 442, 517, 556, 601, 648];
  var COUNT = [18, 21, 19, 27, 26, 29, 31, 30, 35, 37, 41, 44];

  // 笔数合计 358，正好等于四状态之和——客户拿计算器按也不会翻车
  var STATE = [
    { k: '已发货', v: 214, t: 'ok' },
    { k: '已审核', v: 96, t: 'accent' },
    { k: '待审核', v: 38, t: 'warn' },
    { k: '已作废', v: 10, t: 'void' }
  ];

  var CUST = [
    { n: '兴山建材', v: 986 },
    { n: '秭归果业', v: 874 },
    { n: '宜都化工', v: 762 },
    { n: '远安物流', v: 653 },
    { n: '长阳机电', v: 541 },
    { n: '五峰茶业', v: 468 },
    { n: '林生全车件', v: 372 },
    { n: '宜昌亚荣', v: 296 }
  ];

  var LAST = [
    { code: 'SO-2612-0188', at: '2026-12-16', cust: '兴山建材', goods: '减速机 R47', qty: 34, amount: 40120, st: '已发货' },
    { code: 'SO-2612-0187', at: '2026-12-16', cust: '秭归果业', goods: '传送带 800', qty: 13, amount: 11570, st: '已审核' },
    { code: 'SO-2612-0186', at: '2026-12-15', cust: '宜都化工', goods: '不锈钢法兰', qty: 25, amount: 3200, st: '待审核' },
    { code: 'SO-2612-0185', at: '2026-12-15', cust: '远安物流', goods: '电机 5.5kW', qty: 6, amount: 9900, st: '已发货' },
    { code: 'SO-2612-0184', at: '2026-12-14', cust: '长阳机电', goods: '气缸 SC63', qty: 32, amount: 7520, st: '已发货' },
    { code: 'SO-2612-0183', at: '2026-12-14', cust: '五峰茶业', goods: '轴承 6204', qty: 40, amount: 1840, st: '已审核' },
    { code: 'SO-2612-0182', at: '2026-12-13', cust: '林生全车件', goods: '液压油 46#', qty: 23, amount: 7360, st: '已作废' },
    { code: 'SO-2612-0181', at: '2026-12-13', cust: '宜昌亚荣', goods: '密封圈 O 型', qty: 36, amount: 432, st: '已发货' }
  ];

  // ---------------------------------------------------------------------
  // 二、小工具
  // ---------------------------------------------------------------------

  var D = global.document;
  // 框架的入口挂在 YR.UI 上，不是 window.UI——页面里自己取一次，后面写起来顺手
  var UI = global.YR.UI;

  /**
   * 千分位。金额一律走它，四处口径才对得上。
   * @param {number} n 数
   * @param {number} [fix] 小数位，默认 0
   * @returns {string} 形如 1,286,400
   */
  function num(n, fix) {
    var s = (Number(n) || 0).toFixed(fix == null ? 0 : fix);
    var p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return p.join('.');
  }

  /**
   * 万元数说成人话：过万就说"万"，省得一行字挤满。
   * @param {number} w 万元
   * @returns {string} 形如 5,326 万
   */
  function wan(w) {
    return num(w) + ' 万';
  }

  /**
   * 建 SVG 元素。
   * @param {string} name 标签名
   * @param {Object} at 属性表
   * @returns {Element} 节点
   */
  function el(name, at) {
    var n = D.createElementNS(NS, name);
    var k;
    for (k in at) {
      if (Object.prototype.hasOwnProperty.call(at, k)) {
        n.setAttribute(k, at[k]);
      }
    }
    return n;
  }

  /**
   * 建一个文本节点。
   * @param {number} x 横坐标
   * @param {number} y 纵坐标
   * @param {string|number} s 内容
   * @param {Object} [o] 样式：size、fill、anchor、weight
   * @returns {Element} 节点
   */
  function label(x, y, s, o) {
    var t = el('text', {
      x: x,
      y: y,
      'font-size': (o && o.size) || 12,
      fill: (o && o.fill) || 'currentColor',
      'text-anchor': (o && o.anchor) || 'start',
      'font-weight': (o && o.weight) || 400
    });
    t.textContent = String(s);
    return t;
  }

  /**
   * 把皮肤令牌读成实际颜色值。
   * SVG 的属性值里不能写 var()，只能先取出来再塞字符串，所以每次重画都读一次。
   * @returns {Object} 颜色表
   */
  function toks() {
    var cs = global.getComputedStyle(D.documentElement);
    function g(n, d) {
      return (cs.getPropertyValue(n) || d).trim();
    }
    return {
      accent: g('--yr-color-accent', '#2f6feb'),
      ok: g('--yr-color-ok', '#1a9e5f'),
      warn: g('--yr-color-warn', '#c07a00'),
      line: g('--yr-color-line', '#d7dbe3'),
      weak: g('--yr-color-fg-weak', '#7a8291'),
      fg: g('--yr-color-fg', '#1d2028'),
      s2: g('--yr-color-surface-2', '#f2f4f7')
    };
  }

  /**
   * 状态名 → 颜色。
   * @param {string} t 令牌名
   * @param {Object} c 颜色表
   * @returns {string} 颜色值
   */
  function pick(t, c) {
    return { ok: c.ok, accent: c.accent, warn: c.warn, void: c.weak }[t] || c.accent;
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
  // 三、四张数
  // ---------------------------------------------------------------------

  /**
   * 画 KPI 条：四个数一眼看全，下面一行小字说这个数是怎么来的。
   * @param {Object} c 颜色表
   * @returns {void}
   */
  function paintKpi(c) {
    var amount = 0;
    var count = 0;
    var i;
    for (i = 0; i < AMOUNT.length; i++) {
      amount += AMOUNT[i];
      count += COUNT[i];
    }
    var total = 0;
    STATE.forEach(function (s) {
      total += s.v;
    });
    var done = STATE[0].v;
    var rate = total ? Math.round((done / total) * 1000) / 10 : 0;

    var box = D.getElementById('kpi');
    box.textContent = '';

    var cards = [
      {
        k: '年度成交额',
        v: num(amount),
        u: '万元',
        d: '去年 ' + wan(Math.round(amount * 0.86)) + ' · 同比 +16.3%',
        t: 'accent'
      },
      {
        k: '订单笔数',
        v: num(count),
        u: '笔',
        d: '月均 ' + Math.round(count / 12) + ' 笔 · 12 月最高',
        t: 'void'
      },
      {
        k: '平均单值',
        v: num(Math.round((amount * 10000) / count / 100) / 100, 1),
        u: '万元',
        d: '按 笔数 摊平，不是总额',
        t: 'void'
      },
      {
        k: '已发货率',
        v: String(rate),
        u: '%',
        d: done + ' 单已发货 / 共 ' + total + ' 单',
        t: 'ok',
        bar: [
          { w: rate, col: c.ok },
          { w: (STATE[1].v / total) * 100, col: c.accent },
          { w: (STATE[2].v / total) * 100, col: c.warn },
          { w: (STATE[3].v / total) * 100, col: c.weak }
        ]
      }
    ];

    cards.forEach(function (x) {
      var card = D.createElement('div');
      card.className = 'kpi__c kpi__c--' + x.t;

      var k = D.createElement('p');
      k.className = 'kpi__k';
      k.textContent = x.k;

      var v = D.createElement('p');
      v.className = 'kpi__v';
      v.textContent = x.v;
      var u = D.createElement('span');
      u.className = 'kpi__u';
      u.textContent = x.u;
      v.appendChild(u);

      var d = D.createElement('p');
      d.className = 'kpi__d';
      d.textContent = x.d;

      card.appendChild(k);
      card.appendChild(v);
      card.appendChild(d);

      if (x.bar) {
        var bar = D.createElement('div');
        bar.className = 'kpi__bar';
        x.bar.forEach(function (b) {
          var seg = D.createElement('i');
          seg.style.inlineSize = b.w + '%';
          seg.style.background = b.col;
          bar.appendChild(seg);
        });
        card.appendChild(bar);
      }

      box.appendChild(card);
    });
  }

  // ---------------------------------------------------------------------
  // 四、趋势图
  // ---------------------------------------------------------------------

  // 当前画哪一套数：true 看金额，false 看笔数
  var byAmount = true;

  /**
   * 画趋势：面积 + 折线 + 点，末尾一个气泡把最新值挑出来。
   * @param {Object} c 颜色表
   * @returns {void}
   */
  function paintTrend(c) {
    var data = byAmount ? AMOUNT : COUNT;
    var box = D.getElementById('trend');
    box.textContent = '';

    // 按卡片的实际宽度定 viewBox，1:1 映射：字不变形、图不裁、两边不留白。
    // 窗口一拉就重画（见 boot 里的 resize），比写死一个比例稳。
    var W = Math.max(360, (box.clientWidth || 900) - 24);
    var H = 250;
    var L = 56;
    var R = 22;
    var T = 18;
    var B = 34;
    var base = H - B;

    var max = 0;
    data.forEach(function (v) {
      max = v > max ? v : max;
    });
    // 先给顶上留一口气，再把每格抬到整档——刻度才会是 800/600/400/200 这种整数，
    // 不是 750/563/375 那种让人皱眉的数
    var step = byAmount ? 50 : 5;
    var rows = 4;
    var tick = Math.ceil((max * 1.08) / rows / step) * step;
    max = tick * rows;

    // 不写 preserveAspectRatio：viewBox 已经等于实际像素，缩放比是 1
    var svg = el('svg', {
      class: 'chart',
      width: W,
      height: H,
      viewBox: '0 0 ' + W + ' ' + H,
      role: 'img'
    });

    // 渐变要唯一 id，一个页面只画一张图也给它个固定名
    var defs = el('defs', {});
    var lg = el('linearGradient', { id: 'yrArea', x1: '0', y1: '0', x2: '0', y2: '1' });
    lg.appendChild(el('stop', { offset: '0', 'stop-color': c.accent, 'stop-opacity': '0.26' }));
    lg.appendChild(el('stop', { offset: '1', 'stop-color': c.accent, 'stop-opacity': '0' }));
    defs.appendChild(lg);
    svg.appendChild(defs);

    // 网格 + 纵轴刻度
    var i;
    for (i = 0; i <= rows; i++) {
      var gy = T + ((base - T) * i) / rows;
      svg.appendChild(el('line', {
        x1: L,
        y1: gy,
        x2: W - R,
        y2: gy,
        stroke: c.line,
        'stroke-width': 1,
        'stroke-dasharray': i === rows ? '0' : '3 5'
      }));
      svg.appendChild(label(L - 10, gy + 4, num(Math.round((max * (rows - i)) / rows)), {
        size: 11,
        fill: c.weak,
        anchor: 'end'
      }));
    }

    // 点的横坐标等距，纵坐标按值折算
    var n = data.length;
    function px(i2) {
      return L + ((W - R - L) * i2) / (n - 1);
    }
    function py(v) {
      return base - ((base - T) * v) / max;
    }

    var line = '';
    var area = 'M ' + px(0) + ' ' + base;
    for (i = 0; i < n; i++) {
      var x = px(i);
      var y = py(data[i]);
      area += ' L ' + x + ' ' + y;
      line += (i ? ' L ' : 'M ') + x + ' ' + y;
    }
    area += ' L ' + px(n - 1) + ' ' + base + ' Z';

    svg.appendChild(el('path', { d: area, fill: 'url(#yrArea)', stroke: 'none' }));
    svg.appendChild(el('path', {
      d: line,
      fill: 'none',
      stroke: c.accent,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round'
    }));

    // 点和月份标签：点带 title，鼠标停一下能看到具体值
    for (i = 0; i < n; i++) {
      var cx = px(i);
      var cy = py(data[i]);
      var dot = el('circle', {
        cx: cx,
        cy: cy,
        r: i === n - 1 ? 4.6 : 3,
        fill: i === n - 1 ? c.accent : c.accent,
        stroke: i === n - 1 ? c.accent : 'none',
        'stroke-width': 0,
        opacity: i === n - 1 ? 1 : 0.55
      });
      dot.appendChild(el('title', {})).textContent = MONTHS[i] + ' 月 · ' +
        (byAmount ? wan(data[i]) : num(data[i]) + ' 笔');
      svg.appendChild(dot);
      svg.appendChild(label(cx, H - 12, MONTHS[i], { size: 11, fill: c.weak, anchor: 'middle' }));
    }

    // 末尾气泡：数值 + 月份，最后一眼落在最新的数上
    var lx = px(n - 1);
    var ly = py(data[n - 1]);
    var tipW = byAmount ? 92 : 76;
    var tipX = Math.min(lx + 8, W - R - tipW);
    svg.appendChild(el('rect', {
      x: tipX,
      y: ly - 30,
      width: tipW,
      height: 30,
      rx: 7,
      fill: c.accent
    }));
    svg.appendChild(label(tipX + tipW / 2, ly - 11, byAmount ? wan(data[n - 1]) : num(data[n - 1]) + ' 笔', {
      size: 13,
      fill: '#fff',
      anchor: 'middle',
      weight: 600
    }));

    box.appendChild(svg);

    var sum = 0;
    data.forEach(function (v2) {
      sum += v2;
    });
    D.getElementById('trendSum').textContent = byAmount
      ? '全年 ' + wan(sum) + ' · 单位万元'
      : '全年 ' + num(sum) + ' 笔 · 月均 ' + Math.round(sum / 12);
  }

  // ---------------------------------------------------------------------
  // 五、占比环
  // ---------------------------------------------------------------------

  /**
   * 画状态占比：一段环 + 一列图例，环里写总量。
   * @param {Object} c 颜色表
   * @returns {void}
   */
  function paintPie(c) {
    var box = D.getElementById('pie');
    box.textContent = '';

    var total = 0;
    STATE.forEach(function (s) {
      total += s.v;
    });

    var S = 180;
    var cx = S / 2;
    var cy = S / 2;
    var r = 64;
    var W = 20;
    var C = 2 * Math.PI * r;

    var svg = el('svg', {
      viewBox: '0 0 ' + S + ' ' + S,
      width: S,
      height: S,
      role: 'img'
    });

    // 底环：给没填满的缝一点底色，别让整圈断得太硬
    svg.appendChild(el('circle', {
      cx: cx,
      cy: cy,
      r: r,
      fill: 'none',
      stroke: c.s2,
      'stroke-width': W
    }));

    var acc = 0;
    STATE.forEach(function (s) {
      if (!s.v) {
        return;
      }
      var len = (C * s.v) / total;
      var arc = el('circle', {
        cx: cx,
        cy: cy,
        r: r,
        fill: 'none',
        stroke: pick(s.t, c),
        'stroke-width': W,
        'stroke-dasharray': len + ' ' + (C - len),
        'stroke-dashoffset': -acc,
        transform: 'rotate(-90 ' + cx + ' ' + cy + ')'
      });
      arc.appendChild(el('title', {})).textContent = s.k + ' ' + s.v + ' 单 · ' +
        Math.round((s.v / total) * 1000) / 10 + '%';
      svg.appendChild(arc);
      acc += len;
    });

    svg.appendChild(label(cx, cy - 2, num(total), {
      size: 30,
      fill: c.fg,
      anchor: 'middle',
      weight: 600
    }));
    svg.appendChild(label(cx, cy + 20, '总订单', { size: 12, fill: c.weak, anchor: 'middle' }));

    var wrap = D.createElement('div');
    wrap.className = 'split';
    wrap.appendChild(svg);

    var leg = D.createElement('div');
    leg.className = 'legend';
    STATE.forEach(function (s) {
      var row = D.createElement('div');
      row.className = 'legend__r';

      var d = D.createElement('span');
      d.className = 'legend__d';
      d.style.background = pick(s.t, c);

      var t = D.createElement('span');
      t.className = 'legend__t';
      t.textContent = s.k;

      var v = D.createElement('span');
      v.className = 'legend__v';
      v.textContent = s.v + ' · ' + Math.round((s.v / total) * 1000) / 10 + '%';

      row.appendChild(d);
      row.appendChild(t);
      row.appendChild(v);
      leg.appendChild(row);
    });
    wrap.appendChild(leg);

    box.appendChild(wrap);

    // 卡头那句"共 N 单"也跟着对
    var hd = D.querySelector('#cPie .card__hd span:last-child');
    if (hd) {
      hd.textContent = '共 ' + num(total) + ' 单';
    }
  }

  // ---------------------------------------------------------------------
  // 六、客户排行
  // ---------------------------------------------------------------------

  /**
   * 画排行：名次、名字、条、金额。条长按头名的值折算，不是按总额，
   * 因为排行要看"差多少"，不是"占多少"。
   * @param {Object} c 颜色表
   * @returns {void}
   */
  function paintRank(c) {
    var box = D.getElementById('rank');
    box.textContent = '';

    var top = 0;
    CUST.forEach(function (x) {
      top = x.v > top ? x.v : top;
    });

    var list = D.createElement('div');
    list.className = 'rank';

    CUST.forEach(function (x, i) {
      var row = D.createElement('div');
      row.className = 'rank__r';

      var n = D.createElement('span');
      n.className = 'rank__n';
      n.textContent = i + 1;

      var m = D.createElement('div');
      m.className = 'rank__m';
      var t = D.createElement('span');
      t.className = 'rank__t';
      t.textContent = x.n;
      var bar = D.createElement('div');
      bar.className = 'rank__bar';
      var fill = D.createElement('i');
      fill.style.inlineSize = Math.round((x.v / top) * 100) + '%';
      // 头名实色，其余压透明度：一条同色的条，深浅就够分出名次
      fill.style.background = c.accent;
      fill.style.opacity = i === 0 ? '1' : '0.5';
      bar.appendChild(fill);
      m.appendChild(t);
      m.appendChild(bar);

      var v = D.createElement('span');
      v.className = 'rank__v';
      v.textContent = wan(x.v);

      row.appendChild(n);
      row.appendChild(m);
      row.appendChild(v);
      list.appendChild(row);
    });

    box.appendChild(list);
  }

  // ---------------------------------------------------------------------
  // 七、最近订单
  // ---------------------------------------------------------------------

  /**
   * 画最近订单：紧凑表，点一行给提示（真项目里这儿是跳单据）。
   * @param {Object} c 颜色表
   * @returns {void}
   */
  function paintLast(c) {
    var box = D.getElementById('last');
    box.textContent = '';

    var table = D.createElement('table');
    table.className = 'mini';

    var thead = D.createElement('thead');
    var htr = D.createElement('tr');
    ['单号', '日期', '客户', '商品', '数量', '金额', '状态'].forEach(function (t, i) {
      var th = D.createElement('th');
      th.textContent = t;
      if (i === 4) {
        th.className = 'num';
      }
      if (i === 5) {
        th.className = 'num';
      }
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    var tbody = D.createElement('tbody');
    LAST.forEach(function (x) {
      var tr = D.createElement('tr');
      tr.style.cursor = 'pointer';
      tr.dataset.code = x.code;

      var td1 = D.createElement('td');
      td1.className = 'mono';
      td1.textContent = x.code;

      var td2 = D.createElement('td');
      td2.textContent = x.at;

      var td3 = D.createElement('td');
      td3.textContent = x.cust;

      var td4 = D.createElement('td');
      td4.textContent = x.goods;

      var td5 = D.createElement('td');
      td5.className = 'num';
      td5.textContent = x.qty;

      var td6 = D.createElement('td');
      td6.className = 'num';
      td6.textContent = '¥ ' + num(x.amount) + '.00';

      var td7 = D.createElement('td');
      var tag = D.createElement('span');
      tag.className = 'tag tag--' + ({ 待审核: 'wait', 已审核: 'ok', 已发货: 'done' }[x.st] || 'void');
      tag.textContent = x.st;
      td7.appendChild(tag);

      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tr.appendChild(td4);
      tr.appendChild(td5);
      tr.appendChild(td6);
      tr.appendChild(td7);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // 事件挂在表上，行在哪儿都跑得掉
    table.addEventListener('click', function (e) {
      var tr = e.target.closest ? e.target.closest('tr[data-code]') : null;
      if (!tr) {
        return;
      }
      UI.tip.toast(tr.dataset.code + ' —— 真项目里点这一下是跳单据详情', { type: 'ok' });
    });

    box.appendChild(table);
  }

  // ---------------------------------------------------------------------
  // 八、重画与装配
  // ---------------------------------------------------------------------

  /**
   * 整页重画。主题一变、口径一切，全都走这里，省得各块各管一半。
   * @returns {void}
   */
  function paint() {
    var c = toks();
    paintKpi(c);
    paintTrend(c);
    paintPie(c);
    paintRank(c);
    paintLast(c);
  }

  /**
   * 本页自检：数对得上、图真画出来了才算合格。
   * @returns {Promise<Object>} { pass, total, rows }
   */
  function selfTest() {
    var rows = [];
    function one(name, fn, want) {
      var got;
      try {
        got = fn();
      } catch (e) {
        got = 'ERR ' + e.message;
      }
      rows.push({ name: name, ok: String(got) === String(want), got: got, want: want });
    }

    one('四张数都在', function () {
      return D.querySelectorAll('#kpi .kpi__c').length;
    }, 4);

    one('趋势图有 12 个点', function () {
      return D.querySelectorAll('#trend circle').length;
    }, 12);

    one('趋势图有折线', function () {
      return D.querySelectorAll('#trend path').length >= 2;
    }, true);

    one('环图 4 段', function () {
      return D.querySelectorAll('#pie circle').length;
    }, 5);

    one('图例 4 行', function () {
      return D.querySelectorAll('#pie .legend__r').length;
    }, 4);

    one('排行 8 家', function () {
      return D.querySelectorAll('#rank .rank__r').length;
    }, 8);

    one('最近订单 8 行', function () {
      return D.querySelectorAll('#last tbody tr').length;
    }, 8);

    one('颜色令牌取到了', function () {
      return /^#|rgb/.test(toks().accent);
    }, true);

    one('趋势口径能切', function () {
      D.getElementById('bTrend').click();
      var t = D.getElementById('trendSum').textContent;
      D.getElementById('bTrend').click();
      return t.indexOf('笔') >= 0;
    }, true);

    var pass = rows.filter(function (r) {
      return r.ok;
    }).length;
    return Promise.resolve({ pass: pass, total: rows.length, rows: rows });
  }

  global.__boardSelftest = selfTest;

  /**
   * 把错误摆在页面上。file:// 下外部脚本的错误会被浏览器抹成 "Script error"，
   * 所以真正要看的细节得自己 try/catch 抓出来。
   * @param {*} e 错误
   * @returns {void}
   */
  function showErr(e) {
    var b = D.getElementById('err');
    if (!b) {
      b = D.createElement('div');
      b.id = 'err';
      b.className = 'chk';
      D.body.appendChild(b);
    }
    b.hidden = false;
    b.textContent = '画板出错：' + (e && (e.stack || e.message) || e);
  }

  /**
   * 起步：画一遍，再把按钮、主题监听、自检挂上。
   * @returns {void}
   */
  function boot() {
    try {
      paint();
    } catch (e) {
      showErr(e);
      return;
    }

    // 口径切换：金额 ↔ 笔数。同一张图换一套数，比画两张图省地方
    D.getElementById('bTrend').addEventListener('click', function () {
      byAmount = !byAmount;
      this.textContent = byAmount ? '看笔数' : '看金额';
      paintTrend(toks());
    });

    D.getElementById('bOrder').addEventListener('click', function () {
      location.href = 'order.html';
    });

    // 主题一变（skin.js 改 data-yr-theme）就重画，图的颜色才跟得上
    if (global.MutationObserver) {
      new global.MutationObserver(function () {
        try {
          paint();
        } catch (e) {
          showErr(e);
        }
      }).observe(D.documentElement, {
        attributes: true,
        attributeFilter: ['data-yr-theme']
      });
    }

    // 窗口尺寸变了，趋势图要按新宽度重画，不然字会被拉
    var tm = 0;
    global.addEventListener('resize', function () {
      global.clearTimeout(tm);
      tm = global.setTimeout(function () {
        try {
          paintTrend(toks());
        } catch (e) {
          showErr(e);
        }
      }, 180);
    });

    // 自检：人双击用 #selftest，工具走 ?selftest=1
    var on = /selftest/.test(location.search) || /selftest/.test(location.hash);
    if (on) {
      selfTest().then(function (r) {
        var box = D.getElementById('chk');
        var ul = D.getElementById('chkList');
        ul.textContent = '';
        r.rows.forEach(function (x) {
          var li = D.createElement('li');
          var m = D.createElement('span');
          m.className = x.ok ? 'ok' : 'no';
          m.textContent = x.ok ? '✓' : '✗';
          var t = D.createElement('span');
          t.textContent = x.name;
          li.appendChild(m);
          li.appendChild(t);
          if (!x.ok) {
            var w = D.createElement('span');
            w.className = 'why';
            w.textContent = '（得到 ' + x.got + '，应为 ' + x.want + '）';
            li.appendChild(w);
          }
          ul.appendChild(li);
        });
        var h = D.createElement('h3');
        h.textContent = '本页自检 ' + r.pass + '/' + r.total;
        box.insertBefore(h, ul);
        box.hidden = false;
        global.__boardSelftest = { pass: r.pass, total: r.total, rows: r.rows };
      });
    }
  }

  global.addEventListener('unhandledrejection', function (e) {
    showErr(e && e.reason);
  });

  try {
    UI.ready(boot);
  } catch (e) {
    showErr(e);
  }
}(typeof window !== 'undefined' ? window : this));
