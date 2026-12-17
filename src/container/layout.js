/*!
 * yrui · layout
 * @control     layout
 * @name        布局
 * @group       容器
 * @dep         core,skin
 * @size-budget 7.0 3
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;

  /**
   * 分栏布局。可拖分隔条、面板可折叠，窄容器自动改为上下堆叠。
   * @param {string|Element} host 宿主元素
   * @param {{direction?:string, panes?:Array, breakpoint?:number}} [opts] 配置
   * @example
   * var l = new YR.UI.layout('#host', {
   *   panes: [{ id: 'nav', title: '目录', size: 220, collapsible: true },
   *           { id: 'main', title: '正文', fill: true }]
   * });
   * l.on('resize', function (e) { ... });  // 或监听宿主上的 yr:resize
   */
  function Layout(host, opts) {
    if (!(this instanceof Layout)) {
      return new Layout(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] layout 找不到宿主元素');
    }
    this.o = Object.assign({ direction: 'h', panes: [], breakpoint: 720, gutter: 6 }, opts || {});
    // 序号只在第一次构造时取：`UI.renew` 用同一实例重走构造，复用才不会让内部 id 跳号
    this._seq = this._seq || ++SEQ;
    this._drag = null;
    this.panes = [];
    this.mount();
    this.setPanes(this.o.panes);
  }

  /**
   * 发事件。
   * @param {Layout} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {void}
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, Object.assign({ target: self, type: type }, data || {}), false);
  }

  /**
   * 建骨架。重复调用不重建。
   * @returns {Layout} this
   */
  Layout.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var h = this.host;
    h.classList.add('yr-layout');
    if (this.o.direction === 'v') {
      h.classList.add('yr-layout--v');
    }

    // 断点看容器自己有多宽，不用全局媒体查询：同一页面里手机档与 PC 档要能并存
    if (global.ResizeObserver) {
      this._ro = new ResizeObserver(function () {
        self._fit();
      });
      this._ro.observe(h);
    }
    this.el = h;
    this._fit();
    return this;
  };

  /**
   * 按容器宽度决定要不要堆叠。
   * @returns {Layout} this
   */
  Layout.prototype._fit = function () {
    if (this.o.direction !== 'h' || this.o.breakpoint <= 0) {
      return this;
    }
    var w = this.host.clientWidth;
    if (w > 0) {
      this.host.classList.toggle('is-stacked', w < this.o.breakpoint);
    }
    return this;
  };

  /**
   * 摆一组面板。
   * @param {Array} panes `[{ id, title, size, min, max, fill, collapsible, content }]`
   * @returns {Layout} this
   */
  Layout.prototype.setPanes = function (panes) {
    var self = this;
    this.panes = (panes || []).map(function (p) {
      return Object.assign({ min: 80 }, p);
    });
    this.host.replaceChildren();
    this.panes.forEach(function (p, i) {
      if (i > 0) {
        var g = document.createElement('div');
        g.className = 'yr-layout__gutter';
        g.dataset.id = p.id;
        g.setAttribute('role', 'separator');
        g.setAttribute('aria-orientation', self.o.direction === 'h' ? 'vertical' : 'horizontal');
        g.setAttribute('aria-label', '调整 ' + (p.title || p.id) + ' 大小');
        g.tabIndex = 0;
        self.host.appendChild(g);
      }
      var box = document.createElement('div');
      box.className = 'yr-layout__pane';
      box.dataset.id = p.id;
      box.dataset.min = String(p.min);

      if (p.title) {
        var hd = document.createElement('div');
        hd.className = 'yr-layout__hd';
        var t = document.createElement('span');
        t.className = 'yr-layout__t';
        t.textContent = p.title;
        hd.appendChild(t);
        if (p.collapsible) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'yr-layout__tg';
          b.textContent = '−';
          b.title = '折叠 / 展开';
          b.setAttribute('aria-expanded', 'true');
          b.setAttribute('aria-controls', 'yr-lay-' + self._seq + '-' + p.id);
          hd.appendChild(b);
        }
        box.appendChild(hd);
      }

      var bd = document.createElement('div');
      bd.className = 'yr-layout__bd';
      bd.id = 'yr-lay-' + self._seq + '-' + p.id;
      if (p.content instanceof Element) {
        bd.appendChild(p.content);
      } else if (p.content) {
        bd.textContent = String(p.content);
      }
      box.appendChild(bd);
      self.host.appendChild(box);

      self._size(box, p);
    });

    this.host.addEventListener('click', this._click = this._click || function (e) {
      var tg = e.target.closest('.yr-layout__tg');
      if (tg) {
        self.toggle(tg.parentNode.parentNode.dataset.id);
      }
    });
    this._bindGutter();
    return this;
  };

  /**
   * 给一块面板落尺寸。`fill` 的吃掉剩余空间。
   * @param {Element} box 面板元素
   * @param {Object} p 面板配置
   * @returns {void}
   */
  Layout.prototype._size = function (box, p) {
    if (p.fill) {
      box.style.flex = '1 1 0';
      box.style.minWidth = box.style.minHeight = '';
      return;
    }
    if (typeof p.size === 'number') {
      box.style.flex = '0 0 ' + p.size + 'px';
    }
  };

  /**
   * 绑分隔条：拖拽与方向键都改前一块的尺寸，后一块按剩余空间走。
   * @returns {Layout} this
   */
  Layout.prototype._bindGutter = function () {
    var self = this;
    var horiz = this.o.direction === 'h';
    this.host.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.yr-layout__gutter');
      if (!g || e.button !== 0) {
        return;
      }
      var prev = g.previousElementSibling;
      var next = g.nextElementSibling;
      if (!prev || !next) {
        return;
      }
      var r1 = prev.getBoundingClientRect();
      var r2 = next.getBoundingClientRect();
      var min2 = Number(next.dataset.min) || 80;
      self._drag = {
        g: g, prev: prev, next: next,
        x: horiz ? e.clientX : e.clientY,
        s1: horiz ? r1.width : r1.height,
        total: (horiz ? r1.width : r1.height) + (horiz ? r2.width : r2.height),
        min1: Number(prev.dataset.min) || 80,
        min2: min2
      };
      try {
        g.setPointerCapture(e.pointerId);
      } catch (err) {
        // 合成事件没有真实指针 id，capture 会抛，拖拽照样能用
      }
      self.host.classList.add('is-col');
    });
    this.host.addEventListener('pointermove', function (e) {
      var d = self._drag;
      if (!d) {
        return;
      }
      var delta = (horiz ? e.clientX : e.clientY) - d.x;
      // RTL 下前一块在视觉右侧，往左拖是"把它拉大"——物理位移要取反，
      // 否则抓着分隔条往左走，右边那块反而被压扁。
      if (horiz && UI.util.isRtl(self.host)) {
        delta = -delta;
      }
      var want = Math.max(d.min1, Math.min(d.s1 + delta, d.total - d.min2));
      self._apply(d.prev, want);
      d.now = want;
    });
    var stop = function (e) {
      var d = self._drag;
      if (!d) {
        return;
      }
      self._drag = null;
      self.host.classList.remove('is-col');
      if (e.type === 'pointerup' && typeof d.now === 'number' && Math.abs(d.now - d.s1) >= 1) {
        emit(self, 'resize', { id: d.prev.dataset.id, size: Math.round(d.now) });
      }
    };
    this.host.addEventListener('pointerup', stop);
    this.host.addEventListener('pointercancel', stop);

    this.host.addEventListener('keydown', function (e) {
      var g = e.target.closest && e.target.closest('.yr-layout__gutter');
      var prev = g && g.previousElementSibling;
      if (!prev) {
        return;
      }
      var step = e.shiftKey ? 40 : 16;
      var dir = horiz
        ? (e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0))
        : (e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0));
      if (!dir) {
        return;
      }
      e.preventDefault();
      // 与拖拽同一口径：RTL 下"往左"是让前一块变大，左右箭头要换过来。
      if (horiz && UI.util.isRtl(self.host)) {
        dir = -dir;
      }
      var cur = prev.getBoundingClientRect()[horiz ? 'width' : 'height'];
      var size = Math.max(Number(prev.dataset.min) || 80, cur + dir);
      self._apply(prev, size);
      emit(self, 'resize', { id: prev.dataset.id, size: Math.round(size) });
    });
    return this;
  };

  /**
   * 落尺寸（拖拽与键盘共用）。
   * @param {Element} box 面板
   * @param {number} px 像素
   * @returns {void}
   */
  Layout.prototype._apply = function (box, px) {
    box.style.flex = '0 0 ' + px + 'px';
  };

  /**
   * 折叠 / 展开某块面板。
   * @param {string} id 面板 id
   * @param {boolean} [on] 指定状态，不传就切换
   * @returns {Layout} this
   */
  Layout.prototype.toggle = function (id, on) {
    var self = this;
    this.panes.forEach(function (p) {
      if (p.id !== id) {
        return;
      }
      var box = self._paneEl(id);
      if (!box) {
        return;
      }
      var want = on === undefined ? !box.classList.contains('is-collapse') : !!on;
      box.classList.toggle('is-collapse', want);
      // 折叠时要清掉内联 flex，不然它优先级比样式表里的窄轨尺寸高，面板收不回去
      if (want) {
        box.dataset.flex = box.style.flex || '';
        box.style.flex = '';
      } else if (box.dataset.flex) {
        box.style.flex = box.dataset.flex;
        delete box.dataset.flex;
      }
      var tg = box.querySelector('.yr-layout__tg');
      if (tg) {
        tg.textContent = want ? '+' : '−';
        tg.setAttribute('aria-expanded', want ? 'false' : 'true');
      }
      emit(self, want ? 'collapse' : 'expand', { id: id });
    });
    return this;
  };

  /**
   * 取某块面板的元素（内部用）。
   * @param {string} id 面板 id
   * @returns {Element|null} 元素
   */
  Layout.prototype._paneEl = function (id) {
    return this.host.querySelector('.yr-layout__pane[data-id="' + id + '"]');
  };

  /**
   * 槽：某块分栏的正文区（key 就是栏 id）。给 `UI.page` 放子节点用。
   * @param {string} key 栏 id
   * @returns {Element|null} 正文元素
   */
  Layout.prototype.slot = function (key) {
    var pane = this._paneEl(key);
    return pane ? pane.querySelector('.yr-layout__bd') : null;
  };

  /**
   * 现有槽清单（每块栏一个）。
   * @returns {Array<string>} 槽键
   */
  Layout.prototype.slotKeys = function () {
    return this.panes.map(function (p) {
      return p.id;
    });
  };

  /**
   * 取当前各块尺寸。
   * @returns {Object} `{ id: 像素 }`
   */
  Layout.prototype.getSizes = function () {
    var horiz = this.o.direction === 'h';
    var out = {};
    Array.prototype.forEach.call(this.host.querySelectorAll('.yr-layout__pane'), function (n) {
      var r = n.getBoundingClientRect();
      out[n.dataset.id] = Math.round(horiz ? r.width : r.height);
    });
    return out;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Layout.prototype.destroy = function () {
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }
    this.host.classList.remove('yr-layout', 'yr-layout--h', 'yr-layout--v', 'is-stacked', 'is-col');
    this.host.replaceChildren();
    this.el = null;
    this.panes = [];
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Layout.describe = function () {
    return [
      { name: 'direction', type: 'string', required: false, desc: '`h` 左右（默认）/ `v` 上下' },
      { name: 'panes', type: 'array', required: true, desc: '面板 `[{ id, title, size, min, collapsible }]`' },
      { name: 'breakpoint', type: 'number', required: false, desc: '容器窄于多少像素改为堆叠，默认 720；0 关闭' }
    ];
  };

  UI.define('layout', Layout, {
    title: '分栏',
    group: '容器',
    container: true,
    layout: { mode: 'block', minW: 160, minH: 80, resizable: ['w', 'h'] },
    defs: { direction: 'h', panes: [], breakpoint: 720 },
    slots: [{ key: 'pane', label: '分栏', multiple: true }]
  });

  UI.selfTest.extend('layout: 折叠与尺寸', function () {
    var host = document.createElement('div');
    host.style.width = '600px';
    host.style.height = '400px';
    document.body.appendChild(host);
    var l = new Layout(host, {
      panes: [{ id: 'a', title: 'A', size: 200, collapsible: true }, { id: 'b', fill: true }]
    });
    var gutters = host.querySelectorAll('.yr-layout__gutter').length;
    l.toggle('a');
    var off = host.querySelector('.yr-layout__pane[data-id="a"]').classList.contains('is-collapse');
    l.toggle('a', false);
    var on = !host.querySelector('.yr-layout__pane[data-id="a"]').classList.contains('is-collapse');
    var w = l.getSizes().a;
    l.destroy();
    host.remove();
    if (gutters !== 1 || !off || !on || w < 190) {
      throw new Error('布局不对：' + gutters + '/' + off + '/' + on + '/' + w);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);