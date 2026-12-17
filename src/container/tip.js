/*!
 * yrui · tip
 * @control     tip
 * @name        提示
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 3.8 1.4
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var tipEl = null;
  var tipSeq = null;
  var toastBox = null;

  /**
   * 悬停提示。挂在元素上，鼠标停住或键盘聚焦时才出。
   * @param {string|Element} host 宿主
   * @param {{text?:string, place?:string, delay?:number}} [opts] 配置
   * @example
   * new YR.UI.tip('#btn', { text: '保存并关闭', place: 'top' });
   * YR.UI.tip.toast('已保存', { type: 'ok' });
   */
  function Tip(host, opts) {
    if (!(this instanceof Tip)) {
      return new Tip(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] tip 找不到宿主元素');
    }
    this.o = Object.assign({ text: '', place: 'top', delay: 400 }, opts || {});
    if (!this.o.text && this.host.dataset.tip) {
      this.o.text = this.host.dataset.tip;
    }
    this._on = false;
    this.bind();
  }

  /**
   * 绑事件。
   * @returns {Tip} this
   */
  Tip.prototype.bind = function () {
    var self = this;
    var show = function () {
      clearTimeout(self._t);
      self._t = setTimeout(function () {
        self.show();
      }, self.o.delay);
    };
    var hide = function () {
      clearTimeout(self._t);
      self.hide();
    };
    this.host.addEventListener('pointerenter', show);
    this.host.addEventListener('pointerleave', hide);
    this.host.addEventListener('focus', show);
    this.host.addEventListener('blur', hide);
    // 提示开着时点下去就该收，不然它挡住刚弹出来的菜单
    this.host.addEventListener('pointerdown', hide);
    return this;
  };

  /**
   * 增量更新。提示是"挂在别人身上的一层状态"，改文字不必重绑事件——
   * `bind()` 每次都 addEventListener，重绑只会让监听越积越多。
   * @param {Object} next 新选项（text / place / delay）
   * @returns {Tip} this
   */
  Tip.prototype.update = function (next) {
    Object.assign(this.o, next || {});
    if (this._on) {
      // 正显示着就按新文字重画一遍，位置也跟着重算
      this.show();
    }
    return this;
  };

  /**
   * 显示。
   * @returns {Tip} this
   */
  Tip.prototype.show = function () {
    if (!this.o.text) {
      return this;
    }
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'yr-tip';
      tipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(tipEl);
    }
    tipEl.textContent = this.o.text;
    tipEl.hidden = false;
    this._on = true;
    var r = this.host.getBoundingClientRect();
    var w = tipEl.offsetWidth;
    var h = tipEl.offsetHeight;
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    var place = this.o.place;
    var x = r.left + (r.width - w) / 2;
    var y = r.top - h - 6;
    if (place === 'bottom' || y < 4) {
      y = r.bottom + 6;
      place = 'bottom';
    }
    // place 用的是逻辑命名 start / end，实现也是逻辑的：start 贴起始边，
    // end 贴结束边。LTR 下 start 是左，RTL 下 start 是右——原先写死 left/right，
    // 名字与行为在 RTL 下正好相反。
    var rtl = UI.util.isRtl(this.host);
    if (place === 'start') {
      x = rtl ? r.right - w : r.left;
    } else if (place === 'end') {
      x = rtl ? r.left : r.right - w;
    }
    tipEl.style.left = Math.max(4, Math.min(x, vw - w - 4)) + 'px';
    tipEl.style.top = Math.max(4, Math.min(y, vh - h - 4)) + 'px';
    tipEl.dataset.place = place;
    this.host.setAttribute('aria-describedby', 'yr-tip-body');
    tipEl.id = 'yr-tip-body';
    return this;
  };

  /**
   * 收起。
   * @returns {Tip} this
   */
  Tip.prototype.hide = function () {
    if (!this._on) {
      return this;
    }
    this._on = false;
    this.host.removeAttribute('aria-describedby');
    // 共用同一个气泡：谁最后要显示谁说话，晚一个宏任务收，避免刚开就被这次收掉
    clearTimeout(tipSeq);
    tipSeq = setTimeout(function () {
      if (tipEl) {
        tipEl.hidden = true;
      }
    }, 30);
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Tip.prototype.destroy = function () {
    clearTimeout(this._t);
    this.hide();
  };

  /**
   * 给一批元素按 `data-tip` 统一挂提示。
   * @param {string} [sel] 选择器，默认 `[data-tip]`
   * @returns {Array<Tip>} 实例表
   */
  Tip.scan = function (sel) {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll(sel || '[data-tip]'), function (el) {
      out.push(new Tip(el));
    });
    return out;
  };

  /**
   * 顶部小条提示。自动消失，点一下也能收。
   * @param {string} text 文字
   * @param {{type?:string, timeout?:number}} [opts] 配置
   * @returns {Element} 提示元素
   */
  Tip.toast = function (text, opts) {
    var o = Object.assign({ type: 'info', timeout: 3200 }, opts || {});
    if (!toastBox) {
      toastBox = document.createElement('div');
      toastBox.className = 'yr-toast';
      toastBox.setAttribute('role', 'status');
      toastBox.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastBox);
    }
    var el = document.createElement('div');
    el.className = 'yr-toast__it is-' + o.type;
    el.textContent = text;
    toastBox.appendChild(el);
    // 超过五条就把最老的挤掉，免得一屏全是提示
    while (toastBox.children.length > 5) {
      toastBox.firstChild.remove();
    }
    var kill = function () {
      el.classList.add('is-out');
      setTimeout(function () {
        el.remove();
      }, 200);
    };
    el.addEventListener('click', kill);
    if (o.timeout > 0) {
      setTimeout(kill, o.timeout);
    }
    return el;
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Tip.describe = function () {
    return [
      { name: 'text', type: 'string', required: false, desc: '提示文字，不给就读 `data-tip`' },
      { name: 'place', type: 'string', required: false, desc: '`top`（默认）/ `bottom` / `start` / `end`' },
      { name: 'delay', type: 'number', required: false, desc: '停多久才出，默认 400 毫秒' }
    ];
  };

  UI.define('tip', Tip, {
    title: '提示',
    group: '其他',
    layout: { mode: 'flow', minW: 40, minH: 24, resizable: [] },
    defs: { text: '', place: 'top', delay: 400 }
  });

  UI.selfTest.extend('tip: 显示与收起', function () {
    var host = document.createElement('button');
    host.textContent = 'x';
    document.body.appendChild(host);
    var t = new Tip(host, { text: '说明', delay: 0 });
    t.show();
    var on = !!document.querySelector('.yr-tip:not([hidden])');
    var aria = host.getAttribute('aria-describedby');
    t.hide();
    t.destroy();
    host.remove();
    if (!on || aria !== 'yr-tip-body') {
      throw new Error('提示不对：' + on + '/' + aria);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);