/*!
 * yrui · date
 * @control     date
 * @name        日期时间
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 13.5 4.2
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  /**
   * 补零。
   * @param {number} n 数字
   * @returns {string} 两位字符串
   */
  function p2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /**
   * 解析日期串。只认 `YYYY-MM-DD` 与 `YYYY-MM-DD HH:mm`，多出的 `:ss` 忽略。
   * 全程按 UTC 解释——取值、显示、比较都在 UTC，业务要显示 UTC+8 自己加偏移。
   * @param {string} s 字符串
   * @returns {Object|null} `{ y, m, d, h, mi }`，解析不了返回 null
   */
  function parse(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2}))?/.exec(String(s || ''));
    if (!m) {
      return null;
    }
    var o = {
      y: +m[1], m: +m[2] - 1, d: +m[3],
      h: m[4] ? +m[4] : 0, mi: m[5] ? +m[5] : 0
    };
    if (o.m < 0 || o.m > 11 || o.d < 1 || o.d > 31 || o.h > 23 || o.mi > 59) {
      return null;
    }
    return o;
  }

  /**
   * 格式化。日期只用 `YYYY-MM-DD`，日期时间补 ` HH:mm`。
   * @param {Object} o 日期对象
   * @param {boolean} time 是否带时间
   * @returns {string} 字符串
   */
  function fmt(o, time) {
    if (!o) {
      return '';
    }
    var s = o.y + '-' + p2(o.m + 1) + '-' + p2(o.d);
    return time ? s + ' ' + p2(o.h) + ':' + p2(o.mi) : s;
  }

  /**
   * 转成当天零点的时间戳，只用来比大小。
   * @param {Object} o 日期对象
   * @returns {number} 时间戳
   */
  function stamp(o) {
    return Date.UTC(o.y, o.m, o.d, o.h || 0, o.mi || 0);
  }

  /**
   * 日期时间选择。三种模式一套实现：只选日、选到分、选区间。
   * 日历自己算，不引日期库——一个库几十 KB，还要背它的许可与废弃 API，不划算。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{mode?:string, value?:string, value2?:string, min?:string, max?:string,
   *          clear?:boolean, placeholder?:string, disabled?:boolean, required?:boolean}} [opts] 配置
   * @example
   * var d = new YR.UI.date('#host', { mode: 'datetime', value: '2026-12-14 09:30' });
   * d.setValue('2026-12-20 18:00');
   */
  function DateCtl(host, opts) {
    if (!(this instanceof DateCtl)) {
      return new DateCtl(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] date 找不到宿主元素');
    }
    this.o = Object.assign({
      mode: 'date',
      value: '',
      value2: '',
      min: '',
      max: '',
      clear: true,
      placeholder: '',
      disabled: false,
      required: false
    }, opts || {});
    if (['date', 'datetime', 'range'].indexOf(this.o.mode) < 0) {
      throw new Error('[YRUI] date 不支持的模式：' + this.o.mode);
    }
    this._time = this.o.mode === 'datetime';
    // 序号只在第一次构造时取：`UI.renew` 用同一实例重走构造，复用才不会让内部 id 跳号
    this._seq = this._seq || ++SEQ;
    this._v = parse(this.o.value);
    this._v2 = this.o.mode === 'range' ? parse(this.o.value2) : null;
    this._init = this.o.value;
    this._init2 = this.o.value2;
    this._open = false;
    this._view = 'day';
    var now = new Date();
    this._cur = { y: now.getUTCFullYear(), m: now.getUTCMonth() };
    if (this._v) {
      this._cur = { y: this._v.y, m: this._v.m };
    }
    this._min = parse(this.o.min);
    this._max = parse(this.o.max);
    this.mount();
  }

  /**
   * 发事件。
   * @param {DateCtl} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, type.indexOf('before') === 0);
  }

  /**
   * 建 DOM。重复调用不重建。
   * @returns {DateCtl} this
   */
  DateCtl.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var o = this.o;
    var h = this.host;

    h.classList.add('yr-date');
    if (o.disabled) {
      h.classList.add('is-disabled');
    }
    h.replaceChildren();

    this.ctl = document.createElement('div');
    this.ctl.className = 'yr-date__ctl';
    this.ctl.tabIndex = o.disabled ? -1 : 0;
    this.ctl.setAttribute('role', 'combobox');
    this.ctl.setAttribute('aria-expanded', 'false');
    this.ctl.id = 'yr-date-' + this._seq;
    this.view = document.createElement('span');
    this.view.className = 'yr-date__view';
    this.ctl.appendChild(this.view);
    this.ico = UI.util.iconEl('calendar', 'yr-date__ico');
    this.ctl.appendChild(this.ico);
    h.appendChild(this.ctl);

    this.panel = document.createElement('div');
    this.panel.className = 'yr-date__panel yr-hide';
    this.panel.id = 'yr-date-panel-' + this._seq;

    this.head = document.createElement('div');
    this.head.className = 'yr-date__head';
    this.prev = this._navBtn('‹', '上一个月', function () {
      self._step(-1);
    });
    this.title = document.createElement('button');
    this.title.type = 'button';
    this.title.className = 'yr-date__title';
    this.next = this._navBtn('›', '下一个月', function () {
      self._step(1);
    });
    this.head.appendChild(this.prev);
    this.head.appendChild(this.title);
    this.head.appendChild(this.next);
    this.panel.appendChild(this.head);

    this.body = document.createElement('div');
    this.body.className = 'yr-date__body';
    this.panel.appendChild(this.body);

    if (this._time) {
      this.timeRow = document.createElement('div');
      this.timeRow.className = 'yr-date__time';
      this.hh = this._num(0, 23, '时');
      this.mm = this._num(0, 59, '分');
      var sep = document.createElement('span');
      sep.className = 'yr-date__sep';
      sep.textContent = ':';
      this.timeRow.appendChild(this.hh);
      this.timeRow.appendChild(sep);
      this.timeRow.appendChild(this.mm);
      this.panel.appendChild(this.timeRow);
    }

    this.foot = document.createElement('div');
    this.foot.className = 'yr-date__foot';
    var today = document.createElement('button');
    today.type = 'button';
    today.className = 'yr-date__btn';
    today.textContent = '今天';
    today.addEventListener('click', function () {
      var now = new Date();
      self._pick({ y: now.getUTCFullYear(), m: now.getUTCMonth(), d: now.getUTCDate(), h: 0, mi: 0 });
    });
    this.foot.appendChild(today);
    if (o.clear) {
      var clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'yr-date__btn';
      clr.textContent = '清空';
      clr.addEventListener('click', function () {
        self.setValue('');
      });
      this.foot.appendChild(clr);
    }
    this.panel.appendChild(this.foot);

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
    this.title.addEventListener('click', function () {
      self._drill();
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
   * 造一个翻页按钮。
   * @param {string} txt 文字
   * @param {string} label 无障碍标签
   * @param {Function} fn 点击回调
   * @returns {Element} 按钮
   */
  DateCtl.prototype._navBtn = function (txt, label, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'yr-date__nav';
    b.textContent = txt;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      fn();
    });
    return b;
  };

  /**
   * 造一个时分输入框。
   * @param {number} min 下限
   * @param {number} max 上限
   * @param {string} label 无障碍标签
   * @returns {Element} 输入框
   */
  DateCtl.prototype._num = function (min, max, label) {
    var self = this;
    var i = document.createElement('input');
    i.type = 'number';
    i.className = 'yr-date__num';
    i.min = min;
    i.max = max;
    i.setAttribute('aria-label', label);
    i.value = '00';
    i.addEventListener('change', function () {
      var v = Math.max(min, Math.min(max, parseInt(i.value, 10) || 0));
      i.value = p2(v);
      if (!self._v) {
        return;
      }
      var next = { y: self._v.y, m: self._v.m, d: self._v.d, h: self._v.h, mi: self._v.mi };
      if (label === '时') {
        next.h = v;
      } else {
        next.mi = v;
      }
      self._commit(next, self._v2);
    });
    return i;
  };

  /**
   * 画触发器上的文字。
   * @returns {DateCtl} this
   */
  DateCtl.prototype._paint = function () {
    var t;
    if (this.o.mode === 'range') {
      t = this._v ? fmt(this._v) + ' → ' + (this._v2 ? fmt(this._v2) : '…') : '';
    } else {
      t = fmt(this._v, this._time);
    }
    this.view.textContent = t || this.o.placeholder || (this.o.mode === 'range' ? '起止日期' : '选择日期');
    this.host.classList.toggle('is-empty', !t);
    if (this.hh) {
      this.hh.value = p2(this._v ? this._v.h : 0);
      this.mm.value = p2(this._v ? this._v.mi : 0);
    }
    return this;
  };

  /**
   * 翻页。日视图翻月，月视图翻年，年视图翻十年。
   * @param {number} dir 方向
   * @returns {DateCtl} this
   */
  DateCtl.prototype._step = function (dir) {
    if (this._view === 'day') {
      var m = this._cur.m + dir;
      this._cur = { y: this._cur.y + Math.floor(m / 12), m: (m + 12) % 12 };
    } else if (this._view === 'month') {
      this._cur = { y: this._cur.y + dir, m: this._cur.m };
    } else {
      this._cur = { y: this._cur.y + dir * 12, m: this._cur.m };
    }
    this._render();
    return this;
  };

  /**
   * 点标题钻取：日 → 月 → 年 → 日。
   * @returns {DateCtl} this
   */
  DateCtl.prototype._drill = function () {
    this._view = this._view === 'day' ? 'month' : (this._view === 'month' ? 'year' : 'day');
    this._render();
    return this;
  };

  /**
   * 该日是否在可选范围内。
   * @param {Object} o 日期对象
   * @returns {boolean} 可选返回 true
   */
  DateCtl.prototype._inRange = function (o) {
    var t = stamp(o);
    if (this._min && t < stamp(this._min)) {
      return false;
    }
    if (this._max && t > stamp(this._max)) {
      return false;
    }
    return true;
  };

  /**
   * 重画面板主体，三种视图各自铺格子。
   * @returns {DateCtl} this
   */
  DateCtl.prototype._render = function () {
    var self = this;
    var b = this.body;
    b.replaceChildren();
    var cur = this._cur;

    if (this._view === 'day') {
      this.title.textContent = cur.y + ' 年 ' + (cur.m + 1) + ' 月';
      var week = document.createElement('div');
      week.className = 'yr-date__week';
      WEEK.forEach(function (w) {
        var c = document.createElement('span');
        c.textContent = w;
        week.appendChild(c);
      });
      b.appendChild(week);

      var grid = document.createElement('div');
      grid.className = 'yr-date__grid';
      var lead = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay();
      var total = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate();
      for (var i = 0; i < lead; i++) {
        grid.appendChild(document.createElement('span'));
      }
      for (var d = 1; d <= total; d++) {
        grid.appendChild(this._dayCell({ y: cur.y, m: cur.m, d: d }));
      }
      b.appendChild(grid);
    } else if (this._view === 'month') {
      this.title.textContent = cur.y + ' 年';
      var mg = document.createElement('div');
      mg.className = 'yr-date__grid is-month';
      for (var m = 0; m < 12; m++) {
        mg.appendChild(this._unitCell((m + 1) + ' 月', m === cur.m, function (mm) {
          self._cur = { y: cur.y, m: mm };
          self._view = 'day';
          self._render();
        }, m));
      }
      b.appendChild(mg);
    } else {
      var base = cur.y - (cur.y % 12);
      this.title.textContent = base + ' — ' + (base + 11);
      var yg = document.createElement('div');
      yg.className = 'yr-date__grid is-month';
      for (var k = 0; k < 12; k++) {
        yg.appendChild(this._unitCell((base + k) + ' 年', base + k === cur.y, function (yy) {
          self._cur = { y: yy, m: cur.m };
          self._view = 'month';
          self._render();
        }, base + k));
      }
      b.appendChild(yg);
    }
    this._place();
    return this;
  };

  /**
   * 一个月视图里的通用格子（月份 / 年份共用）。
   * @param {string} txt 文字
   * @param {boolean} on 是否当前项
   * @param {Function} fn 回调，参数为序号
   * @param {number} n 序号
   * @returns {Element} 格子
   */
  DateCtl.prototype._unitCell = function (txt, on, fn, n) {
    var c = document.createElement('button');
    c.type = 'button';
    c.className = 'yr-date__unit';
    c.textContent = txt;
    if (on) {
      c.classList.add('is-on');
    }
    c.addEventListener('click', function () {
      fn(n);
    });
    return c;
  };

  /**
   * 日格子。区间模式下已选段着色：起点、终点、中间三种。
   * @param {Object} o 日期对象
   * @returns {Element} 格子
   */
  DateCtl.prototype._dayCell = function (o) {
    var self = this;
    var c = document.createElement('button');
    c.type = 'button';
    c.className = 'yr-date__cell';
    c.textContent = o.d;
    var t = stamp(o);
    var ok = this._inRange(o);
    if (!ok) {
      c.classList.add('is-off');
    }
    var now = new Date();
    if (o.y === now.getUTCFullYear() && o.m === now.getUTCMonth() && o.d === now.getUTCDate()) {
      c.classList.add('is-today');
    }
    // 比的是"哪一天"，不能带上时分：带分钟的值与格子永远对不上，已选的日子会不亮
    var day = Date.UTC(o.y, o.m, o.d);
    if (this.o.mode === 'range') {
      if (this._v && day === Date.UTC(this._v.y, this._v.m, this._v.d)) {
        c.classList.add('is-start');
      }
      if (this._v2 && day === Date.UTC(this._v2.y, this._v2.m, this._v2.d)) {
        c.classList.add('is-end');
      }
      if (this._v && this._v2 && day > Date.UTC(this._v.y, this._v.m, this._v.d) &&
        day < Date.UTC(this._v2.y, this._v2.m, this._v2.d)) {
        c.classList.add('is-mid');
      }
    } else if (this._v && day === Date.UTC(this._v.y, this._v.m, this._v.d)) {
      c.classList.add('is-on');
    }
    if (ok) {
      c.addEventListener('click', function () {
        var next = { y: o.y, m: o.m, d: o.d, h: self._v ? self._v.h : 0, mi: self._v ? self._v.mi : 0 };
        self._pick(next);
      });
    }
    return c;
  };

  /**
   * 选中一个日期（区间模式按两次确定起止）。
   * @param {Object} o 日期对象
   * @returns {DateCtl} this
   */
  DateCtl.prototype._pick = function (o) {
    var self = this;
    if (this.o.mode !== 'range') {
      this._commit(o, null);
      this.close();
      return this;
    }
    if (!this._v || this._v2) {
      this._commit(o, null);
      this._v2 = null;
      this._render();
      this._paint();
      return this;
    }
    if (stamp(o) < stamp(this._v)) {
      this._commit(o, this._v);
    } else {
      this._commit(this._v, o);
    }
    this.close();
    return this;
  };

  /**
   * 真正落值并发事件。`beforechange` 能拦下，拦下后界面不动。
   * @param {Object} a 主值
   * @param {Object|null} b 区间终点
   * @returns {DateCtl} this
   */
  DateCtl.prototype._commit = function (a, b) {
    var next = fmt(a, this._time);
    var next2 = b ? fmt(b, false) : '';
    if (!emit(this, 'beforechange', { value: next, value2: next2 })) {
      return this;
    }
    this._v = a;
    this._v2 = b;
    this._cur = { y: a.y, m: a.m };
    this._paint();
    if (this._open) {
      this._render();
    }
    emit(this, 'input', { value: next, value2: next2 });
    emit(this, 'change', { value: next, value2: next2 });
    return this;
  };

  /**
   * 摆浮层，规则与 combo 一致：贴下沿，不够翻上去，宽度不小于 240px。
   * @returns {DateCtl} this
   */
  DateCtl.prototype._place = function () {
    var r = this.ctl.getBoundingClientRect();
    var p = this.panel;
    p.style.minWidth = Math.max(r.width, 240) + 'px';
    var h = p.offsetHeight;
    var below = global.innerHeight - r.bottom;
    var top = below < h + 8 && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4;
    p.style.top = Math.round(top) + 'px';
    // 同 combo：贴起始边。RTL 下右对齐触发器的右边，否则日历会往右漂出去。
    var w = p.offsetWidth;
    var x = UI.util.isRtl(this.ctl) ? r.right - w : r.left;
    p.style.left = Math.round(Math.max(8, Math.min(x, global.innerWidth - w - 8))) + 'px';
    return this;
  };

  /**
   * 键盘。方向键移一天（跨月自动翻），`Enter` 选，`Esc` 关。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  DateCtl.prototype._key = function (e) {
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
      if (k === 'Enter' || k === 'ArrowDown' || k === ' ') {
        e.preventDefault();
        this.open();
      }
      return;
    }
    if (k === 'Enter') {
      e.preventDefault();
      var base = this._v || { y: this._cur.y, m: this._cur.m, d: 1, h: 0, mi: 0 };
      this._pick(base);
      return;
    }
    var dx = k === 'ArrowLeft' ? -1 : (k === 'ArrowRight' ? 1 : 0);
    var dy = k === 'ArrowUp' ? -7 : (k === 'ArrowDown' ? 7 : 0);
    if (!dx && !dy) {
      return;
    }
    e.preventDefault();
    var cur = this._v || { y: this._cur.y, m: this._cur.m, d: 1, h: 0, mi: 0 };
    var dt = new Date(Date.UTC(cur.y, cur.m, cur.d + dx + dy, cur.h, cur.mi));
    var next = {
      y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate(), h: cur.h, mi: cur.mi
    };
    if (!this._inRange(next)) {
      return;
    }
    this._v = next;
    this._cur = { y: next.y, m: next.m };
    this._paint();
    this._render();
    if (!this._v2 && this.o.mode === 'range') {
      this._v2 = null;
    }
    emit(this, 'change', { value: fmt(next, this._time) });
  };

  /**
   * 展开。
   * @returns {DateCtl} this
   */
  DateCtl.prototype.open = function () {
    if (this._open || this.o.disabled) {
      return this;
    }
    this._open = true;
    this.host.classList.add('is-open');
    this.ctl.setAttribute('aria-expanded', 'true');
    this.panel.classList.remove('yr-hide');
    this._view = 'day';
    this._render();
    this._place();
    var self = this;
    global.requestAnimationFrame(function () {
      if (self._open) {
        self._place();
      }
    });
    document.addEventListener('pointerdown', this._onDoc, true);
    global.addEventListener('resize', this._onFit);
    global.addEventListener('scroll', this._onFit, true);
    emit(this, 'open');
    return this;
  };

  /**
   * 收起。
   * @returns {DateCtl} this
   */
  DateCtl.prototype.close = function () {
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
   * 取值。区间模式返回 `{ value, value2 }`，其余返回字符串。
   * @returns {string|Object} 当前值
   */
  DateCtl.prototype.getValue = function () {
    if (this.o.mode === 'range') {
      return { value: fmt(this._v, false), value2: fmt(this._v2, false) };
    }
    return fmt(this._v, this._time);
  };

  /**
   * 设值。
   * @param {string} v 值，`YYYY-MM-DD` 或 `YYYY-MM-DD HH:mm`
   * @param {string} [v2] 区间终点
   * @param {Object} [o] `{ silent: true }` 不发事件
   * @returns {DateCtl} this
   */
  DateCtl.prototype.setValue = function (v, v2, o) {
    var a = parse(v) || null;
    var b = this.o.mode === 'range' ? (parse(v2) || null) : null;
    if (!(o && o.silent)) {
      if (!emit(this, 'beforechange', { value: fmt(a, this._time), value2: fmt(b, false) })) {
        return this;
      }
    }
    this._v = a;
    this._v2 = b;
    if (a) {
      this._cur = { y: a.y, m: a.m };
    }
    this._paint();
    if (this._open) {
      this._render();
    }
    if (!(o && o.silent)) {
      emit(this, 'change', { value: fmt(a, this._time), value2: fmt(b, false) });
    }
    return this;
  };

  /**
   * 校验。必填之外顺带查范围：设了 min/max 就得守住。
   * @returns {{ok:boolean, msg:string}} 结果
   */
  DateCtl.prototype.validate = function () {
    var v = this._v;
    var m = UI.msg ? UI.msg : function (k, oo, vs, fb) { return fb; };
    if (this.o.required && !v) {
      return { ok: false, msg: m('required', this.o, null, '必填') };
    }
    if (v && !this._inRange(v)) {
      return { ok: false, msg: m('range', this.o, null, '超出可选范围') };
    }
    return { ok: true, msg: '' };
  };

  /**
   * 复位。
   * @returns {DateCtl} this
   */
  DateCtl.prototype.reset = function () {
    return this.setValue(this._init, this._init2, { silent: true });
  };

  /**
   * 启用 / 禁用。
   * @param {boolean} b 是否禁用
   * @returns {DateCtl} this
   */
  DateCtl.prototype.setDisabled = function (b) {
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
   * @returns {DateCtl} this
   */
  DateCtl.prototype.focus = function () {
    this.ctl.focus();
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  DateCtl.prototype.destroy = function () {
    this.close();
    if (this.panel.parentNode) {
      this.panel.parentNode.removeChild(this.panel);
    }
    this.host.classList.remove('yr-date', 'is-open', 'is-disabled', 'is-empty');
    this.host.replaceChildren();
    this.el = null;
    this.ctl = null;
    this.panel = null;
    this.body = null;
    this.view = null;
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  DateCtl.describe = function () {
    return [
      { name: 'mode', type: 'string', required: false, desc: 'date / datetime / range，默认 date' },
      { name: 'value', type: 'string', required: false, desc: '初始值 `YYYY-MM-DD` 或 `YYYY-MM-DD HH:mm`' },
      { name: 'value2', type: 'string', required: false, desc: '区间终点的初始值' },
      { name: 'min', type: 'string', required: false, desc: '可选下界' },
      { name: 'max', type: 'string', required: false, desc: '可选上界' },
      { name: 'clear', type: 'boolean', required: false, desc: '是否给清空按钮，默认 true' },
      { name: 'required', type: 'boolean', required: false, desc: '必填校验' },
      { name: 'disabled', type: 'boolean', required: false, desc: '禁用' }
    ];
  };

  UI.define('date', DateCtl, {
    title: '日期时间',
    group: '表单',
    layout: { mode: 'flow', minW: 120, minH: 32, resizable: ['w'] },
    defs: { mode: 'date', value: '', value2: '', min: '', max: '', clear: true, required: false, disabled: false },
    events: [{ key: 'change', label: '值改变' }, { key: 'input', label: '正在输入' },
      { key: 'open', label: '展开' }, { key: 'close', label: '收起' }]
  });

  UI.selfTest.extend('date: 展开选日与区间两次点击', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var d = new DateCtl(host, { mode: 'date', value: '2026-12-14' });
    d.open();
    var cells = d.body.querySelectorAll('.yr-date__cell').length;
    d.close();
    var one = d.getValue();
    var r = new DateCtl(document.createElement('div'), { mode: 'range' });
    r.setValue('2026-12-01', '2026-12-14', { silent: true });
    var got = r.getValue();
    d.destroy();
    r.destroy();
    host.remove();
    if (cells !== 31 || one !== '2026-12-14' || got.value2 !== '2026-12-14') {
      throw new Error('日期不对：' + cells + '/' + one + '/' + got.value2);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);