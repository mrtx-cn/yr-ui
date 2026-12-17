/*!
 * yrui · grid
 * @control     grid
 * @name        数据表格
 * @group       表格
 * @dep         core,util,skin,input,combo,date,menu
 * @size-budget 66 11.5
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var util = UI.util || (UI.util = {});

  var BUF = 3;     // 可视区上下各多渲染的行数，滚动时不露白
  var MINW = 48;   // 列最小宽
  var SELW = 44;   // 选择列宽

  /**
   * 链接协议白名单。数据里的地址直接塞进 `href`，等于把 `javascript:` 交给浏览器执行。
   * 只放行 http/https/mailto/tel 与站内相对路径，其余按纯文本显示。
   * @param {string} u 地址
   * @returns {boolean} 允许当链接返回 true
   */
  function safeUrl(u) {
    return /^(https?:|mailto:|tel:)/i.test(u) || /^(\/|\.{1,2}\/|#)/.test(u);
  }

  /**
   * 两个单元格值算不算同一个。多选的下拉存的是数组，按元素比；
   * 其余按全等。不这么做，数组每次都是新对象，撤一步就记一步假改动。
   * @param {*} a 值一
   * @param {*} b 值二
   * @returns {boolean} 相同返回 true
   */
  function sameVal(a, b) {
    if (a === b) {
      return true;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every(function (x, i) {
        return x === b[i];
      });
    }
    return false;
  }

  /**
   * 内置格式化器。键名照抄 Tabulator（money / progress / star / tickCross / color / link / image），
   * 从 V30 平移过来的列定义写 `formatter: 'money'` 就能直接用，不必整段改写成函数。
   * 一律返回字符串或 DOM 节点：行数据拼进 innerHTML 等于自开 XSS 口子（`安全基线.md` 2.1），
   * 所以图片、链接、进度条这些带结构的格子由这里造节点，不进字符串。
   * @type {Object<string, Function>}
   */
  var FMT = {
    plain: function (v) {
      return v === null || v === undefined ? '' : String(v);
    },

    // 金额：千分位走 num.fmt@1（默认是 Intl.NumberFormat），小数位按列配；不是数字就原样给出去，
    // 显示成 ¥NaN 比显示脏数据更让人看不懂。走扩展点而不是直调 util.fmtNum：业务换了数字实现要跟着生效
    money: function (v, row, col, p) {
      if (v === null || v === undefined || v === '') {
        return '';
      }
      var n = Number(v);
      if (isNaN(n)) {
        return String(v);
      }
      var prec = p.precision === undefined ? 2 : p.precision;
      var opts = { minimumFractionDigits: prec, maximumFractionDigits: prec };
      if (p.thousand === false) {
        opts.useGrouping = false;
      }
      return (p.symbol === undefined ? '¥' : p.symbol) + UI.ext('num.fmt@1')(n, opts);
    },

    progress: function (v, row, col, p) {
      var min = p.min === undefined ? 0 : Number(p.min);
      var max = p.max === undefined ? 100 : Number(p.max);
      var n = Number(v);
      if (isNaN(n) || max === min) {
        n = min;
      }
      var pct = util.clamp(Math.round((n - min) / (max - min) * 100), 0, 100);
      var wrap = UI.el('span', { class: 'yr-grid__barw' });
      var bar = UI.el('span', { class: 'yr-grid__bar' });
      var fill = UI.el('span', { class: 'yr-grid__bar-f' });
      // 宽度与颜色来自数据，不是样式表里的字面量，只能走行内样式
      fill.style.width = pct + '%';
      if (p.color) {
        fill.style.background = p.color;
      }
      bar.appendChild(fill);
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuenow', String(pct));
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      wrap.appendChild(bar);
      if (p.showValue) {
        wrap.appendChild(UI.el('span', { class: 'yr-grid__bar-t', text: pct + '%' }));
      }
      return wrap;
    },

    // 星标用字符拼，不引图标：★☆ 在中文与西文字体里都有，省两个 SVG
    star: function (v, row, col, p) {
      var max = p.stars || 5;
      var n = util.clamp(Math.round(util.num(v, 0)), 0, max);
      var el = UI.el('span', { class: 'yr-grid__stars' });
      el.textContent = new Array(n + 1).join('★') + new Array(max - n + 1).join('☆');
      el.setAttribute('aria-label', n + ' / ' + max + ' 星');
      return el;
    },

    // 勾叉复用内置图标的 check / close，颜色靠 is-ok / is-no 两个状态类
    tickCross: function (v, row, col, p) {
      var on = v === true || v === 1 || v === '1' || String(v).toLowerCase() === 'true';
      var tk = util.iconEl(on ? 'check' : 'close');
      tk.classList.add('yr-grid__tk');
      tk.classList.add(on ? 'is-ok' : 'is-no');
      if (on && p.trueTitle) {
        tk.setAttribute('title', p.trueTitle);
      } else if (!on && p.falseTitle) {
        tk.setAttribute('title', p.falseTitle);
      }
      return tk;
    },

    // 色块：只认合法颜色写法，别的当纯文本，免得把任意字符串塞进 background
    color: function (v, row, col, p) {
      var s = v === null || v === undefined ? '' : String(v);
      var wrap = UI.el('span', { class: 'yr-grid__sww' });
      var sw = UI.el('span', { class: 'yr-grid__sw' });
      if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /^(rgb|hsl)a?\(/i.test(s)) {
        sw.style.background = s;
      }
      wrap.appendChild(sw);
      if (p.showValue !== false) {
        wrap.appendChild(UI.el('span', { class: 'yr-grid__sw-t', text: s }));
      }
      return wrap;
    },

    link: function (v, row, col, p) {
      var url = p.urlField ? row[p.urlField] : (p.urlPrefix ? p.urlPrefix + v : v);
      var label = p.labelField ? row[p.labelField] : v;
      var u = url === null || url === undefined ? '' : String(url);
      var a = UI.el('a', { class: 'yr-grid__lk' });
      a.textContent = label === null || label === undefined || label === '' ? u : String(label);
      if (safeUrl(u)) {
        a.href = u;
        a.target = p.target || '_blank';
        a.rel = 'noopener noreferrer';
      } else if (u) {
        a.title = '不是 http(s)/站内地址，按纯文本显示';
      }
      // 点链接是"打开"，不是"选这一行"，别让行的按下/点击逻辑把它吃掉
      a.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      return a;
    },

    image: function (v, row, col, p) {
      var src = p.urlPrefix ? p.urlPrefix + v : v;
      var s = src === null || src === undefined ? '' : String(src);
      var img = UI.el('img', { class: 'yr-grid__img' });
      img.alt = p.altField ? String(row[p.altField] || '') : '';
      img.loading = 'lazy';
      if (p.height) {
        img.style.height = util.px(p.height) + 'px';
      }
      if (p.width) {
        img.style.width = util.px(p.width) + 'px';
      }
      if (/^(https?:|data:image\/|blob:)/i.test(s) || /^(\/|\.{1,2}\/)/.test(s)) {
        img.src = s;
      }
      img.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      return img;
    }
  };

  var FMT_WARNED = {};   // 未知格式化器只告警一次，别每格刷一行

  /**
   * 把列上的选项归成 combo 认的写法。三种写法都收：`[{ value, text }]`（本框架列定义）、
   * `[{ v, text }]`（combo 原生）、`{ 值: 显示名 }`（Tabulator 的 editorParams.values）。
   * @param {Object} col 列
   * @returns {Array} 选项数组
   */
  function itemsOf(col) {
    var src = col.options || (col.editorParams && col.editorParams.values) || [];
    if (Array.isArray(src)) {
      return src;
    }
    return Object.keys(src).map(function (k) {
      return { value: k, text: String(src[k]) };
    });
  }

  /**
   * 星标编辑器。Tabulator 的 `editor: 'star'` 是一排可点的星，这里照做：
   * 点第 n 颗给 n 分，再点同一颗清零——评分填错时总得有办法改回"没评"。
   * @param {Element} box 容器
   * @param {*} v 原值
   * @param {Object} p 列上的 `editorParams`
   * @returns {Object} 控件接口（getValue / focus / destroy）
   */
  function starEditor(box, v, p) {
    var max = p.stars || 5;
    var val = util.clamp(Math.round(util.num(v, 0)), 0, max);
    var wrap = UI.el('span', { class: 'yr-grid__stars is-ed', role: 'radiogroup', 'aria-label': '评分' });
    var btns = [];
    var paint = function () {
      btns.forEach(function (b, i) {
        b.textContent = i < val ? '★' : '☆';
        b.classList.toggle('is-on', i < val);
        b.setAttribute('aria-checked', i + 1 === val ? 'true' : 'false');
      });
    };
    for (var i = 0; i < max; i++) {
      (function (idx) {
        var b = UI.el('button', { type: 'button', class: 'yr-grid__star', 'aria-label': (idx + 1) + ' 星' });
        b.addEventListener('click', function () {
          val = idx + 1 === val ? 0 : idx + 1;
          paint();
          // 与 input / combo 同一套：编辑框发 yr:change，grid 收到就提交
          UI.emit(box, 'change');
        });
        wrap.appendChild(b);
        btns.push(b);
      })(i);
    }
    paint();
    box.appendChild(wrap);
    return {
      getValue: function () {
        return val;
      },
      focus: function () {
        (btns[Math.max(0, Math.min(val, max) - 1)] || btns[0]).focus();
      },
      destroy: function () {
        wrap.remove();
      }
    };
  }

  /**
   * 滑杆编辑器（Tabulator 的 `editor: 'range'`）。原生 `input[type=range]` 就够用，
   * 旁边跟一个数字读数：只给一根滑杆，用户没法知道当前到底是多少。
   * @param {Element} box 容器
   * @param {*} v 原值
   * @param {Object} p 列上的 `editorParams`
   * @returns {Object} 控件接口（getValue / focus / destroy）
   */
  function rangeEditor(box, v, p) {
    var min = p.min === undefined ? 0 : Number(p.min);
    var max = p.max === undefined ? 100 : Number(p.max);
    var step = p.step === undefined ? 1 : Number(p.step);
    var el = UI.el('input', { type: 'range', class: 'yr-grid__rg', 'aria-label': '滑杆' });
    el.min = String(min);
    el.max = String(max);
    el.step = String(step);
    el.value = String(util.clamp(util.num(v, min), min, max));
    var out = UI.el('span', { class: 'yr-grid__rg-v', text: el.value });
    el.addEventListener('input', function () {
      out.textContent = el.value;
    });
    el.addEventListener('change', function () {
      UI.emit(box, 'change');
    });
    box.appendChild(el);
    box.appendChild(out);
    return {
      getValue: function () {
        return Number(el.value);
      },
      focus: function () {
        el.focus();
      },
      destroy: function () {
        el.remove();
        out.remove();
      }
    };
  }

  /**
   * 数据表格。虚拟滚动、固定列、两层分组表头、排序、过滤、单元格编辑、
   * 行选择、树形行、分页联动。DOM 里只放可视区的行，万行也敢滚；分页交给 `pagebar`。
   * @param {string|Element} host 宿主元素
   * @param {Object} opts 配置，见 `Grid.describe()`
   * @example
   * var g = new YR.UI.grid('#host', {
   *   columns: [
   *     { field: 'code', title: '编号', width: 120, frozen: 'left' },
   *     { field: 'qty', title: '数量', width: 90, align: 'right', editor: 'number' }
   *   ],
   *   selectable: 'multi',
   *   paging: { size: 50 }
   * });
   */
  function Grid(host, opts) {
    if (!(this instanceof Grid)) {
      return new Grid(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] grid 找不到宿主元素');
    }
    this.o = Object.assign({
      columns: [],
      height: '100%',
      rowHeight: 32,
      headRowHeight: 32,
      groupRowHeight: 26,
      selectable: 'none',
      rowKey: '',
      emptyText: '没有数据',
      errorText: '加载失败',
      paging: null,
      data: null,
      tree: null,
      filterRow: false,
      sortable: true,
      resizable: true,
      reorder: true,
      rowDrag: false,
      rowNo: true,
      colLetter: false,
      dupKey: '',
      groupBy: '',
      groupStartOpen: true,
      flex: true,
      storageKey: '',
      colMenu: true,
      tooltips: true,
      ajaxURL: '',
      ajaxParams: null,
      ajaxConfig: null,
      ajaxResponse: null,
      ajaxRequestFunc: null,
      ajaxRequesting: null,
      paginationDataSent: null,
      paginationDataReceived: null,
      progressiveLoad: '',
      progressiveLoadDelay: 0,
      progressiveLoadScrollMargin: 0,
      maxRender: 300,
      maxRows: 200000,
      history: 100
    }, opts || {});
    if (!this.o.columns.length) {
      throw new Error('[YRUI] grid 至少要一列');
    }
    // 树形行不能分页：父在第一页、子被切到第二页，层级就断了。
    // 这条不交给调用方自觉，配了就忽略并说清楚。
    if (this.o.tree && this.o.paging) {
      this.o.paging = null;
      UI.ext('log@1')('warn', 'grid：树形行不支持分页，已忽略 paging（树按需展开，分页会把父子拆开）');
    }
    // 滚动加载和分页是同一件事的两种画法：一个往下接，一个翻页。
    // 两个一起配时按 Tabulator 的口径——progressiveLoad 赢，分页让位
    if (this.o.progressiveLoad && this.o.paging) {
      this._progSize = this.o.paging.size || 20;
      this.o.paging = null;
      UI.ext('log@1')('warn', 'grid：progressiveLoad 与 paging 互斥，已忽略 paging');
    }
    this._seq = SEQ();
    this._kid = 0;
    this._kmap = new WeakMap();
    this._sel = new Set();
    // 撤销栈只记"改过哪一格、从什么改成什么"。行对象按引用记，setData 换数据时整栈清掉
    this._hist = { undo: [], redo: [], max: Math.max(0, Math.floor(this.o.history) || 0) };
    // 选区只存"锚点"，另一头永远是当前光标格：Shift+方向键一边走一边拉，不用维护两份状态
    this._rangeAnchor = null;
    this._rngSig = '';
    this._open = new Set();
    this._filters = {};
    this._q = '';
    this._sort = [];
    this._page = 1;
    this._size = this.o.paging ? (this.o.paging.size || 20)
      : (this.o.progressiveLoad ? (this._progSize || 20) : 0);
    this._progPage = 1;
    this._progBusy = false;
    this._progLast = 0;
    this._total = 0;
    this._st = 'ready';
    this._pool = [];
    this._start = 0;
    this._wgen = 0;
    this._selVer = 0;
    this.rows = [];
    this.flat = [];
    // 渲染序列：分组时在 flat 中间插组头行。**只有渲染读它**——
    // 导航、选区、复制、拖行一律还按 flat 走，组头不会混进"可交互的行"里
    this.disp = [];
    this._gmap = new Map();
    this._gagg = null;
    // 列偏好（宽、序、藏）先读出来再建列：藏着的列压根不进 cols，表头跨度才不会算错
    this._hidden = new Set();
    this._pref = { w: {}, o: [], h: [] };
    this._readPrefs();
    this._buildCols();
    this._applyPrefs();
    this.mount();
    this._bind();
    // 声明式取数：给了 ajaxURL 就当"远程数据源"，内部包成 o.data.load 走同一套
    // reload 管线（分页、排序、筛选都自动带过去），不另起第二条加载路径
    if (this.o.ajaxURL && !(this.o.data && this.o.data.load)) {
      var self = this;
      this.o.data = Object.assign({}, this.o.data, {
        load: function (p) {
          return self._ajaxLoad(p);
        }
      });
    }
    if (this.o.data && this.o.data.load) {
      this.reload();
    } else {
      this.setData(Array.isArray(this.o.data) ? this.o.data : []);
    }
  }

  /**
   * 自增序号。
   * @returns {number} 序号
   */
  function SEQ() {
    return (Grid._n = (Grid._n || 0) + 1);
  }

  /**
   * 发事件。
   * @param {Grid} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @param {boolean} [cancelable] 是否可被拦下
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data, cancelable) {
    return UI.emit(self.host, type, Object.assign({ target: self, type: type }, data || {}), !!cancelable);
  }

  /**
   * 解析列定义：叶子列进 `this.cols`，表头树进 `this.head`，顺手算最大层数。
   * @returns {void}
   */
  Grid.prototype._buildCols = function () {
    var leaves = [];
    var maxDepth = 1;
    var hidden = this._hidden;
    var walk = function (list, depth) {
      var nodes = [];
      var span = 0;
      list.forEach(function (c) {
        if (c.children && c.children.length) {
          var sub = walk(c.children, depth + 1);
          // 整组都被藏了就整条拿掉，不留一个没有子列的组头空壳
          if (!sub.span) {
            return;
          }
          nodes.push({ title: c.title, depth: depth, kids: sub.nodes, span: sub.span, group: true });
          span += sub.span;
          return;
        }
        // 藏起来的列不进树：叶子、宽度、固定偏移、每行格子全都按这个数组算
        if (hidden.has(c.field)) {
          return;
        }
        var col = Object.assign({}, c);
        col._depth = depth;
        leaves.push(col);
        nodes.push({ title: c.title, depth: depth, col: col, span: 1, leaf: true });
        span += 1;
        maxDepth = Math.max(maxDepth, depth + 1);
      });
      nodes.span = span;
      return { nodes: nodes, span: span };
    };
    var res = walk(this.o.columns, 0);
    this.head = res.nodes;
    this.headDepth = maxDepth;

    if (this.o.selectable !== 'none') {
      var sel = { field: '\u0001sel', title: '', width: SELW, frozen: 'left', _sel: true, sortable: false };
      leaves.unshift(sel);
      this.head.unshift({ title: '', depth: 0, span: 1, leaf: true, col: sel });
    }
    // 序号列在最前：跨页连续编号，开了行拖拽时右边挂一个抓手
    if (this.o.rowNo) {
      var no = {
        field: '\u0001no',
        title: '#',
        width: this.o.rowDrag ? 58 : 42,
        frozen: 'left',
        _no: true,
        sortable: false,
        resizable: false
      };
      leaves.unshift(no);
      this.head.unshift({ title: '#', depth: 0, span: 1, leaf: true, col: no });
    }
    this.cols = leaves;
    this.cols.forEach(function (c, i) {
      c._w = c.width || c.minWidth || 120;
      c._i = i;
      if (!c.align && c.type === 'num') {
        c.align = 'right';
      }
    });
  };

  /**
   * 建骨架。
   * @returns {void}
   */
  Grid.prototype.mount = function () {
    var self = this;
    var o = this.o;
    var h = this.host;
    h.classList.add('yr-grid');
    h.setAttribute('role', 'grid');
    // 整张表是一个可聚焦整体：键盘用户 Tab 进来一次，之后用方向键在格子里走，
    // 不给每个格子加 tabindex（万行时等于给浏览器塞一万个台阶）
    if (!h.hasAttribute('tabindex')) {
      h.tabIndex = 0;
    }
    if (o.height && o.height !== '100%') {
      h.style.height = /^\d+$/.test(String(o.height)) ? o.height + 'px' : o.height;
    }
    h.style.setProperty('--g-rh', o.rowHeight + 'px');
    h.style.setProperty('--g-hh', o.headRowHeight + 'px');
    // 分组行只驮一个组名，跟叶子行一样高就是白占屏幕：分组行给 hg，叶子行给 hh
    h.style.setProperty('--g-hg', o.groupRowHeight + 'px');
    h.style.setProperty('--g-hd', this._hHeadOnly() + 'px');

    this.scrollEl = UI.el('div', { class: 'yr-grid__scroll' });
    this.innerEl = UI.el('div', { class: 'yr-grid__inner' });
    this.headEl = UI.el('div', { class: 'yr-grid__head', role: 'rowgroup' });
    this.innerEl.appendChild(this.headEl);
    if (o.filterRow) {
      this.filterEl = UI.el('div', { class: 'yr-grid__filter', role: 'rowgroup' });
      this.innerEl.appendChild(this.filterEl);
    }
    this.canvasEl = UI.el('div', { class: 'yr-grid__canvas', role: 'rowgroup' });
    this.stateEl = UI.el('div', { class: 'yr-grid__state', hidden: true });
    this.innerEl.appendChild(this.canvasEl);
    // 表尾汇总条贴滚动区底边（sticky），跟横向滚动一起走，冻结列照样吸附。
    // 这里只负责建容器——画格子归 gridreport 的 `_renderBoot`，基础格不画
    var boot = this.cols.some(function (c) {
      return c.bottomCalc && !c._no && !c._sel;
    });
    if (boot) {
      this.bfootEl = UI.el('div', { class: 'yr-grid__bfoot', role: 'rowgroup' });
      this.innerEl.appendChild(this.bfootEl);
    }
    this.innerEl.appendChild(this.stateEl);
    this.scrollEl.appendChild(this.innerEl);
    h.appendChild(this.scrollEl);

    this._renderHead();
    if (o.filterRow) {
      this._renderFilter();
    }
    if (o.paging) {
      this.footEl = UI.el('div', { class: 'yr-grid__foot' });
      h.appendChild(this.footEl);
      this._mountPage();
    }
    // progressiveLoad:'load' 的"加载更多"条：贴滚动区下沿、不跟横向滚动走，
    // 所以挂在宿主上而不是 innerEl 里；'scroll' 模式不建它
    if (o.progressiveLoad === 'load') {
      this.moreEl = UI.el('div', { class: 'yr-grid__more', hidden: true });
      this.moreBtn = UI.el('button', { type: 'button', class: 'yr-grid__morebtn' }, '加载更多');
      this.moreBtn.addEventListener('click', function () {
        self.loadMore();
      });
      this.moreEl.appendChild(this.moreBtn);
      h.appendChild(this.moreEl);
    }
    this.scrollEl.addEventListener('scroll', function () {
      self._onScroll();
    }, { passive: true });
    this._ro = new ResizeObserver(function () {
      self._applyWidths();
      self.render();
    });
    this._ro.observe(this.scrollEl);
    return undefined;
  };

  /**
   * 画表头。两层以上按列跨度铺 grid，只有叶子层带排序与拖宽。
   * @returns {void}
   */
  Grid.prototype._renderHead = function () {
    var self = this;
    this.headEl.replaceChildren();
    var place = function (nodes, row, start) {
      var col = start;
      nodes.forEach(function (n) {
        var cell = UI.el('div', { class: 'yr-grid__hc' });
        cell.style.gridRow = (row + 1) + ' / span ' + (n.leaf ? self.headDepth - n.depth : 1);
        cell.style.gridColumn = (col + 1) + ' / span ' + n.span;
        if (n.group) {
          cell.classList.add('is-group');
          cell.textContent = n.title || '';
          if (n.title) {
            cell.title = n.title;   // 分组表头同理：截断要给 title 兜底（全球化约定 1.2）
          }
        } else {
          self._leafHead(cell, n.col);
        }
        self.headEl.appendChild(cell);
        if (n.group) {
          place(n.kids, row + 1, col);
        }
        col += n.span;
      });
    };
    place(this.head, 0, 0);
  };

  /**
   * 装一格叶子表头：标题、排序箭头、拖宽热区、固定列吸附。
   * @param {Element} cell 表头格
   * @param {Object} col 列定义
   * @returns {void}
   */
  Grid.prototype._leafHead = function (cell, col) {
    var self = this;
    var o = this.o;
    cell.dataset.f = col.field;
    if (col.frozen) {
      cell.classList.add('is-frozen');
    }
    if (col.align) {
      cell.classList.add('is-' + col.align);
    }
    if (col._sel) {
      this._selCk = UI.el('input', { type: 'checkbox', class: 'yr-grid__ck', 'aria-label': '全选' });
      cell.appendChild(this._selCk);
      return;
    }
    if (col._no) {
      cell.classList.add('is-no');
      cell.appendChild(UI.el('span', { class: 'yr-grid__ht', text: col.title || '#' }));
      return;
    }

    // 列字母按 Excel 习惯排（序号列与勾选列不算一个字）。版式跟参照件一致：
    // 上行列字母、下行标题，字母是等宽小字——报坐标时「C3 那格」一句就能定位
    var box = UI.el('span', { class: 'yr-grid__hbox' });
    if (o.colLetter) {
      box.appendChild(UI.el('span', { class: 'yr-grid__hl', text: this._letter(col) }));
    }
    var ht = UI.el('span', { class: 'yr-grid__ht', text: col.title || '' });
    // 表头是 ellipsis 截断（grid.css），按 docs\全球化约定.md 1.2 的硬规定必须给 title 兜底，
    // 否则德语/俄语那种长三到五成的标题被截了就永远看不到全称
    if (col.title) {
      ht.title = col.title;
    }
    // 列上给了 headerTooltip 就用它（字符串或函数），比"拿标题当提示"能多说一句
    if (col.headerTooltip) {
      var hTip = typeof col.headerTooltip === 'function' ? col.headerTooltip(col) : col.headerTooltip;
      if (hTip) {
        ht.title = String(hTip);
      }
    }
    box.appendChild(ht);
    cell.appendChild(box);
    if (col.sortable !== false && o.sortable) {
      cell.classList.add('is-sortable');
      cell.appendChild(UI.el('span', { class: 'yr-grid__arrow', 'aria-hidden': 'true' }));
    }
    if (col.resizable !== false && o.resizable) {
      var rs = UI.el('span', { class: 'yr-grid__rs', 'aria-hidden': 'true' });
      rs.addEventListener('pointerdown', function (e) {
        self._startResize(e, col);
      });
      rs.addEventListener('dblclick', function (e) {
        e.stopPropagation();
        self._autoFit(col);
      });
      cell.appendChild(rs);
    }
    cell.addEventListener('click', function (e) {
      if (col.sortable === false || !o.sortable) {
        return;
      }
      // 拖列刚落手那一下会跟着来一个 click，别把排序一起点出来
      if (Date.now() < (self._noSortUntil || 0)) {
        return;
      }
      self.sort(col.field, null, e.shiftKey);
    });
    // 右键表头出列菜单：升序 / 降序 / 自适应宽 / 隐藏本列 / 清排序
    cell.addEventListener('contextmenu', function (e) {
      self._colMenu(e, col);
    });
    if (!col._sel && col.reorder !== false && o.reorder) {
      cell.addEventListener('pointerdown', function (e) {
        self._startColDrag(e, cell, col);
      });
    }
  };

  /**
   * 列字母：数据列从 A 排起，序号列与勾选列不占字。
   * @param {Object} col 列
   * @returns {string} 字母
   */
  Grid.prototype._letter = function (col) {
    var n = 0;
    for (var i = 0; i < this.cols.length; i++) {
      var c = this.cols[i];
      if (c._sel || c._no) {
        continue;
      }
      if (c === col) {
        return String.fromCharCode(65 + (n % 26));
      }
      n += 1;
    }
    return '';
  };

  /**
   * 画列内过滤行（`filterRow: true` 才有）。
   * @returns {void}
   */
  Grid.prototype._renderFilter = function () {
    var self = this;
    this.filterEl.replaceChildren();
    this.cols.forEach(function (col) {
      var cell = UI.el('div', { class: 'yr-grid__fc' });
      cell.dataset.f = col.field;
      if (col.frozen) {
        cell.classList.add('is-frozen');
      }
      if (col._sel || col._no) {
        cell.classList.add('is-empty');
      } else {
        var inp = UI.el('input', {
          class: 'yr-grid__fi',
          type: 'search',
          placeholder: col.filterPlaceholder || '筛选',
          'aria-label': (col.title || col.field) + ' 筛选'
        });
        inp.value = self._filters[col.field] || '';
        // 每敲一个字就全量过一遍十万行是自找卡顿，压到 160ms 一次
        var apply = util.debounce(function () {
          self.setFilter(col.field, inp.value);
        }, 160);
        inp.addEventListener('input', apply);
        cell.appendChild(inp);
      }
      self.filterEl.appendChild(cell);
    });
  };

  /**
   * 挂底部分页器。
   * @returns {void}
   */
  Grid.prototype._mountPage = function () {
    var self = this;
    if (!UI.pagebar) {
      return;
    }
    this.pageEl = UI.el('div');
    this.footEl.appendChild(this.pageEl);
    var pg = { total: this._total, page: this._page, size: this._size };
    if (this.o.paging.sizes) {
      pg.sizes = this.o.paging.sizes;
    }
    this.pb = new UI.pagebar(this.pageEl, pg);
    this.pb.on('change', function (e) {
      self._page = e.detail.page;
      self._size = e.detail.size;
      self._pageChanged();
    });
  };

  /**
   * 事件总绑：点在宿主上按目标分流。
   * @returns {void}
   */
  Grid.prototype._bind = function () {
    var self = this;
    this.host.addEventListener('click', function (e) {
      if (self._selCk && e.target === self._selCk) {
        self.selectAll(self._selCk.checked);
        return;
      }
      if (e.target.closest('.yr-grid__retry')) {
        self.reload();
        return;
      }
      // 刚拖完行手一松会跟一个 click，别顺手把点击行也做了
      if (Date.now() < (self._noClickUntil || 0)) {
        return;
      }
      var td = e.target.closest('.yr-grid__td, .yr-grid__gt');
      if (!td) {
        return;
      }
      // 组头整条可点：落在三角上也点得开，别要求戳那十几像素的三角
      if (td.classList.contains('yr-grid__gt')) {
        self.toggleGroup(td.parentElement.dataset.g);
        return;
      }
      var node = self.flat[Number(td.parentElement.dataset.i)];
      if (!node) {
        return;
      }
      if (e.target.classList.contains('yr-grid__tw')) {
        self.toggle(node);
        return;
      }
      if (e.target.classList.contains('yr-grid__ck')) {
        self._pick(node, e.shiftKey);
        return;
      }
      // Shift 点格子是拉选区。但"行选择"为 single / multi 的表里 Shift 已经归行区间选择，
      // 同一个手势不能干两件事，那里就不接单元格选区
      if (self.o.selectable !== 'single' && self.o.selectable !== 'multi') {
        if (e.shiftKey) {
          if (!self._rangeAnchor) {
            var ar = self.flat.indexOf(self._cursor);
            var ac = self._ccIdx();
            self._rangeAnchor = {
              r: ar < 0 ? Number(td.parentElement.dataset.i) : ar,
              c: Math.max(0, ac)
            };
          }
        } else {
          self._rangeAnchor = null;
        }
      }
      self._cursor = node;
      self._cc = td.dataset.f;
      self._focusHost();
      // single / multi：点单元格就是选行（Tabulator 的语义）；cbx 只认勾选框
      if (self.o.selectable === 'single' || self.o.selectable === 'multi') {
        self._pick(node, e.shiftKey);
      } else {
        self.render(true);
      }
      emit(self, 'rowclick', { row: node.row, field: td.dataset.f });
    });
    // 正文格是 `overflow:hidden + ellipsis`，溢出就看不见全文。这里按需补 title：
    // 悬停到某一格才量一次宽度，量到真被裁了才挂——一万行全量挂 title 属于白花内存。
    // 列上给了 `tooltip` 函数（或字符串字段名）时以它为准，不看有没有被裁：
    // 那种提示本来就是"额外说明"，不是"把被截断的字补全"。
    this.host.addEventListener('mouseover', function (e) {
      var tv = e.target.closest ? e.target.closest('.yr-grid__tv') : null;
      if (!tv) {
        return;
      }
      var td = tv.closest ? tv.closest('.yr-grid__td') : null;
      var col = td ? self._col(td.dataset.f) : null;
      if (col && col.tooltip) {
        var node0 = self.flat[Number(td.parentElement.dataset.i)];
        var row0 = node0 ? node0.row : null;
        var txt = typeof col.tooltip === 'function'
          ? col.tooltip({ row: row0, field: col.field, value: row0 ? row0[col.field] : null, cell: tv })
          : String(!row0 || row0[col.tooltip] == null ? '' : row0[col.tooltip]);
        if (txt) {
          tv.title = String(txt);
        }
        return;
      }
      if (tv.title || tv.scrollWidth <= tv.clientWidth) {
        return;
      }
      if (!self.o.tooltips) {
        return;
      }
      tv.title = tv.textContent;
    });
    this.host.addEventListener('dblclick', function (e) {
      var td = e.target.closest('.yr-grid__td');
      if (!td) {
        return;
      }
      var node = self.flat[Number(td.parentElement.dataset.i)];
      var col = self._col(td.dataset.f);
      if (node && col && col.editor) {
        if (emit(self, 'beforeedit', { row: node.row, field: col.field }, true)) {
          self.edit(node, col);
        }
      }
    });
    this.host.addEventListener('pointerdown', function (e) {
      if (!self.o.rowDrag || (e.button !== undefined && e.button !== 0)) {
        return;
      }
      // 命中这些控件时拖的是控件不是行：勾选框、树箭头、编辑器、输入框、按钮
      if (e.target.closest('.yr-grid__ed, .yr-grid__ck, .yr-grid__tw, input, button, a, .yr-grid__rs')) {
        return;
      }
      var el = e.target.closest('.yr-grid__row');
      if (!el || el.dataset.i === undefined) {
        return;
      }
      var node = self.flat[Number(el.dataset.i)];
      if (node) {
        self._startRowDrag(e, el, node);
      }
    });
    this.host.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && (self._ed || self._pop)) {
        self.cancel();
        return;
      }
      // 没在编辑时 Esc 先收选区，收完再按一次才轮到外层（比如关窗口）
      if (e.key === 'Escape' && self.getRange()) {
        self.clearRange();
        return;
      }
      // 编辑态由编辑器自己吃键（它已经 stopPropagation），这里只管"没在编辑"的表级导航
      if (self._ed || self._pop) {
        return;
      }
      self._navKey(e);
    });
    // 粘贴走原生 paste 事件：它带着 clipboardData，不用申请读剪贴板权限，
    // 在文件协议下（本项目的自检页就是）也能用
    this.host.addEventListener('paste', function (e) {
      if (self._ed || self._pop) {
        return;   // 编辑框里的粘贴归输入框自己
      }
      var dt = e.clipboardData;
      var text = dt ? dt.getData('text/plain') : '';
      if (!text) {
        return;
      }
      e.preventDefault();
      self.paste(text);
    });
  };

  /**
   * 让宿主拿到焦点，键盘事件才落得到表上。`preventScroll` 防止点一下表格整页跳一下。
   * @returns {void}
   */
  Grid.prototype._focusHost = function () {
    if (this.host.focus && this.host.ownerDocument.activeElement !== this.host) {
      try {
        this.host.focus({ preventScroll: true });
      } catch (err) {
        this.host.focus();
      }
    }
  };

  /**
   * 可导航的列（序号列与勾选列不参与，它们没有可编辑的值）。
   * @returns {Array<string>} 字段名
   */
  Grid.prototype._navCols = function () {
    return this.cols.filter(function (c) {
      return !c._no && !c._sel;
    }).map(function (c) {
      return c.field;
    });
  };

  /**
   * 当前列在可导航列里的下标；没有光标时返回 -1。
   * @returns {number} 下标
   */
  Grid.prototype._ccIdx = function () {
    var list = this._navCols();
    var f = this._cc;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === f) {
        return i;
      }
    }
    return -1;
  };

  /**
   * 把光标摆到第 r 行第 c 列（c 为可导航列下标），并保证它滚进视口。
   * @param {number} r 可视行序号
   * @param {number} c 可导航列下标
   * @returns {boolean} 摆成功了返回 true
   */
  Grid.prototype._aim = function (r, c) {
    var list = this._navCols();
    var n = this.flat.length;
    if (!list.length || !n || !this.disp.length) {
      return false;
    }
    var dir = 1;
    if (this._cursor) {
      var cur = this.flat.indexOf(this._cursor);
      dir = r >= cur ? 1 : -1;
    }
    // 收起来的组、被筛掉的行都还在 flat 里但不在 disp 里：光标不能停在看不见的行上，
    // 顺着方向找第一条真显示出来的
    var ri = Math.max(0, Math.min(r, n - 1));
    var node = this.flat[ri];
    var di = node ? this._dispAt.get(node) : -1;
    var guard = 0;
    while (node && di === undefined) {
      ri += dir;
      if (ri < 0 || ri >= n || ++guard > n) {
        return false;
      }
      node = this.flat[ri];
      di = node ? this._dispAt.get(node) : undefined;
    }
    if (!node) {
      return false;
    }
    var ci = Math.max(0, Math.min(c, list.length - 1));
    this._cursor = node;
    this._cc = list[ci];
    var vh = this.scrollEl.clientHeight - this._hHead();
    var top = di * this.o.rowHeight;
    if (top < this.scrollEl.scrollTop) {
      this.scrollEl.scrollTop = top;
    } else if (top + this.o.rowHeight > this.scrollEl.scrollTop + vh) {
      this.scrollEl.scrollTop = top + this.o.rowHeight - vh;
    }
    this.render(true);
    return true;
  };

  /**
   * 表级键盘：方向键走格、`Tab` 顺次跳格、`Enter` 进编辑、空格切换选择。
   * @param {KeyboardEvent} e 键盘事件
   * @returns {void}
   */
  Grid.prototype._navKey = function (e) {
    var list = this._navCols();
    if (!list.length) {
      return;
    }
    // Ctrl / Cmd + Z 撤销，Ctrl + Y（或 Shift+Z）重做。带 Alt 的组合留给系统，别抢
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      var hk = String(e.key).toLowerCase();
      if (hk === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
        return;
      }
      if (hk === 'y' || (hk === 'z' && e.shiftKey)) {
        e.preventDefault();
        this.redo();
        return;
      }
      // 全选单元格、复制选区。没选区时 Ctrl+C 放行，别把浏览器的复制也吃掉
      if (hk === 'a' && !e.shiftKey) {
        e.preventDefault();
        this.selectAllCells();
        return;
      }
      if (hk === 'c' && this.getRange()) {
        e.preventDefault();
        this.copyRange();
        return;
      }
    }
    var mut = e.ctrlKey || e.metaKey || e.altKey;
    if (mut) {
      return;
    }
    if (!this._cursor) {
      // 还没落光标时，方向键从第一格开始，而不是什么都不做
      if (/^(Arrow|Home|End|Tab|Enter| )/.test(e.key)) {
        this._aim(0, 0);
        e.preventDefault();
      }
      return;
    }
    var r = this.flat.indexOf(this._cursor);
    var c = this._ccIdx();
    if (c < 0) {
      c = 0;
    }
    var moved = true;
    // Shift + 方向键 / Home / End 是拉单元格选区：锚点钉在出发那一格，之后只管走光标，
    // 光标走到哪，选区就涨到哪
    if (e.shiftKey && /^(Arrow|Home|End)/.test(e.key)) {
      if (!this._rangeAnchor) {
        this._rangeAnchor = { r: r, c: c };
      }
    } else if (/^(Arrow|Home|End)/.test(e.key)) {
      this._rangeAnchor = null;
    }
    switch (e.key) {
      case 'ArrowDown':
        moved = this._aim(r + 1, c);
        break;
      case 'ArrowUp':
        moved = this._aim(r - 1, c);
        break;
      case 'ArrowRight':
        moved = this._aim(r, c + 1);
        break;
      case 'ArrowLeft':
        moved = this._aim(r, c - 1);
        break;
      case 'Home':
        moved = this._aim(r, 0);
        break;
      case 'End':
        moved = this._aim(r, list.length - 1);
        break;
      case 'Tab':
        // 行尾按 Tab 绕到下一行首格，Shift+Tab 反过来：录入时手不用离开键盘。
        // 走到最后一格 / 第一格就放行，别把键盘用户困在表格里出不去。
        if (!e.shiftKey && c === list.length - 1 && r === this.flat.length - 1) {
          return;
        }
        if (e.shiftKey && c === 0 && r === 0) {
          return;
        }
        if (e.shiftKey) {
          moved = c === 0 ? this._aim(r - 1, list.length - 1) : this._aim(r, c - 1);
        } else {
          moved = c === list.length - 1 ? this._aim(r + 1, 0) : this._aim(r, c + 1);
        }
        break;
      case 'Enter':
      case 'F2':
        this._editAtCursor();
        e.preventDefault();
        return;
      case ' ':
        if (this.o.selectable !== 'none') {
          this._pick(this._cursor, false);
          e.preventDefault();
        }
        return;
      default:
        return;
    }
    if (moved) {
      e.preventDefault();
    }
  };

  /**
   * 在光标格上开编辑（没有编辑器的列就跳过）。
   * @returns {void}
   */
  Grid.prototype._editAtCursor = function () {
    var col = this._col(this._cc);
    if (!col || !col.editor || !this._cursor) {
      return;
    }
    if (emit(this, 'beforeedit', { row: this._cursor.row, field: col.field }, true)) {
      this.edit(this._cursor, col);
    }
  };

  /**
   * 按字段找叶子列。
   * @param {string} f 字段名
   * @returns {Object|null} 列
   */
  Grid.prototype._col = function (f) {
    for (var i = 0; i < this.cols.length; i++) {
      if (this.cols[i].field === f) {
        return this.cols[i];
      }
    }
    return null;
  };

  /**
   * 算渲染宽度与固定列偏移。容器比列总宽富余时把富余量给最后一列（`flex:false` 时不给）。
   *
   * 宽度只能实测，而实测会测不到：容器在隐藏区块里、被 flex 挤成 0、刚挂载还没排完版，
   * `clientWidth` 都可能是 0。早先只认 `scrollEl.clientWidth`，拿到 0 就把内层宽度钉死在
   * 列宽之和（"藏完一列，右边空一大片"就是这么来的——钉死之后再没人算第二次）。
   * 现在退三级测：滚动区 → 宿主 → 宿主父级；都拿不到就**不钉**，保持上次的值等下次。
   * 容器变宽时由 `_watchWidth()` 的 ResizeObserver 回调再算一遍。
   * @returns {void}
   */
  Grid.prototype._applyWidths = function () {
    var cw = this.scrollEl.clientWidth || this.host.clientWidth ||
      (this.host.parentElement ? this.host.parentElement.clientWidth : 0);
    var cols = this.cols;
    var sum = 0;
    var auto = [];
    var i;
    for (i = 0; i < cols.length; i++) {
      cols[i]._rw = cols[i]._w;
      sum += cols[i]._w;
      if (!cols[i].width && !cols[i]._sel) {
        auto.push(cols[i]);
      }
    }
    // 富余宽度给没写死宽度的列（等比摊），都写死了才落到最后一列
    if (this.o.flex && cw > sum + 1) {
      var extra = cw - sum;
      if (auto.length) {
        var each = Math.floor(extra / auto.length);
        auto.forEach(function (c) {
          c._rw += each;
        });
        auto[auto.length - 1]._rw += extra - each * auto.length;
      } else {
        cols[cols.length - 1]._rw += extra;
      }
      sum = cw;
    }
    var left = 0;
    var right = 0;
    for (i = 0; i < cols.length; i++) {
      if (cols[i].frozen === 'left') {
        cols[i]._off = left;
        left += cols[i]._rw;
      }
    }
    for (i = cols.length - 1; i >= 0; i--) {
      if (cols[i].frozen === 'right') {
        cols[i]._off = right;
        right += cols[i]._rw;
      }
    }
    this._wsum = sum;
    this._wgen += 1;
    this.innerEl.style.width = sum + 'px';
    var tpl = cols.map(function (c) {
      return c._rw + 'px';
    }).join(' ');
    this.headEl.style.gridTemplateColumns = tpl;
    if (this.filterEl) {
      this.filterEl.style.gridTemplateColumns = tpl;
    }
    if (this.bfootEl) {
      this._renderBoot();
    }
    this._layFrozen();
  };

  /**
   * 固定列吸附：表头格与池里的行格都要重算偏移。
   * @returns {void}
   */
  Grid.prototype._layFrozen = function () {
    var self = this;
    var pin = function (el, col) {
      if (col.frozen === 'left') {
        el.style.insetInlineStart = col._off + 'px';
      } else if (col.frozen === 'right') {
        el.style.insetInlineEnd = col._off + 'px';
      }
    };
    UI.$$('.yr-grid__fc[data-f], .yr-grid__hc[data-f]', this.innerEl).forEach(function (c) {
      var col = self._col(c.dataset.f);
      if (col && col.frozen) {
        pin(c, col);
      }
    });
    this._pool.forEach(function (el) {
      UI.$$('.yr-grid__td', el).forEach(function (td) {
        var col = self._col(td.dataset.f);
        if (col && col.frozen) {
          pin(td, col);
        }
      });
    });
  };

  /**
   * 行主键。给了 `rowKey` 用它，否则内部发号（同一行对象始终同号）。
   * @param {Object} row 行数据
   * @returns {string} 主键
   */
  Grid.prototype._k = function (row) {
    if (this.o.rowKey) {
      return String(row[this.o.rowKey]);
    }
    if (!this._kmap.has(row)) {
      this._kmap.set(row, ++this._kid);
    }
    return String(this._kmap.get(row));
  };

  /**
   * 取数（服务端）。`data.load(params)` 返回 `{rows, total}` 或数组。
   *
   * 发三个事件：`dataLoading`（开跑）、`dataLoaded`（拿到行）、`dataLoadError`（失败）。
   * Tabulator 里这三个名字是一样的，旧代码平移过来监听到的东西不走样。
   * @param {Object} [params] 追加参数
   * @returns {Promise} 加载完成
   * @fires Grid#dataLoading
   * @fires Grid#dataLoaded
   * @fires Grid#dataLoadError
   */
  Grid.prototype.reload = function (params) {
    var self = this;
    var src = this.o.data;
    if (!src || !src.load) {
      this._st = 'ready';
      this._process();
      return Promise.resolve(this);
    }
    // 追加模式下不进骨架：已经看得见的行不该被"加载中"盖掉
    var more = !!(params && params.__more);
    if (more) {
      this._progBusy = true;
    } else {
      this._st = 'loading';
      this._err = null;
      this.render(true);
    }
    var p = Object.assign({
      page: this._page,
      size: this._size,
      sort: this._sort.slice(),
      filters: Object.assign({}, this._filters),
      q: this._q
    }, params || {});
    emit(this, 'dataLoading', { params: p });
    return Promise.resolve(src.load(p)).then(function (res) {
      self._st = 'ready';
      var list = Array.isArray(res) ? res : ((res && res.rows) || []);
      var total = Array.isArray(res) ? list.length : (res && res.total);
      self._progLast = list.length;
      if (more) {
        self._progBusy = false;
        self._progPage = p.page;
        // 追加只 push 行，不清选区、不重建历史——用户选好的东西还在
        self.rows = self.rows.concat(list);
        self._total = typeof total === 'number' ? total : self.rows.length;
        self._selVer += 1;
        self._process();
        self._syncMore();
      } else {
        self._progPage = p.page || 1;
        self.setData(list, total);
        self._syncMore();
      }
      emit(self, 'dataLoaded', { rows: list, total: self._total, params: p });
      return self;
    }).catch(function (err) {
      self._progBusy = false;
      self._st = 'error';
      self._err = err;
      self.render(true);
      emit(self, 'error', { error: err });
      emit(self, 'dataLoadError', { error: err, params: p });
      return self;
    });
  };

  /**
   * 还有没有下一页。`total` 不知道时（服务端没给）按"上一页没满"判。
   * @returns {boolean} 还能再加载
   */
  Grid.prototype._progHasMore = function () {
    if (!this._progLast) {
      return false;
    }
    if (this._total && this.rows.length >= this._total) {
      return false;
    }
    return !(this._size && this._progLast < this._size);
  };

  /**
   * 更新"加载更多"条：没有下一页就收起来，有就写清已加载多少。
   * @returns {void}
   */
  Grid.prototype._syncMore = function () {
    if (!this.moreEl) {
      return;
    }
    var has = this._progHasMore();
    this.moreEl.hidden = !has;
    if (has) {
      this.moreBtn.textContent = this._total
        ? '加载更多（已 ' + this.rows.length + ' / 共 ' + this._total + '）'
        : '加载更多（已 ' + this.rows.length + '）';
      this.moreBtn.disabled = this._progBusy;
    }
  };

  /**
   * 接下一页（`progressiveLoad` 用）。到底了或正在取就原样返回。
   * @returns {Promise} 加载完成
   */
  Grid.prototype.loadMore = function () {
    if (!this.o.progressiveLoad || this._progBusy) {
      return Promise.resolve(this);
    }
    if (!(this.o.data && this.o.data.load) || !this._progHasMore()) {
      return Promise.resolve(this);
    }
    return this.reload({ page: this._progPage + 1, __more: true });
  };

  /**
   * `'scroll'` 模式：滚到快见底就自己接一页。`progressiveLoadDelay` 是防抖毫秒数。
   * @returns {void}
   */
  Grid.prototype._progCheck = function () {
    var el = this.scrollEl;
    if (!el || this._progBusy || this._progTimer) {
      return;
    }
    var margin = Number(this.o.progressiveLoadScrollMargin) || el.clientHeight;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - margin) {
      return;
    }
    var self = this;
    var wait = Number(this.o.progressiveLoadDelay) || 0;
    if (wait > 0) {
      this._progTimer = setTimeout(function () {
        self._progTimer = 0;
        self.loadMore();
      }, wait);
    } else {
      this.loadMore();
    }
  };

  /**
   * 拼请求地址：`ajaxURL`（字符串或函数）+ `ajaxParams` + 远程分页参数。
   *
   * `paginationDataSent` 改的是**参数名**（`{ page: 'p', size: 'n' }`），不是值；
   * 不配就用 Tabulator 的 `page` / `size` / `sorters` / `filters`。
   * @param {Object} [p] 取数参数（page / size / sort / filters / q）
   * @returns {string} 完整地址
   */
  Grid.prototype.getAjaxUrl = function (p) {
    var o = this.o;
    var base = typeof o.ajaxURL === 'function' ? o.ajaxURL() : o.ajaxURL;
    var q = Object.assign({}, o.ajaxParams || {});
    var send = o.paginationDataSent || {};
    var prm = p || { page: this._page, size: this._size, sort: this._sort, filters: this._filters, q: this._q };
    if (prm.page) {
      q[send.page || 'page'] = prm.page;
    }
    if (prm.size) {
      q[send.size || 'size'] = prm.size;
    }
    if (prm.q) {
      q[send.q || 'q'] = prm.q;
    }
    if (prm.sort && prm.sort.length) {
      q[send.sorters || 'sorters'] = JSON.stringify(prm.sort);
    }
    var filt = Object.keys(prm.filters || {}).filter(function (k) {
      return String(prm.filters[k] == null ? '' : prm.filters[k]).trim() !== '';
    });
    if (filt.length) {
      q[send.filters || 'filters'] = JSON.stringify(prm.filters);
    }
    var pairs = Object.keys(q).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(q[k] == null ? '' : q[k]);
    });
    if (!pairs.length) {
      return base;
    }
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + pairs.join('&');
  };

  /**
   * 一个请求周期的实现：`o.data.load` 的默认来源，返回 `{ rows, total }`。
   *
   * 三件事按顺序：拼地址 → 发请求（`ajaxRequestFunc` 优先，否则 `data.load@1`）→
   * 解响应（`ajaxResponse` 优先，否则按 `paginationDataReceived` 取字段名）。
   * GET 时参数走 query；其余方法走 body，免得后端两种都要写。
   * @param {Object} p 取数参数
   * @returns {Promise} `{ rows, total }`
   */
  Grid.prototype._ajaxLoad = function (p) {
    var o = this.o;
    var prm = p || {};
    var cfgIn = Object.assign({}, o.ajaxConfig || {});
    var method = String(cfgIn.method || 'GET').toUpperCase();
    // 非 GET 时把分页/排序参数塞进 body，query 只留 ajaxParams 里显式的
    var full = this.getAjaxUrl(prm);
    var url = full;
    var config = Object.assign({}, cfgIn);
    if (method !== 'GET' && method !== 'HEAD') {
      var qs = full.indexOf('?');
      url = qs >= 0 ? full.slice(0, qs) : full;
      var obj = {};
      if (qs >= 0) {
        full.slice(qs + 1).split('&').forEach(function (kv) {
          var i = kv.indexOf('=');
          var k = decodeURIComponent(i >= 0 ? kv.slice(0, i) : kv);
          obj[k] = i >= 0 ? decodeURIComponent(kv.slice(i + 1)) : '';
        });
      }
      config.body = Object.assign(obj, o.ajaxConfig && o.ajaxConfig.body ? o.ajaxConfig.body : {});
    }
    config.method = method;
    if (o.ajaxRequesting) {
      o.ajaxRequesting(url, prm);
    }
    var req = o.ajaxRequestFunc
      ? Promise.resolve(o.ajaxRequestFunc(url, config, prm))
      : UI.ext('data.load@1')(url, config);
    return Promise.resolve(req).then(function (res) {
      if (o.ajaxResponse) {
        var r = o.ajaxResponse(url, prm, res);
        return Array.isArray(r) ? { rows: r, total: r.length } : (r || { rows: [], total: 0 });
      }
      var recv = o.paginationDataReceived || {};
      if (Array.isArray(res)) {
        return { rows: res, total: res.length };
      }
      var list = res ? res[recv.data || 'data'] : [];
      if (!Array.isArray(list) && res && Array.isArray(res.rows)) {
        list = res.rows;
      }
      var total = res ? res[recv.total || 'total'] : 0;
      // 后端只给"最后一页"时反推总数：Tabulator 的 last_page 口径
      if (typeof total !== 'number' && res && typeof res[recv.lastPage || 'last_page'] === 'number') {
        total = res[recv.lastPage || 'last_page'] * (prm.size || this._size || 20);
      }
      var rows = Array.isArray(list) ? list : [];
      return { rows: rows, total: typeof total === 'number' ? total : rows.length };
    });
  };

  /**
   * 整体换数据。
   *
   * 三个入口共用一个方法（Tabulator 也是这么分的，旧代码平移不用改调用）：
   * `setData()` 无参 = 按当前参数重载一次；`setData(url)` = 换数据源再重载；
   * `setData(rows, total)` = 直接灌数组。
   * @param {Array|string} [rows] 行数组，或数据地址
   * @param {number} [total] 总条数（服务端分页用），不给按行数算
   * @returns {Grid} this
   */
  Grid.prototype.setData = function (rows, total) {
    if (typeof rows === 'string') {
      this.o.ajaxURL = rows;
      if (!(this.o.data && this.o.data.load)) {
        var self0 = this;
        this.o.data = Object.assign({}, this.o.data, {
          load: function (p) {
            return self0._ajaxLoad(p);
          }
        });
      }
      this.reload();
      return this;
    }
    if (rows === undefined && this.o.data && this.o.data.load) {
      this.reload();
      return this;
    }
    this.rows = Array.isArray(rows) ? rows : [];
    this._progPage = 1;
    this._progLast = this.rows.length;
    // 换了一批数据，旧行对象已经不在表里，撤销改回去也没有意义
    this.clearHistory();
    if (this.rows.length > this.o.maxRows) {
      UI.ext('log@1')('warn', 'grid：一次灌进 ' + this.rows.length + ' 行，超过 maxRows=' + this.o.maxRows +
        '。虚拟滚动撑得住渲染，但排序 / 过滤要在主线程上过全表，这个量级建议走服务端分页。');
    }
    this._total = typeof total === 'number' ? total : this.rows.length;
    this._sel.clear();
    this._open.clear();
    this._selVer += 1;
    this._st = 'ready';
    this._process();
    return this;
  };

  /**
   * 取当前页数据（原样，未排序未过滤）。
   * @returns {Array} 行数组
   */
  Grid.prototype.getData = function () {
    return this.rows;
  };

  /**
   * 总条数。
   * @returns {number} 条数
   */
  Grid.prototype.getTotal = function () {
    return this._total;
  };

  /**
   * 数据处理管线：本地分页 → 排序 → 过滤 → 摊平。
   * @returns {void}
   */
  Grid.prototype._process = function () {
    var self = this;
    var term = (this._q || '').trim().toLowerCase();
    var filt = this._filters;
    var fields = Object.keys(filt).filter(function (k) {
      return String(filt[k] || '').trim() !== '';
    });

    this._match = function (row) {
      var i;
      var v;
      if (term) {
        var hit = false;
        for (i = 0; i < self.cols.length; i++) {
          v = row[self.cols[i].field];
          if (v !== null && v !== undefined && String(v).toLowerCase().indexOf(term) >= 0) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          return false;
        }
      }
      for (i = 0; i < fields.length; i++) {
        v = row[fields[i]];
        if (String(v === null || v === undefined ? '' : v).toLowerCase()
          .indexOf(String(filt[fields[i]]).trim().toLowerCase()) < 0) {
          return false;
        }
      }
      return true;
    };

    var list = this.rows;
    // 重复键统计：只算一次，渲染时直接查表，别每格都全表扫
    if (this.o.dupKey) {
      var key = this.o.dupKey;
      var cnt = new Map();
      list.forEach(function (r) {
        var v = String(r[key]);
        cnt.set(v, (cnt.get(v) || 0) + 1);
      });
      this._dup = cnt;
    }
    if (this._sort.length) {
      this._sortRows(list);
    }
    var base = list;
    if (!this.o.tree && this._size && !this.o.progressiveLoad) {
      var from = (this._page - 1) * this._size;
      base = list.slice(from, from + this._size);
    }
    // 表尾汇总的范围：筛选/搜索之后的全量行（不分页，也不管树收起来没有）
    this._calcRows = this.bfootEl ? list.filter(this._match) : null;
    this.flat = this._flatten(base);
    this.flat.forEach(function (n, i) {
      n.index = i;
    });
    this._buildDisp();
    if (this.pb) {
      this.pb.setTotal(this._total);
    }
    this.render(true);
  };

  /**
   * 摊平（树形行只摊开着的枝）。
   * @param {Array} list 行
   * @returns {Array} 可视行清单
   */
  Grid.prototype._flatten = function (list) {
    var self = this;
    var out = [];
    var t = this.o.tree;
    var cf = t ? (t.children || 'children') : '';
    var hf = t ? (t.hasChildren || 'hasChildren') : '';
    var walk = function (arr, depth) {
      arr.forEach(function (row) {
        if (!self._match(row)) {
          return;
        }
        var kids = cf ? row[cf] : null;
        var k = self._k(row);
        var n = {
          row: row,
          k: k,
          depth: depth,
          open: self._open.has(k),
          branch: !!(kids && kids.length) || !!(hf && row[hf])
        };
        out.push(n);
        if (n.open && kids) {
          walk(kids, depth + 1);
        }
      });
    };
    walk(list, 0);
    return out;
  };

  /**
   * 摊平之后排渲染序列。基础格里它等于 `flat`（没有分组，一行对一行）；
   * 载入 `gridreport` 之后这个函数被覆盖，才会往中间插组头。
   * 渲染只读 `disp`，交互只读 `flat`——两条线分开，谁也不会把组头当成一行数据。
   * @returns {void}
   */
  Grid.prototype._buildDisp = function () {
    var flat = this.flat;
    flat.forEach(function (n) {
      n.seq = n.index;
    });
    this.disp = flat.slice();
    var at = new Map();
    this.disp.forEach(function (n, i) {
      at.set(n, i);
    });
    this._dispAt = at;
    this._gagg = null;
  };

  /**
   * 填组头。基础格没有分组，这个函数永远不会被调到；载入 `gridreport` 后有实现。
   * @param {Element} el 行元素
   * @param {Object} node 组头节点
   * @returns {void}
   */
  Grid.prototype._fillGroup = function (el, node) {
    return undefined;
  };

  /**
   * 画表尾汇总条。基础格不画；载入 `gridreport` 后有实现。
   * @returns {void}
   */
  Grid.prototype._renderBoot = function () {
    // 只留容器不画格子，等于一条空带压在最后一行下面。收起来，别让它占位
    if (this.bfootEl) {
      this.bfootEl.hidden = true;
    }
    return undefined;
  };

  /**
   * 本地排序。树形行按兄弟节点排，层级不乱。
   * @param {Array} list 行
   * @returns {void}
   */
  Grid.prototype._sortRows = function (list) {
    var self = this;
    var cf = this.o.tree ? (this.o.tree.children || 'children') : '';
    // 排序语言跟着文档走：<html lang="de"> 就按德语排，没写才回退 zh-CN。
    // 用一次 Intl.Collator 而不是每行 localeCompare——一万行下建 Collator 的次数差三个数量级。
    var lang = String((document.documentElement && document.documentElement.lang) || '').trim() || 'zh-CN';
    var col = new Intl.Collator(lang, { numeric: true });
    var cmp = function (a, b) {
      for (var i = 0; i < self._sort.length; i++) {
        var s = self._sort[i];
        var x = a[s.field];
        var y = b[s.field];
        var r;
        if (typeof x === 'number' && typeof y === 'number') {
          r = x - y;
        } else {
          r = col.compare(String(x === null || x === undefined ? '' : x),
            String(y === null || y === undefined ? '' : y));
        }
        if (r) {
          return s.dir === 'desc' ? -r : r;
        }
      }
      return 0;
    };
    var run = function (arr) {
      arr.sort(cmp);
      if (cf) {
        arr.forEach(function (r) {
          if (r[cf] && r[cf].length) {
            run(r[cf]);
          }
        });
      }
    };
    run(list);
  };

  /**
   * 排序。点同一列循环升/降/不排；按住 `shift` 是多列。
   * @param {string} field 字段
   * @param {string} [dir] 'asc' | 'desc'，不给则循环
   * @param {boolean} [add] 是否追加为多列
   * @returns {Grid} this
   */
  Grid.prototype.sort = function (field, dir, add) {
    var cur = null;
    this._sort.forEach(function (s) {
      if (s.field === field) {
        cur = s;
      }
    });
    var next = dir || (!cur ? 'asc' : (cur.dir === 'asc' ? 'desc' : ''));
    var list = [];
    if (add) {
      list = this._sort.filter(function (s) {
        return s.field !== field;
      });
    }
    if (next) {
      list.push({ field: field, dir: next });
    }
    this._sort = list;
    this._paintSort();
    if (this.o.data && this.o.data.load) {
      this._page = 1;
      this.reload();
    } else {
      this._process();
    }
    emit(this, 'sort', { sort: this._sort.slice() });
    return this;
  };

  /**
   * 取排序状态。
   * @returns {Array} [{field, dir}]
   */
  Grid.prototype.getSort = function () {
    return this._sort.slice();
  };

  /**
   * 清掉全部排序，回到数据本来的顺序（拖行前必须先清，排序态下拖行会被排序盖回去）。
   * @returns {Object} 实例，可链式
   */
  Grid.prototype.clearSort = function () {
    if (!this._sort.length) {
      return this;
    }
    this._sort = [];
    this._paintSort();
    if (this.o.data && this.o.data.load) {
      this._page = 1;
      this.reload();
    } else {
      this._process();
    }
    emit(this, 'sort', { sort: [] });
    return this;
  };

  /**
   * 表头箭头跟着排序状态走。
   * @returns {void}
   */
  Grid.prototype._paintSort = function () {
    var self = this;
    UI.$$('.yr-grid__fc[data-f], .yr-grid__hc[data-f]', this.innerEl).forEach(function (c) {
      var f = c.dataset.f;
      var hit = null;
      var ord = 0;
      self._sort.forEach(function (s, i) {
        if (s.field === f) {
          hit = s.dir;
          ord = i + 1;
        }
      });
      c.classList.toggle('is-asc', hit === 'asc');
      c.classList.toggle('is-desc', hit === 'desc');
      c.setAttribute('aria-sort', hit === 'asc' ? 'ascending' : (hit === 'desc' ? 'descending' : 'none'));
      c.dataset.ord = self._sort.length > 1 && hit ? String(ord) : '';
    });
  };

  /**
   * 全局搜索（搜索框由调用方给，这里只收文本）。
   * @param {string} text 关键词
   * @returns {Grid} this
   */
  Grid.prototype.search = function (text) {
    this._q = text || '';
    this._page = 1;
    if (this.o.data && this.o.data.load) {
      this.reload();
    } else {
      this._process();
    }
    return this;
  };

  /**
   * 列内过滤。
   * @param {string} field 字段
   * @param {string} text 关键词，空串即清
   * @returns {Grid} this
   */
  Grid.prototype.setFilter = function (field, text) {
    this._filters[field] = text;
    this._page = 1;
    if (this.o.data && this.o.data.load) {
      this.reload();
    } else {
      this._process();
    }
    return this;
  };

  /**
   * 清掉全部列内过滤。
   * @returns {Grid} this
   */
  Grid.prototype.clearFilters = function () {
    this._filters = {};
    UI.$$('.yr-grid__fi', this.headEl).forEach(function (i) {
      i.value = '';
    });
    this._process();
    return this;
  };

  /**
   * 翻页后重算（服务端重新取数，本地重切一页）。
   * @returns {void}
   */
  Grid.prototype._pageChanged = function () {
    if (this.o.data && this.o.data.load) {
      this.reload();
      return;
    }
    this._process();
  };

  /**
   * 跳到第几页。
   * @param {number} p 页码
   * @returns {Grid} this
   */
  Grid.prototype.setPage = function (p) {
    this._page = Math.max(1, p | 0);
    if (this.pb) {
      this.pb.setPage(this._page);
    }
    this._pageChanged();
    return this;
  };

  /**
   * 取当前页。
   * @returns {number} 页码
   */
  Grid.prototype.getPage = function () {
    return this._page;
  };

  /**
   * 滚动渲染（rAF 合帧，滚动中不重复排）。
   * @returns {void}
   */
  Grid.prototype._onScroll = function () {
    var self = this;
    if (this._raf) {
      return;
    }
    this._raf = requestAnimationFrame(function () {
      self._raf = 0;
      if (self._st === 'ready' && self.flat.length) {
        self._renderRows();
        self._layFrozen();
        self._placeEd();
      }
      emit(self, 'scroll', { top: self.scrollEl.scrollTop });
      if (self.o.progressiveLoad === 'scroll') {
        self._progCheck();
      }
    });
  };

  /**
   * 整块重画。
   * @param {boolean} [force] 强制重填单元格
   * @returns {void}
   */
  Grid.prototype.render = function (force) {
    this._applyWidths();
    this._paintSort();
    if (this._st === 'loading') {
      this.stateEl.hidden = true;
      this._skeleton();
      return;
    }
    if (this._st === 'error') {
      this._dropEd();
      this.canvasEl.replaceChildren();
      this._pool = [];
      this.canvasEl.style.height = '0px';
      this._stateBox(this.o.errorText + (this._err && this._err.message ? '：' + this._err.message : ''), true);
      return;
    }
    if (!this.flat.length) {
      this._dropEd();
      this.canvasEl.replaceChildren();
      this._pool = [];
      this.canvasEl.style.height = '0px';
      this._stateBox(this.o.emptyText, false);
      return;
    }
    this.stateEl.hidden = true;
    this._renderRows(force);
  };

  /**
   * 三态里的空态/错态。错态带重试钮。
   * @param {string} text 文案
   * @param {boolean} retry 是否给重试
   * @returns {void}
   */
  Grid.prototype._stateBox = function (text, retry) {
    var icon = retry ? 'warn' : 'file';
    this.stateEl.hidden = false;
    this.stateEl.replaceChildren();
    if (util.iconEl) {
      this.stateEl.appendChild(UI.el('div', { class: 'yr-grid__sicon' }, [util.iconEl(icon)]));
    }
    this.stateEl.appendChild(UI.el('div', { class: 'yr-grid__stext', text: text }));
    if (retry && this.o.data && this.o.data.load) {
      this.stateEl.appendChild(UI.el('button', { class: 'yr-grid__retry', type: 'button', text: '重试' }));
    }
    this.stateEl.style.height = Math.max(160, this.scrollEl.clientHeight - this._hHead()) + 'px';
  };

  /**
   * 载入态：铺骨架行，行数与终态可视行数一致，数据回来不跳。
   * @returns {void}
   */
  Grid.prototype._skeleton = function () {
    var self = this;
    var rh = this.o.rowHeight;
    var n = Math.max(1, Math.ceil((this.scrollEl.clientHeight - this._hHead()) / rh) + BUF);
    this._setCanvasHeight(n * rh);
    this._syncPool(n);
    this._pool.forEach(function (el, i) {
      el.classList.add('is-skel');
      el.classList.remove('is-on', 'is-cur');
      el.style.transform = 'translateY(' + (i * rh) + 'px)';
      delete el.dataset.i;
      if (el.childElementCount !== self.cols.length) {
        el.replaceChildren();
        self.cols.forEach(function (c) {
          el.appendChild(UI.el('div', { class: 'yr-grid__td', style: { width: c._rw + 'px' } }));
        });
      }
    });
  };

  /**
   * 表头总高（含过滤行）。
   * @returns {number} 高度
   */
  Grid.prototype._hHeadOnly = function () {
    var o = this.o;
    return Math.max(0, this.headDepth - 1) * o.groupRowHeight + o.headRowHeight;
  };

  /**
   * 表头 + 过滤行的总高。
   * @returns {number} 高度
   */
  Grid.prototype._hHead = function () {
    return this._hHeadOnly() + (this.o.filterRow ? this.o.headRowHeight : 0);
  };

  /**
   * 设画布高度。浏览器对元素高度有上限（Chrome 约 3300 万像素），
   * 百万行 × 34px 会越界把布局搞崩，这里封在 800 万像素以内。
   * @param {number} h 理想高度（像素）
   * @returns {void}
   */
  Grid.prototype._setCanvasHeight = function (h) {
    var MAX = 8000000;
    this.canvasEl.style.height = Math.min(h, MAX) + 'px';
    if (h > MAX && !this._hWarned) {
      this._hWarned = true;
      UI.ext('log@1')('warn', 'grid：总高 ' + Math.round(h / 100000) / 10 + ' 万像素已超浏览器上限，' +
        '画布高度封顶。这个量级请走服务端分页，别一次性灌进前端。');
    }
  };

  /**
   * 行池按需要增减。
   * @param {number} need 需要的行数
   * @returns {void}
   */
  Grid.prototype._syncPool = function (need) {
    while (this._pool.length > need) {
      this._pool.pop().remove();
    }
    while (this._pool.length < need) {
      var el = UI.el('div', { class: 'yr-grid__row', role: 'row' });
      this.canvasEl.appendChild(el);
      this._pool.push(el);
    }
  };

  /**
   * 只渲染可视区（上下各多 BUF 行），滚出视口的行复用。
   * @param {boolean} [force] 强制重填
   * @returns {void}
   */
  Grid.prototype._renderRows = function (force) {
    var rh = this.o.rowHeight;
    var list = this.disp;
    var n = list.length;
    var top = Math.max(0, this.scrollEl.scrollTop);
    var vh = Math.max(0, this.scrollEl.clientHeight - this._hHead());
    var start = Math.max(0, Math.floor(top / rh) - BUF);
    var end = Math.min(n, Math.ceil((top + vh) / rh) + BUF);
    // 硬上限：宿主没给高度时 clientHeight 会跟着内容涨，一行万行地铺出去浏览器就没了。
    // 超了就只画前 N 行，滚动照样能滚（行位置靠 transform，不靠 DOM 条数）。
    var cap = Math.max(30, this.o.maxRender || 300);
    if (end - start > cap) {
      end = start + cap;
      if (!this._capWarned) {
        this._capWarned = true;
        UI.ext('log@1')('warn', 'grid：可视区一次要铺 ' + (end - start) +
          ' 行，已按 maxRender=' + cap + ' 截住。给宿主一个明确高度（height 或 flex:1），别让它跟着内容长。');
      }
    }
    this._syncPool(end - start);
    this._start = start;
    this._setCanvasHeight(n * rh);
    for (var i = 0; i < this._pool.length; i++) {
      var idx = start + i;
      var node = list[idx];
      var el = this._pool[i];
      el.style.transform = 'translateY(' + (idx * rh) + 'px)';
      // 组头不挂 data-i：所有读 data-i 当"flat 索引"的地方自然跳过它，
      // 组头的开合走 data-g（见 _bind 与 _fillGroup）
      if (node.kind === 'group') {
        delete el.dataset.i;
        el.dataset.g = node.path;
      } else {
        el.dataset.i = String(node.index);
        delete el.dataset.g;
      }
      var key = node.k + '|' + idx + '|' + (this._sel.has(node.k) ? '1' : '0') + '|' +
        (node.open ? '1' : '0') + '|' + node.depth + '|' + this._wgen;
      if (force || el._key !== key) {
        el._key = key;
        el.classList.remove('is-skel');
        this._fill(el, node);
      }
    }
    if (this._selCk) {
      this._paintSelAll();
    }
    // 选中区块要跟着重画上色：行池是复用的，滚一下旧行会带着上一段的选区颜色
    this._paintRange();
    this._placeEd();
  };

  /**
   * 填一行：逐列造格。
   * @param {Element} el 行元素
   * @param {Object} node 可视行
   * @returns {void}
   */
  Grid.prototype._fill = function (el, node) {
    var self = this;
    var row = node.row;
    var tcol = this.o.tree ? this._treeCol() : null;
    el.replaceChildren();
    el.classList.toggle('is-group', node.kind === 'group');
    el.classList.toggle('is-on', node.kind !== 'group' && this._sel.has(node.k));
    el.classList.toggle('is-cur', node.kind !== 'group' && !!this._cursor && this._cursor.k === node.k);
    if (node.kind === 'group') {
      this._fillGroup(el, node);
      return;
    }
    this.cols.forEach(function (col) {
      var td = UI.el('div', { class: 'yr-grid__td' });
      td.dataset.f = col.field;
      td.setAttribute('role', 'gridcell');
      td.style.width = col._rw + 'px';
      if (col.frozen) {
        td.classList.add('is-frozen');
        if (col.frozen === 'right') {
          td.style.insetInlineEnd = col._off + 'px';
        } else {
          td.style.insetInlineStart = col._off + 'px';
        }
      }
      if (col.align) {
        td.classList.add('is-' + col.align);
      }
      // 光标所在的那一格单独描边：整行高亮不够，键盘用户得看得见笔在哪一列
      if (self._cursor === node && self._cc === col.field) {
        td.classList.add('is-cur');
      }
      if (col._no) {
        td.classList.add('is-no');
        td.appendChild(UI.el('span', { class: 'yr-grid__rn', text: String(self._rowNo(node)) }));
        if (self.o.rowDrag) {
          var grip = UI.el('span', { class: 'yr-grid__grip', 'aria-hidden': 'true' });
          grip.addEventListener('pointerdown', function (e) {
            // 抓手自己的按下别再冒到行上，否则两次拖拽绑一套监听
            e.stopPropagation();
            self._startRowDrag(e, el, node, true);
          });
          td.appendChild(grip);
        }
        el.appendChild(td);
        return;
      }
      if (col._sel) {
        var ck = UI.el('input', { type: 'checkbox', class: 'yr-grid__ck', 'aria-label': '选择本行' });
        ck.checked = self._sel.has(node.k);
        td.appendChild(ck);
        el.appendChild(td);
        return;
      }
      if (col === tcol) {
        td.classList.add('is-tree');
        td.style.paddingInlineStart = self._indent(node.depth);
        var tw = UI.el('span', {
          class: 'yr-grid__tw' + (node.branch ? '' : ' is-leaf') + (node.open ? ' is-open' : '')
        });
        tw.setAttribute('aria-hidden', 'true');
        td.appendChild(tw);
      }
      td.appendChild(self._cell(col, row));
      el.appendChild(td);
    });
  };

  /**
   * 这一格要不要标"重复"（`dupKey` 指的列，值在全表里出现多次）。
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {boolean} 重复返回 true
   */
  Grid.prototype._isDup = function (col, row) {
    var k = this.o.dupKey;
    if (!k || col.field !== k || !this._dup) {
      return false;
    }
    return (this._dup.get(String(row[k])) || 0) > 1;
  };

  /**
   * 序号：跨页连续，不每页从 1 重数。
   * @param {Object} node 可视行
   * @returns {number} 序号
   */
  Grid.prototype._rowNo = function (node) {
    var off = this._size ? (this._page - 1) * this._size : 0;
    // 分组时按显示顺序编号（`seq`），不按摊平顺序——否则组内行号是跳的
    return off + (node.seq === undefined ? node.index : node.seq) + 1;
  };

  /**
   * 树形缩进量。
   * @param {number} depth 层级
   * @returns {string} CSS 长度
   */
  Grid.prototype._indent = function (depth) {
    return 'calc(var(--yr-space-1) + ' + depth + ' * var(--yr-space-4))';
  };

  /**
   * 造一格的内容。格式化器返回节点就挂节点、返回字符串就走 `textContent`——
   * 行数据永远不当 HTML 解析。
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {Element} 单元格内容元素
   */
  Grid.prototype._cell = function (col, row) {
    var box = UI.el('span', {
      class: 'yr-grid__tv' + (this._isDup(col, row) ? ' is-dup' : '')
    });
    var out = this._fmt(col, row);
    if (out && out.nodeType) {
      box.appendChild(out);
    } else {
      box.textContent = out === null || out === undefined ? '' : String(out);
    }
    return box;
  };

  /**
   * 取一格的格式化结果。函数可返回字符串或 DOM 节点；`formatter` 写成字符串时走内置表
   * （Tabulator 那套名字，见 `FMT`）。
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {*} 字符串或节点
   */
  Grid.prototype._fmt = function (col, row) {
    var f = col.formatter;
    var v = row[col.field];
    if (typeof f === 'string') {
      if (!FMT[f]) {
        if (!FMT_WARNED[f] && global.console) {
          FMT_WARNED[f] = true;
          UI.ext('log@1')('warn', 'grid：没有名为 ' + f + ' 的格式化器，这一列按纯文本显示');
        }
        return this._plain(col, v);
      }
      f = FMT[f];
    }
    if (typeof f === 'function') {
      try {
        return f(v, row, col, col.formatterParams || {});
      } catch (err) {
        // 格式化器自己抛错不该把整张表拖死：退回纯文本，留一条日志给写列定义的人
        UI.ext('log@1')('error', 'grid：列 ' + col.field + ' 的格式化器出错', err);
        return this._plain(col, v);
      }
    }
    return this._plain(col, v);
  };

  /**
   * 没配格式化器时的默认显示。数组按顿号连——多选下拉的值就是数组，
   * 直接 `String(v)` 会显示成 `a,b`，中文界面里读着别扭。
   * @param {Object} col 列
   * @param {*} v 原值
   * @returns {string} 文本
   */
  Grid.prototype._plain = function (col, v) {
    if (v === null || v === undefined) {
      return '';
    }
    if (Array.isArray(v)) {
      return v.join('、');
    }
    if (col.type === 'num') {
      return UI.ext('num.fmt@1')(v, col.numOpts);
    }
    return String(v);
  };

  /**
   * 一格显示什么文本：格式化函数优先，其次数字格式化，最后原样。
   * 造节点的那几种格式化器（进度条、图片）在列宽自适应时只按纯文本估，够用。
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {string} 文本
   */
  Grid.prototype._text = function (col, row) {
    var out = this._fmt(col, row);
    if (out && out.nodeType) {
      return out.textContent || '';
    }
    return out === undefined || out === null ? '' : String(out);
  };

  /**
   * 树形缩进挂哪一列（`column.tree: true`，没标就第一列数据列——序号/勾选这两列不算）。
   * @returns {Object} 列
   */
  Grid.prototype._treeCol = function () {
    var i;
    for (i = 0; i < this.cols.length; i++) {
      if (this.cols[i].tree) {
        return this.cols[i];
      }
    }
    for (i = 0; i < this.cols.length; i++) {
      if (!this.cols[i]._sel && !this.cols[i]._no) {
        return this.cols[i];
      }
    }
    return this.cols[0];
  };

  /**
   * 行选择。`single` 直接换；`multi` 点一下切、按住 `shift` 连选一屏；
   * `cbx` 只认勾选框，点单元格不动选择（与 Tabulator 的 multibycheckbox 一致）。
   * @param {Object} node 可视行
   * @param {boolean} [range] 是否连选
   * @returns {void}
   */
  Grid.prototype._pick = function (node, range) {
    var mode = this.o.selectable;
    if (mode === 'none') {
      return;
    }
    if (mode === 'single') {
      this._sel.clear();
      this._sel.add(node.k);
    } else if (mode === 'multi' && range && this._cursor) {
      var a = this.flat.indexOf(this._cursor);
      var b = this.flat.indexOf(node);
      this.flat.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (n) {
        this._sel.add(n.k);
      }, this);
    } else if (this._sel.has(node.k)) {
      this._sel.delete(node.k);
    } else {
      this._sel.add(node.k);
    }
    this._cursor = node;
    this._selVer += 1;
    this.render(true);
    emit(this, 'select', { rows: this.getSelected() });
  };

  /**
   * 全选/全不选当前可视行。
   * @param {boolean} on true 全选
   * @returns {Grid} this
   */
  Grid.prototype.selectAll = function (on) {
    var self = this;
    if (on === false) {
      this._sel.clear();
    } else {
      this.flat.forEach(function (n) {
        self._sel.add(n.k);
      });
    }
    this._selVer += 1;
    this.render(true);
    emit(this, 'select', { rows: this.getSelected() });
    return this;
  };

  /**
   * 清空选择。
   * @returns {Grid} this
   */
  Grid.prototype.clearSelection = function () {
    this._sel.clear();
    this._selVer += 1;
    this.render(true);
    return this;
  };

  /**
   * 取选中行的原始数据，按主键对得回来。
   * @returns {Array<Object>} 行数组
   */
  Grid.prototype.getSelected = function () {
    var self = this;
    return this.flat.filter(function (n) {
      return self._sel.has(n.k);
    }).map(function (n) {
      return n.row;
    });
  };

  /**
   * 表头全选框三态：全选、半选、不选。
   * @returns {void}
   */
  Grid.prototype._paintSelAll = function () {
    var on = this._selCount();
    this._selCk.checked = on > 0 && on === this.flat.length;
    this._selCk.indeterminate = on > 0 && on < this.flat.length;
  };

  /**
   * 选中行数。滚动时每帧都会问一次，所以缓存起来——万行数据逐帧 filter 会把主线程吃干净。
   * @returns {number} 选中行数
   */
  Grid.prototype._selCount = function () {
    var c = this._sc;
    if (c && c.ver === this._selVer && c.n === this.flat.length) {
      return c.k;
    }
    var k = 0;
    var self = this;
    this.flat.forEach(function (n) {
      if (self._sel.has(n.k)) {
        k += 1;
      }
    });
    this._sc = { ver: this._selVer, n: this.flat.length, k: k };
    return k;
  };

  /**
   * 展开/收起树形行，首次展开且没有子数据就异步取。
   * @param {Object} node 可视行
   * @returns {void}
   */
  Grid.prototype.toggle = function (node) {
    var self = this;
    var t = this.o.tree;
    if (!t) {
      return;
    }
    var row = node.row;
    var k = node.k;
    var cf = t.children || 'children';
    if (this._open.has(k)) {
      this._open.delete(k);
      this._process();
      return;
    }
    if (!row[cf] && t.load && !row._yrLoaded) {
      row._yrLoaded = true;
      emit(this, 'load', { row: row });
      Promise.resolve(t.load(row)).then(function (list) {
        row[cf] = list || [];
        self._open.add(k);
        self._process();
      }).catch(function () {
        row._yrLoaded = false;
        self._process();
      });
      return;
    }
    this._open.add(k);
    this._process();
  };

  /**
   * 取编辑浮层，没有就建一个。浮层挂在画布上，行池增删不碰它。
   * @returns {Element} 浮层
   */
  Grid.prototype._edLayer = function () {
    if (!this.edEl) {
      this.edEl = UI.el('div', { class: 'yr-grid__edlayer' });
      this.canvasEl.appendChild(this.edEl);
    }
    return this.edEl;
  };

  /**
   * 把编辑框摆到目标格的位置上。走滚动容器坐标算，固定列与横向滚动都能对上。
   * @returns {void}
   */
  Grid.prototype._placeEd = function () {
    var ctx = this._ed;
    if (!ctx) {
      return;
    }
    var idx = this.flat.indexOf(ctx.node);
    var el = idx < 0 ? null : this._pool[idx - this._start];
    var td = el ? el.querySelector('.yr-grid__td[data-f="' + ctx.col.field + '"]') : null;
    if (!td) {
      // 这一行滚出了渲染窗口，编辑框先收起来，滚回来再摆出来
      ctx.box.style.visibility = 'hidden';
      return;
    }
    var cr = this.canvasEl.getBoundingClientRect();
    var tr = td.getBoundingClientRect();
    // 直接吃画布坐标：表头、过滤行、固定列、横向滚动的账都不用自己算
    ctx.box.style.visibility = '';
    ctx.box.style.width = Math.round(tr.width) + 'px';
    ctx.box.style.transform = 'translate(' + Math.round(tr.left - cr.left) + 'px,' +
      Math.round(tr.top - cr.top) + 'px)';
  };

  /**
   * 清画布前先收编辑浮层：画布子节点被换掉，浮层跟着走，别留个野引用。
   * @returns {void}
   */
  Grid.prototype._dropEd = function () {
    this.cancel();
    this.edEl = null;
  };

  /**
   * 收浮层。编辑结束就把浮层摘掉，画布里除了行不留别的东西（`:last-child` 还得是行）。
   * @returns {void}
   */
  Grid.prototype._dropLayer = function () {
    if (this.edEl) {
      this.edEl.remove();
      this.edEl = null;
    }
  };

  /**
   * 按列定义造一个编辑器。格内编辑与弹窗编辑共用，免得两套逻辑慢慢长歪。
   * @param {Element} box 容器
   * @param {*} v 原值
   * @param {Object} col 列
   * @returns {Object|null} 控件
   */
  Grid.prototype._makeEditor = function (box, v, col) {
    var kind = col.editor === true ? 'text' : col.editor;
    var p = col.editorParams || {};
    var ctl = null;
    try {
      if (kind === 'select' && UI.combo) {
        ctl = new UI.combo(box, {
          items: itemsOf(col),
          value: col.multiple || p.multiple ? [].concat(v || []) : v,
          multiple: !!(col.multiple || p.multiple),
          // 多选一开就是一串标签，再挂个输入筛选会把框挤成一条缝，默认不给
          filter: !!(col.editorFilter || p.filter)
        });
      } else if (kind === 'date' && UI.date) {
        // 时间列常存时间戳，编辑器要的是 'YYYY-MM-DD HH:mm:ss'，这里替它转一手
        var dv = v;
        if (typeof dv === 'number') {
          // 走 time.fmt@1 拿文本：业务把时间换成 UTC+8 显示时，编辑框里也该是同一口径
          dv = UI.ext('time.fmt@1')(dv, {
            pattern: (col.editorMode === 'datetime') ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'
          });
        }
        ctl = new UI.date(box, { value: dv, mode: col.editorMode || 'date', clear: true });
      } else if (kind === 'textarea' && UI.input) {
        ctl = new UI.input(box, {
          type: 'textarea',
          value: v === null || v === undefined ? '' : v,
          rows: p.rows || 3,
          maxlength: col.maxlength || 0
        });
      } else if (kind === 'tickCross' && UI.check) {
        // 用 check 的开关形态：它回的是布尔值，跟列里存的 true/false 对得上；
        // checkbox 形态回的是数组，单格编辑用不上
        ctl = new UI.check(box, {
          mode: 'switch',
          options: [{ value: 1, label: p.label || '' }],
          value: v === true || v === 1 || v === '1'
        });
      } else if (kind === 'star') {
        ctl = starEditor(box, v, p);
      } else if (kind === 'range') {
        ctl = rangeEditor(box, v, p);
      } else if (UI.input) {
        ctl = new UI.input(box, {
          type: kind === 'number' ? 'number' : 'text',
          value: v === null || v === undefined ? '' : v,
          maxlength: col.maxlength || 0
        });
      }
    } catch (err) {
      ctl = null;
    }
    return ctl ? ctl : null;
  };

  /**
   * 提交前的值归整：数字转 `Number`、勾叉转布尔、星标与滑杆转数字、原来的时间戳照样存时间戳，
   * 最后过一遍列的 `parse`。
   * @param {*} val 编辑器的值
   * @param {Object} col 列
   * @param {*} was 原值
   * @returns {*} 归整后的值
   */
  Grid.prototype._norm = function (val, col, was) {
    var kind = col.editor === true ? 'text' : col.editor;
    if (kind === 'number' || col.type === 'num') {
      val = val === '' || val === null ? null : Number(val);
    } else if (kind === 'tickCross') {
      val = !!val;
    } else if (kind === 'star' || kind === 'range') {
      val = val === '' || val === null || val === undefined ? null : Number(val);
    } else if (typeof was === 'number') {
      // 时间列原值存时间戳：编辑框交回的是文本，按扩展点解析回时间戳（默认只认带 Z / 偏移的 ISO 串）
      val = UI.ext('time.parse@1')(val);
    }
    if (col.parse) {
      val = col.parse(val);
    }
    return val;
  };

  /**
   * 弹窗编辑（`column.editorPopup`）：长文本在格子里挤成一条缝，挪到弹层里改。
   * @param {Object} node 可视行
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype._editPopup = function (node, col) {
    var self = this;
    var box = UI.el('div', { class: 'yr-grid__pop' });
    var ctl = this._makeEditor(box, node.row[col.field], col);
    if (!ctl) {
      return;
    }
    var dlg = new UI.dialog({
      title: (col.title || col.field) + ' · 编辑',
      content: box,
      width: 420,
      buttons: [
        { text: '取消', value: null },
        {
          text: '确定',
          type: 'primary',
          onClick: function () {
            return self._popOk();
          }
        }
      ]
    });
    this._pop = { node: node, col: col, ctl: ctl, dlg: dlg, was: node.row[col.field] };
    dlg.el.addEventListener('yr:close', function () {
      var p = self._pop;
      self._pop = null;
      if (p) {
        if (p.ctl.destroy) {
          p.ctl.destroy();
        }
        p.dlg.el.remove();
      }
    });
    dlg.open();
  };

  /**
   * 弹窗编辑点"确定"：`beforechange` 拦得住就留在弹层里，别把用户填的东西一起关掉。
   * @returns {boolean} 可以关返回 true
   */
  Grid.prototype._popOk = function () {
    var p = this._pop;
    if (!p) {
      return true;
    }
    var col = p.col;
    var val = this._norm(p.ctl.getValue(), col, p.was);
    var bad = this._check(val, col, p.node.row);
    if (bad) {
      this._popMsg(bad);
      emit(this, 'invalid', { row: p.node.row, field: col.field, value: val, message: bad });
      return false;
    }
    if (!emit(this, 'beforechange', { row: p.node.row, field: col.field, value: val }, true)) {
      return false;
    }
    this._set(p.node, col, val);
    return true;
  };

  /**
   * 弹层里显示校验文案（格内弹不出提示框，只能在弹层里说清楚）。
   * @param {string} msg 文案
   * @returns {void}
   */
  Grid.prototype._popMsg = function (msg) {
    var p = this._pop;
    if (!p) {
      return;
    }
    var box = p.dlg.body.querySelector('.yr-grid__pop');
    if (!box) {
      return;
    }
    var el = box.querySelector('.yr-grid__popmsg');
    if (!el) {
      el = UI.el('div', { class: 'yr-grid__popmsg', role: 'alert' });
      box.appendChild(el);
    }
    el.textContent = msg;
    var f = box.querySelector('input, textarea');
    if (f) {
      f.setAttribute('aria-invalid', 'true');
      f.focus();
    }
  };

  /**
   * 取一列的校验器。支持 `col.validate(val, row)` 直接给函数，也支持 Tabulator 那套
   * `col.validator`：函数或 `[{ type: 'required' | 'integer' | 'number' | 'min' | 'max' |
   * 'minLength' | 'maxLength' | 'string', parameters: … }]`。
   * @param {Object} col 列
   * @returns {Array<Function>} 校验器
   */
  Grid.prototype._validators = function (col) {
    var list = [];
    var push = function (v) {
      if (typeof v === 'function') {
        list.push(v);
        return;
      }
      if (!v || typeof v !== 'object') {
        return;
      }
      var t = v.type;
      var p = v.parameters !== undefined ? v.parameters : v.value;
      list.push(function (val) {
        if (t === 'required') {
          return val === '' || val === null || val === undefined ? '不能为空' : '';
        }
        if (t === 'string') {
          return typeof val === 'string' || typeof val === 'number' ? '' : '只能填文本';
        }
        if (t === 'number') {
          return val === '' || isFinite(Number(val)) ? '' : '要填数字';
        }
        if (t === 'integer') {
          return /^-?\d+$/.test(String(val)) ? '' : '要填整数';
        }
        if (t === 'min') {
          return Number(val) >= Number(p) ? '' : '不能小于 ' + p;
        }
        if (t === 'max') {
          return Number(val) <= Number(p) ? '' : '不能大于 ' + p;
        }
        if (t === 'minLength') {
          return String(val).length >= Number(p) ? '' : '至少要 ' + p + ' 个字';
        }
        if (t === 'maxLength') {
          return String(val).length <= Number(p) ? '' : '最多 ' + p + ' 个字';
        }
        return '';
      });
    };
    if (typeof col.validate === 'function') {
      push(col.validate);
    }
    if (col.required) {
      push({ type: 'required' });
    }
    if (col.validator) {
      (Array.isArray(col.validator) ? col.validator : [col.validator]).forEach(push);
    }
    return list;
  };

  /**
   * 校验一个值。返回空串表示通过，否则是给人看的文案（带列名，免得用户不知道是哪一格）。
   * @param {*} val 值
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {string} 错误文案
   */
  Grid.prototype._check = function (val, col, row) {
    var list = this._validators(col);
    var name = col.title || col.field;
    for (var i = 0; i < list.length; i++) {
      var msg = '';
      try {
        msg = list[i](val, row);
      } catch (err) {
        msg = '';
      }
      if (msg === false) {
        msg = '格式不对';
      }
      if (typeof msg === 'string' && msg) {
        return msg.indexOf(name) === 0 ? msg : name + '：' + msg;
      }
    }
    return '';
  };

  /**
   * 校验没过：框标红、焦点退回编辑器、发 `yr:invalid` 让业务自己弹提示。
   * @param {string} msg 文案
   * @returns {void}
   */
  Grid.prototype._edError = function (msg) {
    var ctx = this._ed;
    if (!ctx) {
      return;
    }
    ctx.box.classList.add('is-invalid');
    ctx.box.setAttribute('title', msg);
    var f = ctx.box.querySelector('input, textarea');
    if (f) {
      f.setAttribute('aria-invalid', 'true');
      f.focus();
      if (f.select) {
        f.select();
      }
    }
    emit(this, 'invalid', {
      row: ctx.node.row,
      field: ctx.col.field,
      value: ctx.ctl.getValue(),
      message: msg
    });
  };

  /**
   * 开始编辑一格。编辑器复用表单控件（input / combo / date），不另写。
   * @param {Object} node 可视行
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype.edit = function (node, col) {
    var self = this;
    this.cancel();
    // 光标记在这一格上：编辑结束按 Tab 往哪走，靠它判断
    this._cursor = node;
    this._cc = col.field;
    if (col.editorPopup && UI.dialog) {
      this._editPopup(node, col);
      return;
    }
    var idx = this.flat.indexOf(node);
    var el = this._pool[idx - this._start];
    if (!el || idx < 0) {
      return;
    }
    var td = el.querySelector('.yr-grid__td[data-f="' + col.field + '"]');
    if (!td) {
      return;
    }
    // 编辑框不挂在格子里：虚拟滚动的行池会把这个格子连同编辑框一起回收，
    // 用户刚敲的字就白打了。挂到画布坐标系的浮层上，跟着内容走，滚多远都还在。
    var box = UI.el('div', { class: 'yr-grid__ed' });
    this._edLayer().appendChild(box);
    var v = node.row[col.field];
    var kind = col.editor === true ? 'text' : col.editor;
    var ctl = this._makeEditor(box, v, col);
    if (!ctl) {
      box.remove();
      return;
    }
    // 换行编辑器比一行高：浮层跟着放手，别把三行字挤在一行的框里
    if (kind === 'textarea') {
      box.classList.add('is-tall');
    }
    this._ed = { node: node, col: col, ctl: ctl, td: td, box: box, was: v };
    this._placeEd();
    // 多选下拉每勾一项都发一次 change，当场提交等于"选完第一项就关框"，只能将就单选。
    // 多选的落值点放在收起列表那一刻：真改过就提交，只是开关了一下列表就原样退出
    var multi = kind === 'select' && !!(col.multiple || (col.editorParams && col.editorParams.multiple));
    var dirty = false;
    box.addEventListener('yr:change', function (e) {
      e.stopPropagation();
      if (multi) {
        return;
      }
      self.commit();
    });
    if (multi) {
      box.addEventListener('yr:input', function (e) {
        e.stopPropagation();
        dirty = true;
      });
      box.addEventListener('yr:close', function () {
        if (dirty) {
          self.commit();
        } else {
          self.cancel();
        }
      });
    }
    box.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        self.cancel();
        return;
      }
      if (e.key === 'Tab') {
        // 编辑态按 Tab：先提交这一格再挪，校验没过就不挪（别把半截数据放走）
        e.preventDefault();
        var r0 = self.flat.indexOf(self._cursor || node);
        var c0 = self._ccIdx();
        var list = self._navCols();
        if (self.commit()) {
          self._focusHost();
          if (e.shiftKey) {
            self._aim(c0 <= 0 ? r0 - 1 : r0, c0 <= 0 ? list.length - 1 : c0 - 1);
          } else {
            self._aim(c0 >= list.length - 1 ? r0 + 1 : r0, c0 >= list.length - 1 ? 0 : c0 + 1);
          }
        }
        return;
      }
      // 回车提交。textarea 里回车是打新行，要提交得按 Ctrl+Enter；
      // select 的回车归下拉自己（选完它自己发 change）
      if (e.key === 'Enter' && kind !== 'select' && (kind !== 'textarea' || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        self.commit();
      }
    });
    var inp = box.querySelector('input, textarea');
    if (inp && inp.focus) {
      inp.focus();
      if (inp.select) {
        inp.select();
      }
    } else if (ctl.focus) {
      // 星标这类没有原生输入框的编辑器，焦点交给它自己挑一个可聚焦的按钮
      ctl.focus();
    }
    // 下拉一进编辑就把列表放出来：格子只有一行高，不点开根本不知道有哪些选项。
    // 键盘此时已经落在列表上，↑↓ 选、回车定，与表格外的用法一致
    if (kind === 'select' && ctl.open) {
      ctl.open();
    }
    emit(this, 'edit', { row: node.row, field: col.field, value: v });
  };

  /**
   * 提交编辑。写回数据并发 `yr:change`，可被 `preventDefault` 拦下。
   * @returns {void}
   */
  Grid.prototype.commit = function () {
    var ctx = this._ed;
    if (!ctx) {
      return false;
    }
    var col = ctx.col;
    var val = this._norm(ctx.ctl.getValue(), col, ctx.was);
    // 校验不过就原地不动：把编辑框留住，别让用户重打一遍
    var bad = this._check(val, col, ctx.node.row);
    if (bad) {
      this._edError(bad);
      return false;
    }
    this._ed = null;
    ctx.box.remove();
    this._dropLayer();
    if (ctx.ctl.destroy) {
      ctx.ctl.destroy();
    }
    if (!emit(this, 'beforechange', { row: ctx.node.row, field: col.field, value: val }, true)) {
      return false;
    }
    this._set(ctx.node, col, val);
    return true;
  };

  /**
   * 落值：写数据、记一步撤销、重画、发 `change`。
   * 格内提交与弹窗提交都走这里，撤销栈才不会两条路各记一半。
   * @param {Object} node 可视行
   * @param {Object} col 列
   * @param {*} val 新值
   * @returns {void}
   */
  Grid.prototype._set = function (node, col, val) {
    var from = node.row[col.field];
    node.row[col.field] = val;
    if (!sameVal(from, val)) {
      this._push({ row: node.row, field: col.field, from: from, to: val });
    }
    this.render(true);
    emit(this, 'change', { row: node.row, field: col.field, value: val, index: node.index });
  };

  /**
   * 记一步撤销。栈满就丢最旧的一条。
   * @param {Object} h 一条记录
   * @returns {void}
   */
  Grid.prototype._push = function (h) {
    var st = this._hist;
    if (!st.max) {
      return;
    }
    st.undo.push(h);
    if (st.undo.length > st.max) {
      st.undo.shift();
    }
    // 新改动一来，原来那条"重做"就作废：历史是一条线，不是岔路
    st.redo.length = 0;
    emit(this, 'history', this.history());
  };

  /**
   * 撤销栈现状（Tabulator 没有这个模块，是 grid 自己的扩展）。
   * @returns {{undo: number, redo: number}} 两个栈的深度
   */
  Grid.prototype.history = function () {
    return { undo: this._hist.undo.length, redo: this._hist.redo.length };
  };

  /**
   * 撤销一步（`Ctrl+Z`）。改回原值并把光标落回那一格，用户一眼能看见退到哪儿了。
   * @returns {boolean} 没得撤返回 false
   */
  Grid.prototype.undo = function () {
    if (this._ed) {
      this.cancel();
    }
    var h = this._hist.undo.pop();
    if (!h) {
      return false;
    }
    this._hist.redo.push(h);
    h.row[h.field] = h.from;
    this._back(h);
    emit(this, 'undo', { row: h.row, field: h.field, value: h.from });
    emit(this, 'change', { row: h.row, field: h.field, value: h.from, source: 'undo' });
    emit(this, 'history', this.history());
    return true;
  };

  /**
   * 重做一步（`Ctrl+Y` / `Ctrl+Shift+Z`）。
   * @returns {boolean} 没得重做返回 false
   */
  Grid.prototype.redo = function () {
    if (this._ed) {
      this.cancel();
    }
    var h = this._hist.redo.pop();
    if (!h) {
      return false;
    }
    this._hist.undo.push(h);
    h.row[h.field] = h.to;
    this._back(h);
    emit(this, 'redo', { row: h.row, field: h.field, value: h.to });
    emit(this, 'change', { row: h.row, field: h.field, value: h.to, source: 'redo' });
    emit(this, 'history', this.history());
    return true;
  };

  /**
   * 清空撤销栈（换数据时自动调，也可以自己调）。
   * @returns {Grid} this
   */
  Grid.prototype.clearHistory = function () {
    if (!this._hist) {
      return this;
    }
    this._hist.undo.length = 0;
    this._hist.redo.length = 0;
    emit(this, 'history', this.history());
    return this;
  };

  /**
   * 撤销 / 重做后重画，并把光标送回改过的那一格。
   * @param {Object} h 一条记录
   * @returns {void}
   */
  Grid.prototype._back = function (h) {
    this.render(true);
    var list = this._navCols();
    for (var i = 0; i < this.flat.length; i++) {
      if (this.flat[i].row === h.row) {
        var c = 0;
        for (var j = 0; j < list.length; j++) {
          if (list[j] === h.field) {
            c = j;
            break;
          }
        }
        this._aim(i, c);
        return;
      }
    }
  };

  /**
   * 当前选区。返回的是**归一化**的矩形（左上到右下），调用方不用管是从哪头拉的。
   * 没有选区返回 null。
   * @returns {{r1: number, c1: number, r2: number, c2: number}|null} 行列下标
   */
  Grid.prototype.getRange = function () {
    var a = this._rangeAnchor;
    var list = this._navCols();
    if (!a || !this._cursor || !this.flat.length || !list.length) {
      return null;
    }
    var maxR = this.flat.length - 1;
    var maxC = list.length - 1;
    var r = this.flat.indexOf(this._cursor);
    var c = this._ccIdx();
    if (r < 0 || c < 0) {
      return null;
    }
    return {
      r1: Math.min(a.r, r),
      c1: Math.min(a.c, c),
      r2: Math.min(Math.max(a.r, r), maxR),
      c2: Math.min(Math.max(a.c, c), maxC)
    };
  };

  /**
   * 收掉选区（光标留着，方便接着键盘走格）。
   * @returns {Grid} this
   */
  Grid.prototype.clearRange = function () {
    this._rangeAnchor = null;
    this._paintRange();
    return this;
  };

  /**
   * 全选单元格（`Ctrl+A`）。只选数据格，序号列与勾选列不算进来。
   * @returns {Grid} this
   */
  Grid.prototype.selectAllCells = function () {
    var list = this._navCols();
    if (!this.flat.length || !list.length) {
      return this;
    }
    this._rangeAnchor = { r: 0, c: 0 };
    this._aim(this.flat.length - 1, list.length - 1);
    return this;
  };

  /**
   * 上色：把落在选区里的格子挂上 `is-rng`。
   * 行池是复用的，所以每次重画都按当前行号与列号重算一遍，别指望上一次的类还在。
   * @returns {void}
   */
  Grid.prototype._paintRange = function () {
    var r = this.getRange();
    var list = this._navCols();
    var rowsEls = this.canvasEl.children;
    for (var i = 0; i < rowsEls.length; i++) {
      var el = rowsEls[i];
      var idx = Number(el.dataset.i);
      var onRow = !!r && idx >= r.r1 && idx <= r.r2;
      for (var j = 0; j < el.children.length; j++) {
        var td = el.children[j];
        var c = list.indexOf(td.dataset.f);
        td.classList.toggle('is-rng', onRow && c >= 0 && c >= r.c1 && c <= r.c2);
      }
    }
    this.host.classList.toggle('is-rnging', !!r);
    var sig = r ? [r.r1, r.c1, r.r2, r.c2].join(',') : '';
    if (sig !== this._rngSig) {
      this._rngSig = sig;
      emit(this, 'rangechange', { range: r });
    }
  };

  /**
   * 选区里的值（原值，不是格式化后的样子——复制出去要能粘回来）。
   * @returns {Array<Array<string>>} 二维数组
   */
  Grid.prototype.getRangeData = function () {
    var r = this.getRange();
    if (!r) {
      return [];
    }
    var list = this._navCols();
    var out = [];
    for (var i = r.r1; i <= r.r2; i++) {
      var node = this.flat[i];
      if (!node) {
        continue;
      }
      var line = [];
      for (var j = r.c1; j <= r.c2; j++) {
        var v = node.row[list[j]];
        line.push(v === null || v === undefined ? '' : (Array.isArray(v) ? v.join(',') : String(v)));
      }
      out.push(line);
    }
    return out;
  };

  /**
   * 复制选区（`Ctrl+C`），出的是制表符分列、换行分行的纯文本，粘到 Excel / V30 的表格里都认。
   * 先走异步剪贴板 API，被浏览器拦了退回 `execCommand`。
   * @returns {boolean} 没有选区返回 false
   */
  Grid.prototype.copyRange = function () {
    var data = this.getRangeData();
    if (!data.length) {
      return false;
    }
    var text = data.map(function (line) {
      return line.join('\t');
    }).join('\n');
    if (!emit(this, 'beforecopy', { text: text, data: data }, true)) {
      return false;
    }
    var self = this;
    var done = function (ok) {
      emit(self, 'copy', { text: text, data: data, ok: ok });
    };
    var nav = global.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      nav.clipboard.writeText(text).then(function () {
        done(true);
      }, function () {
        done(self._clipFallback(text));
      });
    } else {
      done(this._clipFallback(text));
    }
    return true;
  };

  /**
   * 老路子复制：临时塞一个透明 textarea，选中、执行、撤掉。
   * @param {string} text 文本
   * @returns {boolean} 成功返回 true
   */
  Grid.prototype._clipFallback = function (text) {
    var ta = UI.el('textarea', { class: 'yr-grid__clip' });
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    ta.remove();
    return ok;
  };

  /**
   * 剪贴板文本按列类型转成值。多选的下拉按逗号拆成数组，勾叉认 1/true/是。
   * @param {Object} col 列
   * @param {string} s 文本
   * @returns {*} 值
   */
  Grid.prototype._parseCell = function (col, s) {
    var kind = col.editor === true ? 'text' : col.editor;
    // 什么算数字列：列上写了 type: 'num'、用了数字类编辑器，或者格式化器本身就是数字
    // （金额 / 进度 / 星标）。这些列粘进来 "100" 得是数字 100，不然排序和格式化都会当成字符串
    var num = col.type === 'num' || kind === 'number' || kind === 'star' || kind === 'range' ||
      col.formatter === 'money' || col.formatter === 'progress' || col.formatter === 'star';
    if (num) {
      if (s === '') {
        return null;
      }
      var n = Number(s);
      return isNaN(n) ? s : n;
    }
    if (kind === 'tickCross') {
      return /^(1|true|y|yes|是|✓)$/i.test(s);
    }
    if (col.multiple || (col.editorParams && col.editorParams.multiple)) {
      return s === '' ? [] : s.split(',');
    }
    if (col.parse) {
      return col.parse(s);
    }
    return s;
  };

  /**
   * 粘贴：从选区左上角（没有选区就当前光标格）按行列铺开。
   * 序号列 / 勾选列 / `readOnly` 列跳过，每格各自过一遍校验，坏值单独跳过不让整块白粘。
   * @param {string} text 制表符分列、换行分行的文本
   * @returns {number} 真写进去的格数
   */
  Grid.prototype.paste = function (text) {
    if (!text) {
      return 0;
    }
    var self = this;
    var list = this._navCols();
    var r = this.getRange();
    var r0;
    var c0;
    if (r) {
      r0 = r.r1;
      c0 = r.c1;
    } else {
      r0 = this.flat.indexOf(this._cursor);
      c0 = this._ccIdx();
    }
    if (r0 < 0 || c0 < 0) {
      return 0;
    }
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    if (lines.length && lines[lines.length - 1] === '') {
      lines.pop();
    }
    if (!emit(this, 'beforepaste', { rows: lines.length, at: { r: r0, c: c0 } }, true)) {
      return 0;
    }
    var hit = [];
    for (var i = 0; i < lines.length; i++) {
      var node = this.flat[r0 + i];
      if (!node) {
        break;
      }
      var cells = lines[i].split('\t');
      for (var j = 0; j < cells.length; j++) {
        var field = list[c0 + j];
        var col = field ? this._col(field) : null;
        if (!col || col.readOnly || col._no || col._sel) {
          continue;
        }
        var val = this._parseCell(col, cells[j]);
        if (this._check(val, col, node.row)) {
          continue;
        }
        var from = node.row[field];
        if (sameVal(from, val)) {
          continue;
        }
        node.row[field] = val;
        this._push({ row: node.row, field: field, from: from, to: val });
        hit.push({ row: node.row, field: field, value: val });
      }
    }
    if (!hit.length) {
      return 0;
    }
    this.render(true);
    hit.forEach(function (c) {
      emit(self, 'change', { row: c.row, field: c.field, value: c.value, source: 'paste' });
    });
    emit(this, 'paste', { cells: hit, count: hit.length });
    return hit.length;
  };

  /**
   * 放弃编辑。
   * @returns {void}
   */
  Grid.prototype.cancel = function () {
    var ctx = this._ed;
    if (!ctx) {
      return;
    }
    this._ed = null;
    ctx.box.remove();
    this._dropLayer();
    if (ctx.ctl.destroy) {
      ctx.ctl.destroy();
    }
  };

  /**
   * 表头按下：过 5px 阈值才算拖列，没动就还是点排序。
   * @param {PointerEvent} e 事件
   * @param {Element} cell 表头格
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype._startColDrag = function (e, cell, col) {
    var self = this;
    if (e.button !== undefined && e.button !== 0) {
      return;
    }
    var x0 = e.clientX;
    var y0 = e.clientY;
    var on = false;
    var move = function (ev) {
      if (!on) {
        if (Math.abs(ev.clientX - x0) < 5 && Math.abs(ev.clientY - y0) < 5) {
          return;
        }
        on = true;
        cell.classList.add('is-moving');
      }
      self._markCol(ev, col);
    };
    var up = function (ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      cell.classList.remove('is-moving');
      var t = self._colDrop;
      self._colDrop = null;
      self._clearColMark();
      if (!on) {
        return;
      }
      // 拖完这一下浏览器还会补一个 click，短时间把排序压住
      self._noSortUntil = Date.now() + 300;
      self._dropCol(col, t);
      ev.preventDefault();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };

  /**
   * 拖列途中标落点：落点列左半边插前面，右半边插后面。
   * @param {PointerEvent} ev 事件
   * @param {Object} col 正在拖的列
   * @returns {void}
   */
  Grid.prototype._markCol = function (ev, col) {
    this._clearColMark();
    this._colDrop = null;
    var hit = document.elementFromPoint(ev.clientX, ev.clientY);
    var cell = hit && hit.closest ? hit.closest('.yr-grid__hc') : null;
    if (!cell || !cell.dataset.f || cell.dataset.f === col.field) {
      return;
    }
    var other = this._col(cell.dataset.f);
    if (!other || other._sel) {
      return;
    }
    var r = cell.getBoundingClientRect();
    // 物理右半边 vs 数组"排在后面"：LTR 下是一回事，RTL 下列从右往左排，
    // 视觉右半边恰好是数组**前面**。这里用异或一次算清，别在下游再翻。
    //（CSS 那边 is-drop-a/b 的指示条本来就按 inset-inline-start 写，会自己跟着走。）
    var after = (ev.clientX > r.left + r.width / 2) !== UI.util.isRtl(this.host);
    cell.classList.add(after ? 'is-drop-b' : 'is-drop-a');
    this._colDrop = { col: other, after: after };
  };

  /**
   * 清落点标记。
   * @returns {void}
   */
  Grid.prototype._clearColMark = function () {
    UI.$$('.yr-grid__hc.is-drop-a, .yr-grid__hc.is-drop-b', this.innerEl).forEach(function (c) {
      c.classList.remove('is-drop-a', 'is-drop-b');
    });
  };

  /**
   * 找列在表头树里的节点。
   * @param {Object} col 列
   * @returns {Object|null} 表头节点
   */
  Grid.prototype._hnode = function (col) {
    var hit = null;
    var walk = function (nodes) {
      nodes.forEach(function (n) {
        if (hit) {
          return;
        }
        if (n.leaf && n.col === col) {
          hit = n;
        } else if (!n.leaf) {
          walk(n.kids);
        }
      });
    };
    walk(this.head);
    return hit;
  };

  /**
   * 列所在的那层兄弟数组（分组表头就是组内的 kids）。
   * @param {Object} col 列
   * @returns {Array|null} 兄弟数组
   */
  Grid.prototype._sibs = function (col) {
    var node = this._hnode(col);
    var hit = null;
    var walk = function (nodes) {
      if (hit) {
        return;
      }
      if (nodes.indexOf(node) >= 0) {
        hit = nodes;
        return;
      }
      nodes.forEach(function (n) {
        if (!n.leaf && !hit) {
          walk(n.kids);
        }
      });
    };
    if (node) {
      walk(this.head);
    }
    return hit;
  };

  /**
   * 按表头顺序重排叶子列：宽度、固定偏移、每行格子的顺序都吃这个数组。
   * @returns {void}
   */
  Grid.prototype._reindexCols = function () {
    var leaves = [];
    var walk = function (nodes) {
      nodes.forEach(function (n) {
        if (n.leaf) {
          n.col._i = leaves.length;
          leaves.push(n.col);
        } else {
          walk(n.kids);
        }
      });
    };
    walk(this.head);
    this.cols = leaves;
  };

  /**
   * 松手换位。只允许同组内换，跨组会把分组表头的跨度打烂。
   * @param {Object} col 拖的列
   * @param {Object} t 落点 {col, after}
   * @returns {void}
   */
  Grid.prototype._dropCol = function (col, t) {
    if (!t || !t.col || t.col === col) {
      return;
    }
    var src = this._hnode(col);
    var dst = this._hnode(t.col);
    var sibs = this._sibs(col);
    // 固定列跟非固定列混着排，sticky 吸附就没法算偏移了，直接不许换
    if (!src || !dst || !sibs || this._sibs(t.col) !== sibs || !!col.frozen !== !!t.col.frozen) {
      if (!this._rgWarned && global.console) {
        this._rgWarned = true;
        UI.ext('log@1')('warn', 'grid：列拖拽只支持同组内、同类列（固定/非固定）之间换位，已忽略');
      }
      return;
    }
    sibs.splice(sibs.indexOf(src), 1);
    var at = sibs.indexOf(dst) + (t.after ? 1 : 0);
    sibs.splice(at, 0, src);
    this._reindexCols();
    this._renderHead();
    if (this.filterEl) {
      this._renderFilter();
    }
    this._applyWidths();
    this.render(true);
    this._savePrefs();
    emit(this, 'colmove', { field: col.field, to: at });
  };

  /**
   * 行按下：竖着过 6px 才算拖行。排序开着就不接（拖完会被排序覆盖，白拖）。
   * @param {PointerEvent} e 事件
   * @param {Element} el 行元素
   * @param {Object} node 可视行
   * @returns {void}
   */
  Grid.prototype._startRowDrag = function (e, el, node, ready) {
    var self = this;
    var idx0 = this.flat.indexOf(node);
    if (idx0 < 0) {
      return;
    }
    // 按住就开始拖：不压住默认行为的话，浏览器会一边拖一边拉出一片文字选区，整片字变色看着像框选
    if (e.cancelable) {
      e.preventDefault();
    }
    var sel = global.getSelection ? global.getSelection() : null;
    if (sel && sel.rangeCount) {
      sel.removeAllRanges();
    }
    if (this._sort.length) {
      if (!this._rdWarned && global.console) {
        this._rdWarned = true;
        UI.ext('log@1')('warn', 'grid：有排序时不允许拖行，顺序会被排序覆盖，先取消排序再拖');
      }
      return;
    }
    var y0 = e.clientY;
    var on = !!ready;
    var to = -1;
    // 拖影挂在指针下方半行：落点线就在指针那一行缝上，落在拖影上沿之外，
    // 不会被手里那行压住，也不会横穿行里的数字
    var dy = -this.o.rowHeight / 2;
    var begin = function () {
      on = true;
      el.classList.add('is-drag');
      // 拖影：把这一行原样克隆一份跟着指针走。
      // 行本体留在原位淡着当占位——只淡出不动，指针一走就不知道手里抓的是哪行
      var cr = el.getBoundingClientRect();
      var cp = el.cloneNode(true);
      cp.classList.remove('is-drag', 'is-cur');
      cp.style.transform = '';
      var fz = cp.querySelectorAll('.yr-grid__td.is-frozen');
      for (var i = 0; i < fz.length; i++) {
        fz[i].classList.remove('is-frozen');
        fz[i].style.insetInlineStart = '';
        fz[i].style.insetInlineEnd = '';
      }
      var layer = UI.el('div', { class: 'yr-grid__draglayer', 'aria-hidden': 'true' });
      var gh = UI.el('div', { class: 'yr-grid__ghost' });
      gh.style.top = cr.top + 'px';
      gh.style.left = cr.left + 'px';
      gh.style.width = Math.min(cr.width, document.documentElement.clientWidth - cr.left) + 'px';
      gh.style.height = cr.height + 'px';
      gh.appendChild(cp);
      // 落点线跟拖影同层、后插入：永远压在拖影上面，不会被手里那行盖住
      var line = UI.el('div', { class: 'yr-grid__dropline' });
      line.style.left = cr.left + 'px';
      line.style.width = gh.style.width;
      layer.appendChild(gh);
      layer.appendChild(line);
      document.body.appendChild(layer);
      self._dragLayer = layer;
      self._ghost = gh;
      self._dropLine = line;
      // ghost 的 top 已经落在行顶上了，后续位移从行顶起算
      self._ghostY = cr.top;
    };
    if (on) {
      // 按的是抓手：不用过阈值，按住就算在拖
      begin();
    }
    // 拖影跟着指针，改 transform 不改 top，别让每一帧都重排
    var follow = function (cy) {
      if (self._ghost) {
        self._ghost.style.transform = 'translateY(' + (cy - dy - self._ghostY) + 'px)';
      }
    };
    var move = function (ev) {
      if (!on) {
        if (Math.abs(ev.clientY - y0) < 6) {
          return;
        }
        begin();
      }
      self._dragScroll(ev.clientY);
      // 自动滚会把行挪走，落点得在滚之后重算，否则线画在旧位置上
      to = self._rowAt(ev.clientY);
      if (self._dropLine) {
        var cr2 = self.canvasEl.getBoundingClientRect();
        self._dropLine.style.top = (cr2.top + to * self.o.rowHeight) + 'px';
      }
      follow(ev.clientY);
      if (on) {
        ev.preventDefault();
      }
    };
    var up = function () {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      el.classList.remove('is-drag');
      if (self._dragLayer) {
        self._dragLayer.remove();
        self._dragLayer = null;
      }
      self._ghost = null;
      self._dropLine = null;
      if (!on) {
        return;
      }
      // 松手后还会补一个 click，短时间压住，别顺手把点击行也做了
      self._noClickUntil = Date.now() + 300;
      self._moveRow(idx0, to);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };

  /**
   * 指针落在第几行（取到 `flat.length` 表示插到末尾）。
   * @param {number} clientY 指针 Y
   * @returns {number} 行序号
   */
  Grid.prototype._rowAt = function (clientY) {
    // 拿一条已经渲染出来的行当尺子：行顶减掉它自己的序号，就是"第 0 行的顶"。
    // 表头高、过滤行高、canvas 偏移这些都不用猜，猜哪种都会偏小半行，落点线就不跟手了
    var i;
    var el = this.canvasEl.querySelector('.yr-grid__row[data-i]');
    if (el && el.dataset.i !== undefined) {
      var i0 = Number(el.dataset.i);
      var top = el.getBoundingClientRect().top - i0 * this.o.rowHeight;
      i = Math.round((clientY - top) / this.o.rowHeight);
    } else {
      var r = this.scrollEl.getBoundingClientRect();
      i = Math.round((clientY - r.top) / this.o.rowHeight);
    }
    return Math.max(0, Math.min(this.flat.length, i));
  };

  /**
   * 拖到上下边缘自动滚，不滚的话长表根本拖不到远处。
   * @param {number} clientY 指针 Y
   * @returns {void}
   */
  Grid.prototype._dragScroll = function (clientY) {
    var r = this.scrollEl.getBoundingClientRect();
    // scrollEl 就是数据区本身（表头在它外面），指针出了这个框才滚。
    // 早先按"框顶 + 表头高"算，等于把表头算了两遍，指针还在数据区里表格就自己滚一行，落点跟着飘
    if (clientY < r.top) {
      this.scrollEl.scrollTop -= this.o.rowHeight;
    } else if (clientY > r.bottom) {
      this.scrollEl.scrollTop += this.o.rowHeight;
    }
  };

  /**
   * 找一行所在的兄弟数组（树形行按 children 逐层找）。
   * @param {Object} row 行数据
   * @returns {Object|null} {list, i}
   */
  Grid.prototype._sibArr = function (row) {
    var cf = this.o.tree ? (this.o.tree.children || 'children') : '';
    var walk = function (arr) {
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === row) {
          return { list: arr, i: i };
        }
        if (cf && arr[i][cf] && arr[i][cf].length) {
          var hit = walk(arr[i][cf]);
          if (hit) {
            return hit;
          }
        }
      }
      return null;
    };
    return walk(this.rows);
  };

  /**
   * 落到新位置。只动本层的兄弟数组，跨层等于把行塞进别人的孩子里，层级会烂。
   * @param {number} from 源行序号
   * @param {number} to 落点行序号
   * @returns {void}
   */
  Grid.prototype._moveRow = function (from, to) {
    var node = this.flat[from];
    if (!node || to < 0) {
      return;
    }
    var a = this._sibArr(node.row);
    if (!a) {
      return;
    }
    var anchor = to < this.flat.length ? this.flat[to] : null;
    var b = anchor ? this._sibArr(anchor.row) : null;
    if (b && b.list !== a.list) {
      if (!this._rdWarned2 && global.console) {
        this._rdWarned2 = true;
        UI.ext('log@1')('warn', 'grid：行拖拽只支持同一层内换位，跨层的父子关系没有拖拽定义，已忽略');
      }
      return;
    }
    var at = b ? b.i : a.list.length;
    if (at === a.i || at === a.i + 1) {
      return;
    }
    if (!emit(this, 'beforemove', { row: node.row, from: a.i, to: at }, true)) {
      return;
    }
    a.list.splice(a.i, 1);
    a.list.splice(at > a.i ? at - 1 : at, 0, node.row);
    this._process();
    emit(this, 'rowmove', { row: node.row, from: from, to: to });
  };

  /**
   * 拖列宽。指针算差值，收手才落盘（开了 `storageKey` 才存）。
   * @param {PointerEvent} e 事件
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype._startResize = function (e, col) {
    var self = this;
    e.preventDefault();
    e.stopPropagation();
    var x0 = e.clientX;
    var w0 = col._w;
    var dir = UI.util.isRtl(this.host) ? -1 : 1;
    var move = function (ev) {
      col._w = Math.max(col.minWidth || MINW, Math.round(w0 + (ev.clientX - x0) * dir));
      self._applyWidths();
      self._renderRows(true);
    };
    var up = function () {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      self._savePrefs();
      emit(self, 'resize', { field: col.field, width: col._w });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };

  /**
   * 双击自适应：量表头文字与当前页里最长的那格。
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype._autoFit = function (col) {
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    var head = this.headEl.querySelector('.yr-grid__hc[data-f="' + col.field + '"]');
    var st = head ? getComputedStyle(head) : null;
    ctx.font = st ? (st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily) : '14px sans-serif';
    var w = ctx.measureText(col.title || '').width;
    var self = this;
    this.flat.forEach(function (n) {
      w = Math.max(w, ctx.measureText(self._text(col, n.row)).width);
    });
    col._w = Math.max(col.minWidth || MINW, Math.ceil(w) + 32 + (this.o.tree ? 24 : 0));
    this._applyWidths();
    this._renderRows(true);
    this._savePrefs();
    emit(this, 'resize', { field: col.field, width: col._w });
  };

  /**
   * 列偏好落盘（宽、序、藏三样一起，只在给了 `storageKey` 时存，默认关）。
   * 老格式是纯 `{ field: width }`，读的时候按"值是不是数字"分流，升级一次不会把列宽全丢。
   * @returns {void}
   */
  Grid.prototype._savePrefs = function () {
    if (!this.o.storageKey) {
      return;
    }
    var w = {};
    var order = [];
    this.cols.forEach(function (c) {
      if (c._sel || c._no) {
        return;
      }
      w[c.field] = Math.round(c._w);
      order.push(c.field);
    });
    var out = { v: 2, w: w, o: order, h: Array.from(this._hidden) };
    try {
      localStorage.setItem('yrui.grid.' + this.o.storageKey, JSON.stringify(out)); // yr-style-ok JS09 列偏好只走本地
    } catch (e) {
      return;
    }
  };

  /**
   * 读列偏好（宽、序、藏）。必须在 `_buildCols()` 之前调——藏着的列压根不该进列树。
   * @returns {void}
   */
  Grid.prototype._readPrefs = function () {
    var self = this;
    if (!this.o.storageKey) {
      return;
    }
    var raw = null;
    try {
      raw = localStorage.getItem('yrui.grid.' + this.o.storageKey); // yr-style-ok JS09 列偏好只走本地
    } catch (e) {
      return;
    }
    if (!raw) {
      return;
    }
    var obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      return;
    }
    if (!obj || typeof obj !== 'object') {
      return;
    }
    // v2 之前只存 { field: width }：按"有 v 字段"分流，老用户升级不会丢列宽
    this._pref = obj.v === 2
      ? { w: obj.w || {}, o: obj.o || [], h: obj.h || [] }
      : { w: obj, o: [], h: [] };
    (this._pref.h || []).forEach(function (f) {
      if (typeof f === 'string') {
        self._hidden.add(f);
      }
    });
  };

  /**
   * 应用列偏好：宽度、同组内的列序。列序只在"整层都是可排的叶子"时动，
   * 分组层整层不动——换组的跨度结构保住，只换组内的先后。
   * @returns {void}
   */
  Grid.prototype._applyPrefs = function () {
    var self = this;
    this.cols.forEach(function (c) {
      var w = self._pref.w[c.field];
      if (w) {
        c._w = Math.max(c.minWidth || MINW, Number(w) || c._w);
      }
    });
    var rank = new Map();
    (this._pref.o || []).forEach(function (f, i) {
      rank.set(f, i);
    });
    if (!rank.size) {
      return;
    }
    var walk = function (nodes) {
      nodes.forEach(function (n) {
        if (!n.leaf) {
          walk(n.kids);
        }
      });
      var movable = [];
      nodes.forEach(function (n) {
        if (n.leaf && rank.has(n.col.field)) {
          movable.push(n);
        }
      });
      if (movable.length < 2) {
        return;
      }
      movable.sort(function (a, b) {
        return rank.get(a.col.field) - rank.get(b.col.field);
      });
      var k = 0;
      nodes.forEach(function (n, i) {
        if (n.leaf && rank.has(n.col.field)) {
          nodes[i] = movable[k];
          k += 1;
        }
      });
    };
    walk(this.head);
    this._reindexCols();
  };

  /**
   * 藏一列（序号列与勾选列不参与）。最后一列不许藏——全藏光表头成一条空带。
   * @param {string} field 字段
   * @returns {Grid} this
   */
  Grid.prototype.hideColumn = function (field) {
    var hit = false;
    this.cols.forEach(function (c) {
      if (c.field === field && !c._sel && !c._no) {
        hit = true;
      }
    });
    if (!hit || this.cols.length <= 1) {
      return this;
    }
    this._hidden.add(field);
    this._rebuildCols();
    this._savePrefs();
    emit(this, 'columnhide', { field: field });
    return this;
  };

  /**
   * 放开一列。
   * @param {string} field 字段
   * @returns {Grid} this
   */
  Grid.prototype.showColumn = function (field) {
    if (!this._hidden.has(field)) {
      return this;
    }
    this._hidden.delete(field);
    this._rebuildCols();
    this._savePrefs();
    emit(this, 'columnshow', { field: field });
    return this;
  };

  /**
   * 现在看得见的数据列（序号列与勾选列不算）。
   * @returns {Array<string>} 字段名
   */
  Grid.prototype.getVisibleCols = function () {
    return this.cols.filter(function (c) {
      return !c._sel && !c._no;
    }).map(function (c) {
      return c.field;
    });
  };

  /**
   * 藏/放列之后重建：列树、表头、筛选行、宽度、行格子全要跟着换。
   * 宽度先存一份——`_buildCols` 会把 `_w` 重置回列定义里的初值。
   * @returns {void}
   */
  Grid.prototype._rebuildCols = function () {
    var keep = {};
    this.cols.forEach(function (c) {
      keep[c.field] = c._w;
    });
    this._buildCols();
    this.cols.forEach(function (c) {
      if (keep[c.field]) {
        c._w = keep[c.field];
      }
    });
    this._renderHead();
    if (this.filterEl) {
      this._renderFilter();
    }
    this._applyWidths();
    this.render(true);
  };

  /**
   * 表头右键菜单：升序、降序、自适应宽度、隐藏本列、清除排序。
   * 要 `menu` 控件（`@dep` 里写着）；包里没装就静默不弹，排序与拖宽照常。
   *
   * 弹之前先发一个**可取消**的 `colmenu`（detail 带 `field`）：业务页要在自己表头上
   * 挂右键菜单，监听它 `preventDefault()` 就能完全接管，不必把 `colMenu` 整张表关掉。
   * @param {MouseEvent} e 事件
   * @param {Object} col 列
   * @returns {void}
   * @fires Grid#colmenu
   */
  Grid.prototype._colMenu = function (e, col) {
    var Menu = UI.menu;
    var o = this.o;
    if (!o.colMenu || col._no || col._sel) {
      return;
    }
    if (!Menu) {
      if (!this._menuWarned && global.console) {
        this._menuWarned = true;
        UI.ext('log@1')('warn', 'grid：列菜单要 menu 控件，当前包里没有——右键不弹，排序与拖宽照常');
      }
      return;
    }
    if (!emit(this, 'colmenu', { field: col.field, col: col }, true)) {
      return;
    }
    e.preventDefault();
    var self = this;
    var cur = null;
    this._sort.forEach(function (s) {
      if (s.field === col.field) {
        cur = s.dir;
      }
    });
    var title = col.title || col.field;
    var items = [
      { id: 'asc', text: (cur === 'asc' ? '✓ ' : '') + '按「' + title + '」升序' },
      { id: 'desc', text: (cur === 'desc' ? '✓ ' : '') + '按「' + title + '」降序' },
      { divider: true },
      { id: 'fit', text: '自适应本列宽度' },
      { id: 'hide', text: '隐藏本列' },
      { divider: true },
      { id: 'nosort', text: '清除排序', disabled: !this._sort.length }
    ];
    if (!this._menu) {
      this._menu = new Menu({ items: items });
      // 菜单选中的载荷在 detail 里（CustomEvent），不是事件对象自己的属性
      this._menu.on('select', function (ev) {
        self._menuPick((ev.detail || {}).id);
      });
    } else {
      this._menu.setItems(items);
    }
    // 菜单只有一个实例，点的是哪一列得记在实例上——闭包里抓 col 会一直用第一次那一列
    this._menuCol = col;
    this._menu.openAt(e.clientX, e.clientY);
  };

  /**
   * 列菜单的落点。
   * @param {string} id 菜单项 id
   * @returns {void}
   */
  Grid.prototype._menuPick = function (id) {
    var col = this._menuCol;
    if (!col) {
      return;
    }
    if (id === 'asc') {
      this.sort(col.field, 'asc');
    } else if (id === 'desc') {
      this.sort(col.field, 'desc');
    } else if (id === 'fit') {
      this._autoFit(col);
    } else if (id === 'hide') {
      this.hideColumn(col.field);
    } else if (id === 'nosort') {
      this.clearSort();
    }
  };

  /**
   * 上移一行（同一层内换到前一个位置），跟拖动共用落库逻辑。
   * @param {Object} row 行数据
   * @returns {Grid} this
   */
  Grid.prototype.moveUp = function (row) {
    return this._moveBy(row, -1);
  };

  /**
   * 下移一行。
   * @param {Object} row 行数据
   * @returns {Grid} this
   */
  Grid.prototype.moveDown = function (row) {
    return this._moveBy(row, 1);
  };

  /**
   * 按方向挪一行。到头上就不动，不绕回去。
   * @param {Object} row 行数据
   * @param {number} dir -1 上移 / 1 下移
   * @returns {Grid} this
   */
  Grid.prototype._moveBy = function (row, dir) {
    var a = this._sibArr(row);
    if (!a) {
      return this;
    }
    var j = a.i + dir;
    if (j < 0 || j >= a.list.length) {
      return this;
    }
    if (!emit(this, 'beforemove', { row: row, from: a.i, to: j }, true)) {
      return this;
    }
    a.list.splice(a.i, 1);
    a.list.splice(j, 0, row);
    this._process();
    emit(this, 'rowmove', { row: row, from: a.i, to: j });
    return this;
  };

  /**
   * 换选择模式。`_sel` 列的进出只重建表头与行，不 destroy 整表（重建会闪一帧）。
   * @param {string} mode none / single / multi / cbx
   * @returns {Grid} this
   */
  Grid.prototype.setSelectable = function (mode) {
    if (['none', 'single', 'multi', 'cbx'].indexOf(mode) < 0 || mode === this.o.selectable) {
      return this;
    }
    var keep = {};
    this.cols.forEach(function (c) {
      keep[c.field] = c._w;
    });
    this.o.selectable = mode;
    this._sel.clear();
    this._selVer += 1;
    this._buildCols();
    this.cols.forEach(function (c) {
      if (keep[c.field]) {
        c._w = keep[c.field];
      }
    });
    this._renderHead();
    if (this.filterEl) {
      this._renderFilter();
    }
    this._applyWidths();
    this.render(true);
    return this;
  };

  /**
   * 取行包装件（对齐 Tabulator 的 RowComponent 常用面），方便旧代码平移过来。
   * @returns {Array<Object>} 行包装件
   */
  Grid.prototype.getRows = function () {
    var self = this;
    return this.flat.map(function (n) {
      return self._rc(n);
    });
  };

  /**
   * 造一个行包装件。
   * @param {Object} node 可视行
   * @returns {Object} 包装件
   */
  Grid.prototype._rc = function (node) {
    var self = this;
    var rc = {
      getData: function () {
        return node.row;
      },
      getIndex: function () {
        return node.k;
      },
      getPosition: function () {
        return node.index + 1;
      },
      isSelected: function () {
        return self._sel.has(node.k);
      },
      select: function () {
        self._selSet(node, true);
        return rc;
      },
      deselect: function () {
        self._selSet(node, false);
        return rc;
      },
      toggleSelect: function () {
        self._selSet(node, !self._sel.has(node.k));
        return rc;
      }
    };
    return rc;
  };

  /**
   * 直接改某行选中态，不管选择模式（给 API 用）。
   * @param {Object} node 可视行
   * @param {boolean} on 选中 / 取消
   * @returns {void}
   */
  Grid.prototype._selSet = function (node, on) {
    if (on) {
      this._sel.add(node.k);
    } else {
      this._sel.delete(node.k);
    }
    this._selVer += 1;
    this.render(true);
    emit(this, 'select', { rows: this.getSelected() });
  };

  /**
   * 按主键 / 行对象 / 序号找可视行。
   * @param {*} v 主键、行对象或序号
   * @returns {Object|null} 可视行
   */
  Grid.prototype._findNode = function (v) {
    for (var i = 0; i < this.flat.length; i++) {
      var n = this.flat[i];
      if (n.row === v || n.k === String(v) || (typeof v === 'number' && n.index === v)) {
        return n;
      }
    }
    return null;
  };

  /**
   * 选中一行（Tabulator 同名 API）。
   * @param {*} v 主键 / 行对象 / 序号
   * @returns {Grid} this
   */
  Grid.prototype.selectRow = function (v) {
    var n = this._findNode(v);
    if (n) {
      this._selSet(n, true);
    }
    return this;
  };

  /**
   * 取消一行选中。
   * @param {*} v 主键 / 行对象 / 序号
   * @returns {Grid} this
   */
  Grid.prototype.deselectRow = function (v) {
    var n = this._findNode(v);
    if (n) {
      this._selSet(n, false);
    }
    return this;
  };

  /**
   * 取列包装件（`getDefinition` / `getWidth` / `setWidth`），对齐 Tabulator 的常用面。
   * @param {string} f 字段名
   * @returns {Object|null} 列包装件
   */
  Grid.prototype.getColumn = function (f) {
    var self = this;
    var col = this._col(f);
    if (!col) {
      return null;
    }
    return {
      getDefinition: function () {
        return col;
      },
      getField: function () {
        return col.field;
      },
      getWidth: function () {
        return col._rw;
      },
      setWidth: function (w) {
        col._w = Math.max(col.minWidth || MINW, Number(w) || col._w);
        self._applyWidths();
        self._renderRows(true);
        return this;
      }
    };
  };

  /**
   * 重画（对齐 Tabulator 的 `redraw()`）。
   * @param {boolean} [full] 是否强制重填单元格
   * @returns {Grid} this
   */
  Grid.prototype.redraw = function (full) {
    this.render(!!full);
    return this;
  };

  /**
   * 滚到第几行（按可视行序号）。
   * @param {number} i 行序号
   * @returns {Grid} this
   */
  Grid.prototype.scrollTo = function (i) {
    var n = Math.max(0, Math.min(i | 0, this.flat.length - 1));
    var node = this.flat[n];
    // 分组时屏幕上的位置按渲染序列算，flat 序号不等于第几行
    var di = node && this._dispAt ? this._dispAt.get(node) : undefined;
    var top = (di === undefined ? n : di) * this.o.rowHeight;
    this.scrollEl.scrollTop = top;
    this._renderRows(true);
    return this;
  };

  /**
   * 加监听。
   * @param {string} type 事件名
   * @param {Function} fn 处理函数
   * @returns {Grid} this
   */
  Grid.prototype.on = function (type, fn) {
    this.host.addEventListener('yr:' + type, fn);
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Grid.prototype.destroy = function () {
    this.cancel();
    // 冒烟测试里出现过"拖到一半控件被销毁"，拖拽层挂在 body 上不会跟着宿主一起消失，得自己收
    if (this._dragLayer) {
      this._dragLayer.remove();
      this._dragLayer = null;
      this._ghost = null;
      this._dropLine = null;
    }
    if (this._ro) {
      this._ro.disconnect();
    }
    if (this._progTimer) {
      clearTimeout(this._progTimer);
      this._progTimer = 0;
    }
    this._pool = [];
    this.host.classList.remove('yr-grid');
    this.host.replaceChildren();
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Grid.describe = function () {
    return [
      { name: 'columns', type: 'array', required: true, desc: '列定义，children 为分组表头；列可给 editor / validator' },
      { name: 'height', type: 'string', required: false, desc: '高度，默认 100%' },
      { name: 'rowHeight', type: 'number', required: false, desc: '行高，默认 32' },
      { name: 'selectable', type: 'string', required: false, desc: 'none / single / multi，默认 none' },
      { name: 'rowKey', type: 'string', required: false, desc: '行主键字段，跨页选行必须给' },
      { name: 'paging', type: 'object', required: false, desc: '{size, sizes}，底部挂 pagebar' },
      { name: 'data', type: 'object', required: false, desc: '{load(params)} 走服务端；也可直接给数组' },
      { name: 'tree', type: 'object', required: false, desc: '{children, hasChildren, load(row)}' },
      { name: 'filterRow', type: 'boolean', required: false, desc: '列内过滤行，默认关' },
      { name: 'reorder', type: 'boolean', required: false, desc: '表头拖拽换列序，默认开；只支持同组内换' },
      { name: 'rowDrag', type: 'boolean', required: false, desc: '拖行重排，默认关；排序态下不接' },
      { name: 'rowNo', type: 'boolean', required: false, desc: '序号列（跨页连续），默认开' },
      { name: 'colLetter', type: 'boolean', required: false, desc: '表头列字母 A/B/C，默认关' },
      { name: 'dupKey', type: 'string', required: false, desc: '标重复的字段名，值出现多次就标红' },
      { name: 'storageKey', type: 'string', required: false, desc: '列偏好持久化键名（宽、序、藏），默认关' },
      { name: 'colMenu', type: 'boolean', required: false, desc: '右键表头出列菜单，默认开；要 menu 控件' },
      { name: 'tooltips', type: 'boolean', required: false, desc: '格子被截断时补悬浮提示（默认开）；列上可给 tooltip / headerTooltip 覆盖' },
      { name: 'ajaxURL', type: 'string', required: false, desc: '数据地址（字符串或函数），给了就跑远程，内部等价于 data.load' },
      { name: 'ajaxParams', type: 'object', required: false, desc: '固定查询参数，拼在地址后面' },
      { name: 'ajaxConfig', type: 'object', required: false,
        desc: '{method, headers, body, credentials}，非 GET 时参数走 body' },
      { name: 'ajaxResponse', type: 'function', required: false,
        desc: 'function(url, params, res)：自己把响应解成行数组或 {rows, total}' },
      { name: 'ajaxRequestFunc', type: 'function', required: false,
        desc: 'function(url, config, params)：换掉默认请求，返回 Promise' },
      { name: 'ajaxRequesting', type: 'function', required: false,
        desc: 'function(url, params)：发请求前的钩子' },
      { name: 'paginationDataSent', type: 'object', required: false,
        desc: '远程分页的参数名映射 {page, size, sorters, filters, q}' },
      { name: 'paginationDataReceived', type: 'object', required: false,
        desc: '远程分页的响应字段映射 {data, total, lastPage}' },
      { name: 'progressiveLoad', type: 'string', required: false,
        desc: '"scroll" 滚到底自动接一页 / "load" 点底部按钮接；空串关闭，与 paging 互斥' },
      { name: 'progressiveLoadDelay', type: 'number', required: false,
        desc: '滚动模式的防抖毫秒数（默认 0）' },
      { name: 'progressiveLoadScrollMargin', type: 'number', required: false,
        desc: '离底部还有多少像素就提前接（默认一个视口高）' }
    ];
  };

  UI.define('grid', Grid, {
    title: '数据表格',
    group: '表格',
    layout: { mode: 'block', minW: 240, minH: 160, resizable: ['w', 'h'] },
    defs: {
      columns: [], height: '100%', rowHeight: 32, selectable: 'none', rowKey: '',
      paging: null, data: null, tree: null, filterRow: false, reorder: true,
      rowDrag: false, rowNo: true, colLetter: false, dupKey: '', storageKey: '', colMenu: true,
      tooltips: true, ajaxURL: '', ajaxParams: null, ajaxConfig: null, ajaxResponse: null,
      ajaxRequestFunc: null, ajaxRequesting: null, paginationDataSent: null, paginationDataReceived: null,
      progressiveLoad: '', progressiveLoadDelay: 0, progressiveLoadScrollMargin: 0
    },
    events: [{ key: 'rowclick', label: '点行' }, { key: 'select', label: '选择改变' }, { key: 'sort', label: '排序' },
      { key: 'change', label: '数据改变' }, { key: 'load', label: '数据加载' }, { key: 'rowmove', label: '拖行' },
      { key: 'colmove', label: '列移位' }, { key: 'resize', label: '列宽改变' },
      { key: 'columnhide', label: '藏列' }, { key: 'columnshow', label: '放列' },
      { key: 'colmenu', label: '表头右键（可拦）' },
      { key: 'dataLoading', label: '开始取数' }, { key: 'dataLoaded', label: '取数完成' },
      { key: 'dataLoadError', label: '取数失败' }]
  });

  UI.selfTest.extend('grid: 排序、选择、虚拟滚动', function () {
    var host = document.createElement('div');
    host.style.height = '240px';
    document.body.appendChild(host);
    var rows = [];
    for (var i = 0; i < 500; i++) {
      rows.push({ code: 'A-' + i, qty: 500 - i });
    }
    var g = new Grid(host, {
      columns: [
        { field: 'code', title: '编号', width: 120 },
        { field: 'qty', title: '数量', width: 90, editor: 'number' }
      ],
      selectable: 'multi',
      rowHeight: 30,
      data: rows
    });
    var domRows = host.querySelectorAll('.yr-grid__row').length;
    g.sort('qty', 'desc');
    var first = g.flat[0].row.qty;
    g.selectAll(true);
    var picked = g.getSelected().length;
    g.clearSelection();
    var left = g.getSelected().length;
    g.destroy();
    host.remove();
    if (domRows > 60 || first !== 500 || picked !== 500 || left !== 0) {
      throw new Error('表格不对：DOM ' + domRows + ' 行 / 首行 ' + first + ' / 选中 ' + picked + ' / 清后 ' + left);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);