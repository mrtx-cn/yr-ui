/*!
 * yrui · taskbar
 * @control     taskbar
 * @name        任务栏
 * @group       桌面壳
 * @dep         core,util,skin,shell
 * @size-budget 5 1.6
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  /**
   * 任务栏。挂在窗口管理器下面：一个窗口一个按钮，右端走 UTC 时钟。
   * @param {string|Element} host 宿主元素
   * @param {{shell?:Object, clock?:boolean, format?:string, start?:string}} [opts] 配置
   * @example
   * var bar = new YR.UI.taskbar('#foot', { shell: shell });
   */
  function Taskbar(host, opts) {
    if (!(this instanceof Taskbar)) {
      return new Taskbar(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] taskbar 找不到宿主元素');
    }
    this.opts = Object.assign({ shell: null, clock: true, format: 'YYYY-MM-DD HH:mm:ss', start: '' }, opts || {});
    this._btns = new Map();
    this._offs = [];
    this._timer = 0;
    this._mounted = false;
    this.items = null;
    this.clockEl = null;
    this.mount();
  }

  /**
   * 发事件。和 shell 同一套：宿主元素上的 CustomEvent，不另造总线。
   * @param {Taskbar} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {void}
   */
  function emit(self, type, data) {
    self.host.dispatchEvent(new CustomEvent('yr:' + type, {
      detail: { target: self, type: type, data: data || {} },
      bubbles: true
    }));
  }

  /**
   * 当前 UTC 文本。时钟只认 UTC，格式化交给 time.fmt@1。
   * 走扩展点而不是直调 util.fmtUTC：业务把时间改成 UTC+8 显示时，任务栏时钟要跟着变，
   * 否则同一屏上表格是北京时间、时钟是 UTC，谁也说不清哪个对。
   * @param {Taskbar} self 实例
   * @returns {string}
   */
  function clockText(self) {
    return UI.ext('time.fmt@1')(Date.now(), { pattern: self.opts.format }) + ' UTC';
  }

  /**
   * 建 DOM、绑事件。连调两次不重复建。
   * @returns {Taskbar} this
   */
  Taskbar.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-taskbar');
    this.host.textContent = '';


    this.items = document.createElement('div');
    this.items.className = 'yr-taskbar__items';
    this.items.setAttribute('role', 'tablist');
    // 点击走委托：窗口增减时不用逐个重绑
    this.items.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.yr-taskbar__item');
      if (btn) {
        self.pick(btn.getAttribute('data-id'));
      }
    });

    this.host.appendChild(this.items);

    if (this.opts.clock) {
      this.clockEl = document.createElement('div');
      this.clockEl.className = 'yr-taskbar__clock';
      this.clockEl.setAttribute('role', 'timer');
      this.clockEl.textContent = clockText(this);
      this.host.appendChild(this.clockEl);
      this._tick();
    }

    if (this.opts.shell) {
      ['open', 'close', 'activate', 'minimize', 'restore', 'maximize', 'unmaximize'].forEach(function (name) {
        self._offs.push(self.opts.shell.on(name, function () {
          self.refresh();
        }));
      });
    }
    return this.refresh();
  };

  /**
   * 点按钮：最小化的先恢复，前台的就收起，其余置顶。
   * @param {string} id 窗口 id
   * @returns {void}
   */
  Taskbar.prototype.pick = function (id) {
    var shell = this.opts.shell;
    var win = shell && shell.get(id);
    if (!win) {
      return;
    }
    if (win.state === 'min') {
      shell.restore(id);
      shell.activate(id);
    } else if (shell.active() === id) {
      shell.minimize(id);
    } else {
      shell.activate(id);
    }
    emit(this, 'pick', { id: id });
    this.refresh();
  };

  /**
   * 按 shell 的窗口清单重排。数量或顺序变了才重建按钮，只变状态就改类名。
   * @returns {Taskbar} this
   */
  Taskbar.prototype.refresh = function () {
    var shell = this.opts.shell;
    if (!this.items || !shell) {
      return this;
    }
    var self = this;
    var ids = shell.list();
    var same = ids.length === this._btns.size && ids.every(function (id, i) {
      return self.items.children[i] && self.items.children[i].getAttribute('data-id') === id;
    });

    if (!same) {
      this._btns.clear();
      this.items.textContent = '';
      ids.forEach(function (id) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'yr-taskbar__item';
        btn.setAttribute('data-id', id);
        btn.setAttribute('role', 'tab');
        self._btns.set(id, btn);
        self.items.appendChild(btn);
      });
    }

    var active = shell.active();
    ids.forEach(function (id) {
      var win = shell.get(id);
      var btn = self._btns.get(id);
      if (!win || !btn) {
        return;
      }
      var text = String(win.title === undefined ? id : win.title);
      if (btn.textContent !== text) {
        btn.textContent = text;
      }
      var on = active === id;
      btn.classList.toggle('is-active', on);
      btn.classList.toggle('is-min', win.state === 'min');
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.title = text;
    });
    return this;
  };

  /**
   * 时钟对齐整秒再走，避免每秒漂移累积。
   * @returns {void}
   */
  Taskbar.prototype._tick = function () {
    var self = this;
    this._timer = global.setTimeout(function () {
      if (self.clockEl) {
        self.clockEl.textContent = clockText(self);
        emit(self, 'clock', { text: self.clockEl.textContent });
      }
      self._tick();
    }, 1000 - (Date.now() % 1000));
  };

  /**
   * 当前时钟文本。
   * @returns {string}
   */
  Taskbar.prototype.clock = function () {
    return this.clockEl ? this.clockEl.textContent : '';
  };

  /**
   * 拆干净，可再 mount。timer 与事件订阅都在这清。
   * @returns {void}
   */
  Taskbar.prototype.destroy = function () {
    if (this._timer) {
      global.clearTimeout(this._timer);
      this._timer = 0;
    }
    this._offs.forEach(function (fn) {
      fn();
    });
    this._offs = [];
    this._btns.clear();
    this.host.classList.remove('yr-taskbar');
    this.host.textContent = '';
    this.items = null;
    this.clockEl = null;
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Taskbar.describe = function () {
    return [
      { name: 'shell', type: 'object', required: true, desc: '绑定的窗口管理器实例' },
      { name: 'clock', type: 'boolean', required: false, desc: '是否显示 UTC 时钟，默认 true' },
      { name: 'format', type: 'string', required: false, desc: '时钟格式，默认 YYYY-MM-DD HH:mm:ss' },
      { name: 'start', type: 'string', required: false, desc: '保留位，v1 不渲染起始按钮' }
    ];
  };

  UI.define('taskbar', Taskbar, {
    title: '任务栏',
    group: '桌面',
    layout: { mode: 'flow', minW: 240, minH: 36, resizable: ['w'] },
    defs: { shell: null, clock: true, format: 'YYYY-MM-DD HH:mm:ss', start: '' }
  });

  UI.selfTest.extend('taskbar: 一窗一钮、开关同步、时钟走 UTC', function () {
    var host = document.createElement('div');
    var foot = document.createElement('div');
    document.body.appendChild(host);
    document.body.appendChild(foot);
    var sh = new UI.shell(host, { url: 'about:blank' });
    var bar = new Taskbar(foot, { shell: sh, clock: true });
    sh.open({ id: 'a', title: 'A' });
    sh.open({ id: 'b', title: 'B' });
    var two = bar.items.children.length;
    sh.close('a');
    var one = bar.items.children.length;
    var text = bar.clock();
    sh.closeAll();
    var none = bar.items.children.length;
    bar.destroy();
    sh.destroy();
    document.body.removeChild(host);
    document.body.removeChild(foot);
    if (two !== 2 || one !== 1 || none !== 0) {
      throw new Error('按钮数不对：' + two + '/' + one + '/' + none);
    }
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC$/.test(text)) {
      throw new Error('时钟格式不对：' + text);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);