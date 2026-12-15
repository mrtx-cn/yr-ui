/*!
 * yrui · pager
 * @control     pager
 * @name        分屏器
 * @group       桌面壳
 * @dep         core,util,skin,shell
 * @size-budget 4 1.4
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  /**
   * 分屏器。桌面分页：一页一个圆点，底部居中；横屏靠左时用横条形态。
   * 果冻动画是 P2（`组包规范.md` 第十二节），v1 只做展开与高亮。
   * @param {string|Element} host 宿主元素
   * @param {{count?:number, index?:number, mode?:string, labels?:Array<string>}} [opts] 配置
   * @example
   * var pg = new YR.UI.pager('#pager', { count: 3, index: 0 });
   */
  function Pager(host, opts) {
    if (!(this instanceof Pager)) {
      return new Pager(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] pager 找不到宿主元素');
    }
    this.opts = Object.assign({ count: 3, index: 0, mode: 'dots', labels: [] }, opts || {});
    this._index = 0;
    this._mounted = false;
    this.list = null;
    this.mount();
  }

  /**
   * 发事件。与其他控件同一套写法。
   * @param {Pager} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @param {boolean} [cancelable] 是否可取消
   * @returns {boolean}
   */
  function emit(self, type, data, cancelable) {
    return self.host.dispatchEvent(new CustomEvent('yr:' + type, {
      detail: { target: self, type: type, data: data || {} },
      cancelable: !!cancelable,
      bubbles: true
    }));
  }

  /**
   * 建 DOM。连调两次不重复建。
   * @returns {Pager} this
   */
  Pager.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-pager');
    this.host.setAttribute('data-mode', this.opts.mode === 'bars' ? 'bars' : 'dots');

    this.list = document.createElement('div');
    this.list.className = 'yr-pager__list';
    this.list.setAttribute('role', 'tablist');
    this.list.addEventListener('click', function (ev) {
      var dot = ev.target.closest('.yr-pager__dot');
      if (dot) {
        self.setIndex(Number(dot.getAttribute('data-index')));
      }
    });
    this.list.addEventListener('keydown', function (ev) {
      var step = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0;
      if (!step) {
        return;
      }
      ev.preventDefault();
      self.setIndex(self._index + step);
      var dot = self.list.children[self._index];
      if (dot) {
        dot.focus();
      }
    });
    this.host.appendChild(this.list);

    this._build();
    this.setIndex(this.opts.index, true);
    return this;
  };

  /**
   * 按 count 重建圆点。数量没变就不动 DOM。
   * @returns {void}
   */
  Pager.prototype._build = function () {
    var n = Math.max(1, Number(this.opts.count) || 1);
    if (this.list.children.length === n) {
      return;
    }
    this.list.textContent = '';
    for (var i = 0; i < n; i += 1) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'yr-pager__dot';
      dot.setAttribute('data-index', String(i));
      dot.setAttribute('role', 'tab');
      var label = this.opts.labels[i] || '第 ' + (i + 1) + ' 页';
      dot.setAttribute('aria-label', label);
      dot.title = label;
      this.list.appendChild(dot);
    }
  };

  /**
   * 切页。越界自动夹到首尾，`beforechange` 可拦。
   * @param {number} index 目标页，从 0 起
   * @param {boolean} [silent] 内部初始化用，不发事件
   * @returns {number} 生效后的页号
   */
  Pager.prototype.setIndex = function (index, silent) {
    var n = this.list.children.length;
    var to = Math.min(Math.max(Number(index) || 0, 0), n - 1);
    var from = this._index;
    if (to === from && silent !== true) {
      return from;
    }
    if (!silent) {
      if (!emit(this, 'beforechange', { from: from, to: to }, true)) {
        return from;
      }
      this._index = to;
      emit(this, 'change', { from: from, to: to, index: to });
      emit(this, 'pick', { index: to });
    } else {
      this._index = to;
    }
    // 一次只亮一个点：整段重排比逐个 toggle 稳，点数是个位数，成本可忽略
    for (var i = 0; i < n; i += 1) {
      var dot = this.list.children[i];
      var on = i === to;
      dot.classList.toggle('is-active', on);
      dot.setAttribute('aria-selected', on ? 'true' : 'false');
      dot.tabIndex = on ? 0 : -1;
    }
    return to;
  };

  /**
   * 改页数。当前页不越界就不动。
   * @param {number} count 页数
   * @returns {Pager} this
   */
  Pager.prototype.setCount = function (count) {
    this.opts.count = Number(count) || 1;
    this._build();
    this.setIndex(this._index, true);
    return this;
  };

  /**
   * 当前页号。
   * @returns {number}
   */
  Pager.prototype.index = function () {
    return this._index;
  };

  /**
   * 页数。
   * @returns {number}
   */
  Pager.prototype.count = function () {
    return this.list ? this.list.children.length : 0;
  };

  /**
   * 拆干净，可再 mount。
   * @returns {void}
   */
  Pager.prototype.destroy = function () {
    this.host.classList.remove('yr-pager');
    this.host.removeAttribute('data-mode');
    this.host.textContent = '';
    this.list = null;
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Pager.describe = function () {
    return [
      { name: 'count', type: 'number', required: false, desc: '页数，默认 3' },
      { name: 'index', type: 'number', required: false, desc: '初始页，从 0 起' },
      { name: 'mode', type: 'string', required: false, desc: 'dots 或 bars（横屏靠左三根小条）' },
      { name: 'labels', type: 'array', required: false, desc: '每页的可读名，用于 aria-label 与 title' }
    ];
  };

  UI.define('pager', Pager, {
    title: '分页器',
    group: '表格',
    layout: { mode: 'flow', minW: 120, minH: 32, resizable: ['w'] },
    defs: { count: 3, index: 0, mode: 'dots', labels: [] }
  });

  UI.selfTest.extend('pager: 点随页数增减、越界被夹住', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var pg = new Pager(host, { count: 2, index: 5 });
    var two = pg.count();
    var clamped = pg.index();
    pg.setCount(5);
    var five = pg.count();
    pg.setIndex(9);
    var last = pg.index();
    pg.destroy();
    document.body.removeChild(host);
    if (two !== 2 || clamped !== 1 || five !== 5 || last !== 4) {
      throw new Error('分屏器不对：' + [two, clamped, five, last].join('/'));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);