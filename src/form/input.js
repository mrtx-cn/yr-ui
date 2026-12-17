/*!
 * yrui · input
 * @control     input
 * @name        输入框
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 7 2.5
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  // textarea 与单行输入共用这套取值/校验/复位接口：表单里的备注、地址，
  // 以及 grid 的 `editor: 'textarea'` 都要一个能换行的输入框，
  // 另写一个控件只是把同一份逻辑抄第二遍。
  var TYPES = ['text', 'password', 'search', 'number', 'textarea'];

  /**
   * 输入框。文本 / 密码 / 搜索 / 数字四类一套实现：
   * 搜索带清除按钮，设了 maxlength 就显示字数，粘贴超长就地截断并提示。
   * 表单六件里的另外五件都按这套接口写（取值 / 设值 / 校验 / 复位 / 禁用 / 聚焦）。
   * @param {string|Element} host 宿主元素（容器，不是原生 input）
   * @param {{type?:string, value?:string, placeholder?:string, maxlength?:number,
   *          clear?:boolean, required?:boolean, pattern?:string, name?:string,
   *          disabled?:boolean, readonly?:boolean}} [opts] 配置
   * @example
   * var box = new YR.UI.input('#host', { type: 'search', placeholder: '查订单号' });
   * box.setValue('A1001');        // 回填
   * box.validate();               // { ok: true, msg: '' }
   */
  function Input(host, opts) {
    if (!(this instanceof Input)) {
      return new Input(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] input 找不到宿主元素');
    }
    this.opts = Object.assign({
      type: 'text',
      value: '',
      placeholder: '',
      maxlength: 0,
      rows: 0,
      clear: true,
      required: false,
      pattern: '',
      name: '',
      disabled: false,
      readonly: false
    }, opts || {});
    if (TYPES.indexOf(this.opts.type) < 0) {
      throw new Error('[YRUI] input 不支持的类型：' + this.opts.type);
    }
    this._init = this.opts.value === undefined ? '' : String(this.opts.value);
    this._tipTimer = 0;
    this.mount();
  }

  /**
   * 发事件。与其他控件同一套写法，`before*` 可被 preventDefault 拦下。
   * @param {Input} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, type.indexOf('before') === 0);
  }

  /**
   * 建 DOM 并挂事件。连调两次不重复建。
   * @returns {Input} this
   */
  Input.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var o = this.opts;
    this.host.classList.add('yr-input');
    if (o.disabled) {
      this.host.classList.add('is-disabled');
    }

    // textarea 没有 type 属性，也别给它塞 inputMode/type，浏览器会当未知标签属性留着
    this.el = o.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
    this.el.className = 'yr-input__el';
    if (o.type === 'textarea') {
      // 换行输入要按行高撑开，宿主不能再按单行定高
      this.host.classList.add('yr-input--ta');
      this.el.rows = o.rows > 0 ? o.rows : 3;
    } else {
      this.el.type = o.type;
    }
    this.el.value = this._init;
    this.el.placeholder = o.placeholder;
    this.el.readOnly = !!o.readonly;
    this.el.disabled = !!o.disabled;
    if (o.name) {
      this.el.name = o.name;
    }
    if (o.maxlength > 0) {
      this.el.maxLength = o.maxlength;
    }
    if (o.type === 'number') {
      this.el.inputMode = 'decimal';
    }
    this.host.appendChild(this.el);

    // 搜索类才给清除按钮：文本框随手就改，多一个叉只是噪声
    if (o.type === 'search' && o.clear) {
      this.clearBtn = document.createElement('button');
      this.clearBtn.type = 'button';
      this.clearBtn.className = 'yr-input__clear yr-hide';
      this.clearBtn.setAttribute('aria-label', '清除');
      this.clearBtn.appendChild(UI.util.iconEl('close'));
      this.host.appendChild(this.clearBtn);
      this.clearBtn.addEventListener('click', function () {
        self.setValue('');
        self.el.focus();
        self._emitChange(self.el.value);
      });
    }

    if (o.maxlength > 0) {
      this.count = document.createElement('span');
      this.count.className = 'yr-input__count';
      this.host.appendChild(this.count);
    }

    this.tip = document.createElement('span');
    this.tip.className = 'yr-input__tip';
    this.host.appendChild(this.tip);

    this.el.addEventListener('input', function () {
      self._sync();
      emit(self, 'input', { value: self.el.value });
    });
    this.el.addEventListener('change', function () {
      self._emitChange(self.el.value);
    });
    this.el.addEventListener('keydown', function (ev) {
      // 单行输入按回车就是"改完了"。textarea 里回车是打新行，提交走 Ctrl+Enter
      if (ev.key === 'Enter' && (o.type !== 'textarea' || ev.ctrlKey || ev.metaKey)) {
        self._emitChange(self.el.value);
      }
    });
    this.el.addEventListener('paste', function (ev) {
      self._onPaste(ev);
    });

    this._sync();
    return this;
  };

  /**
   * 提交一次变更：先发 `beforechange`，被拦就不发 `change`。
   * @param {string} value 新值
   * @returns {void}
   */
  Input.prototype._emitChange = function (value) {
    if (!emit(this, 'beforechange', { value: value })) {
      return;
    }
    emit(this, 'change', { value: value });
  };

  /**
   * 粘贴超长就地截断，别让浏览器默默吞掉后面的字。
   * @param {ClipboardEvent} ev 粘贴事件
   * @returns {void}
   */
  Input.prototype._onPaste = function (ev) {
    var max = this.opts.maxlength;
    if (!(max > 0) || !ev.clipboardData) {
      return;
    }
    var text = ev.clipboardData.getData('text') || '';
    var el = this.el;
    var start = el.selectionStart === null ? el.value.length : el.selectionStart;
    var end = el.selectionEnd === null ? start : el.selectionEnd;
    var room = max - (el.value.length - (end - start));
    if (text.length <= room) {
      return;
    }
    ev.preventDefault();
    var cut = text.slice(0, Math.max(room, 0));
    el.value = el.value.slice(0, start) + cut + el.value.slice(end);
    el.selectionStart = el.selectionEnd = start + cut.length;
    this._sync();
    this.showTip('粘贴内容超过 ' + max + ' 字，已截断');
    emit(this, 'input', { value: el.value });
  };

  /**
   * 同步字数与清除按钮显隐。
   * @returns {void}
   */
  Input.prototype._sync = function () {
    if (this.count) {
      this.count.textContent = this.el.value.length + ' / ' + this.opts.maxlength;
    }
    if (this.clearBtn) {
      this.clearBtn.classList.toggle('yr-hide', this.el.value === '');
    }
  };

  /**
   * 显示一条临时提示（2 秒后自己消失）。
   * @param {string} text 提示文字
   * @returns {Input} this
   */
  Input.prototype.showTip = function (text) {
    var self = this;
    this.tip.textContent = text;
    this.host.classList.add('is-tip');
    if (this._tipTimer) {
      global.clearTimeout(this._tipTimer);
    }
    this._tipTimer = global.setTimeout(function () {
      self._tipTimer = 0;
      self.tip.textContent = '';
      self.host.classList.remove('is-tip');
    }, 2000);
    return this;
  };

  /**
   * 取值。
   * @returns {string}
   */
  Input.prototype.getValue = function () {
    return this.el.value;
  };

  /**
   * 设值。`silent` 为真时不发事件（初始化回填用）。
   * @param {string|number} value 新值
   * @param {boolean} [silent] 是否静默
   * @returns {Input} this
   */
  Input.prototype.setValue = function (value, silent) {
    this.el.value = value === undefined || value === null ? '' : String(value);
    this._sync();
    if (!silent) {
      emit(this, 'input', { value: this.el.value });
    }
    return this;
  };

  /**
   * 校验。必填、正则、数字范围三样，其他交给原生。
   * @returns {{ok: boolean, msg: string}}
   */
  Input.prototype.validate = function () {
    var v = this.el.value;
    var o = this.opts;
    // 文案走 msg 字典，控件不写死——项目里要改口径只改一处
    var m = UI.msg ? UI.msg : function (k, oo, vs, fb) { return fb; };
    if (o.required && v.trim() === '') {
      return { ok: false, msg: m('required', o, null, '不能为空') };
    }
    if (o.pattern && v !== '' && !new RegExp(o.pattern).test(v)) {
      return { ok: false, msg: m('pattern', o, null, '格式不对') };
    }
    if (o.type === 'number' && v !== '' && isNaN(Number(v))) {
      return { ok: false, msg: m('number', o, null, '要填数字') };
    }
    return { ok: true, msg: '' };
  };

  /**
   * 复位到初始值。
   * @returns {Input} this
   */
  Input.prototype.reset = function () {
    return this.setValue(this._init, true);
  };

  /**
   * 设禁用。
   * @param {boolean} on 是否禁用
   * @returns {Input} this
   */
  Input.prototype.setDisabled = function (on) {
    this.el.disabled = !!on;
    this.host.classList.toggle('is-disabled', !!on);
    return this;
  };

  /**
   * 聚焦。
   * @returns {Input} this
   */
  Input.prototype.focus = function () {
    this.el.focus();
    return this;
  };

  /**
   * 拆掉并还原宿主。
   * @returns {void}
   */
  Input.prototype.destroy = function () {
    if (this._tipTimer) {
      global.clearTimeout(this._tipTimer);
      this._tipTimer = 0;
    }
    this.host.classList.remove('yr-input', 'yr-input--ta', 'is-disabled', 'is-tip');
    this.host.textContent = '';
    this.el = null;
    this.clearBtn = null;
    this.count = null;
    this.tip = null;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Input.describe = function () {
    return [
      { name: 'type', type: 'string', required: false, desc: 'text / password / search / number / textarea，默认 text' },
      { name: 'rows', type: 'number', required: false, desc: 'textarea 的行数，默认 3' },
      { name: 'value', type: 'string', required: false, desc: '初始值，也是 reset 回到的值' },
      { name: 'placeholder', type: 'string', required: false, desc: '占位文字' },
      { name: 'maxlength', type: 'number', required: false, desc: '最大字数，设了就显示字数，粘贴超长截断' },
      { name: 'clear', type: 'boolean', required: false, desc: '搜索类是否带清除按钮，默认 true' },
      { name: 'required', type: 'boolean', required: false, desc: '必填校验' },
      { name: 'pattern', type: 'string', required: false, desc: '正则校验' },
      { name: 'disabled', type: 'boolean', required: false, desc: '禁用' },
      { name: 'msg', type: 'object', required: false, desc: '校验文案覆盖 `{required, pattern, number}`' }
    ];
  };

  UI.define('input', Input, {
    title: '输入框',
    group: '表单',
    layout: { mode: 'flow', minW: 80, minH: 32, resizable: ['w'] },
    defs: {
      type: 'text', rows: 3, value: '', placeholder: '', maxlength: 0,
      clear: true, required: false, pattern: '', disabled: false
    },
    events: [{ key: 'change', label: '值改变' }, { key: 'input', label: '正在输入' }, { key: 'beforechange', label: '改前（可拦）' }]
  });

  UI.selfTest.extend('input: 取值设值与搜索清除按钮', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var box = new Input(host, { type: 'search', value: 'abc' });
    var btn = host.querySelector('.yr-input__clear');
    var shown = !btn.classList.contains('yr-hide');
    box.setValue('');
    var hidden = btn.classList.contains('yr-hide');
    box.setValue('xyz');
    var got = box.getValue();
    var bad = box.validate();
    box.destroy();
    document.body.removeChild(host);
    if (!shown || !hidden || got !== 'xyz' || !bad.ok) {
      throw new Error('输入框不对：' + shown + '/' + hidden + '/' + got);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);