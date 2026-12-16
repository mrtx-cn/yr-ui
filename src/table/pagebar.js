/*!
 * yrui · pagebar
 * @control     pagebar
 * @name        分页器
 * @group       表格
 * @dep         core,util,skin
 * @size-budget 4.9 1.7
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;

  /**
   * 分页器。页码、每页条数、跳转三件，独立控件，`grid` 不内联它——分页可以不装。
   * @param {string|Element} host 宿主元素
   * @param {{total?:number, page?:number, size?:number, sizes?:Array}} [opts] 配置
   * @example
   * var p = new YR.UI.pagebar('#host', { total: 1280, size: 20 });
   * p.on('change', function (e) { grid.reload({ page: e.detail.page, size: e.detail.size }); });
   */
  function Pagebar(host, opts) {
    if (!(this instanceof Pagebar)) {
      return new Pagebar(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] pagebar 找不到宿主元素');
    }
    this.o = Object.assign({ total: 0, page: 1, size: 20, sizes: [10, 20, 50, 100] }, opts || {});
    if (!this.o.sizes || !this.o.sizes.length) {
      this.o.sizes = [10, 20, 50, 100];
    }
    // 序号只在第一次构造时取：`UI.renew` 用同一实例重走构造，复用才不会让内部 id 跳号
    this._seq = this._seq || ++SEQ;
    this.mount();
    this.render();
  }

  /**
   * 发事件。
   * @param {Pagebar} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {void}
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, Object.assign({ target: self, type: type }, data || {}));
  }

  /**
   * 建骨架。
   * @returns {Pagebar} this
   */
  Pagebar.prototype.mount = function () {
    var self = this;
    this.host.classList.add('yr-pagebar');
    this.host.replaceChildren();
    this.host.addEventListener('click', function (e) {
      var b = e.target.closest('.yr-pagebar__b');
      if (b && !b.disabled) {
        self.setPage(Number(b.dataset.p));
      }
    });
    this.host.addEventListener('change', function (e) {
      if (e.target.classList.contains('yr-pagebar__size')) {
        self.o.size = Number(e.target.value);
        self.page = 1;
        self.render();
        emit(self, 'change', { page: 1, size: self.o.size });
      }
    });
    this.host.addEventListener('keydown', function (e) {
      if (e.target.classList.contains('yr-pagebar__jump') && e.key === 'Enter') {
        var n = Number(e.target.value);
        if (n > 0) {
          self.setPage(n);
        }
      }
    });
    return this;
  };

  /**
   * 总页数。
   * @returns {number} 页数
   */
  Pagebar.prototype.pages = function () {
    return Math.max(1, Math.ceil(this.o.total / Math.max(1, this.o.size)));
  };

  /**
   * 整块重画。
   * @returns {Pagebar} this
   */
  Pagebar.prototype.render = function () {
    var self = this;
    var cur = this.page || 1;
    var last = this.pages();
    this.host.replaceChildren();

    var info = document.createElement('span');
    info.className = 'yr-pagebar__info';
    info.textContent = '共 ' + this.o.total + ' 条';
    this.host.appendChild(info);

    var add = function (label, p, dis, on) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'yr-pagebar__b' + (on ? ' is-on' : '');
      b.textContent = label;
      b.dataset.p = String(p);
      b.disabled = !!dis;
      if (on) {
        b.setAttribute('aria-current', 'page');
      }
      self.host.appendChild(b);
      return b;
    };

    var prev = add('‹', cur - 1, cur <= 1);
    prev.setAttribute('aria-label', '上一页');

    // 页码窗口：首末页常在，当前页左右各一页，其余折成省略号
    var list = [];
    for (var i = 1; i <= last; i++) {
      if (i === 1 || i === last || (i >= cur - 1 && i <= cur + 1)) {
        list.push(i);
      } else if (list[list.length - 1] !== '…') {
        list.push('…');
      }
    }
    list.forEach(function (p) {
      if (p === '…') {
        var s = document.createElement('span');
        s.className = 'yr-pagebar__gap';
        s.textContent = '…';
        self.host.appendChild(s);
        return;
      }
      add(String(p), p, false, p === cur);
    });

    var next = add('›', cur + 1, cur >= last);
    next.setAttribute('aria-label', '下一页');

    var size = document.createElement('select');
    size.className = 'yr-pagebar__size';
    size.setAttribute('aria-label', '每页条数');
    this.o.sizes.forEach(function (n) {
      var op = document.createElement('option');
      op.value = String(n);
      op.textContent = n + ' 条/页';
      op.selected = n === self.o.size;
      size.appendChild(op);
    });
    this.host.appendChild(size);

    if (last > 7) {
      var to = document.createElement('label');
      to.className = 'yr-pagebar__jumpbox';
      var inp = document.createElement('input');
      inp.className = 'yr-pagebar__jump';
      inp.type = 'number';
      inp.min = '1';
      inp.max = String(last);
      inp.setAttribute('aria-label', '跳转到第几页');
      to.appendChild(document.createTextNode('跳至'));
      to.appendChild(inp);
      to.appendChild(document.createTextNode('页'));
      this.host.appendChild(to);
    }
    return this;
  };

  /**
   * 翻页。越界自动夹住，同页不重画。
   * @param {number} p 页码
   * @returns {Pagebar} this
   */
  Pagebar.prototype.setPage = function (p) {
    var last = this.pages();
    var n = Math.max(1, Math.min(Math.floor(p) || 1, last));
    if (n === this.page) {
      return this;
    }
    this.page = n;
    this.render();
    emit(this, 'change', { page: n, size: this.o.size });
    return this;
  };

  /**
   * 改总条数。当前页超出范围时回落到最后一页。
   * @param {number} total 总条数
   * @returns {Pagebar} this
   */
  Pagebar.prototype.setTotal = function (total) {
    this.o.total = Math.max(0, total || 0);
    this.page = Math.min(this.page || 1, this.pages());
    this.render();
    return this;
  };

  /**
   * 取当前页码。
   * @returns {number} 页码
   */
  Pagebar.prototype.getPage = function () {
    return this.page || 1;
  };

  /**
   * 取每页条数。
   * @returns {number} 条数
   */
  Pagebar.prototype.getSize = function () {
    return this.o.size;
  };

  /**
   * 加监听。
   * @param {string} type 事件名
   * @param {Function} fn 处理函数
   * @returns {Pagebar} this
   */
  Pagebar.prototype.on = function (type, fn) {
    this.host.addEventListener('yr:' + type, fn);
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Pagebar.prototype.destroy = function () {
    this.host.classList.remove('yr-pagebar');
    this.host.replaceChildren();
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Pagebar.describe = function () {
    return [
      { name: 'total', type: 'number', required: false, desc: '总条数，默认 0' },
      { name: 'page', type: 'number', required: false, desc: '当前页，从 1 起' },
      { name: 'size', type: 'number', required: false, desc: '每页条数，默认 20' },
      { name: 'sizes', type: 'array', required: false, desc: '可选条数，默认 10 / 20 / 50 / 100' }
    ];
  };

  UI.define('pagebar', Pagebar, {
    title: '分页条',
    group: '表格',
    layout: { mode: 'flow', minW: 200, minH: 36, resizable: ['w'] },
    defs: { total: 0, page: 1, size: 20, sizes: [10, 20, 50, 100] },
    events: [{ key: 'change', label: '翻页' }]
  });

  UI.selfTest.extend('pagebar: 翻页与越界', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var p = new Pagebar(host, { total: 250, size: 20 });
    var pages = p.pages();
    p.setPage(9);
    var too = p.getPage();
    p.setPage(99);
    var last = p.getPage();
    p.setTotal(30);
    var back = p.getPage();
    p.destroy();
    host.remove();
    if (pages !== 13 || too !== 9 || last !== 13 || back !== 2) {
      throw new Error('分页不对：' + pages + '/' + too + '/' + last + '/' + back);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);