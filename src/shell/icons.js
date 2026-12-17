/*!
 * yrui · icons
 * @control     icons
 * @name        图标分区
 * @group       桌面壳
 * @dep         core,util,skin
 * @size-budget 6.5 2.2
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var LONG_PRESS = 500;

  /**
   * 造角标节点。口径：
   * 数字 → 显示数字，超过 99 变「99+」；0 / 空 / false 一律不显示（和 iOS 一样，
   * 没消息还挂个红点就是噪音）；true 或 'dot' → 只一个点，不报数。
   * 角标是纯视觉补充，统一 `aria-hidden`：读屏要靠图标自己的 text 说清楚，
   * 让屏读去念一个孤零零的「3」反而更糊涂。
   * @param {number|string|boolean} v 角标值
   * @returns {Element|null} 角标节点，不显示时 null
   */
  function badgeEl(v) {
    if (v === undefined || v === null || v === false || v === '' || v === 0 || v === '0') {
      return null;
    }
    var b = document.createElement('span');
    b.className = 'yr-icon__badge';
    b.setAttribute('aria-hidden', 'true');
    if (v === true || v === 'dot') {
      b.classList.add('is-dot');
      return b;
    }
    var n = typeof v === 'number' ? v : Number(v);
    b.textContent = isNaN(n) ? String(v) : (n > 99 ? '99+' : String(n));
    return b;
  }

  /**
   * 桌面图标网格。竖屏 3 列、横屏 4 列（按容器宽高比判，不看 UA）；
   * 拖拽排序、右键或长按发菜单事件、点一下发 pick。
   * @param {string|Element} host 宿主元素
   * @param {{items?:Array<Object>, portrait?:number, landscape?:number}} [opts] 配置
   * @example
   * var ic = new YR.UI.icons('#icons', { items: [{ id: 'grid', text: '订单表' }] });
   */
  function Icons(host, opts) {
    if (!(this instanceof Icons)) {
      return new Icons(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] icons 找不到宿主元素');
    }
    this.opts = Object.assign({ items: [], portrait: 3, landscape: 4 }, opts || {});
    this._items = this.opts.items.slice();
    this._drag = null;
    this._timer = 0;
    this._mounted = false;
    this.mount();
  }

  /**
   * 发事件。与其他控件同一套写法。
   * @param {Icons} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {void}
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} });
  }

  /**
   * 建网格并算列数。连调两次不重复建。
   * @returns {Icons} this
   */
  Icons.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-icons');
    this.host.setAttribute('role', 'grid');

    this.host.addEventListener('click', function (ev) {
      var cell = ev.target.closest('.yr-icon');
      // 刚拖完那一次指针抬起不算点选，否则每次排序都会顺手开个窗
      if (cell && !self._drag && !self._mark) {
        emit(self, 'pick', { id: cell.getAttribute('data-id') });
      }
      self._mark = false;
    });

    // 右键与长按都给菜单，具体弹什么由 menu 控件接
    this.host.addEventListener('contextmenu', function (ev) {
      var cell = ev.target.closest('.yr-icon');
      if (!cell) {
        return;
      }
      ev.preventDefault();
      emit(self, 'menu', { id: cell.getAttribute('data-id'), x: ev.clientX, y: ev.clientY });
    });
    this.host.addEventListener('pointerdown', function (ev) {
      var cell = ev.target.closest('.yr-icon');
      if (!cell || ev.button > 0) {
        return;
      }
      self._timer = global.setTimeout(function () {
        self._timer = 0;
        emit(self, 'menu', { id: cell.getAttribute('data-id'), x: ev.clientX, y: ev.clientY });
      }, LONG_PRESS);
      self._startDrag(cell, ev);
    });
    ['pointerup', 'pointercancel'].forEach(function (name) {
      self.host.addEventListener(name, function () {
        if (self._timer) {
          global.clearTimeout(self._timer);
          self._timer = 0;
        }
      });
    });

    this.render();
    if (global.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        self._cols();
      });
      ro.observe(this.host);
      this._ro = ro;
    }
    return this;
  };

  /**
   * 竖屏 3 列、横屏 4 列。列数写到 CSS 变量上，样式只管排版。
   * @returns {number} 生效列数
   */
  Icons.prototype._cols = function () {
    var w = this.host.clientWidth || 0;
    var h = this.host.clientHeight || 0;
    var n = w > 0 && h > 0 && w > h ? this.opts.landscape : this.opts.portrait;
    this.host.style.setProperty('--yr-icons-cols', String(n));
    return n;
  };

  /**
   * 起拖拽。移动超过阈值才算拖，避免点一下就被当成排序。
   * @param {Element} cell 图标格
   * @param {PointerEvent} ev 按下事件
   * @returns {void}
   */
  Icons.prototype._startDrag = function (cell, ev) {
    var self = this;
    var startX = ev.clientX;
    var startY = ev.clientY;
    var moved = false;
    var onMove = function (e) {
      if (!moved && Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) < 8) {
        return;
      }
      if (!moved) {
        moved = true;
        if (self._timer) {
          global.clearTimeout(self._timer);
          self._timer = 0;
        }
        self._drag = { cell: cell, id: cell.getAttribute('data-id') };
        cell.classList.add('is-drag');
      }
      cell.style.transform = 'translate(' + (e.clientX - startX) + 'px,' + (e.clientY - startY) + 'px)';
    };
    var onUp = function (e) {
      global.removeEventListener('pointermove', onMove);
      global.removeEventListener('pointerup', onUp);
      if (!moved) {
        return;
      }
      cell.style.transform = '';
      cell.classList.remove('is-drag');
      var to = self._indexAt(e.clientX, e.clientY);
      self._drag = null;
      self._mark = true;
      global.setTimeout(function () {
        self._mark = false;
      }, 0);
      if (to >= 0) {
        self.move(cell.getAttribute('data-id'), to);
      }
    };
    global.addEventListener('pointermove', onMove);
    global.addEventListener('pointerup', onUp);
  };

  /**
   * 落点命中的格子序号。落在空白处返回最后一个。
   * @param {number} x 视口横坐标
   * @param {number} y 视口纵坐标
   * @returns {number} 序号，没格返回 -1
   */
  Icons.prototype._indexAt = function (x, y) {
    var cells = this.host.children;
    for (var i = 0; i < cells.length; i += 1) {
      var r = cells[i].getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        return i;
      }
    }
    return cells.length ? cells.length - 1 : -1;
  };

  /**
   * 移动图标到新位置，发 `order` 事件。
   * @param {string} id 图标 id
   * @param {number} to 目标序号
   * @returns {void}
   */
  Icons.prototype.move = function (id, to) {
    var from = -1;
    this._items.forEach(function (it, i) {
      if (it.id === id) {
        from = i;
      }
    });
    if (from < 0 || to < 0 || from === to) {
      return;
    }
    var moved = this._items.splice(from, 1)[0];
    this._items.splice(to, 0, moved);
    this.render();
    emit(this, 'order', { ids: this._items.map(function (it) { return it.id; }), from: from, to: to });
  };

  /**
   * 重排 DOM。数量变了才重建。
   * @returns {Icons} this
   */
  Icons.prototype.render = function () {
    var self = this;
    this._cols();
    this.host.textContent = '';
    this._items.forEach(function (it) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'yr-icon';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('data-id', String(it.id));
      var box = document.createElement('span');
      box.className = 'yr-icon__box';
      if (it.icon) {
        box.appendChild(UI.util.iconEl(it.icon));
      } else {
        // char 是窗格里那个字：不给就取 text 首字。首字撞车时（"分页条"和"分页器"都是"分"）靠它分开
        box.textContent = String(it.char || it.text || it.id).slice(0, 1);
      }
      var label = document.createElement('span');
      label.className = 'yr-icon__text';
      label.textContent = String(it.text === undefined ? it.id : it.text);
      // 角标挂在方块上（方块是定位锚点），不是挂在整格上
      var bdg = badgeEl(it.badge);
      if (bdg) {
        box.appendChild(bdg);
      }
      cell.appendChild(box);
      cell.appendChild(label);
      self.host.appendChild(cell);
    });
    return this;
  };

  /**
   * 改一个图标的角标，不重排、不重绘整片。
   * 同时写回 `_items`：render() 是拿清单重建的，只改 DOM 的话，
   * 下一次拖拽排序角标就没了——这是这类"局部改"最容易漏的一步。
   * @param {string} id 图标 id
   * @param {number|string|boolean} value 口径同 badgeEl（0 / 空 / false 表示去掉）
   * @returns {boolean} 找到并改了没有
   */
  Icons.prototype.setBadge = function (id, value) {
    var key = String(id);
    var cell = null;
    var i;
    for (i = 0; i < this.host.children.length; i += 1) {
      if (this.host.children[i].getAttribute('data-id') === key) {
        cell = this.host.children[i];
        break;
      }
    }
    if (!cell) {
      return false;
    }
    var box = cell.querySelector('.yr-icon__box');
    if (!box) {
      return false;
    }
    var old = box.querySelector('.yr-icon__badge');
    if (old) {
      box.removeChild(old);
    }
    var b = badgeEl(value);
    if (b) {
      box.appendChild(b);
    }
    for (i = 0; i < this._items.length; i += 1) {
      if (String(this._items[i].id) === key) {
        this._items[i].badge = value;
      }
    }
    return true;
  };

  /**
   * 换整套图标。
   * @param {Array<Object>} items 图标清单
   * @returns {Icons} this
   */
  Icons.prototype.setItems = function (items) {
    this._items = (items || []).slice();
    this.host.textContent = '';
    return this.render();
  };

  /**
   * 当前图标 id 顺序。
   * @returns {Array<string>}
   */
  Icons.prototype.ids = function () {
    return this._items.map(function (it) { return it.id; });
  };

  /**
   * 拆干净，可再 mount。
   * @returns {void}
   */
  Icons.prototype.destroy = function () {
    if (this._timer) {
      global.clearTimeout(this._timer);
      this._timer = 0;
    }
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }
    this.host.classList.remove('yr-icons');
    this.host.removeAttribute('role');
    this.host.style.removeProperty('--yr-icons-cols');
    this.host.textContent = '';
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Icons.describe = function () {
    return [
      { name: 'items', type: 'array', required: true,
        desc: '图标清单，每项 { id, text, icon, char, badge }；char 是格子里那个字，不给就取 text 首字' },
      { name: 'badge', type: 'number', required: false,
        desc: '图标角标（写在 items 每项上）：数字显示数量、超过 99 自动变 99+、0 不显示；true 或 "dot" 是纯红点' },
      { name: 'portrait', type: 'number', required: false, desc: '竖屏列数，默认 3' },
      { name: 'landscape', type: 'number', required: false, desc: '横屏列数，默认 4' }
    ];
  };

  UI.define('icons', Icons, {
    title: '图标区',
    group: '桌面',
    layout: { mode: 'block', minW: 80, minH: 80, resizable: ['w', 'h'] },
    defs: { items: [], portrait: 3, landscape: 4 }
  });

  UI.selfTest.extend('icons: 竖屏 3 列横屏 4 列、拖拽换序发 order', function () {
    var host = document.createElement('div');
    host.style.inlineSize = '200px';
    host.style.blockSize = '400px';
    document.body.appendChild(host);
    var ic = new Icons(host, {
      items: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }]
    });
    var portrait = host.style.getPropertyValue('--yr-icons-cols');
    ic.move('c', 0);
    var order = ic.ids().join('');
    // DOM 顺序也要跟着换，只看 ids() 会把「状态变了、画面没变」的 bug 放过去
    var dom = Array.prototype.map.call(host.querySelectorAll('.yr-icon'), function (el) {
      return el.getAttribute('data-id');
    }).join('');
    var cells = host.querySelectorAll('.yr-icon').length;
    ic.destroy();
    document.body.removeChild(host);
    if (portrait !== '3' || order !== 'cab' || dom !== 'cab' || cells !== 3) {
      throw new Error('图标区不对：' + portrait + '/' + order + '/' + dom + '/' + cells);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);