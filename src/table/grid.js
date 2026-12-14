/*!
 * yrui · grid
 * @control     grid
 * @name        数据表格
 * @group       表格
 * @dep         core,util,skin,input,combo,date
 * @size-budget 24.5 5.3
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
      flex: true,
      storageKey: '',
      maxRender: 300,
      maxRows: 200000
    }, opts || {});
    if (!this.o.columns.length) {
      throw new Error('[YRUI] grid 至少要一列');
    }
    // 树形行不能分页：父在第一页、子被切到第二页，层级就断了。
    // 这条不交给调用方自觉，配了就忽略并说清楚。
    if (this.o.tree && this.o.paging) {
      this.o.paging = null;
      if (global.console) {
        global.console.warn('[YRUI] grid：树形行不支持分页，已忽略 paging（树按需展开，分页会把父子拆开）');
      }
    }
    this._seq = SEQ();
    this._kid = 0;
    this._kmap = new WeakMap();
    this._sel = new Set();
    this._open = new Set();
    this._filters = {};
    this._q = '';
    this._sort = [];
    this._page = 1;
    this._size = this.o.paging ? (this.o.paging.size || 20) : 0;
    this._total = 0;
    this._st = 'ready';
    this._pool = [];
    this._start = 0;
    this._wgen = 0;
    this._selVer = 0;
    this.rows = [];
    this.flat = [];
    this._buildCols();
    this._loadWidths();
    this.mount();
    this._bind();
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
    var ev = new CustomEvent('yr:' + type, {
      detail: Object.assign({ target: self, type: type }, data || {}),
      bubbles: true,
      cancelable: !!cancelable
    });
    self.host.dispatchEvent(ev);
    return !ev.defaultPrevented;
  }

  /**
   * 解析列定义：叶子列进 `this.cols`，表头树进 `this.head`，顺手算最大层数。
   * @returns {void}
   */
  Grid.prototype._buildCols = function () {
    var leaves = [];
    var maxDepth = 1;
    var walk = function (list, depth) {
      var nodes = [];
      var span = 0;
      list.forEach(function (c) {
        if (c.children && c.children.length) {
          var sub = walk(c.children, depth + 1);
          nodes.push({ title: c.title, depth: depth, kids: sub.nodes, span: sub.span, group: true });
          span += sub.span;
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
    cell.appendChild(UI.el('span', { class: 'yr-grid__ht', text: col.title || '' }));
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
      self.sort(col.field, null, e.shiftKey);
    });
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
      if (col._sel) {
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
      var td = e.target.closest('.yr-grid__td');
      if (!td) {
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
      self._cursor = node;
      self.render(true);
      emit(self, 'rowclick', { row: node.row, field: td.dataset.f });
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
    this.host.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self._ed) {
        self.cancel();
      }
    });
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
   * @returns {void}
   */
  Grid.prototype._applyWidths = function () {
    var cw = this.scrollEl.clientWidth;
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
   * @param {Object} [params] 追加参数
   * @returns {Promise} 加载完成
   */
  Grid.prototype.reload = function (params) {
    var self = this;
    var src = this.o.data;
    if (!src || !src.load) {
      this._st = 'ready';
      this._process();
      return Promise.resolve(this);
    }
    this._st = 'loading';
    this._err = null;
    this.render(true);
    var p = Object.assign({
      page: this._page,
      size: this._size,
      sort: this._sort.slice(),
      filters: Object.assign({}, this._filters),
      q: this._q
    }, params || {});
    return Promise.resolve(src.load(p)).then(function (res) {
      self._st = 'ready';
      var list = Array.isArray(res) ? res : ((res && res.rows) || []);
      self.setData(list, Array.isArray(res) ? list.length : (res && res.total));
      return self;
    }).catch(function (err) {
      self._st = 'error';
      self._err = err;
      self.render(true);
      emit(self, 'error', { error: err });
      return self;
    });
  };

  /**
   * 整体换数据。
   * @param {Array} rows 行数组
   * @param {number} [total] 总条数（服务端分页用），不给按行数算
   * @returns {Grid} this
   */
  Grid.prototype.setData = function (rows, total) {
    this.rows = Array.isArray(rows) ? rows : [];
    if (this.rows.length > this.o.maxRows && global.console) {
      global.console.warn('[YRUI] grid：一次灌进 ' + this.rows.length + ' 行，超过 maxRows=' + this.o.maxRows +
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
    if (this._sort.length) {
      this._sortRows(list);
    }
    var base = list;
    if (!this.o.tree && this._size) {
      var from = (this._page - 1) * this._size;
      base = list.slice(from, from + this._size);
    }
    this.flat = this._flatten(base);
    this.flat.forEach(function (n, i) {
      n.index = i;
    });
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
   * 本地排序。树形行按兄弟节点排，层级不乱。
   * @param {Array} list 行
   * @returns {void}
   */
  Grid.prototype._sortRows = function (list) {
    var self = this;
    var cf = this.o.tree ? (this.o.tree.children || 'children') : '';
    var cmp = function (a, b) {
      for (var i = 0; i < self._sort.length; i++) {
        var s = self._sort[i];
        var x = a[s.field];
        var y = b[s.field];
        var r;
        if (typeof x === 'number' && typeof y === 'number') {
          r = x - y;
        } else {
          r = String(x === null || x === undefined ? '' : x)
            .localeCompare(String(y === null || y === undefined ? '' : y), 'zh-CN', { numeric: true });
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
      }
      emit(self, 'scroll', { top: self.scrollEl.scrollTop });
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
      this.canvasEl.replaceChildren();
      this._pool = [];
      this.canvasEl.style.height = '0px';
      this._stateBox(this.o.errorText + (this._err && this._err.message ? '：' + this._err.message : ''), true);
      return;
    }
    if (!this.flat.length) {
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
      if (global.console) {
        global.console.warn('[YRUI] grid：总高 ' + Math.round(h / 100000) / 10 + ' 万像素已超浏览器上限，' +
          '画布高度封顶。这个量级请走服务端分页，别一次性灌进前端。');
      }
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
    var n = this.flat.length;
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
        if (global.console) {
          global.console.warn('[YRUI] grid：可视区一次要铺 ' + (end - start) +
            ' 行，已按 maxRender=' + cap + ' 截住。给宿主一个明确高度（height 或 flex:1），别让它跟着内容长。');
        }
      }
    }
    this._syncPool(end - start);
    this._start = start;
    this._setCanvasHeight(n * rh);
    for (var i = 0; i < this._pool.length; i++) {
      var idx = start + i;
      var node = this.flat[idx];
      var el = this._pool[i];
      el.style.transform = 'translateY(' + (idx * rh) + 'px)';
      el.dataset.i = String(idx);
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
    el.classList.toggle('is-on', this._sel.has(node.k));
    el.classList.toggle('is-cur', !!this._cursor && this._cursor.k === node.k);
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
      td.appendChild(UI.el('span', { class: 'yr-grid__tv', text: self._text(col, row, node) }));
      el.appendChild(td);
    });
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
   * 一格显示什么文本：格式化函数优先，其次数字格式化，最后原样。
   * @param {Object} col 列
   * @param {Object} row 行
   * @returns {string} 文本
   */
  Grid.prototype._text = function (col, row) {
    var v = row[col.field];
    var t;
    if (col.formatter) {
      t = col.formatter(v, row, col);
    } else if (v === null || v === undefined) {
      t = '';
    } else if (col.type === 'num' && util.fmtNum) {
      t = util.fmtNum(v, col.numOpts);
    } else {
      t = String(v);
    }
    return t === undefined || t === null ? '' : String(t);
  };

  /**
   * 树形缩进挂哪一列（`column.tree: true`，没标就第一列）。
   * @returns {Object} 列
   */
  Grid.prototype._treeCol = function () {
    for (var i = 0; i < this.cols.length; i++) {
      if (this.cols[i].tree) {
        return this.cols[i];
      }
    }
    return this.cols[this.o.selectable !== 'none' ? 1 : 0] || this.cols[0];
  };

  /**
   * 行选择。`single` 直接换，`multi` 点一下切、按住 `shift` 连选一屏。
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
    } else if (range && this._cursor) {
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
   * 开始编辑一格。编辑器复用表单控件（input / combo / date），不另写。
   * @param {Object} node 可视行
   * @param {Object} col 列
   * @returns {void}
   */
  Grid.prototype.edit = function (node, col) {
    var self = this;
    this.cancel();
    var idx = this.flat.indexOf(node);
    var el = this._pool[idx - this._start];
    if (!el || idx < 0) {
      return;
    }
    var td = el.querySelector('.yr-grid__td[data-f="' + col.field + '"]');
    if (!td) {
      return;
    }
    var box = UI.el('div', { class: 'yr-grid__ed' });
    td.classList.add('is-editing');
    td.appendChild(box);
    var v = node.row[col.field];
    var kind = col.editor === true ? 'text' : col.editor;
    var ctl = null;
    try {
      if (kind === 'select' && UI.combo) {
        ctl = new UI.combo(box, { items: col.options || [], value: v, filter: !!col.editorFilter });
      } else if (kind === 'date' && UI.date) {
        // 时间列常存时间戳，编辑器要的是 'YYYY-MM-DD HH:mm:ss'，这里替它转一手
        var dv = v;
        if (typeof dv === 'number') {
          dv = util.fmtUTC(dv, (col.editorMode === 'datetime') ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD');
        }
        ctl = new UI.date(box, { value: dv, mode: col.editorMode || 'date', clear: true });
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
    if (!ctl) {
      td.classList.remove('is-editing');
      box.remove();
      return;
    }
    this._ed = { node: node, col: col, ctl: ctl, td: td, box: box, was: v };
    box.addEventListener('yr:change', function (e) {
      e.stopPropagation();
      self.commit();
    });
    box.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        self.cancel();
      } else if (e.key === 'Enter' && kind !== 'select') {
        self.commit();
      }
    });
    var inp = box.querySelector('input');
    if (inp && inp.focus) {
      inp.focus();
      if (inp.select) {
        inp.select();
      }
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
      return;
    }
    var col = ctx.col;
    var val = ctx.ctl.getValue();
    if (col.editor === 'number' || col.type === 'num') {
      val = val === '' || val === null ? null : Number(val);
    } else if (typeof ctx.was === 'number' && util.parseUTC) {
      // 原来存时间戳的，改完照样存时间戳，别把一列数据类型搞成两半
      val = util.parseUTC(val);
    }
    if (col.parse) {
      val = col.parse(val);
    }
    this._ed = null;
    ctx.td.classList.remove('is-editing');
    ctx.box.remove();
    if (ctx.ctl.destroy) {
      ctx.ctl.destroy();
    }
    if (!emit(this, 'beforechange', { row: ctx.node.row, field: col.field, value: val }, true)) {
      return;
    }
    ctx.node.row[col.field] = val;
    this.render(true);
    emit(this, 'change', { row: ctx.node.row, field: col.field, value: val, index: ctx.node.index });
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
    ctx.td.classList.remove('is-editing');
    ctx.box.remove();
    if (ctx.ctl.destroy) {
      ctx.ctl.destroy();
    }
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
    var dir = getComputedStyle(this.host).direction === 'rtl' ? -1 : 1;
    var move = function (ev) {
      col._w = Math.max(col.minWidth || MINW, Math.round(w0 + (ev.clientX - x0) * dir));
      self._applyWidths();
      self._renderRows(true);
    };
    var up = function () {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      self._saveWidths();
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
    this._saveWidths();
    emit(this, 'resize', { field: col.field, width: col._w });
  };

  /**
   * 列宽落盘（只在给了 `storageKey` 时存，默认关）。
   * @returns {void}
   */
  Grid.prototype._saveWidths = function () {
    if (!this.o.storageKey) {
      return;
    }
    var out = {};
    this.cols.forEach(function (c) {
      if (!c._sel) {
        out[c.field] = Math.round(c._w);
      }
    });
    try {
      localStorage.setItem('yrui.grid.' + this.o.storageKey, JSON.stringify(out)); // yr-style-ok JS09 仅存列宽
    } catch (e) {
      return;
    }
  };

  /**
   * 读回列宽。
   * @returns {void}
   */
  Grid.prototype._loadWidths = function () {
    if (!this.o.storageKey) {
      return;
    }
    var raw = null;
    try {
      raw = localStorage.getItem('yrui.grid.' + this.o.storageKey); // yr-style-ok JS09 仅存列宽
    } catch (e) {
      return;
    }
    if (!raw) {
      return;
    }
    var map;
    try {
      map = JSON.parse(raw);
    } catch (e) {
      return;
    }
    this.cols.forEach(function (c) {
      if (map[c.field]) {
        c._w = Math.max(c.minWidth || MINW, Number(map[c.field]) || c._w);
      }
    });
  };

  /**
   * 滚到第几行（按可视行序号）。
   * @param {number} i 行序号
   * @returns {Grid} this
   */
  Grid.prototype.scrollTo = function (i) {
    var n = Math.max(0, Math.min(i | 0, this.flat.length - 1));
    this.scrollEl.scrollTop = n * this.o.rowHeight;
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
    if (this._ro) {
      this._ro.disconnect();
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
      { name: 'columns', type: 'array', required: true, desc: '列定义，有 children 就是分组表头' },
      { name: 'height', type: 'string', required: false, desc: '高度，默认 100%' },
      { name: 'rowHeight', type: 'number', required: false, desc: '行高，默认 32' },
      { name: 'selectable', type: 'string', required: false, desc: 'none / single / multi，默认 none' },
      { name: 'rowKey', type: 'string', required: false, desc: '行主键字段，跨页选行必须给' },
      { name: 'paging', type: 'object', required: false, desc: '{size, sizes}，底部挂 pagebar' },
      { name: 'data', type: 'object', required: false, desc: '{load(params)} 走服务端；也可直接给数组' },
      { name: 'tree', type: 'object', required: false, desc: '{children, hasChildren, load(row)}' },
      { name: 'filterRow', type: 'boolean', required: false, desc: '列内过滤行，默认关' },
      { name: 'storageKey', type: 'string', required: false, desc: '列宽持久化键名，默认关' }
    ];
  };

  UI.define('grid', Grid);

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