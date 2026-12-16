/*!
 * yrui · gridreport
 * @control     gridreport
 * @name        表格报表扩展
 * @group       表格
 * @dep         core,util,skin,grid
 * @size-budget 9 1.2
 * @since       1.3.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 *
 * 表格的报表片：分组、列汇总、导出，只在 UI.grid.prototype 上补方法，不新建类。
 */

/*
 * grid 的报表片：分组（`groupBy`）、列汇总（`bottomCalc`）、导出（CSV / JSON）。
 * 为什么单独一片：整套表格的压缩体积已经贴到 60 KB 的线，而分组、汇总、导出
 * 是"报表页才用得上"的能力——基础格、录入页、选择器不需要为它付首屏字节。
 * 挂法：本片不新建类，只在 `UI.grid.prototype` 上补方法（`grid.js` 留了空桩，
 * 载入本片即被覆盖）。所以脚本顺序是 grid 在前、gridreport 在后。
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var util = UI.util || (UI.util = {});
  var Grid = UI.grid;

  if (!Grid) {
    throw new Error('[YRUI] gridreport 要先载入 grid（脚本顺序：grid → gridreport）');
  }
  /**
   * 分组字段。`groupBy` 给一个字段名或一串，按给的顺序从外到内。
   * @returns {Array<string>} 字段名
   */
  Grid.prototype._groupCols = function () {
    var g = this.o.groupBy;
    if (!g) {
      return [];
    }
    return (Array.isArray(g) ? g : [g]).filter(function (f) {
      return typeof f === 'string' && f !== '';
    });
  };


  /**
   * 组路径：各级值用不可见字符连起来，免得 `a` + `b` 与 `a|b` 撞成同一个组。
   * @param {Object} row 行
   * @param {Array<string>} keys 分组字段
   * @param {number} d 取前几级
   * @returns {string} 路径
   */
  Grid.prototype._gpath = function (row, keys, d) {
    var a = [];
    for (var i = 0; i < d; i++) {
      var v = row[keys[i]];
      a.push(String(v === null || v === undefined ? '' : v));
    }
    return a.join('\u0001');
  };


  /**
   * 组开着没有。没动过的组按 `groupStartOpen`（默认开）。
   * @param {string} p 组路径
   * @returns {boolean} 展开返回 true
   */
  Grid.prototype._isOpen = function (p) {
    if (this._gmap.has(p)) {
      return this._gmap.get(p);
    }
    return this.o.groupStartOpen !== false;
  };


  /**
   * 摊平之后排渲染序列：分组时在行之间插组头。
   * **只有渲染读 `disp`**，导航、选区、复制、拖行一律还按 `flat` 走——
   * 组头不是一行数据，把它混进 `flat` 会让 `indexOf` 系列全部错位。
   * @returns {void}
   */
  Grid.prototype._buildDisp = function () {
    var self = this;
    var keys = this._groupCols();
    var flat = this.flat;
    var k = keys.length;
    flat.forEach(function (n) {
      n.seq = n.index;
    });
    if (!k) {
      this._gagg = null;
      this.disp = flat.slice();
      var at0 = new Map();
      this.disp.forEach(function (n, i) {
        at0.set(n, i);
      });
      this._dispAt = at0;
      return;
    }
    // 组内行数：先扫一遍铺表，组头与组内合计直接查，别每一帧重算
    var agg = new Map();
    flat.forEach(function (n) {
      for (var d = 0; d < k; d++) {
        var p = self._gpath(n.row, keys, d + 1);
        var g = agg.get(p);
        if (!g) {
          g = { n: 0, rows: [] };
          agg.set(p, g);
        }
        g.n++;
        g.rows.push(n);
      }
    });
    this._gagg = agg;
    var out = [];
    var last = null;
    var seq = 0;
    flat.forEach(function (n) {
      var vals = keys.map(function (f) {
        return n.row[f];
      });
      var same = 0;
      if (last) {
        while (same < k && String(vals[same]) === String(last[same])) {
          same++;
        }
      }
      last = vals;
      var show = true;
      for (var d = 0; d < k; d++) {
        var p = self._gpath(n.row, keys, d + 1);
        if (d >= same && show) {
          var v = vals[d];
          out.push({
            kind: 'group',
            k: '\u0002g' + p,
            path: p,
            depth: d,
            label: String(v === null || v === undefined ? '' : v),
            count: (agg.get(p) || { n: 0 }).n,
            open: self._isOpen(p),
            row: {}
          });
        }
        if (!self._isOpen(p)) {
          show = false;
        }
      }
      if (show) {
        n.seq = seq++;
        out.push(n);
      }
    });
    this.disp = out;
    // 行对象 -> 渲染位置。键盘导航要按屏幕顺序算，用 Map 查，别每步 indexOf
    var at = new Map();
    out.forEach(function (n, i) {
      at.set(n, i);
    });
    this._dispAt = at;
  };


  /**
   * 展开/收起一个组。
   * @param {string} p 组路径
   * @param {boolean} [open] 不给就翻转
   * @returns {void}
   */
  Grid.prototype.toggleGroup = function (p, open) {
    this._gmap.set(p, open === undefined ? !this._isOpen(p) : !!open);
    this._buildDisp();
    this.render(true);
  };


  /**
   * 收一组、展一组，按当前分组字段批量来（报表页"全部展开"就靠它）。
   * @param {boolean} open 展开还是收起
   * @returns {void}
   */
  Grid.prototype.toggleAllGroups = function (open) {
    if (!this._gagg) {
      return;
    }
    var self = this;
    this._gagg.forEach(function (g, p) {
      self._gmap.set(p, !!open);
    });
    this._buildDisp();
    this.render(true);
  };


  /**
   * 汇总一列。Tabulator 的那几个名字直接认：sum / avg / min / max / count / unique。
   * @param {string} type 算法
   * @param {Array<Object>} rows 行
   * @param {string} field 字段
   * @returns {*} 结果
   */
  Grid.prototype._calc = function (type, rows, field) {
    var i;
    var v;
    var r;
    if (type === 'count') {
      return rows.length;
    }
    var nums = [];
    var set = type === 'unique' ? new Set() : null;
    for (i = 0; i < rows.length; i++) {
      // 递进来的既可能是节点（可视行），也可能是行数据本身
      r = rows[i];
      v = (r && r.row ? r.row : r)[field];
      if (v === null || v === undefined || v === '') {
        continue;
      }
      if (set) {
        set.add(String(v));
        continue;
      }
      var x = Number(v);
      if (!isNaN(x)) {
        nums.push(x);
      }
    }
    if (set) {
      return set.size;
    }
    if (!nums.length) {
      return '';
    }
    if (type === 'avg') {
      return nums.reduce(function (a, b) {
        return a + b;
      }, 0) / nums.length;
    }
    if (type === 'min') {
      return Math.min.apply(null, nums);
    }
    if (type === 'max') {
      return Math.max.apply(null, nums);
    }
    return nums.reduce(function (a, b) {
      return a + b;
    }, 0);
  };


  /**
   * 一组里某列的汇总值，显示在组头右侧。
   * @param {Object} node 组头节点
   * @returns {Array<{col: Object, text: string}>} 每列一条
   */
  Grid.prototype._groupSums = function (node) {
    var g = this._gagg && this._gagg.get(node.path);
    if (!g) {
      return [];
    }
    var self = this;
    return this.cols.filter(function (c) {
      return c.bottomCalc && !c._no && !c._sel;
    }).map(function (c) {
      return { col: c, text: self._calcText(c, g.rows) };
    });
  };


  /**
   * 一个汇总值显示成什么文本。数字走列的数字格式化，跟格子里一个样。
   * @param {Object} col 列
   * @param {Array<Object>} rows 行
   * @returns {string} 文本
   */
  Grid.prototype._calcText = function (col, rows) {
    var t = typeof col.bottomCalc === 'string' ? col.bottomCalc : 'sum';
    var v = this._calc(t, rows, col.field);
    if (v === '' || v === null) {
      return '';
    }
    if (typeof v === 'number') {
      return UI.ext('num.fmt@1')(v, col.numOpts);
    }
    return String(v);
  };


  /**
   * 表尾要汇总的列（配了 `bottomCalc` 的，序号列与勾选列不算）。
   * @returns {Array<Object>} 列
   */
  Grid.prototype._bootCols = function () {
    return this.cols.filter(function (c) {
      return c.bottomCalc && !c._no && !c._sel;
    });
  };


  /**
   * 画表尾汇总条。汇总范围是"当前筛选后的全部行"，不是当前页——
   * 财务报表上"本页合计"没有意义。
   * @returns {void}
   */
  Grid.prototype._renderBoot = function () {
    var self = this;
    var rows = this._calcRows || [];
    this.bfootEl.hidden = false;
    this.bfootEl.replaceChildren();
    this.cols.forEach(function (col) {
      var d = UI.el('div', { class: 'yr-grid__td yr-grid__bf' });
      d.style.width = col._rw + 'px';
      if (col.frozen) {
        d.classList.add('is-frozen');
        d.style[col.frozen === 'right' ? 'insetInlineEnd' : 'insetInlineStart'] = col._off + 'px';
      }
      if (col.align) {
        d.classList.add('is-' + col.align);
      }
      var t = '';
      if (col.bottomCalc) {
        var v = self._calcText(col, rows);
        t = v === '' ? '' : col.title + ' ' + v;
      }
      d.appendChild(UI.el('span', { class: 'yr-grid__tv', text: t }));
      self.bfootEl.appendChild(d);
    });
  };


  /**
   * 填一条组头：三角 + 组名 + 条数 + 组内合计（配了 `bottomCalc` 的列）。
   * 组头整条横铺，不占列网格——它是分隔条，不是一行数据。
   * @param {Element} el 行元素
   * @param {Object} node 组头节点
   * @returns {void}
   */
  Grid.prototype._fillGroup = function (el, node) {
    el.setAttribute('aria-expanded', node.open ? 'true' : 'false');
    var g = UI.el('div', { class: 'yr-grid__gt' });
    g.style.paddingInlineStart = this._indent(node.depth + 1);
    var tw = UI.el('span', { class: 'yr-grid__tw' + (node.open ? ' is-open' : '') });
    tw.setAttribute('aria-hidden', 'true');
    g.appendChild(tw);
    g.appendChild(UI.el('span', {
      class: 'yr-grid__gn',
      text: node.label === '' ? '（空）' : node.label
    }));
    g.appendChild(UI.el('span', { class: 'yr-grid__gc', text: node.count + ' 条' }));
    this._groupSums(node).forEach(function (s) {
      if (s.text !== '') {
        // 定成那一列的宽度，合计就落在对应列底下，不用人拿眼去对
        var cell = UI.el('span', { class: 'yr-grid__gs', text: s.col.title + ' ' + s.text });
        cell.style.width = s.col._rw + 'px';
        g.appendChild(cell);
      }
    });
    el.appendChild(g);
  };


  /**
   * 导出用的列：默认所有可见的数据列（序号与勾选列不算），给了 `fields` 就按给的顺序取。
   * @param {Array<string>} [fields] 字段名
   * @returns {Array<Object>} 列
   */
  Grid.prototype._exportCols = function (fields) {
    var self = this;
    if (fields && fields.length) {
      return fields.map(function (f) {
        return self._col(f) || { field: f, title: f };
      });
    }
    return this.cols.filter(function (c) {
      return !c._sel && !c._no;
    });
  };


  /**
   * 导出用的行：筛选、排序之后的全量，不受分页与分组折叠影响——
   * 美工导出报表要的是"筛出来的都在这儿"，不是"屏幕上这会儿看得见的"。
   * @returns {Array<Object>} 行
   */
  Grid.prototype._exportRows = function () {
    var self = this;
    return this.rows.filter(function (r) {
      return self._match(r);
    });
  };


  /**
   * 导出 CSV。默认带 UTF-8 BOM（Excel 直接打开不乱码），默认导原始值而不是显示文本。
   * @param {Object} [opt] `{ fields, delimiter, heads, formatted, bom }`
   * @returns {string} CSV 文本
   */
  Grid.prototype.exportCsv = function (opt) {
    var o = opt || {};
    var d = o.delimiter || ',';
    var self = this;
    var q = function (v) {
      var s = v === null || v === undefined ? '' : String(v);
      return /["\r\n]/.test(s) || s.indexOf(d) >= 0 ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    var cols = this._exportCols(o.fields);
    var lines = [];
    if (o.heads !== false) {
      lines.push(cols.map(function (c) {
        return q(c.title);
      }).join(d));
    }
    this._exportRows().forEach(function (row) {
      lines.push(cols.map(function (c) {
        var v = row[c.field];
        if (o.formatted) {
          v = self._text(c, row);
        } else if (Array.isArray(v)) {
          v = v.join(d);
        }
        return q(v);
      }).join(d));
    });
    var text = lines.join('\r\n');
    return o.bom === false ? text : '\ufeff' + text;
  };


  /**
   * 导出 JSON：按列顺序取字段，缺的补 null（各行的键一致，好被后端直接吃）。
   * @param {Object} [opt] `{ fields, pretty }`
   * @returns {string} JSON 文本
   */
  Grid.prototype.exportJson = function (opt) {
    var o = opt || {};
    var keys = this._exportCols(o.fields).map(function (c) {
      return c.field;
    });
    var out = this._exportRows().map(function (row) {
      var m = {};
      keys.forEach(function (k) {
        m[k] = row[k] === undefined ? null : row[k];
      });
      return m;
    });
    return JSON.stringify(out, null, o.pretty === false ? 0 : 2);
  };


  /**
   * 把一段文本存成本地文件（浏览器下载）。桌面壳里更该用 `shell.write` 让用户挑目录，
   * 这个是"导出一下先拿走"的快捷路。
   * @param {string} text 内容
   * @param {string} name 文件名
   * @param {string} [mime] 类型
   * @returns {void}
   */
  Grid.prototype.download = function (text, name, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name || 'grid.txt';
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  };
}(window));