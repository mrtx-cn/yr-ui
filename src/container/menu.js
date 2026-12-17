/*!
 * yrui · menu
 * @control     menu
 * @name        菜单
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 7 1.5
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  /**
   * 菜单。右键菜单与下拉菜单同一套：给坐标就在那儿弹出，给按钮就贴边弹出。
   * @param {Array|Object} opts 菜单项数组，或 `{ items, target }`
   * @example
   * var m = new YR.UI.menu({
   *   target: '#btn',
   *   items: [
   *     { id: 'new', text: '新建' },
   *     { divider: true },
   *     { id: 'fmt', text: '格式', children: [{ id: 'bold', text: '加粗' }] }
   *   ]
   * });
   * m.on('select', function (e) { ... });
   * host.addEventListener('contextmenu', function (e) { m.openAt(e.clientX, e.clientY); });
   */
  function Menu(opts) {
    if (!(this instanceof Menu)) {
      return new Menu(opts);
    }
    this.o = Array.isArray(opts) ? { items: opts } : Object.assign({ items: [] }, opts || {});
    this.items = this.o.items || [];
    this.stack = [];
    this.mount();
    if (this.o.target) {
      this.attach(this.o.target);
    }
  }

  /**
   * 发事件。
   * @param {Menu} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {void}
   */
  function emit(self, type, data) {
    return UI.emit(self.el, type, Object.assign({ target: self, type: type }, data || {}));
  }

  /**
   * 建根节点（一个隐藏的浮层容器）。
   * @returns {Menu} this
   */
  Menu.prototype.mount = function () {
    var self = this;
    this.el = document.createElement('div');
    this.el.className = 'yr-menu';
    this.el.setAttribute('role', 'menu');
    this.el.hidden = true;
    document.body.appendChild(this.el);

    this.el.addEventListener('click', function (e) {
      var li = e.target.closest('.yr-menu__it');
      if (!li || li.classList.contains('is-disabled') || li.dataset.sub === '1') {
        return;
      }
      self._pick(li.dataset.id);
    });
    this.el.addEventListener('pointerover', function (e) {
      var li = e.target.closest('.yr-menu__it');
      if (!li) {
        return;
      }
      self._mark(li);
      // 移进带子菜单的项就把旧的子层收掉，避免一屏铺开好几层
      if (li.dataset.sub !== '1') {
        self._closeFrom(1);
      }
    });
    this.el.addEventListener('keydown', function (e) {
      self._key(e);
    });

    // 点外面关、滚轮关、窗口改尺寸关：浮层最怕位置失效还赖着
    this._outside = function (e) {
      if (!self.el.contains(e.target)) {
        self.close('outside');
      }
    };
    this._onglobal = function () {
      self.close('blur');
    };
    return this;
  };

  /**
   * 绑到某个按钮 / 区域上，点一下就弹出。
   * @param {string|Element} target 宿主
   * @returns {Menu} this
   */
  Menu.prototype.attach = function (target) {
    var self = this;
    var el = typeof target === 'string' ? UI.$(target) : target;
    if (!el) {
      return this;
    }
    el.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      self.openAt(e.clientX, e.clientY);
    });
    el.addEventListener('click', function (e) {
      if (self.o.contextOnly) {
        return;
      }
      e.preventDefault();
      var r = el.getBoundingClientRect();
      self.openAt(r.left, r.bottom + 4);
    });
    return this;
  };

  /**
   * 在指定位置弹出。
   * @param {number} x 视口横坐标
   * @param {number} y 视口纵坐标
   * @returns {Menu} this
   */
  Menu.prototype.openAt = function (x, y) {
    this._closeFrom(0);
    this._render(0, this.items, this.el);
    this.el.hidden = false;
    this.el.classList.add('is-open');
    this._place(this.el, x, y);
    this._x = x;
    this._y = y;
    var first = this.el.querySelector('.yr-menu__it:not(.is-disabled)');
    if (first) {
      this._mark(first);
      first.focus();
    }
    document.addEventListener('pointerdown', this._outside, true);
    window.addEventListener('scroll', this._onglobal, true);
    window.addEventListener('resize', this._onglobal);
    emit(this, 'open', { x: x, y: y });
    return this;
  };

  /**
   * 摆位置：出界就翻到另一侧。
   * @param {Element} panel 面板
   * @param {number} x 横坐标
   * @param {number} y 纵坐标
   * @returns {Element} 面板
   */
  Menu.prototype._place = function (panel, x, y) {
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    var w = panel.offsetWidth;
    var h = panel.offsetHeight;
    panel.style.left = Math.max(4, Math.min(x, vw - w - 4)) + 'px';
    panel.style.top = Math.max(4, Math.min(y, vh - h - 4)) + 'px';
    // is-flip-x 的语义统一成"从**起始边**溢出、往里靠一格"，两个方向才自洽：
    // LTR 起始边是右，RTL 起始边是左。原先只看右边，RTL 下左边溢出时既不提示、
    // 而一旦右边溢出又往错的方向挪，1 格 4px 的错位看不出来但确实歪着。
    var startOver = UI.util.isRtl(panel) ? x < 4 : x + w > vw - 4;
    panel.classList.toggle('is-flip-x', startOver);
    panel.classList.toggle('is-flip-y', y + h > vh);
    return panel;
  };

  /**
   * 画一层菜单项。
   * @param {number} level 层级（0 是根）
   * @param {Array} items 菜单项
   * @param {Element} panel 面板
   * @returns {void}
   */
  Menu.prototype._render = function (level, items, panel) {
    var self = this;
    panel.replaceChildren();
    items.forEach(function (it) {
      var li = document.createElement('div');
      if (it.divider) {
        li.className = 'yr-menu__sep';
        panel.appendChild(li);
        return;
      }
      li.className = 'yr-menu__it' + (it.disabled ? ' is-disabled' : '') + (it.children ? ' has-sub' : '');
      li.dataset.id = it.id || '';
      li.tabIndex = -1;
      li.setAttribute('role', 'menuitem');
      if (it.disabled) {
        li.setAttribute('aria-disabled', 'true');
      }
      var t = document.createElement('span');
      t.className = 'yr-menu__t';
      t.textContent = it.text;
      li.appendChild(t);
      if (it.children) {
        li.dataset.sub = '1';
        var ar = document.createElement('span');
        ar.className = 'yr-menu__ar';
        ar.textContent = '›';
        ar.setAttribute('aria-hidden', 'true');
        li.appendChild(ar);
      }
      li._sub = it.children || null;
      panel.appendChild(li);
      self._level = Math.max(self._level || 0, level);
    });
    panel.dataset.level = String(level);
  };

  /**
   * 高亮某项。
   * @param {Element} li 菜单项
   * @returns {void}
   */
  Menu.prototype._mark = function (li) {
    var panel = li.parentNode;
    Array.prototype.forEach.call(panel.children, function (n) {
      n.classList.remove('is-hot');
    });
    li.classList.add('is-hot');
  };

  /**
   * 打开某项的子菜单（右 / 左翻）。
   * @param {Element} li 菜单项
   * @returns {void}
   */
  Menu.prototype._sub = function (li) {
    var level = Number(li.parentNode.dataset.level) + 1;
    this._closeFrom(level);
    var sub = document.createElement('div');
    sub.className = 'yr-menu yr-menu--sub';
    sub.setAttribute('role', 'menu');
    document.body.appendChild(sub);
    this._render(level, li._sub, sub);
    this.stack[level] = sub;
    var r = li.getBoundingClientRect();
    var vw = document.documentElement.clientWidth;
    // 子菜单默认往"结束边"展开：LTR 是右、RTL 是左。原先只写死往右、
    // 放不下才往左，整页 RTL 下每一级都先探到屏幕外再弹回来，看着像闪烁。
    var rtl = UI.util.isRtl(li);
    var leftward = rtl;
    var x = leftward ? r.left - sub.offsetWidth - 2 : r.right - 2;
    if (leftward && x < 4) {
      x = r.right - 2;
    } else if (!leftward && x + sub.offsetWidth > vw - 4) {
      x = r.left - sub.offsetWidth - 2;
    }
    this._place(sub, x, r.top - 2);
    var first = sub.querySelector('.yr-menu__it:not(.is-disabled)');
    if (first) {
      this._mark(first);
      first.focus();
    }
  };

  /**
   * 收掉第 n 层及更深的浮层。
   * @param {number} n 起始层级
   * @returns {void}
   */
  Menu.prototype._closeFrom = function (n) {
    for (var i = n; i < this.stack.length; i++) {
      if (this.stack[i]) {
        this.stack[i].remove();
      }
    }
    this.stack.length = Math.min(this.stack.length, n);
  };

  /**
   * 点了某项。
   * @param {string} id 项 id
   * @returns {void}
   */
  Menu.prototype._pick = function (id) {
    var hit = null;
    var walk = function (list) {
      list.forEach(function (it) {
        if (it.id === id) {
          hit = it;
        } else if (it.children) {
          walk(it.children);
        }
      });
    };
    walk(this.items);
    if (hit && typeof hit.onClick === 'function') {
      hit.onClick(hit);
    }
    this.close('pick');
    emit(this, 'select', { id: id, item: hit });
  };

  /**
   * 键盘：`↑↓` 走项、`→` 进子层、`←` 退回上层、`Enter` 选、`Esc` 关、`Home`/`End` 到两端。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  Menu.prototype._key = function (e) {
    var panel = e.target.closest ? e.target.closest('.yr-menu') : null;
    if (!panel) {
      return;
    }
    var all = Array.prototype.filter.call(panel.children, function (n) {
      return n.classList.contains('yr-menu__it') && !n.classList.contains('is-disabled');
    });
    var i = all.indexOf(panel.querySelector('.is-hot'));
    var k = e.key;
    if (k === 'Escape') {
      e.preventDefault();
      this.close('esc');
      return;
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      var step = k === 'ArrowDown' ? 1 : -1;
      var next = all[Math.max(0, Math.min(all.length - 1, (i < 0 ? -1 : i) + step))];
      if (next) {
        this._mark(next);
        next.focus();
      }
      return;
    }
    if (k === 'Home' || k === 'End') {
      e.preventDefault();
      var edge = all[k === 'Home' ? 0 : all.length - 1];
      if (edge) {
        this._mark(edge);
        edge.focus();
      }
      return;
    }
    var cur = all[i];
    if (k === 'ArrowRight' && cur && cur._sub) {
      e.preventDefault();
      this._sub(cur);
      return;
    }
    if (k === 'ArrowLeft') {
      var lv = Number(panel.dataset.level);
      if (lv > 0) {
        e.preventDefault();
        this._closeFrom(lv);
        var parent = this.stack[lv - 1] || this.el;
        var hot = parent.querySelector('.is-hot');
        if (hot) {
          hot.focus();
        }
      }
      return;
    }
    if ((k === 'Enter' || k === ' ') && cur) {
      e.preventDefault();
      if (cur._sub) {
        this._sub(cur);
      } else {
        this._pick(cur.dataset.id);
      }
    }
  };

  /**
   * 关掉整张菜单。
   * @param {string} [why] 关闭原因
   * @returns {Menu} this
   */
  Menu.prototype.close = function (why) {
    if (this.el.hidden) {
      return this;
    }
    this._closeFrom(0);
    this.el.hidden = true;
    this.el.classList.remove('is-open');
    document.removeEventListener('pointerdown', this._outside, true);
    window.removeEventListener('scroll', this._onglobal, true);
    window.removeEventListener('resize', this._onglobal);
    emit(this, 'close', { why: why || 'api' });
    return this;
  };

  /**
   * 换菜单项。
   * @param {Array} items 菜单项
   * @returns {Menu} this
   */
  Menu.prototype.setItems = function (items) {
    this.items = items || [];
    return this;
  };

  /**
   * 加监听。
   * @param {string} type 事件名
   * @param {Function} fn 处理函数
   * @returns {Menu} this
   */
  Menu.prototype.on = function (type, fn) {
    this.el.addEventListener('yr:' + type, fn);
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Menu.prototype.destroy = function () {
    this.close('destroy');
    this.el.remove();
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Menu.describe = function () {
    return [
      { name: 'items', type: 'array', required: true, desc: '项 `[{ id, text, disabled, children }]`' },
      { name: 'target', type: 'string', required: false, desc: '绑定的宿主：右键弹菜单，左键贴底边弹' },
      { name: 'contextOnly', type: 'boolean', required: false, desc: '只响应右键，左键不弹' }
    ];
  };

  UI.define('menu', Menu, {
    title: '菜单',
    group: '容器',
    layout: { mode: 'block', minW: 120, minH: 40, resizable: ['w'] },
    defs: { items: [] },
    events: [{ key: 'open', label: '展开' }, { key: 'select', label: '选中' }, { key: 'close', label: '收起' }]
  });

  UI.selfTest.extend('menu: 弹出与关闭', function () {
    var m = new Menu({ items: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] });
    m.openAt(20, 20);
    var open = !m.el.hidden;
    m.close('api');
    var shut = m.el.hidden;
    m.destroy();
    if (!open || !shut) {
      throw new Error('菜单不对：' + open + '/' + shut);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);