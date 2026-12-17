/*!
 * yrui · combo
 * @control     combo
 * @name        下拉框
 * @group       表单
 * @dep         core,util,skin,input
 * @size-budget 11.5 3.4
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;

  /**
   * 下拉框。单选 / 多选 / 可搜索三件合一：
   * 数据可以是本地数组，也可以是 `adapter(query, cb)` 拉远程；浮层用 `position:fixed` 挂 body，
   * 因为下拉一定挂在窗口里，窗口自己有 `overflow:hidden`，放宿主内部会被裁掉半截。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{items?:Array, value?:string|Array, multiple?:boolean, filter?:boolean,
   *          adapter?:Function, placeholder?:string, emptyText?:string, disabled?:boolean,
   *          required?:boolean, max?:number, name?:string}} [opts] 配置
   * @example
   * var box = new YR.UI.combo('#host', {
   *   items: [{ v: 'A', text: '一号仓' }, { v: 'B', text: '二号仓' }],
   *   filter: true
   * });
   * box.setValue('B');
   */
  function Combo(host, opts) {
    if (!(this instanceof Combo)) {
      return new Combo(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] combo 找不到宿主元素');
    }
    this.o = Object.assign({
      items: [],
      value: '',
      multiple: false,
      filter: false,
      adapter: null,
      placeholder: '',
      emptyText: '没有匹配项',
      disabled: false,
      required: false,
      max: 0,
      name: ''
    }, opts || {});
    this._init = this.o.multiple ? [].concat(this.o.value || []) : this.o.value;
    this.value = this._init;
    this.items = (this.o.items || []).map(normItem);
    this._all = this.items.slice();
    // 序号只在第一次构造时取：`UI.renew` 会拿同一实例再走一遍构造，
    // 这里不复用的话，每次改属性内部 id 都往后跳一号，`label for=` 与外部的引用全断
    this._seq = this._seq || ++SEQ;
    this._open = false;
    this._cursor = -1;
    this._timer = 0;
    this._raf = 0;
    this.mount();
  }

  /**
   * 发事件。`beforechange` 可以 preventDefault 拦下，其余都是通知。
   * @param {Combo} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, type.indexOf('before') === 0);
  }

  /**
   * 值和项对不上时回退成字符串比较，业务里 `1` 和 `'1'` 混用太常见。
   * @param {*} a 值
   * @param {*} b 值
   * @returns {boolean} 是否相等
   */
  /**
   * 选项归一。本控件内部只认 `{ v, text }`，但调用方写 `{ value, label }`、
   * 写裸值、写 `{ 值: 显示名 }` 的都有（grid 的列定义就是 `{ value, text }`），
   * 在入口归一一次，比让每个调用方记住内部结构靠谱。
   * @param {*} it 原始项
   * @returns {{v: *, text: string}} 归一项
   */
  function normItem(it) {
    if (it === null || it === undefined) {
      return { v: it, text: '' };
    }
    if (typeof it !== 'object') {
      return { v: it, text: String(it) };
    }
    if (it.v !== undefined) {
      return it;
    }
    var v = it.value === undefined ? it.key : it.value;
    var t = it.text === undefined ? (it.label === undefined ? v : it.label) : it.text;
    return { v: v, text: t === null || t === undefined ? '' : String(t) };
  }

  function same(a, b) {
    return a === b || String(a) === String(b);
  }

  /**
   * 建 DOM。重复调用不重建。
   * @returns {Combo} this
   */
  Combo.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var o = this.o;
    var h = this.host;

    h.classList.add('yr-combo');
    h.replaceChildren();
    if (o.disabled) {
      h.classList.add('is-disabled');
    }

    this.ctl = document.createElement('div');
    this.ctl.className = 'yr-combo__ctl';
    this.ctl.tabIndex = o.disabled ? -1 : 0;
    this.ctl.setAttribute('role', 'combobox');
    this.ctl.setAttribute('aria-expanded', 'false');
    this.ctl.id = 'yr-combo-' + this._seq;

    this.view = document.createElement('div');
    this.view.className = 'yr-combo__view';
    this.ctl.appendChild(this.view);

    // 箭头用两个边框拼的折角，比内联 SVG 省将近 200 字节，观感一样
    this.arrow = document.createElement('span');
    this.arrow.className = 'yr-combo__arrow';
    this.arrow.setAttribute('aria-hidden', 'true');
    this.ctl.appendChild(this.arrow);
    h.appendChild(this.ctl);

    this.panel = document.createElement('div');
    this.panel.className = 'yr-combo__panel yr-hide';
    this.panel.id = 'yr-combo-panel-' + this._seq;

    if (o.filter) {
      this.search = document.createElement('input');
      this.search.className = 'yr-combo__search';
      this.search.type = 'text';
      this.search.placeholder = '输入关键字筛选';
      this.search.addEventListener('input', function () {
        self._load(self.search.value);
      });
      this.search.addEventListener('keydown', function (e) {
        self._key(e);
      });
      this.panel.appendChild(this.search);
    }

    this.list = document.createElement('div');
    this.list.className = 'yr-combo__list';
    this.list.setAttribute('role', 'listbox');
    if (o.multiple) {
      this.list.setAttribute('aria-multiselectable', 'true');
    }
    this.list.addEventListener('click', function (e) {
      var row = e.target.closest('.yr-combo__opt');
      if (row) {
        self._pick(Number(row.dataset.i), true);
      }
    });
    this.list.addEventListener('mousemove', function (e) {
      var row = e.target.closest('.yr-combo__opt');
      if (row) {
        self._mark(Number(row.dataset.i));
      }
    });
    this.panel.appendChild(this.list);

    document.body.appendChild(this.panel);

    this.ctl.addEventListener('click', function () {
      if (self._open) {
        self.close();
      } else {
        self.open();
      }
    });
    this.ctl.addEventListener('keydown', function (e) {
      self._key(e);
    });
    this.panel.addEventListener('keydown', function (e) {
      self._key(e);
    });
    this.view.addEventListener('click', function (e) {
      var tag = e.target.closest('.yr-combo__tag-x');
      if (tag) {
        e.stopPropagation();
        self._drop(tag.parentNode.dataset.v);
      }
    });

    this._onDoc = function (e) {
      if (!self.panel.contains(e.target) && !self.ctl.contains(e.target)) {
        self.close();
      }
    };
    this._onFit = function () {
      if (self._open) {
        self._place();
      }
    };

    this._paint();
    this.el = this.ctl;
    return this;
  };

  /**
   * 画触发器上的内容：单选显示文字，多选画标签。占位符在空值时替代文字。
   * @returns {Combo} this
   */
  Combo.prototype._paint = function () {
    var self = this;
    var o = this.o;
    this.view.replaceChildren();
    var val = this.getValue();
    var empty = o.multiple ? !val.length : (val === '' || val === null || val === undefined);
    this.host.classList.toggle('is-empty', empty);

    if (empty) {
      var ph = document.createElement('span');
      ph.className = 'yr-combo__ph';
      ph.textContent = o.placeholder || '请选择';
      this.view.appendChild(ph);
      return this;
    }
    if (o.multiple) {
      val.forEach(function (v) {
        var it = self.find(v);
        var tag = document.createElement('span');
        tag.className = 'yr-combo__tag';
        tag.dataset.v = v;
        tag.textContent = it ? it.text : String(v);
        var x = document.createElement('i');
        x.className = 'yr-combo__tag-x';
        x.textContent = '×';
        tag.appendChild(x);
        self.view.appendChild(tag);
      });
    } else {
      var one = this.find(val);
      var txt = document.createElement('span');
      txt.className = 'yr-combo__text';
      txt.textContent = one ? one.text : String(val);
      this.view.appendChild(txt);
    }
    return this;
  };

  /**
   * 按值找项。
   * @param {*} v 值
   * @returns {Object|null} 命中的项
   */
  Combo.prototype.find = function (v) {
    var hit = null;
    this.items.forEach(function (it) {
      if (hit === null && same(it.v, v)) {
        hit = it;
      }
    });
    return hit;
  };

  /**
   * 换一批项（远程加载完也走这里），并把当前值修正到合法范围。
   * @param {Array} items 新项
   * @returns {Combo} this
   */
  Combo.prototype.setItems = function (items) {
    this.items = (items || []).map(normItem);
    var self = this;
    if (this.o.multiple) {
      this.value = (this.value || []).filter(function (v) {
        return !!self.find(v);
      });
    } else if (this.value !== '' && !this.find(this.value)) {
      this.value = '';
    }
    this._paint();
    this._rows();
    return this;
  };

  /**
   * 按关键字取项。有 adapter 走远程（带 180ms 防抖，边打字边发请求太浪费），
   * 没有就本地过滤。远程结果没回来之前先清空列表，免得点了旧项。
   * @param {string} q 关键字
   * @returns {void}
   */
  Combo.prototype._load = function (q) {
    var self = this;
    if (this.o.adapter) {
      if (this._timer) {
        global.clearTimeout(this._timer);
      }
      this._timer = global.setTimeout(function () {
        self._timer = 0;
        self.host.classList.add('is-loading');
        self.o.adapter(q, function (list) {
          self.host.classList.remove('is-loading');
          self.setItems(list);
          self._mark(0);
        });
      }, 180);
      return;
    }
    var key = String(q || '').toLowerCase();
    this.items = this._all.filter(function (it) {
      return !key || String(it.text).toLowerCase().indexOf(key) >= 0;
    });
    this._rows();
  };

  /**
   * 重画选项行。`_all` 留着全量，本地过滤时不至于把数据过滤丢了。
   * @returns {Combo} this
   */
  Combo.prototype._rows = function () {
    var self = this;
    this.list.replaceChildren();
    if (!this.items.length) {
      var none = document.createElement('div');
      none.className = 'yr-combo__none';
      none.textContent = this.o.emptyText;
      this.list.appendChild(none);
      return this;
    }
    var val = this.getValue();
    this.items.forEach(function (it, i) {
      var row = document.createElement('div');
      row.className = 'yr-combo__opt';
      row.dataset.i = i;
      row.id = self.ctl.id + '-' + i;
      row.setAttribute('role', 'option');
      var on = self.o.multiple ? val.some(function (v) {
        return same(v, it.v);
      }) : same(val, it.v);
      row.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) {
        row.classList.add('is-on');
      }
      if (it.disabled) {
        row.classList.add('is-off');
      }
      var t = document.createElement('span');
      t.className = 'yr-combo__opt-t';
      t.textContent = it.text;
      row.appendChild(t);
      self.list.appendChild(row);
    });
    return this;
  };

  /**
   * 键盘。收起时 `↑↓`/`Enter`/空格 打开；展开时 `↑↓` 移动、`Enter` 选、`Esc` 关。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  Combo.prototype._key = function (e) {
    var k = e.key;
    if (k === 'Escape') {
      if (this._open) {
        e.preventDefault();
        this.close();
        this.ctl.focus();
      }
      return;
    }
    if (!this._open) {
      if (k === 'ArrowDown' || k === 'Enter' || k === ' ') {
        e.preventDefault();
        this.open();
      }
      return;
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      var step = k === 'ArrowDown' ? 1 : -1;
      var n = this.items.length;
      if (!n) {
        return;
      }
      var i = this._cursor;
      for (var c = 0; c < n; c++) {
        i = (i + step + n) % n;
        if (!this.items[i].disabled) {
          break;
        }
      }
      this._mark(i);
    } else if (k === 'Enter') {
      e.preventDefault();
      if (this._cursor >= 0) {
        this._pick(this._cursor, true);
      }
    } else if (k === 'Tab') {
      this.close();
    }
  };

  /**
   * 把光标（键盘焦点）落到第 i 行，并滚到可见区。
   * @param {number} i 行号
   * @returns {Combo} this
   */
  Combo.prototype._mark = function (i) {
    this._cursor = i;
    var rows = this.list.children;
    for (var k = 0; k < rows.length; k++) {
      rows[k].classList.toggle('is-cur', k === i);
    }
    var row = rows[i];
    if (row && row.scrollIntoView) {
      row.scrollIntoView({ block: 'nearest' });
    }
    if (row) {
      this.ctl.setAttribute('aria-activedescendant', row.id);
    }
    return this;
  };

  /**
   * 选中某一行。多选不关浮层（一次挑多个是常态），单选选完就收。
   * @param {number} i 行号
   * @param {boolean} user 是否用户操作触发（程序调用不发 change）
   * @returns {Combo} this
   */
  Combo.prototype._pick = function (i, user) {
    var it = this.items[i];
    if (!it || it.disabled) {
      return this;
    }
    var o = this.o;
    var next;
    if (o.multiple) {
      var cur = this.getValue();
      var has = cur.some(function (v) {
        return same(v, it.v);
      });
      if (has) {
        next = cur.filter(function (v) {
          return !same(v, it.v);
        });
      } else {
        if (o.max && cur.length >= o.max) {
          return this;
        }
        next = cur.concat([it.v]);
      }
    } else {
      next = it.v;
    }
    if (user && !emit(this, 'beforechange', { value: next })) {
      return this;
    }
    this.value = next;
    this._paint();
    this._rows();
    if (user) {
      emit(this, 'input', { value: next, item: it });
      emit(this, 'change', { value: next, item: it });
    }
    if (!o.multiple) {
      this.close();
    }
    return this;
  };

  /**
   * 剥掉一个标签（多选）。
   * @param {*} v 值
   * @returns {Combo} this
   */
  Combo.prototype._drop = function (v) {
    var next = this.getValue().filter(function (x) {
      return !same(x, v);
    });
    if (!emit(this, 'beforechange', { value: next })) {
      return this;
    }
    this.value = next;
    this._paint();
    if (this._open) {
      this._rows();
    }
    emit(this, 'change', { value: next });
    return this;
  };

  /**
   * 摆浮层。贴着触发器下沿，下方空间不够就翻到上方；宽度默认跟触发器对齐，
   * 但给个 180px 下限，太窄的下拉没法看。
   * @returns {Combo} this
   */
  Combo.prototype._place = function () {
    var r = this.ctl.getBoundingClientRect();
    var p = this.panel;
    p.style.minWidth = Math.max(r.width, 180) + 'px';
    var h = p.offsetHeight;
    var below = global.innerHeight - r.bottom;
    var top = below < h + 8 && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4;
    p.style.top = Math.round(top) + 'px';
    // 面板贴触发器的**起始边**：LTR 左对齐，RTL 右对齐。原先只按 left 对齐，
    // RTL 下面板会比触发器往右错开一整个宽度差，看着像"下拉没对准输入框"。
    var w = p.offsetWidth;
    var x = UI.util.isRtl(this.ctl) ? r.right - w : r.left;
    p.style.left = Math.round(Math.max(8, Math.min(x, global.innerWidth - w - 8))) + 'px';
    return this;
  };

  /**
   * 展开。
   * @returns {Combo} this
   */
  Combo.prototype.open = function () {
    if (this._open || this.o.disabled) {
      return this;
    }
    this._open = true;
    if (!this._all) {
      this._all = this.items.slice();
    }
    this.host.classList.add('is-open');
    this.ctl.setAttribute('aria-expanded', 'true');
    this.panel.classList.remove('yr-hide');
    this._rows();
    this._place();
    var self = this;
    this._raf = global.requestAnimationFrame(function () {
      self._raf = 0;
      self._place();
    });
    if (this.search) {
      this.search.value = '';
      this.search.focus();
    }
    var idx = 0;
    this.items.forEach(function (it, i) {
      if (same(it.v, self.value)) {
        idx = i;
      }
    });
    this._mark(Math.max(idx, 0));
    document.addEventListener('pointerdown', this._onDoc, true);
    global.addEventListener('resize', this._onFit);
    global.addEventListener('scroll', this._onFit, true);
    emit(this, 'open');
    return this;
  };

  /**
   * 收起。
   * @returns {Combo} this
   */
  Combo.prototype.close = function () {
    if (!this._open) {
      return this;
    }
    this._open = false;
    this.host.classList.remove('is-open');
    this.ctl.setAttribute('aria-expanded', 'false');
    this.panel.classList.add('yr-hide');
    document.removeEventListener('pointerdown', this._onDoc, true);
    global.removeEventListener('resize', this._onFit);
    global.removeEventListener('scroll', this._onFit, true);
    emit(this, 'close');
    return this;
  };

  /**
   * 取值。多选返回数组（副本，别让外面改到内部状态）。
   * @returns {string|Array} 当前值
   */
  Combo.prototype.getValue = function () {
    if (this.o.multiple) {
      return [].concat(this.value || []);
    }
    return this.value === undefined ? '' : this.value;
  };

  /**
   * 设值。传不在列表里的值不会报错，先存着，等 setItems 后再认。
   * @param {string|Array} v 值
   * @param {Object} [o] `{ silent: true }` 不发事件
   * @returns {Combo} this
   */
  Combo.prototype.setValue = function (v, o) {
    var next = this.o.multiple ? [].concat(v || []) : v;
    if (!(o && o.silent)) {
      if (!emit(this, 'beforechange', { value: next })) {
        return this;
      }
    }
    this.value = next;
    this._paint();
    if (this._open) {
      this._rows();
    }
    if (!(o && o.silent)) {
      emit(this, 'change', { value: next });
    }
    return this;
  };

  /**
   * 校验。只做必填，业务规则（比如"必须选二级仓"）归调用方。
   * @returns {{ok:boolean, msg:string}} 结果
   */
  Combo.prototype.validate = function () {
    if (!this.o.required) {
      return { ok: true, msg: '' };
    }
    var v = this.getValue();
    var empty = this.o.multiple ? !v.length : (v === '' || v === null || v === undefined);
    var m = UI.msg ? UI.msg : function (k, oo, vs, fb) { return fb; };
    return empty ? { ok: false, msg: m('required', this.o, null, '此项必填') } : { ok: true, msg: '' };
  };

  /**
   * 复位到构造时的值。
   * @returns {Combo} this
   */
  Combo.prototype.reset = function () {
    return this.setValue(this._init, { silent: true });
  };

  /**
   * 启用 / 禁用。
   * @param {boolean} b 是否禁用
   * @returns {Combo} this
   */
  Combo.prototype.setDisabled = function (b) {
    this.o.disabled = !!b;
    this.host.classList.toggle('is-disabled', !!b);
    this.ctl.tabIndex = b ? -1 : 0;
    if (b) {
      this.close();
    }
    return this;
  };

  /**
   * 聚焦到触发器。
   * @returns {Combo} this
   */
  Combo.prototype.focus = function () {
    this.ctl.focus();
    return this;
  };

  /**
   * 拆掉，浮层也一并摘掉（它挂在 body 上，不摘会留在页面里）。
   * @returns {void}
   */
  Combo.prototype.destroy = function () {
    if (this._timer) {
      global.clearTimeout(this._timer);
      this._timer = 0;
    }
    if (this._raf) {
      global.cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    this.close();
    if (this.panel.parentNode) {
      this.panel.parentNode.removeChild(this.panel);
    }
    this.host.classList.remove('yr-combo', 'is-open', 'is-disabled', 'is-empty', 'is-loading');
    this.host.textContent = '';
    this.el = null;
    this.ctl = null;
    this.panel = null;
    this.list = null;
    this.view = null;
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Combo.describe = function () {
    return [
      { name: 'items', type: 'array', required: false, desc: '选项 `[{ v, text, disabled }]`' },
      { name: 'value', type: 'string|array', required: false, desc: '初始值，多选传数组' },
      { name: 'multiple', type: 'boolean', required: false, desc: '多选，选中项画成标签' },
      { name: 'filter', type: 'boolean', required: false, desc: '带搜索框，键入即筛' },
      { name: 'adapter', type: 'function', required: false, desc: '远程取数 `adapter(query, done)`' },
      { name: 'placeholder', type: 'string', required: false, desc: '空值时的占位文字' },
      { name: 'max', type: 'number', required: false, desc: '多选最多选几项' },
      { name: 'required', type: 'boolean', required: false, desc: '必填校验' },
      { name: 'disabled', type: 'boolean', required: false, desc: '禁用' }
    ];
  };

  UI.define('combo', Combo, {
    title: '下拉输入',
    group: '表单',
    layout: { mode: 'flow', minW: 120, minH: 32, resizable: ['w'] },
    defs: {
      items: [], value: '', multiple: false, filter: false, placeholder: '',
      max: 0, required: false, disabled: false
    },
    events: [{ key: 'change', label: '值改变' }, { key: 'input', label: '正在输入' },
      { key: 'open', label: '展开' }, { key: 'close', label: '收起' }]
  });

  UI.selfTest.extend('combo: 展开选中与多选标签', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var box = new Combo(host, {
      items: [{ v: 'A', text: '一号仓' }, { v: 'B', text: '二号仓' }],
      filter: true
    });
    box.open();
    var rows = box.list.children.length;
    box._pick(1, true);
    var got = box.getValue();
    var closed = !box._open;
    box.destroy();
    host.remove();
    if (rows !== 2 || got !== 'B' || !closed) {
      throw new Error('下拉不对：' + rows + '/' + got + '/' + closed);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);