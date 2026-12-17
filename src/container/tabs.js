/*!
 * yrui · tabs
 * @control     tabs
 * @name        标签页
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 6.8 2
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;

  /**
   * 标签页。可关闭、可拖拽排序，标签溢出横向滚动不换行。
   * @param {string|Element} host 宿主元素
   * @param {{items?:Array, active?:string, closable?:boolean}} [opts] 配置
   * @example
   * var t = new YR.UI.tabs('#host', {
   *   items: [{ id: 'a', title: '出库单' }, { id: 'b', title: '入库单' }]
   * });
   * t.on('change', function (e) { ... });  // 或直接监听宿主上的 yr:change
   */
  function Tabs(host, opts) {
    if (!(this instanceof Tabs)) {
      return new Tabs(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] tabs 找不到宿主元素');
    }
    this.o = Object.assign({ items: [], active: '', closable: false }, opts || {});
    // 序号只在第一次构造时取：`UI.renew` 用同一实例重走构造，复用才不会让内部 id 跳号
    this._seq = this._seq || ++SEQ;
    this._drag = null;
    this.items = [];
    this.mount();
    this.setItems(this.o.items, this.o.active);
  }

  /**
   * 发事件。
   * @param {Tabs} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, Object.assign({ target: self, type: type }, data || {}), type === 'beforeclose');
  }

  /**
   * 建骨架。重复调用不重建。
   * @returns {Tabs} this
   */
  Tabs.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var h = this.host;

    h.classList.add('yr-tabs');
    h.replaceChildren();

    this.bar = document.createElement('div');
    this.bar.className = 'yr-tabs__bar';
    this.bar.setAttribute('role', 'tablist');
    h.appendChild(this.bar);

    this.body = document.createElement('div');
    this.body.className = 'yr-tabs__body';
    h.appendChild(this.body);

    this.bar.addEventListener('click', function (e) {
      var x = e.target.closest('.yr-tabs__x');
      if (x) {
        e.stopPropagation();
        self.remove(x.parentNode.dataset.id);
        return;
      }
      var tab = e.target.closest('.yr-tabs__tab');
      if (tab) {
        self.activate(tab.dataset.id);
      }
    });
    this.bar.addEventListener('keydown', function (e) {
      self._key(e);
    });

    // 拖拽排序：按下先记位置，动过 8px 才算拖，避免点一下把标签挪走
    this.bar.addEventListener('pointerdown', function (e) {
      var tab = e.target.closest('.yr-tabs__tab');
      if (!tab || e.target.closest('.yr-tabs__x') || e.button !== 0) {
        return;
      }
      self._drag = { el: tab, x: e.clientX, y: e.clientY, moved: false, id: tab.dataset.id };
      tab.setPointerCapture(e.pointerId);
    });
    this.bar.addEventListener('pointermove', function (e) {
      var d = self._drag;
      if (!d) {
        return;
      }
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x) < 8 && Math.abs(e.clientY - d.y) < 8) {
          return;
        }
        d.moved = true;
        d.el.classList.add('is-drag');
      }
      var over = document.elementFromPoint(e.clientX, e.clientY);
      var target = over && over.closest ? over.closest('.yr-tabs__tab') : null;
      if (target && target !== d.el) {
        var r = target.getBoundingClientRect();
        // 同 grid 列拖拽：视觉右半边在 RTL 下等于 DOM 里的"前一个"，
        // 直接拿 clientX 判 after 会把标签插到反方向去。
        var after = (e.clientX > r.left + r.width / 2) !== UI.util.isRtl(self.el);
        self.bar.insertBefore(d.el, after ? target.nextSibling : target);
      }
    });
    var stop = function () {
      var d = self._drag;
      if (!d) {
        return;
      }
      self._drag = null;
      d.el.classList.remove('is-drag');
      if (d.moved) {
        self._sync();
        emit(self, 'reorder', { order: self.items.map(function (i) { return i.id; }) });
      }
    };
    this.bar.addEventListener('pointerup', stop);
    this.bar.addEventListener('pointercancel', stop);

    this.el = this.bar;
    return this;
  };

  /**
   * 换一批标签。已有的内容元素会跟着 item 走，不会被清掉。
   * @param {Array} items 标签清单 `[{ id, title, content?, closable? }]`
   * @param {string} [active] 激活哪个
   * @returns {Tabs} this
   */
  Tabs.prototype.setItems = function (items, active) {
    var self = this;
    this.items = (items || []).map(function (it) {
      return Object.assign({}, it);
    });
    this.bar.replaceChildren();
    this.body.replaceChildren();
    // 标签与面板一趟建完：两趟循环代码多一倍，还得再对一次顺序
    this.items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'yr-tabs__tab';
      b.dataset.id = it.id;
      b.setAttribute('role', 'tab');
      b.id = 'yr-tab-' + self._seq + '-' + it.id;
      var t = document.createElement('span');
      t.className = 'yr-tabs__t';
      t.textContent = it.title;
      b.appendChild(t);
      if (it.closable === undefined ? self.o.closable : it.closable) {
        var x = document.createElement('span');
        x.className = 'yr-tabs__x';
        x.textContent = '×';
        x.setAttribute('aria-hidden', 'true');
        b.appendChild(x);
      }
      self.bar.appendChild(b);

      var p = document.createElement('div');
      p.className = 'yr-tabs__pane';
      p.id = 'yr-pane-' + self._seq + '-' + it.id;
      p.dataset.id = it.id;
      p.setAttribute('role', 'tabpanel');
      p.hidden = true;
      if (it.content instanceof Element) {
        p.appendChild(it.content);
      } else if (it.content) {
        p.textContent = String(it.content);
      }
      self.body.appendChild(p);
    });
    var want = active || this._active || (this.items[0] && this.items[0].id);
    this._active = '';
    this.activate(want, { silent: true });
    return this;
  };

  /**
   * 激活某个标签。
   * @param {string} id 标签 id
   * @param {{silent?:boolean}} [o] `silent` 不发 change
   * @returns {Tabs} this
   */
  Tabs.prototype.activate = function (id, o) {
    if (!id || id === this._active) {
      return this;
    }
    var found = false;
    this.items.forEach(function (it) {
      if (it.id === id) {
        found = true;
      }
    });
    if (!found) {
      return this;
    }
    this._active = id;
    var self = this;
    this.items.forEach(function (it) {
      var tab = self._tabEl(it.id);
      var pane = self.body.querySelector('#yr-pane-' + self._seq + '-' + it.id);
      var on = it.id === id;
      if (tab) {
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
        tab.classList.toggle('is-on', on);
        if (on) {
          tab.setAttribute('aria-controls', pane.id);
        }
      }
      pane.hidden = !on;
      pane.setAttribute('aria-labelledby', tab.id);
    });
    if (!(o && o.silent)) {
      emit(this, 'change', { id: id });
    }
    return this;
  };

  /**
   * 取当前激活的 id。
   * @returns {string} id
   */
  Tabs.prototype.getActive = function () {
    return this._active || '';
  };

  /**
   * 取某个标签的 id 对应的元素（内部用）。
   * @param {string} id 标签 id
   * @returns {Element|null} 元素
   */
  Tabs.prototype._tabEl = function (id) {
    return this.bar.querySelector('[data-id="' + id + '"]');
  };

  /**
   * 槽：某个标签页的面板（key 就是标签 id）。给 `UI.page` 放子节点用。
   * @param {string} key 标签 id
   * @returns {Element|null} 面板元素
   */
  Tabs.prototype.slot = function (key) {
    var panes = this.body.querySelectorAll('.yr-tabs__pane');
    for (var i = 0; i < panes.length; i++) {
      if (panes[i].dataset.id === key) {
        return panes[i];
      }
    }
    return null;
  };

  /**
   * 现有槽清单（每个标签页一个）。
   * @returns {Array<string>} 槽键
   */
  Tabs.prototype.slotKeys = function () {
    return this.items.map(function (it) {
      return it.id;
    });
  };

  /**
   * 按 DOM 顺序回写 items，拖拽结束与删除后都走这里。
   * @returns {Tabs} this
   */
  Tabs.prototype._sync = function () {
    var self = this;
    var order = Array.prototype.map.call(this.bar.children, function (n) {
      return n.dataset.id;
    });
    var sorted = [];
    order.forEach(function (id) {
      self.items.forEach(function (it) {
        if (it.id === id) {
          sorted.push(it);
        }
      });
    });
    this.items = sorted;
    return this;
  };

  /**
   * 键盘。`←→` 换标签（自动激活），`Home` / `End` 到头尾，`Delete` 关当前。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  Tabs.prototype._key = function (e) {
    var k = e.key;
    if (k === 'Delete' || k === 'Backspace') {
      if (this._active) {
        e.preventDefault();
        this.remove(this._active);
      }
      return;
    }
    var dir = k === 'ArrowLeft' ? -1 : (k === 'ArrowRight' ? 1 : 0);
    if (!dir && k !== 'Home' && k !== 'End') {
      return;
    }
    e.preventDefault();
    var ids = this.items.map(function (i) { return i.id; });
    var i = ids.indexOf(this._active);
    var next = k === 'Home' ? 0 : (k === 'End' ? ids.length - 1 : (i + dir + ids.length) % ids.length);
    this.activate(ids[next]);
    var el = this._tabEl(ids[next]);
    if (el) {
      el.focus();
    }
  };

  /**
   * 加一个标签。
   * @param {Object} item 标签 `{ id, title, content }`
   * @param {boolean} [go] 加完是否激活，默认 true
   * @returns {Tabs} this
   */
  Tabs.prototype.add = function (item, go) {
    var keep = this._active;
    this.items.push(Object.assign({}, item));
    this.setItems(this.items, go === false ? keep : item.id);
    return this;
  };

  /**
   * 关一个标签。`beforeclose` 能拦。
   * @param {string} id 标签 id
   * @returns {Tabs} this
   */
  Tabs.prototype.remove = function (id) {
    var idx = -1;
    this.items.forEach(function (it, i) {
      if (it.id === id) {
        idx = i;
      }
    });
    if (idx < 0) {
      return this;
    }
    if (!emit(this, 'beforeclose', { id: id })) {
      return this;
    }
    var wasActive = this._active === id;
    var rest = this.items.filter(function (it) {
      return it.id !== id;
    });
    var next = wasActive ? (rest[Math.min(idx, rest.length - 1)] || {}).id : this._active;
    this.items = rest;
    this.setItems(rest, next || '');
    emit(this, 'close', { id: id });
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Tabs.prototype.destroy = function () {
    this.host.classList.remove('yr-tabs');
    this.host.replaceChildren();
    this.el = null;
    this.bar = null;
    this.body = null;
    this.items = [];
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Tabs.describe = function () {
    return [
      { name: 'items', type: 'array', required: false, desc: '标签 `[{ id, title, content, closable }]`' },
      { name: 'active', type: 'string', required: false, desc: '初始激活的 id' },
      { name: 'closable', type: 'boolean', required: false, desc: '是否都带关闭按钮，默认 false' }
    ];
  };

  UI.define('tabs', Tabs, {
    title: '标签页',
    group: '容器',
    container: true,
    layout: { mode: 'block', minW: 200, minH: 120, resizable: ['w', 'h'] },
    defs: { items: [], active: '', closable: false },
    slots: [{ key: 'tab', label: '标签页', multiple: true }],
    events: [{ key: 'change', label: '切换' }, { key: 'beforeclose', label: '关前（可拦）' }, { key: 'close', label: '关闭' }]
  });

  UI.selfTest.extend('tabs: 激活切换与关闭', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var t = new Tabs(host, {
      items: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
      closable: true
    });
    t.activate('b');
    var one = t.getActive();
    t.remove('b');
    var panes = host.querySelectorAll('.yr-tabs__pane').length;
    var left = t.getActive();
    t.destroy();
    host.remove();
    if (one !== 'b' || panes !== 1 || left !== 'a') {
      throw new Error('标签页不对：' + one + '/' + panes + '/' + left);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);