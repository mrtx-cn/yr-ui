/*!
 * yrui · shell
 * @control     shell
 * @name        窗口管理器
 * @group       桌面壳
 * @dep         core,util,skin
 * @size-budget 24 6
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var UI = (global.YR || (global.YR = {})).UI;

  var MIN_W = 320;
  var MIN_H = 200;
  var CASCADE_STEP = 28;
  var MOBILE_BP = 768;
  var HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  var PLAIN_POS = { position: 'absolute', left: '0', top: '0' };

  /**
   * 窗口管理器。一个宿主元素里管多个窗口，窗口内容一律走 iframe 隔离。
   * 构造即 mount，符合"控件清单与规格 3.1"的约定。
   * @constructor
   * @param {Element|string} host 宿主元素或其选择器
   * @param {Object} [opts] 默认值：url / w / h / x / y / minW / minH / mobileBreakpoint
   * @example
   * var shell = new YR.UI.shell('#desktop', { w: 900, h: 600 });
   * shell.open({ id: 'order', title: '订单', url: 'order.html' });
   */
  function Shell(host, opts) {
    if (!(this instanceof Shell)) {
      return new Shell(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] shell 找不到宿主元素');
    }
    this.opts = Object.assign({
      url: 'about:blank',
      w: 720,
      h: 480,
      x: -1,
      y: -1,
      minW: MIN_W,
      minH: MIN_H,
      mobileBreakpoint: MOBILE_BP,
      cascadeStep: CASCADE_STEP
    }, opts || {});
    this._wins = new Map();
    this._order = [];
    this._stack = [];
    this._seq = 0;
    this._z = 0;
    this._mobile = false;
    this._shown = null;
    this._offs = [];
    this._mounted = false;
    this.mount();
  }

  // ---------------------------------------------------------------------
  // 一、事件三件套（控件清单与规格 3.4）
  // 载荷统一 {target, type, data}，before* 可 preventDefault 拦住动作。
  // ---------------------------------------------------------------------

  /**
   * 发事件。走宿主元素上的 CustomEvent，业务用 addEventListener 接，
   * 框架不自己造事件总线——多一套总线就多一处泄漏点。
   * @param {Shell} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @param {boolean} [cancelable] 是否可取消
   * @returns {boolean} 未被取消返回 true
   */
  function emit(self, type, data, cancelable) {
    var ev = new CustomEvent('yr:' + type, {
      detail: { target: self, type: type, data: data || {} },
      cancelable: !!cancelable,
      bubbles: true
    });
    return self.host.dispatchEvent(ev);
  }

  /**
   * 订阅本控件事件。
   * @param {string} type 事件名
   * @param {Function} fn 回调
   * @returns {Function} 解绑函数
   */
  Shell.prototype.on = function (type, fn) {
    return UI.on(this.host, 'yr:' + type, fn);
  };

  /**
   * 解绑本控件事件。
   * @param {string} type 事件名
   * @returns {void}
   */
  Shell.prototype.off = function (type) {
    UI.off(this.host, 'yr:' + type);
  };

  // ---------------------------------------------------------------------
  // 二、生命周期（幂等 + 可重建 + 不泄漏）
  // ---------------------------------------------------------------------

  /**
   * 建根状态、挂模式监听。连调两次不重复建。
   * @returns {Shell} this
   */
  Shell.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-shell');
    this._applyMode();
    this._syncEmpty();

    // 容器尺寸变化做两件事：判手机档/桌面档；把窗口重新钳进边界。
    // 窗口尺寸是用户意图（win.w），钳制只影响渲染值（win.rect），
    // 所以容器变小再变大，窗口能自己长回原尺寸。手势进行中不插手，免得打架。
    if (global.ResizeObserver) {
      var lastW = this.host.clientWidth || 0;
      var lastH = this.host.clientHeight || 0;
      var ro = new ResizeObserver(function () {
        var w = self.host.clientWidth || 0;
        var h = self.host.clientHeight || 0;
        self._applyMode();
        if (self._gesture || w === 0 || h === 0) {
          lastW = w;
          lastH = h;
          return;
        }
        if (w !== lastW || h !== lastH) {
          self._order.forEach(function (id) {
            var win = self._wins.get(id);
            if (win && win.state === 'normal') {
              self._applyRect(win);
            }
          });
        }
        lastW = w;
        lastH = h;
      });
      ro.observe(this.host);
      this._offs.push(function () {
        ro.disconnect();
      });
    }

    // 换肤会改令牌，层级基线与阴影都跟着变，这里重算一遍
    this._offs.push(UI.on(document, 'yr:skin', function () {
      self._syncZ();
    }));
    return this;
  };

  /**
   * 增量更新。只认两类：全局默认值、windows 清单（多退少补）。
   * @param {Object} opts 同构造参数，另可给 { windows: Array }
   * @returns {Shell} this
   * @example
   * shell.update({ windows: [{ id: 'a', title: 'A', url: 'a.html' }] });
   */
  Shell.prototype.update = function (opts) {
    if (!opts) {
      return this;
    }
    Object.assign(this.opts, opts);
    if (Array.isArray(opts.windows)) {
      var want = new Set();
      var self = this;
      opts.windows.forEach(function (cfg) {
        if (!cfg || !cfg.id) {
          return;
        }
        want.add(cfg.id);
        var win = self._wins.get(cfg.id);
        if (win) {
          if (cfg.title !== undefined && cfg.title !== win.title) {
            win.title = cfg.title;
            win.el.querySelector('.yr-win__title').textContent = String(cfg.title);
            win.el.setAttribute('aria-label', String(cfg.title));
          }
        } else {
          self.open(cfg);
        }
      });
      this._order.slice().forEach(function (id) {
        if (!want.has(id)) {
          self.close(id);
        }
      });
    }
    return this;
  };

  /**
   * 拆干净：关掉全部窗口、解绑全部监听、移除类名。连调两次不报错，
   * 之后可再 mount() 复用同一实例（编辑器适配要这个）。
   * @returns {void}
   */
  Shell.prototype.destroy = function () {
    var self = this;
    this._order.slice().forEach(function (id) {
      self._dispose(id);
    });
    this._offs.forEach(function (fn) {
      fn();
    });
    this._offs = [];
    this._gesture = null;
    this.host.classList.remove('yr-shell', 'is-mobile', 'is-empty');
    this.host.removeAttribute('data-empty');
    this._mounted = false;
  };

  // ---------------------------------------------------------------------
  // 三、模式（手机档单窗 + 返回栈）
  // ---------------------------------------------------------------------

  /**
   * 按容器宽度判档。手机档：不拖、不缩、一次只显示一个窗口。
   * @returns {boolean} 是否手机档
   */
  Shell.prototype._applyMode = function () {
    var w = this.host.clientWidth || 0;
    // clientWidth 为 0 多半是还没进布局（隐藏容器），此时不要误判成手机档
    var mobile = w > 0 && w < this.opts.mobileBreakpoint;
    if (mobile === this._mobile) {
      return mobile;
    }
    this._mobile = mobile;
    this.host.classList.toggle('is-mobile', mobile);
    var self = this;
    this._order.forEach(function (id) {
      var win = self._wins.get(id);
      // 回桌面档必须摘掉手机档的 is-behind，否则窗口全留在「藏起来」的状态
      if (!mobile) {
        win.el.classList.remove('is-behind');
      }
      self._applyRect(win);
    });
    if (mobile && this._stack.length) {
      this._showMobile(this._stack[this._stack.length - 1]);
    }
    return mobile;
  };

  /**
   * 手机档只显示一个窗口，其余藏起来（不是最小化，状态不变）。
   * @param {string} id 要显示的窗口
   * @returns {void}
   */
  Shell.prototype._showMobile = function (id) {
    var self = this;
    this._order.forEach(function (wid) {
      var w = self._wins.get(wid);
      w.el.classList.toggle('is-behind', wid !== id);
    });
    var win = this._wins.get(id);
    if (win) {
      var i = this._stack.indexOf(id);
      if (i >= 0) {
        this._stack.splice(i, 1);
      }
      this._stack.push(id);
      // 同一个窗口连开几扇时不要在手机档重复发 activate，业务侧会被刷屏
      if (this._shown !== id) {
        this._shown = id;
        emit(self, 'activate', { id: id, win: win });
      }
    }
  };

  // ---------------------------------------------------------------------
  // 四、开窗 / 关窗 / 取窗
  // ---------------------------------------------------------------------

  /**
   * 开窗。同 id 已存在则直接激活，不重复建。
   * @param {{id:string, title?:string, url?:string, w?:number, h?:number, x?:number, y?:number}} cfg 配置
   * @returns {Object|null} 窗口对象；被 beforeopen 取消时返回 null
   * @example
   * shell.open({ id: 'grid', title: '订单表', url: 'grid.html', w: 1000 });
   */
  Shell.prototype.open = function (cfg) {
    if (!cfg || !cfg.id) {
      throw new Error('[YRUI] shell.open 必须带 id');
    }
    var exist = this._wins.get(cfg.id);
    if (exist) {
      this.activate(cfg.id);
      return exist;
    }
    if (!emit(this, 'beforeopen', { cfg: cfg }, true)) {
      return null;
    }

    var n = this._seq++;
    var win = {
      id: String(cfg.id),
      title: cfg.title === undefined ? String(cfg.id) : String(cfg.title),
      url: cfg.url === undefined ? this.opts.url : cfg.url,
      w: cfg.w || this.opts.w,
      h: cfg.h || this.opts.h,
      x: typeof cfg.x === 'number' ? cfg.x : this.opts.x,
      y: typeof cfg.y === 'number' ? cfg.y : this.opts.y,
      state: 'normal',
      prev: null,
      rect: null,
      el: null,
      iframe: null
    };
    if (win.x < 0 || win.y < 0) {
      win.x = this.opts.cascadeStep * (n % 6) + 24;
      win.y = this.opts.cascadeStep * (n % 6) + 16;
    }

    this._wins.set(win.id, win);
    this._order.push(win.id);
    this._render(win);
    this._applyRect(win);
    this.host.appendChild(win.el);
    this._syncEmpty();
    this.activate(win.id);
    if (this._mobile) {
      this._showMobile(win.id);
    }
    emit(this, 'open', { id: win.id, win: win });
    return win;
  };

  /**
   * 关窗。先发 beforeclose，业务可拦（比如"有未保存内容"）。
   * @param {string} id 窗口 id
   * @returns {boolean} 是否真的关掉了
   */
  Shell.prototype.close = function (id) {
    var win = this._wins.get(id);
    if (!win) {
      return false;
    }
    if (!emit(this, 'beforeclose', { id: id, win: win }, true)) {
      return false;
    }
    this._dispose(id);
    emit(this, 'close', { id: id, win: win });
    if (this._stack.length) {
      this._showMobile(this._stack[this._stack.length - 1]);
    } else if (this._order.length) {
      this.activate(this._order[this._order.length - 1]);
    }
    return true;
  };

  /**
   * 全部关窗。任何一个被 beforeclose 拦下，它就留下，其余照关。
   * @returns {number} 实际关掉的窗口数
   */
  Shell.prototype.closeAll = function () {
    var self = this;
    var n = 0;
    this._order.slice().forEach(function (id) {
      if (self.close(id)) {
        n++;
      }
    });
    return n;
  };

  /**
   * 取窗口对象。返回的是活对象，改字段不保证生效，改行为请走 API。
   * @param {string} id 窗口 id
   * @returns {Object|undefined}
   */
  Shell.prototype.get = function (id) {
    return this._wins.get(id);
  };

  /**
   * 当前活动窗口 id。最小化的窗口不参与——它显示为 none，不该被当成前台。
   * @returns {string|null}
   */
  Shell.prototype.active = function () {
    var top = null;
    var z = -1;
    this._wins.forEach(function (w) {
      if (w.state === 'min') {
        return;
      }
      var cur = parseInt(w.el.style.zIndex || '0', 10);
      if (cur > z) {
        z = cur;
        top = w.id;
      }
    });
    return top;
  };

  // ---------------------------------------------------------------------
  // 五、激活 / 最小化 / 最大化
  // ---------------------------------------------------------------------

  /**
   * 置顶并聚焦。层级从令牌 --yr-z-win 起算，不硬编码 99999。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.activate = function (id) {
    var win = this._wins.get(id);
    if (!win) {
      return;
    }
    this._z++;
    var base = parseInt(UI.token('z-win'), 10) || 1000;
    win.el.style.zIndex = String(base + this._z);
    var self = this;
    this._wins.forEach(function (w) {
      w.el.classList.toggle('is-active', w.id === id);
    });
    if (this._mobile) {
      this._showMobile(id);
    }
    emit(this, 'activate', { id: id, win: win });
  };

  /**
   * 最小化。桌面档只是藏起来，位置尺寸都留着，restore 原样回来。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.minimize = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state === 'min') {
      return;
    }
    var wasActive = this.active() === id;
    win.stateBefore = win.state;
    win.state = 'min';
    win.el.classList.add('is-min');
    win.el.setAttribute('aria-hidden', 'true');
    emit(this, 'minimize', { id: id, win: win });
    if (this._mobile && this._stack.length) {
      this._stack.pop();
      if (this._stack.length) {
        this._showMobile(this._stack[this._stack.length - 1]);
      }
    } else if (wasActive) {
      // 只在自己是前台时才交班，收掉后台窗口不该抢走别人的激活态
      var next = this.active();
      if (next) {
        this.activate(next);
      }
    }
  };

  /**
   * 从最小化恢复。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.restore = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state !== 'min') {
      return;
    }
    win.state = win.stateBefore || 'normal';
    win.el.classList.remove('is-min');
    win.el.removeAttribute('aria-hidden');
    emit(this, 'restore', { id: id, win: win });
    this.activate(id);
  };

  /**
   * 最大化。记住原矩形，unmaximize 原样还原。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.maximize = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state === 'max') {
      return;
    }
    if (!emit(this, 'beforemaximize', { id: id, win: win }, true)) {
      return;
    }
    win.prev = { x: win.x, y: win.y, w: win.w, h: win.h };
    win.state = 'max';
    win.el.classList.add('is-max');
    win.el.style.left = '';
    win.el.style.top = '';
    win.el.style.width = '';
    win.el.style.height = '';
    emit(this, 'maximize', { id: id, win: win });
    this.activate(id);
  };

  /**
   * 取消最大化。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.unmaximize = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state !== 'max') {
      return;
    }
    win.state = 'normal';
    win.el.classList.remove('is-max');
    if (win.prev) {
      win.x = win.prev.x;
      win.y = win.prev.y;
      win.w = win.prev.w;
      win.h = win.prev.h;
    }
    this._applyRect(win);
    emit(this, 'unmaximize', { id: id, win: win });
    this.activate(id);
  };

  // ---------------------------------------------------------------------
  // 六、排布
  // ---------------------------------------------------------------------

  /**
   * 层叠：按开窗顺序斜向错开。手机档无意义，直接返回。
   * @param {number} [start] 起始偏移，默认 24
   * @returns {void}
   */
  Shell.prototype.cascade = function (start) {
    if (this._mobile) {
      return;
    }
    var off = typeof start === 'number' ? start : 24;
    var step = this.opts.cascadeStep;
    var self = this;
    this._order.forEach(function (id, i) {
      var win = self._wins.get(id);
      if (win.state === 'max') {
        return;
      }
      win.x = off + step * i;
      win.y = off + step * i;
      self._applyRect(win);
    });
  };

  /**
   * 平铺：列数取 n 的平方根上取整，窗口均分。手机档无意义。
   * @returns {void}
   */
  Shell.prototype.tile = function () {
    if (this._mobile) {
      return;
    }
    var ids = this._order.slice();
    var n = ids.length;
    if (!n) {
      return;
    }
    var cols = Math.ceil(Math.sqrt(n));
    var rows = Math.ceil(n / cols);
    var W = this.host.clientWidth || 0;
    var H = this.host.clientHeight || 0;
    // 容器还没尺寸（隐藏或被折叠）时平铺没有意义，算出来的格子会是负数
    if (W <= 0 || H <= 0) {
      return;
    }
    var gap = 8;
    var cellW = Math.floor((W - gap * (cols + 1)) / cols);
    var cellH = Math.floor((H - gap * (rows + 1)) / rows);
    var self = this;
    ids.forEach(function (id, i) {
      var win = self._wins.get(id);
      if (win.state === 'max') {
        return;
      }
      var c = i % cols;
      var r = Math.floor(i / cols);
      win.x = gap + c * (cellW + gap);
      win.y = gap + r * (cellH + gap);
      win.w = Math.max(self.opts.minW, cellW);
      win.h = Math.max(self.opts.minH, cellH);
      self._applyRect(win);
    });
  };

  // ---------------------------------------------------------------------
  // 七、渲染
  // ---------------------------------------------------------------------

  /**
   * 造窗口 DOM：shell > .yr-win > (.yr-win__bar + .yr-win__body > iframe)。
   * 只有三层，比 XUI 的 window 浅一半（见控件清单 5.1 的自评）。
   * @param {Object} win 窗口对象
   * @returns {void}
   */
  Shell.prototype._render = function (win) {
    var self = this;
    var bar = UI.el('div', { class: 'yr-win__bar' }, [
      UI.el('span', { class: 'yr-win__title', text: win.title }),
      UI.el('div', { class: 'yr-win__btns' }, this._buttons(win))
    ]);
    var iframe = UI.el('iframe', {
      class: 'yr-win__frame',
      title: win.title,
      src: win.url,
      'data-win': win.id
    });
    var body = UI.el('div', { class: 'yr-win__body', 'aria-busy': 'true' }, iframe);
    var el = UI.el('div', {
      class: 'yr-win is-loading',
      role: 'dialog',
      'aria-label': win.title,
      'data-win-id': win.id,
      style: PLAIN_POS
    }, [bar, body]);

    for (var i = 0; i < HANDLES.length; i++) {
      el.appendChild(UI.el('span', { class: 'yr-win__rz', 'data-dir': HANDLES[i] }));
    }

    win.el = el;
    win.iframe = iframe;
    win.bar = bar;
    win.body = body;

    iframe.addEventListener('load', function () {
      el.classList.remove('is-loading');
      body.setAttribute('aria-busy', 'false');
      emit(self, 'load', { id: win.id, win: win });
    });
    iframe.addEventListener('error', function () {
      el.classList.remove('is-loading');
      el.classList.add('is-error');
      emit(self, 'error', { id: win.id, win: win, reason: 'iframe 加载失败：' + win.url });
    });

    // 标题栏：拖拽 + 双击最大化
    UI.on(bar, 'pointerdown', function (ev) {
      if (ev.target.closest('.yr-win__btns')) {
        return;
      }
      self.activate(win.id);
      self._gestureStart(win, ev, 'move', null, bar);
    });
    UI.on(bar, 'dblclick', function (ev) {
      if (ev.target.closest('.yr-win__btns')) {
        return;
      }
      if (win.state === 'max') {
        self.unmaximize(win.id);
      } else {
        self.maximize(win.id);
      }
    });

    // 八个缩放柄
    var handles = el.querySelectorAll('.yr-win__rz');
    for (var h = 0; h < handles.length; h++) {
      (function (node, dir) {
        UI.on(node, 'pointerdown', function (ev) {
          self.activate(win.id);
          self._gestureStart(win, ev, 'resize', dir, node);
        });
      })(handles[h], handles[h].getAttribute('data-dir'));
    }
  };

  /**
   * 造标题栏按钮。手机档只留返回，桌面档给最小化/最大化/关闭。
   * @param {Object} win 窗口对象
   * @returns {Array<Element>} 按钮节点
   */
  Shell.prototype._buttons = function (win) {
    var self = this;
    var list = [];
    if (this._mobile) {
      list.push(this._btn('back', '返回', '←', function () {
        var top = self._stack[self._stack.length - 2];
        if (top) {
          self._showMobile(top);
        } else {
          self.close(win.id);
        }
      }));
      return list;
    }
    list.push(this._btn('min', '最小化', '–', function () {
      self.minimize(win.id);
    }));
    list.push(this._btn('max', '最大化', '□', function () {
      if (win.state === 'max') {
        self.unmaximize(win.id);
      } else {
        self.maximize(win.id);
      }
    }));
    list.push(this._btn('close', '关闭', '×', function () {
      self.close(win.id);
    }));
    return list;
  };

  /**
   * 单个标题栏按钮。图形式按钮必须有 aria-label（控件清单 3.5）。
   * @param {string} act 动作名
   * @param {string} label 读屏名
   * @param {string} glyph 视觉字符
   * @param {Function} fn 点击行为
   * @returns {Element}
   */
  Shell.prototype._btn = function (act, label, glyph, fn) {
    var btn = UI.el('button', {
      type: 'button',
      class: 'yr-win__btn',
      'data-act': act,
      'aria-label': label,
      title: label,
      text: glyph
    });
    UI.on(btn, 'click', function (ev) {
      ev.stopPropagation();
      fn();
    });
    return btn;
  };

  /**
   * 把几何写回 DOM。只在手势结束、最大化切换、平铺这类"落点"调用，
   * 拖拽过程中不逐帧写 left/top（见控件清单 5.1 的规格要点）。
   * @param {Object} win 窗口对象
   * @returns {void}
   */
  Shell.prototype._applyRect = function (win) {
    if (!win || !win.el) {
      return;
    }
    var el = win.el;
    if (win.state === 'max') {
      return;
    }
    if (this._mobile) {
      el.style.left = '';
      el.style.top = '';
      el.style.width = '';
      el.style.height = '';
      return;
    }
    // 容器可能是 0 尺寸（隐藏容器、还没进布局）。此时不能把 win.w/win.h 改小，
    // 否则容器一有尺寸，窗口就永远停在最小尺寸上——用户给的宽高必须留着，
    // 实际渲染值记到 win.rect，等容器尺寸到位再补排。
    var W = this.host.clientWidth || 0;
    var H = this.host.clientHeight || 0;
    var minW = this.opts.minW;
    var minH = this.opts.minH;
    var ew = Math.min(Math.max(win.w, minW), Math.max(minW, W || minW));
    var eh = Math.min(Math.max(win.h, minH), Math.max(minH, H || minH));
    var ex = Math.max(0, Math.min(win.x, Math.max(0, (W || ew) - ew)));
    var ey = Math.max(0, Math.min(win.y, Math.max(0, (H || eh) - eh)));
    win.rect = { x: ex, y: ey, w: ew, h: eh };
    el.style.left = ex + 'px';
    el.style.top = ey + 'px';
    el.style.width = ew + 'px';
    el.style.height = eh + 'px';
  };

  // ---------------------------------------------------------------------
  // 八、手势（拖拽 / 缩放）
  // 位移走 transform，不写 left/top；缩放直接改本窗口盒子——窗口是绝对定位，
  // 只有它自己重排，不会牵动兄弟节点。
  // ---------------------------------------------------------------------

  /**
   * 起手势。用 pointer capture 把后续事件锁在按下元素上，
   * 鼠标移出窗口也不会丢。
   * @param {Object} win 窗口对象
   * @param {PointerEvent} ev 按下事件
   * @param {string} kind 'move' 或 'resize'
   * @param {string|null} dir 缩放方向
   * @param {Element} target 捕获元素
   * @returns {void}
   */
  Shell.prototype._gestureStart = function (win, ev, kind, dir, target) {
    if (this._mobile || win.state === 'max' || ev.button > 0) {
      return;
    }
    ev.preventDefault();
    var self = this;
    var g = {
      win: win,
      kind: kind,
      dir: dir,
      sx: ev.clientX,
      sy: ev.clientY,
      x: win.x,
      y: win.y,
      w: win.w,
      h: win.h,
      dx: 0,
      dy: 0,
      raf: 0,
      target: target
    };
    this._gesture = g;
    try {
      target.setPointerCapture(ev.pointerId);
    } catch (err) {
      /* 老浏览器没有 pointer capture，退化到普通监听 */
    }

    var onMove = function (e) {
      g.dx = e.clientX - g.sx;
      g.dy = e.clientY - g.sy;
      if (!g.raf) {
        g.raf = global.requestAnimationFrame(function () {
          g.raf = 0;
          self._gesturePreview(g);
        });
      }
    };
    var onUp = function () {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      if (g.raf) {
        global.cancelAnimationFrame(g.raf);
        g.raf = 0;
        self._gesturePreview(g);
      }
      self._gestureCommit(g);
      self._gesture = null;
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  /**
   * 手势预览。移动只写 transform；缩放算好新几何直接改盒子。
   * @param {Object} g 手势状态
   * @returns {void}
   */
  Shell.prototype._gesturePreview = function (g) {
    var win = g.win;
    if (g.kind === 'move') {
      win.el.style.transform = 'translate(' + g.dx + 'px,' + g.dy + 'px)';
      return;
    }
    var r = this._resized(g);
    win.el.style.left = r.x + 'px';
    win.el.style.top = r.y + 'px';
    win.el.style.width = r.w + 'px';
    win.el.style.height = r.h + 'px';
  };

  /**
   * 按方向柄算新矩形。最小尺寸在这里卡住，拖到负数也不会翻面。
   * @param {Object} g 手势状态
   * @returns {{x:number,y:number,w:number,h:number}}
   */
  Shell.prototype._resized = function (g) {
    var d = g.dir || '';
    var x = g.x;
    var y = g.y;
    var w = g.w;
    var h = g.h;
    var minW = this.opts.minW;
    var minH = this.opts.minH;
    if (d.indexOf('e') >= 0) {
      w = Math.max(minW, g.w + g.dx);
    }
    if (d.indexOf('s') >= 0) {
      h = Math.max(minH, g.h + g.dy);
    }
    if (d.indexOf('w') >= 0) {
      w = Math.max(minW, g.w - g.dx);
      x = g.x + (g.w - w);
    }
    if (d.indexOf('n') >= 0) {
      h = Math.max(minH, g.h - g.dy);
      y = g.y + (g.h - h);
    }
    return { x: x, y: y, w: w, h: h };
  };

  /**
   * 手势落定：状态与 DOM 各写一次，然后发事件。
   * @param {Object} g 手势状态
   * @returns {void}
   */
  Shell.prototype._gestureCommit = function (g) {
    var win = g.win;
    if (g.kind === 'move') {
      win.el.style.transform = '';
      win.x = g.x + g.dx;
      win.y = g.y + g.dy;
      this._applyRect(win);
      emit(this, 'move', { id: win.id, win: win, x: win.x, y: win.y });
      return;
    }
    var r = this._resized(g);
    win.x = r.x;
    win.y = r.y;
    win.w = r.w;
    win.h = r.h;
    this._applyRect(win);
    emit(this, 'resize', { id: win.id, win: win, w: win.w, h: win.h });
  };

  // ---------------------------------------------------------------------
  // 九、内部工具
  // ---------------------------------------------------------------------

  /**
   * 移除窗口 DOM 并清状态。不发事件，事件由调用方按语义发。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype._dispose = function (id) {
    var win = this._wins.get(id);
    if (!win) {
      return;
    }
    if (win.iframe) {
      // 先置空 src 再摘节点，否则 iframe 里的定时器会拖到下一次 GC
      win.iframe.src = 'about:blank';
    }
    if (win.el) {
      UI.offAll(win.el);
      if (win.el.parentNode) {
        win.el.parentNode.removeChild(win.el);
      }
    }
    this._wins.delete(id);
    var i = this._order.indexOf(id);
    if (i >= 0) {
      this._order.splice(i, 1);
    }
    var s = this._stack.indexOf(id);
    if (s >= 0) {
      this._stack.splice(s, 1);
    }
    this._syncEmpty();
  };

  /**
   * 空态：没有窗口时给 CSS 与脚本同一个信号（控件清单 3.5）。
   * @returns {void}
   */
  Shell.prototype._syncEmpty = function () {
    var empty = this._wins.size === 0;
    this.host.classList.toggle('is-empty', empty);
    if (empty) {
      this.host.setAttribute('data-empty', '1');
    } else {
      this.host.removeAttribute('data-empty');
    }
  };

  /**
   * 换肤后重排层级：层级值没变，但令牌基线可能变了。
   * @returns {void}
   */
  Shell.prototype._syncZ = function () {
    var self = this;
    var base = parseInt(UI.token('z-win'), 10) || 1000;
    var i = 0;
    this._order.forEach(function (id) {
      i++;
      self._wins.get(id).el.style.zIndex = String(base + i);
    });
  };

  /**
   * 按开窗顺序列出窗口 id。任务栏、分屏器都靠它排按钮，别去碰 _order。
   * @returns {Array<string>} id 数组（副本）
   */
  Shell.prototype.list = function () {
    return this._order.slice();
  };

  /**
   * 属性契约，给拖拽编辑器读（控件清单 3.2）。
   * @returns {Array<Object>} 属性清单
   */
  Shell.describe = function () {
    return [
      { name: 'url', type: 'string', required: false, desc: '默认窗口地址' },
      { name: 'w', type: 'number', required: false, desc: '默认宽' },
      { name: 'h', type: 'number', required: false, desc: '默认高' },
      { name: 'x', type: 'number', required: false, desc: '默认左边距，-1 表示层叠定位' },
      { name: 'y', type: 'number', required: false, desc: '默认上边距，-1 表示层叠定位' },
      { name: 'minW', type: 'number', required: false, desc: '最小宽，默认 320' },
      { name: 'minH', type: 'number', required: false, desc: '最小高，默认 200' },
      { name: 'mobileBreakpoint', type: 'number', required: false, desc: '手机档阈值，默认 768' },
      { name: 'cascadeStep', type: 'number', required: false, desc: '层叠步长，默认 28' },
      { name: 'windows', type: 'array', required: false, desc: '窗口清单（update 用）' }
    ];
  };

  UI.define('shell', Shell, {
    title: '桌面壳',
    group: '桌面',
    container: true,
    layout: { mode: 'block', minW: 320, minH: 240, resizable: ['w', 'h'] },
    defs: { url: 'about:blank', w: 720, h: 480, x: -1, y: -1 },
    slots: [{ key: 'desk', label: '桌面', multiple: true }]
  });

  UI.selfTest.extend('shell: 同 id 开两次只有一扇窗', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var s = new Shell(host, { url: 'about:blank' });
    s.open({ id: 'a', title: 'A' });
    s.open({ id: 'a', title: 'A2' });
    var n = host.querySelectorAll('.yr-win').length;
    s.destroy();
    document.body.removeChild(host);
    if (n !== 1) {
      throw new Error('重复 id 建了 ' + n + ' 扇窗');
    }
  });

  UI.selfTest.extend('shell: 空态标记随窗口增减', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var s = new Shell(host, {});
    var before = host.getAttribute('data-empty');
    s.open({ id: 'b' });
    var mid = host.getAttribute('data-empty');
    s.close('b');
    var after = host.getAttribute('data-empty');
    s.destroy();
    document.body.removeChild(host);
    if (before !== '1' || mid !== null || after !== '1') {
      throw new Error('空态标记不对：' + before + '/' + mid + '/' + after);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);