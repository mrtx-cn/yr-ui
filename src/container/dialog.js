/*!
 * yrui · dialog
 * @control     dialog
 * @name        对话框
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 8.5 3.2
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;
  var OPEN = 0;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),' +
    'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  /**
   * 限制正文滚动。用计数而不是布尔：叠两层对话框时，关掉下面那层不能把锁解了。
   * @param {number} delta 变化量
   * @returns {void}
   */
  function lock(delta) {
    OPEN = Math.max(0, OPEN + delta);
    if (OPEN > 0) {
      document.documentElement.classList.add('yr-dlg-lock');
    } else {
      document.documentElement.classList.remove('yr-dlg-lock');
    }
  }

  /**
   * 对话框。模态 / 确认 / 抽屉三形态一套实现。
   * 不用 `alert` / `confirm`：APP 壳里 `confirm` 会被静默丢弃，界面什么也不显示，
   * 用户以为按钮没反应。框架自己画。
   * @param {{title?:string, content?:string|Element, mode?:string, width?:number,
   *          buttons?:Array, closable?:boolean, mask?:boolean, esc?:boolean,
   *          onClose?:Function}} [opts] 配置
   * @example
   * var d = YR.UI.dialog({ title: '删除确认', content: '共 3 条记录', mode: 'confirm' });
   * d.open();
   * YR.UI.dialog.ask('确定要作废这张单据吗？').then(function (ok) { ... });
   */
  function Dialog(opts) {
    if (!(this instanceof Dialog)) {
      return new Dialog(opts);
    }
    this.o = Object.assign({
      title: '',
      content: '',
      mode: 'modal',
      width: 0,
      buttons: null,
      closable: true,
      mask: true,
      esc: true,
      cls: '',
      onClose: null
    }, opts || {});
    if (['modal', 'confirm', 'drawer'].indexOf(this.o.mode) < 0) {
      throw new Error('[YRUI] dialog 不支持的模式：' + this.o.mode);
    }
    this._seq = ++SEQ;
    this._open = false;
    this._resolve = null;
    this.mount();
  }

  /**
   * 发事件。`beforeclose` 可被 preventDefault 拦下，拦下就关不掉。
   * @param {Dialog} self 实例
   * @param {string} type 事件名
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type) {
    // 对话框的事件不带载荷（原来就没有 data 这一层），只报"谁、什么事"
    return UI.emit(self.el, type, { target: self, type: type }, type === 'beforeclose');
  }

  /**
   * 建 DOM。重复调用不重建。
   * @returns {Dialog} this
   */
  Dialog.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var o = this.o;

    this.el = document.createElement('div');
    this.el.className = 'yr-dlg is-' + o.mode + (o.mask ? '' : ' is-bare') + (o.cls ? ' ' + o.cls : '');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', o.mask ? 'true' : 'false');
    this.el.id = 'yr-dlg-' + this._seq;
    this.el.hidden = true;

    this.panel = document.createElement('div');
    this.panel.className = 'yr-dlg__panel';
    if (o.width) {
      this.panel.style.width = o.width + 'px';
    }
    this.panel.tabIndex = -1;

    this.head = document.createElement('div');
    this.head.className = 'yr-dlg__head';
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'yr-dlg__title';
    this.titleEl.id = 'yr-dlg-title-' + this._seq;
    this.titleEl.textContent = o.title;
    this.head.appendChild(this.titleEl);
    this.el.setAttribute('aria-labelledby', this.titleEl.id);

    if (o.closable) {
      this.x = document.createElement('button');
      this.x.type = 'button';
      this.x.className = 'yr-dlg__x';
      this.x.setAttribute('aria-label', '关闭');
      this.x.textContent = '×';
      this.x.addEventListener('click', function () {
        self.close('x');
      });
      this.head.appendChild(this.x);
    }
    this.panel.appendChild(this.head);

    this.body = document.createElement('div');
    this.body.className = 'yr-dlg__body';
    this.setContent(o.content);
    this.panel.appendChild(this.body);

    this.foot = document.createElement('div');
    this.foot.className = 'yr-dlg__foot';
    this.setButtons(o.buttons);
    this.panel.appendChild(this.foot);

    this.el.appendChild(this.panel);
    document.body.appendChild(this.el);

    // 点遮罩关闭：只有点在自己这层才算，点面板里冒上来的不算
    this.el.addEventListener('pointerdown', function (e) {
      if (e.target === self.el && o.mask && o.closable) {
        self.close('mask');
      }
    });
    this.el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && o.esc && o.closable) {
        e.preventDefault();
        e.stopPropagation();
        self.close('esc');
      } else if (e.key === 'Tab') {
        self._trap(e);
      }
    });
    return this;
  };

  /**
   * 增量更新。对话框是"已经开在用户眼前"的东西，不能关了重开——
   * 那就就地改：标题换字、按钮重画、宽度改数、内容给新的才重塞。
   * @param {Object} next 新选项（只写要改的键）
   * @returns {Dialog} this
   */
  Dialog.prototype.update = function (next) {
    var patch = Object.assign({}, next || {});
    Object.assign(this.o, patch);
    if (!this.el) {
      return this;
    }
    if ('title' in patch && this.titleEl) {
      this.titleEl.textContent = patch.title;
    }
    if ('buttons' in patch) {
      this.setButtons(patch.buttons);
    }
    if ('content' in patch) {
      this.setContent(patch.content);
    }
    if ('width' in patch && this.panel) {
      this.panel.style.width = patch.width > 0 ? patch.width + 'px' : '';
    }
    return this;
  };

  /**
   * 把内容塞进正文区。字符串按文本处理，不解析 HTML——避免调用方漏转义。
   * @param {string|Element|Array} c 内容
   * @returns {Dialog} this
   */
  Dialog.prototype.setContent = function (c) {
    this.body.replaceChildren();
    if (c instanceof Element) {
      this.body.appendChild(c);
    } else if (Array.isArray(c)) {
      for (var i = 0; i < c.length; i++) {
        if (c[i] instanceof Element) {
          this.body.appendChild(c[i]);
        }
      }
    } else if (c !== '' && c !== null && c !== undefined) {
      var p = document.createElement('p');
      p.textContent = String(c);
      this.body.appendChild(p);
    }
    return this;
  };

  /**
   * 画按钮。`{ text, type, onClick }`，`type` 为 primary / danger / 空。
   * 没给按钮就按模式给默认：confirm 两个，其余只有一个"关闭"。
   * @param {Array} list 按钮清单
   * @returns {Dialog} this
   */
  Dialog.prototype.setButtons = function (list) {
    var self = this;
    this.foot.replaceChildren();
    var items = list;
    if (!items) {
      items = this.o.mode === 'confirm'
        ? [{ text: '取消', value: false }, { text: '确定', type: 'primary', value: true }]
        : [{ text: '关闭', type: 'primary' }];
    }
    this._buttons = items;
    items.forEach(function (b, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'yr-dlg__btn' + (b.type ? ' is-' + b.type : '');
      btn.textContent = b.text;
      btn.addEventListener('click', function () {
        if (b.onClick && b.onClick(self) === false) {
          return;
        }
        if (b.value !== undefined) {
          self.close('btn', b.value);
        } else if (b.type === 'primary' || !b.type) {
          self.close('btn');
        }
      });
      self.foot.appendChild(btn);
      // 主按钮优先接焦点：打开就按 Enter 的人想按的是"确定"，不是"×"
      if (b.type === 'primary') {
        self._primary = btn;
      }
    });
    this.foot.hidden = !items.length;
    return this;
  };

  /**
   * 焦点陷阱：`Tab` 在面板内循环，`Shift+Tab` 反向，跑到头就回到另一端。
   * 不做这一步的话，键盘用户一按 Tab 就跑到遮罩后面的页面上，看不见焦点在哪。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  Dialog.prototype._trap = function (e) {
    var list = Array.prototype.filter.call(
      this.panel.querySelectorAll(FOCUSABLE),
      function (n) {
        return n.offsetParent !== null;
      }
    );
    if (!list.length) {
      e.preventDefault();
      this.panel.focus();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    var cur = document.activeElement;
    if (!this.panel.contains(cur)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && cur === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && cur === last) {
      e.preventDefault();
      first.focus();
    }
  };

  /**
   * 打开。记下当前焦点，关的时候还回去——不还的话焦点落回 body，键盘用户找不着北。
   * @returns {Dialog} this
   */
  Dialog.prototype.open = function () {
    if (this._open) {
      return this;
    }
    this._open = true;
    this._prev = document.activeElement;
    this.el.hidden = false;
    this.el.classList.add('is-open');
    if (this.o.mask) {
      lock(1);
    }
    // 同步聚焦，不等下一帧：调 open() 之后马上按 Enter 的用户不该按空
    var target = this._primary || this.panel.querySelector(FOCUSABLE) || this.panel;
    if (target && target.focus) {
      target.focus();
    }
    emit(this, 'open');
    return this;
  };

  /**
   * 关闭。`beforeclose` 能拦；关完触发 `close`，confirm 模式把 `value` 交给 Promise。
   * @param {string} [why] 关闭原因：esc / mask / x / btn / api
   * @param {*} [value] 返回值
   * @returns {Dialog} this
   */
  Dialog.prototype.close = function (why, value) {
    if (!this._open) {
      return this;
    }
    if (!emit(this, 'beforeclose')) {
      return this;
    }
    this._open = false;
    this.el.classList.remove('is-open');
    // 立刻 hidden：`close()` 之后对话框就"已隐藏"是对外契约，
    // 而 display:none 一落，任何出场动画都会当场停住——所以出场动画不做，
    // 只保留进场（进场才是"弹出有回应"的观感来源）。
    this.el.hidden = true;
    if (this.o.mask) {
      lock(-1);
    }
    if (this._prev && this._prev.focus) {
      this._prev.focus();
      this._prev = null;
    }
    if (this._resolve) {
      this._resolve(value === undefined ? false : value);
      this._resolve = null;
    }
    if (this.o.onClose) {
      this.o.onClose(value === undefined ? null : value, why);
    }
    emit(this, 'close');
    return this;
  };

  /**
   * 是否打开着。
   * @returns {boolean} 打开返回 true
   */
  Dialog.prototype.isOpen = function () {
    return this._open;
  };

  /**
   * 换标题。
   * @param {string} t 标题
   * @returns {Dialog} this
   */
  Dialog.prototype.setTitle = function (t) {
    this.titleEl.textContent = t;
    return this;
  };

  /**
   * 拆掉，从 body 里摘掉。
   * @returns {void}
   */
  Dialog.prototype.destroy = function () {
    this.close('destroy');
    if (this.el && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
    this.el = null;
    this.panel = null;
    this.body = null;
    this.foot = null;
  };

  /**
   * 确认框。返回 Promise，`true` / `false`——比回调好写，业务里 `if (await ...)` 就够。
   * @param {string} msg 提示文字
   * @param {{title?:string, okText?:string, cancelText?:string}} [opts] 配置
   * @returns {Promise<boolean>} 用户选择
   */
  Dialog.ask = function (msg, opts) {
    var o = opts || {};
    var d = new Dialog({
      title: o.title || '请确认',
      content: msg,
      mode: 'confirm',
      width: 380,
      buttons: [
        { text: o.cancelText || '取消', value: false },
        { text: o.okText || '确定', type: 'primary', value: true }
      ]
    });
    return new Promise(function (res) {
      d._resolve = res;
      d.open();
    });
  };

  /**
   * 提示框（只有一个"知道了"）。同样返回 Promise，关闭时 resolve。
   * @param {string} msg 提示文字
   * @param {{title?:string, okText?:string}} [opts] 配置
   * @returns {Promise<boolean>} 关闭后 resolve true
   */
  Dialog.notice = function (msg, opts) {
    var o = opts || {};
    var d = new Dialog({
      title: o.title || '提示',
      content: msg,
      mode: 'confirm',
      width: 360,
      buttons: [{ text: o.okText || '知道了', type: 'primary', value: true }]
    });
    return new Promise(function (res) {
      d._resolve = res;
      d.open();
    });
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Dialog.describe = function () {
    return [
      { name: 'title', type: 'string', required: false, desc: '标题' },
      { name: 'content', type: 'string|element', required: false, desc: '正文，字符串按纯文本插入' },
      { name: 'mode', type: 'string', required: false, desc: 'modal / confirm / drawer，默认 modal' },
      { name: 'width', type: 'number', required: false, desc: '面板宽度，抽屉模式忽略' },
      { name: 'buttons', type: 'array', required: false, desc: '按钮 `[{ text, type, value, onClick }]`' },
      { name: 'closable', type: 'boolean', required: false, desc: '能否关闭（×、Esc、点遮罩），默认 true' },
      { name: 'mask', type: 'boolean', required: false, desc: '是否带遮罩与滚动锁，默认 true' },
      { name: 'esc', type: 'boolean', required: false, desc: 'Esc 是否关闭，默认 true' }
    ];
  };

  UI.define('dialog', Dialog, {
    title: '对话框',
    group: '容器',
    container: true,
    layout: { mode: 'block', minW: 240, minH: 160, resizable: ['w', 'h'] },
    defs: { title: '', content: '', mode: 'modal', width: 0, buttons: null, closable: true, mask: true, esc: true },
    slots: [{ key: 'body', label: '正文' }],
    events: [{ key: 'open', label: '打开' }, { key: 'beforeclose', label: '关前（可拦）' }, { key: 'close', label: '关闭' }]
  });

  UI.selfTest.extend('dialog: 打开关闭与焦点回收', function () {
    var host = document.createElement('button');
    document.body.appendChild(host);
    host.focus();
    var d = new Dialog({ title: '自检', content: '内容' });
    d.open();
    var opened = d.isOpen() && !d.el.hidden;
    d.close('api', true);
    var closed = !d.isOpen() && d.el.hidden;
    var back = document.activeElement === host;
    d.destroy();
    host.remove();
    if (!opened || !closed || !back) {
      throw new Error('对话框不对：' + opened + '/' + closed + '/' + back);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);