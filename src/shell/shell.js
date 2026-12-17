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
  var SNAP_EDGE = 16;
  var HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  var SIDES = ['left', 'right', 'top', 'bottom'];
  var STORE_PREFIX = 'yrui.shell.';
  var PLAIN_POS = { position: 'absolute', left: '0', top: '0' };

  /**
   * 吸附矩形。左右取半宽、上下取半高，铺满那一侧不带缝。
   * `_applyRect` 与 `snap` 共用一份：容器改尺寸时，吸附中的窗口要跟着变。
   * @param {string} side `left` / `right` / `top` / `bottom`
   * @param {number} W 宿主宽
   * @param {number} H 宿主高
   * @returns {{x:number,y:number,w:number,h:number}}
   */
  /**
   * 记最后一次按下指针的位置，给开窗时的"从哪长出来"用。
   * 只存坐标不存元素：元素可能已被替换或移除，坐标永远拿得到。
   * 键盘触发没有 pointerdown，超过 DOWN_TTL 就当作没有这条线索，回落到窗口中心。
   */
  var DOWN_TTL = 600;
  var lastDown = null;
  var downTracked = false;

  function nowMs() {
    return (global.performance && global.performance.now) ? global.performance.now() : Date.now();
  }

  function trackDown() {
    if (downTracked) {
      return;
    }
    downTracked = true;
    document.addEventListener('pointerdown', function (e) {
      lastDown = { x: e.clientX, y: e.clientY, at: nowMs() };
    }, true);
  }

  /**
   * 写 `--yr-ox` / `--yr-oy`：窗口进场时的缩放中心。
   * 换算到窗口自身盒子（0% 左/上，100% 右/下）。点击点落在窗口之外就是负数或大于 100，
   * 视觉上等于"从那个方向张开"；夹在 -60~160，免得缩放中心被甩到看不见的地方。
   * 只影响 `.is-enter` 那一段缩放，摘类即失效，碰不到拖拽（拖拽走 translate，与 origin 无关）。
   * @param {Object} win 窗口对象，须已跑过 _applyRect（要 win.rect）
   * @param {Element} host 宿主元素
   * @returns {void}
   */
  function setOrigin(win, host) {
    if (!win || !win.el || !win.rect || !host) {
      return;
    }
    var px = 50;
    var py = 50;
    if (lastDown && (nowMs() - lastDown.at) < DOWN_TTL) {
      var hr = host.getBoundingClientRect();
      var r = win.rect;
      px = (lastDown.x - hr.left - r.x) / r.w * 100;
      py = (lastDown.y - hr.top - r.y) / r.h * 100;
      px = Math.max(-60, Math.min(160, px));
      py = Math.max(-60, Math.min(160, py));
    }
    win.el.style.setProperty('--yr-ox', px.toFixed(1) + '%');
    win.el.style.setProperty('--yr-oy', py.toFixed(1) + '%');
  }

  /**
   * 挂进场动画类。
   * animation 的优先级高于行内 style：`is-enter` 若长期留在元素上，
   * 之后拖拽窗口写 `el.style.transform` 就会被动画终帧压住，窗口拖不动。
   * 所以动画结束必须摘掉；没有动效包时 animationend 永不触发，靠定时器兜底。
   * @param {Element} el 目标元素
   * @returns {void}
   */
  function animEnter(el) {
    if (!el || !el.classList) {
      return;
    }
    el.classList.add('is-enter');
    var done = false;
    var clear = function () {
      if (done) {
        return;
      }
      done = true;
      el.classList.remove('is-enter');
    };
    el.addEventListener('animationend', function on(e) {
      if (e.target !== el) {
        return;
      }
      el.removeEventListener('animationend', on);
      clear();
    });
    setTimeout(clear, 400);
  }

  function snapBox(side, W, H) {
    if (side === 'left') {
      return { x: 0, y: 0, w: Math.round(W / 2), h: H };
    }
    if (side === 'right') {
      var rw = Math.round(W / 2);
      return { x: W - rw, y: 0, w: rw, h: H };
    }
    if (side === 'top') {
      return { x: 0, y: 0, w: W, h: Math.round(H / 2) };
    }
    var bh = Math.round(H / 2);
    return { x: 0, y: H - bh, w: W, h: bh };
  }

  /**
   * 窗口管理器。一个宿主元素里管多个窗口，窗口内容三种形态：
   * `url` 走 iframe 隔离（老页面、整站复用）、`page` 走 `UI.page()` 共享内核
   * （RIA 形态：窗口里装的是本页的 YRUI 页，不分帧）、`node` 直接挂现成节点。
   * 构造即 mount，符合"控件清单与规格 3.1"的约定。
   * @constructor
   * @param {Element|string} host 宿主元素或其选择器
   * @param {Object} [opts] 默认值：url / w / h / x / y / minW / minH / mobileBreakpoint / snapEdge
   * @example
   * var shell = new YR.UI.shell('#desktop', { w: 900, h: 600 });
   * shell.open({ id: 'order', title: '订单', url: 'order.html' });
   * shell.open({ id: 'q', title: '查询', page: { children: [{ type: 'input' }] } });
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
      cascadeStep: CASCADE_STEP,
      snapEdge: SNAP_EDGE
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
    trackDown();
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
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, !!cancelable);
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
            // 吸附窗的半屏是算出来的，容器一变尺寸就得重算，所以它也要跟着排
            if (win && (win.state === 'normal' || win.state === 'snap')) {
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
   * 内容三种形态，优先级 `page` > `node` > `url`；同时给多个只认第一个并告警。
   * @param {Object} cfg 配置
   *   字段 id / title / url / page / node / w / h / x / y；page 给 schema，node 给元素，不填则建空窗
   * @returns {Object|null} 窗口对象；被 beforeopen 取消时返回 null
   * @example
   * shell.open({ id: 'grid', title: '订单表', url: 'grid.html', w: 1000 });
   * shell.open({ id: 'q', title: '查询', page: { children: [{ type: 'input' }] } });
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

    var kind = cfg.page ? 'page' : (cfg.node ? 'node' : 'url');
    if (kind !== 'url' && cfg.url) {
      UI.ext('log@1')('warn', 'shell.open 同时给了 ' + kind + ' 与 url，按 ' + kind + ' 处理，url 忽略', cfg.node || null);
    }

    var n = this._seq++;
    var win = {
      id: String(cfg.id),
      title: cfg.title === undefined ? String(cfg.id) : String(cfg.title),
      kind: kind,
      // page 形态的 schema 留在窗口对象上：快照只记 id，restore 时要业务再给回来
      pageDef: cfg.page || null,
      node: cfg.node || null,
      pageHandle: null,
      pageBox: null,
      url: kind === 'url' ? (cfg.url === undefined ? this.opts.url : cfg.url) : '',
      from: cfg.from || null,
      w: cfg.w || this.opts.w,
      h: cfg.h || this.opts.h,
      x: typeof cfg.x === 'number' ? cfg.x : this.opts.x,
      y: typeof cfg.y === 'number' ? cfg.y : this.opts.y,
      state: 'normal',
      prev: null,
      snap: null,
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
    setOrigin(win, this.host);
    animEnter(win.el);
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
    win.prev = { x: win.x, y: win.y, w: win.w, h: win.h, state: win.state };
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
   * 取消最大化。吸附态最大化的，还回吸附态（类与 data-snap 都留着）。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Shell.prototype.unmaximize = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state !== 'max') {
      return;
    }
    win.state = (win.prev && win.prev.state === 'snap') ? 'snap' : 'normal';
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

  /**
   * 吸附到宿主某一侧。左/右取半宽、上/下取半高，铺满那一侧不带缝。
   * 已经在吸附态换边时不再重记 `prev`，否则"回到原位"会变成"回到上一个吸附位"。
   * @param {string} id 窗口 id
   * @param {string} side `left` / `right` / `top` / `bottom`
   * @returns {boolean} 是否真的吸附了
   */
  Shell.prototype.snap = function (id, side) {
    var win = this._wins.get(id);
    if (!win || this._mobile || win.state === 'max') {
      return false;
    }
    if (SIDES.indexOf(side) < 0) {
      UI.ext('log@1')('warn', 'shell.snap 的 side 只认 left/right/top/bottom，收到：' + side, win.el);
      return false;
    }
    var W = this.host.clientWidth || 0;
    var H = this.host.clientHeight || 0;
    // 容器没尺寸时算出来的半屏是 0 或负数，不如不吸
    if (W <= 0 || H <= 0) {
      return false;
    }
    if (!emit(this, 'beforesnap', { id: id, win: win, side: side }, true)) {
      return false;
    }
    if (win.state !== 'snap') {
      win.prev = { x: win.x, y: win.y, w: win.w, h: win.h, state: win.state };
    }
    var box = snapBox(side, W, H);
    win.x = box.x;
    win.y = box.y;
    win.w = box.w;
    win.h = box.h;
    win.state = 'snap';
    win.snap = side;
    win.el.classList.add('is-snap');
    win.el.setAttribute('data-snap', side);
    this._applyRect(win);
    emit(this, 'snap', { id: id, win: win, side: side });
    this.activate(id);
    return true;
  };

  /**
   * 取消吸附，回到吸附前的矩形。
   * @param {string} id 窗口 id
   * @returns {boolean} 是否真的还原了
   */
  Shell.prototype.unsnap = function (id) {
    var win = this._wins.get(id);
    if (!win || win.state !== 'snap') {
      return false;
    }
    win.state = 'normal';
    win.snap = null;
    win.el.classList.remove('is-snap');
    win.el.removeAttribute('data-snap');
    if (win.prev) {
      win.x = win.prev.x;
      win.y = win.prev.y;
      win.w = win.prev.w;
      win.h = win.prev.h;
    }
    this._applyRect(win);
    emit(this, 'unsnap', { id: id, win: win });
    return true;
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
      if (win.state === 'max' || win.state === 'snap') {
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
      if (win.state === 'max' || win.state === 'snap') {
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
   * 造窗口 DOM：shell > .yr-win > (.yr-win__bar + .yr-win__body > 内容)。
   * 内容按 `win.kind` 三选一，见 `_mountFrame` / `_mountPage` / `_mountNode`。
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
    var body = UI.el('div', { class: 'yr-win__body', 'aria-busy': win.kind === 'url' ? 'true' : 'false' });
    var el = UI.el('div', {
      class: 'yr-win' + (win.kind === 'url' ? ' is-loading' : ''),
      role: 'dialog',
      'aria-label': win.title,
      'data-win-id': win.id,
      'data-kind': win.kind,
      style: PLAIN_POS
    }, [bar, body]);

    for (var i = 0; i < HANDLES.length; i++) {
      el.appendChild(UI.el('span', { class: 'yr-win__rz', 'data-dir': HANDLES[i] }));
    }

    win.el = el;
    win.iframe = null;
    win.bar = bar;
    win.body = body;

    // 标题栏：拖拽 + 双击最大化（换内容形态不影响这两条）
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
      (function (node) {
        UI.on(node, 'pointerdown', function (ev) {
          self.activate(win.id);
          self._gestureStart(win, ev, 'resize', node.getAttribute('data-dir'), node);
        });
      })(handles[h]);
    }

    if (win.kind === 'page') {
      this._mountPage(win);
    } else if (win.kind === 'node') {
      this._mountNode(win);
    } else {
      this._mountFrame(win);
    }
  };

  /**
   * iframe 形态：独立文档、独立内核、整站复用。`load` 之后才摘加载态。
   * @param {Object} win 窗口对象
   * @returns {void}
   */
  Shell.prototype._mountFrame = function (win) {
    var self = this;
    var iframe = UI.el('iframe', {
      class: 'yr-win__frame',
      title: win.title,
      src: win.url,
      'data-win': win.id
    });
    win.body.appendChild(iframe);
    win.iframe = iframe;

    iframe.addEventListener('load', function () {
      win.el.classList.remove('is-loading');
      win.body.setAttribute('aria-busy', 'false');
      emit(self, 'load', { id: win.id, win: win });
    });
    iframe.addEventListener('error', function () {
      win.el.classList.remove('is-loading');
      win.el.classList.add('is-error');
      emit(self, 'error', { id: win.id, win: win, reason: 'iframe 加载失败：' + win.url });
    });
  };

  /**
   * page 形态：共享内核，不建帧。`UI.page()` 是异步的（缺的控件要按需拉分片），
   * 所以建成即 ready、渲染完再发 `pageready`；渲染失败也把加载态摘掉，
   * 否则窗口永远卡在半截——这条是 form 那批踩过的同一个坑。
   * @param {Object} win 窗口对象
   * @returns {void}
   */
  Shell.prototype._mountPage = function (win) {
    var self = this;
    var box = UI.el('div', { class: 'yr-win__page' });
    win.body.appendChild(box);
    win.pageBox = box;
    UI.page(win.pageDef, box).then(function (handle) {
      // 渲染是异步的，回来时窗口可能已经关了：句柄当场销毁，别在死宿主上留实例
      if (!self._wins.has(win.id)) {
        handle.destroy();
        return;
      }
      win.pageHandle = handle;
      win.el.classList.remove('is-loading');
      win.body.setAttribute('aria-busy', 'false');
      emit(self, 'pageready', { id: win.id, win: win, nodes: handle.nodes });
    }).catch(function (err) {
      win.el.classList.remove('is-loading');
      win.el.classList.add('is-error');
      emit(self, 'error', { id: win.id, win: win, reason: (err && err.message) || String(err) });
    });
  };

  /**
   * node 形态：业务自己造好的节点，原样挂进来。关闭时不摘（节点属于业务，
   * 可能还要挂去别处）；要连节点一起销毁就自己接 `beforeclose` 处理。
   * @param {Object} win 窗口对象
   * @returns {void}
   */
  Shell.prototype._mountNode = function (win) {
    win.body.appendChild(win.node);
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
    // 吸附态的半屏是算出来的，容器一改尺寸就得重算，否则窗口停在旧的半边
    if (win.state === 'snap' && win.snap && W > 0 && H > 0) {
      var sb = snapBox(win.snap, W, H);
      win.x = sb.x;
      win.y = sb.y;
      win.w = sb.w;
      win.h = sb.h;
    }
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
    // 吸附窗一拖就散：先还原成原尺寸再按手势走（Windows 的肌肉记忆）。
    // 不还原的话，落点会被 `_applyRect` 里的吸附重算拉回半边，窗口拖不动。
    if (win.state === 'snap') {
      this.unsnap(win.id);
    }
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
   * 落点贴着宿主哪条边。左右优先于上下（同一角上先认左右，符合"拖到左半边"的直觉）。
   * @param {Object} win 窗口对象
   * @returns {string|null} `left` / `right` / `top` / `bottom`，不贴边返回 null
   */
  Shell.prototype._edgeSide = function (win) {
    if (this._mobile || !win.rect) {
      return null;
    }
    var W = this.host.clientWidth || 0;
    var H = this.host.clientHeight || 0;
    if (W <= 0 || H <= 0) {
      return null;
    }
    var e = typeof this.opts.snapEdge === 'number' ? this.opts.snapEdge : SNAP_EDGE;
    var r = win.rect;
    if (r.x <= e) {
      return 'left';
    }
    if (r.x + r.w >= W - e) {
      return 'right';
    }
    if (r.y <= e) {
      return 'top';
    }
    if (r.y + r.h >= H - e) {
      return 'bottom';
    }
    return null;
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
      // 拖到宿主边上就吸附（Windows 的肌肉记忆）。判据只看落点，不看拖动路径——
      // 中途划过边缘不该吸，松手时贴着边才算。
      var side = this._edgeSide(win);
      if (side && this.snap(win.id, side)) {
        return;
      }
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
    // page 形态里的控件是本页的实例，必须走 page 句柄的 destroy 才会摘监听、清 INSTANCES
    if (win.pageHandle) {
      try {
        win.pageHandle.destroy();
      } catch (err) {
        UI.ext('log@1')('error', 'shell 关窗时销毁 page 内容失败：' + id, err);
      }
      win.pageHandle = null;
    }
    if (win.el) {
      UI.offAll(win.el);
      // 必须立刻摘：`close()` 之后节点就"不在文档里"是 shell 的对外契约，
      // win-test 里"关窗后节点不留在文档里""控件实例随之注销"两条就是守着它。
      // 出场动画因此不在这里做——为 120ms 的淡出拖住 DOM，会让业务侧的
      // document 判断和"立刻重开同 id"都踩到脏节点，不值。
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

  // ---------------------------------------------------------------------
  // 十、布局快照
  // 只记"摆在哪、多大、什么状态、谁在前"，不记内容——page 形态的 schema 与 node
  // 形态的节点都在业务手里，序列化不了。所以 restore 时要业务把内容还回来（`pages` / `nodes`），
  // 还不了的那些进 `skipped`，不硬建一扇空窗。
  // ---------------------------------------------------------------------

  /**
   * 取当前布局快照。可以直接 `JSON.stringify` 存起来。
   * @returns {{v:number, active:string|null, order:Array<string>, wins:Array<Object>}}
   */
  Shell.prototype.snapshot = function () {
    var self = this;
    var wins = [];
    this._order.forEach(function (id) {
      var w = self._wins.get(id);
      var one = {
        id: w.id,
        title: w.title,
        kind: w.kind,
        x: w.x,
        y: w.y,
        w: w.w,
        h: w.h,
        // 最小化的窗口还原成它最小化之前的样子，否则恢复出来是一排收起的窗
        state: w.state === 'min' ? (w.stateBefore || 'normal') : w.state,
        snap: w.snap || null
      };
      if (w.kind === 'url') {
        one.url = w.url;
      }
      wins.push(one);
    });
    return { v: 1, active: this.active(), order: this._order.slice(), wins: wins };
  };

  /**
   * 按快照恢复布局。已开着的窗口只改几何不重建；新窗口按快照顺序开。
   * 与「从最小化恢复」的 `restore(id)` 是两个方法，命名分开防歧义。
   * @param {Object} snap `snapshot()` 的产物
   * @param {{pages?:Object, nodes?:Object}} [opt] `pages[id]=schema`、`nodes[id]=元素`，page/node 形态必给
   * @returns {{opened:Array<string>, skipped:Array<string>}} 开成的与被跳过的
   */
  Shell.prototype.restoreSnapshot = function (snap, opt) {
    var o = opt || {};
    var pages = o.pages || {};
    var nodes = o.nodes || {};
    if (!snap || snap.v !== 1 || !Array.isArray(snap.wins)) {
      throw new Error('[YRUI] shell.restoreSnapshot 只认自己 snapshot() 出来的快照（v:1）');
    }
    var self = this;
    var res = { opened: [], skipped: [] };
    var byId = {};
    snap.wins.forEach(function (one) {
      byId[one.id] = one;
    });
    var ids = (snap.order && snap.order.length) ? snap.order : snap.wins.map(function (one) {
      return one.id;
    });
    ids.forEach(function (id) {
      var one = byId[id];
      if (!one) {
        return;
      }
      var exist = self._wins.get(id);
      if (exist) {
        exist.x = one.x;
        exist.y = one.y;
        exist.w = one.w;
        exist.h = one.h;
        exist.state = 'normal';
        exist.snap = null;
        exist.el.classList.remove('is-max', 'is-snap');
        exist.el.removeAttribute('data-snap');
        self._applyRect(exist);
        res.opened.push(id);
      } else {
        var cfg = { id: one.id, title: one.title, x: one.x, y: one.y, w: one.w, h: one.h, from: 'snapshot' };
        if (one.kind === 'page') {
          if (!pages[id]) {
            res.skipped.push(id);
            return;
          }
          cfg.page = pages[id];
        } else if (one.kind === 'node') {
          if (!nodes[id]) {
            res.skipped.push(id);
            return;
          }
          cfg.node = nodes[id];
        } else {
          cfg.url = one.url;
        }
        if (!self.open(cfg)) {
          res.skipped.push(id);
          return;
        }
        res.opened.push(id);
      }
      // 状态最后套：最大化要记 prev（此时 prev 正好是快照里的矩形），吸附要按当前宿主尺寸算
      if (one.state === 'max') {
        self.maximize(id);
      } else if (one.snap && SIDES.indexOf(one.snap) >= 0) {
        self.snap(id, one.snap);
      }
    });
    if (snap.active && this._wins.has(snap.active)) {
      this.activate(snap.active);
    }
    emit(this, 'restore', { snap: snap, opened: res.opened, skipped: res.skipped });
    return res;
  };

  /**
   * 把快照写进本机存储。键前缀 `yrui.shell.`（与 `yrui.grid.` 同族，已在
   * `tools\check-style.config.json` 登记）。隐私模式、配额满都返回 false，不抛。
   * @param {string} key 业务给的分段名，例如 `main`
   * @returns {boolean} 是否写进去了
   */
  Shell.prototype.persist = function (key) {
    if (!key) {
      return false;
    }
    try {
      localStorage.setItem(STORE_PREFIX + key, JSON.stringify(this.snapshot())); // yr-style-ok JS09 前缀 yrui.shell. 已登记
      return true;
    } catch (err) {
      UI.ext('log@1')('warn', 'shell 布局存不进去（隐私模式或配额满）：' + key, err);
      return false;
    }
  };

  /**
   * 从本机存储读回布局。没存过、存坏了、内容对不上都返回 null，不抛。
   * @param {string} key 与 `persist` 同一分段名
   * @param {{pages?:Object, nodes?:Object}} [opt] 同 `restoreSnapshot`
   * @returns {{opened:Array<string>, skipped:Array<string>}|null}
   */
  Shell.prototype.resume = function (key, opt) {
    if (!key) {
      return null;
    }
    try {
      var raw = localStorage.getItem(STORE_PREFIX + key); // yr-style-ok JS09 前缀 yrui.shell. 已登记
      if (!raw) {
        return null;
      }
      return this.restoreSnapshot(JSON.parse(raw), opt);
    } catch (err) {
      UI.ext('log@1')('warn', 'shell 布局读不回来，按空桌面起：' + key, err);
      return null;
    }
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
      { name: 'snapEdge', type: 'number', required: false, desc: '拖到距边多少像素内自动吸附，默认 16' },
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