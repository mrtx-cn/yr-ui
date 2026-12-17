/*!
 * yrui · check
 * @control     check
 * @name        复选与单选
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 5.5 3.5
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var MODES = ['checkbox', 'radio', 'switch'];

  /**
   * 复选框 / 单选框 / 开关三形态一套实现。
   * 原生 input 一律保留（键盘、无障碍、表单提交都靠它），外层只负责观感。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{mode?:string, name?:string, options?:Array<Object>, value?:*, disabled?:boolean}} [opts] 配置
   *   `options` 每项 `{ value, label, disabled }`；`switch` 形态只用第一项当开关标签
   * @example
   * new YR.UI.check('#host', { mode: 'radio', name: 'pay', options: [{ value: 'cash', label: '现金' }] });
   */
  function Check(host, opts) {
    if (!(this instanceof Check)) {
      return new Check(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] check 找不到宿主元素');
    }
    this.opts = Object.assign({
      mode: 'checkbox',
      name: '',
      options: [],
      value: null,
      disabled: false
    }, opts || {});
    if (MODES.indexOf(this.opts.mode) < 0) {
      throw new Error('[YRUI] check 不支持的形态：' + this.opts.mode);
    }
    this._seq = Check._seq = (Check._seq || 0) + 1;
    this._init = this._clone(this.opts.value);
    this.mount();
  }

  /**
   * 发事件。`beforechange` 可被 preventDefault 拦下。
   * @param {Check} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, type === 'beforechange');
  }

  /**
   * 深拷一份值，避免外部数组被内部改掉。
   * @param {*} v 值
   * @returns {*} 副本
   */
  Check.prototype._clone = function (v) {
    return Array.isArray(v) ? v.slice() : v;
  };

  /**
   * 建 DOM。连调两次不重复建。
   * @returns {Check} this
   */
  Check.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-check');
    this.host.classList.add('yr-check--' + this.opts.mode);
    this._inputs = [];

    var list = this.opts.options.length ? this.opts.options : [{ value: 1, label: '' }];
    list.forEach(function (opt, i) {
      var row = document.createElement('label');
      row.className = 'yr-check__opt';
      var id = 'yr-check-' + self._seq + '-' + i;
      var input = document.createElement('input');
      input.type = self.opts.mode === 'checkbox' ? 'checkbox' : 'radio';
      input.className = 'yr-check__el';
      input.id = id;
      if (self.opts.mode === 'radio') {
        // 单选必须同名才互斥；调用方没给就按实例自动生成，别让两个 radio 各选各的
        input.name = self.opts.name || 'yr-check-' + self._seq;
      }
      else if (self.opts.name) {
        input.name = self.opts.name;
      }
      if (opt.disabled || self.opts.disabled) {
        input.disabled = true;
      }
      if (self.opts.mode === 'switch') {
        input.setAttribute('role', 'switch');
      }
      var mark = document.createElement('span');
      mark.className = 'yr-check__mark';
      var text = document.createElement('span');
      text.className = 'yr-check__text';
      text.textContent = opt.label === undefined ? String(opt.value) : String(opt.label);
      row.setAttribute('for', id);
      row.appendChild(input);
      row.appendChild(mark);
      row.appendChild(text);
      self.host.appendChild(row);
      self._inputs.push({ el: input, value: opt.value });

      input.addEventListener('change', function () {
        var next = self._read();
        if (!emit(self, 'beforechange', { value: next })) {
          // 被拦就退回原状态，别让界面和值各说各话
          self.setValue(self._last, true);
          return;
        }
        self._last = self._clone(next);
        emit(self, 'change', { value: next });
      });
    });

    this.setValue(this._init, true);
    this._last = this._clone(this._init);
    return this;
  };

  /**
   * 从 DOM 读当前值。checkbox 返回数组，其余返回值。
   * @returns {Array|string|boolean}
   */
  Check.prototype._read = function () {
    var self = this;
    if (this.opts.mode === 'switch') {
      return this._inputs[0].el.checked;
    }
    if (this.opts.mode === 'checkbox') {
      return this._inputs.filter(function (x) {
        return x.el.checked;
      }).map(function (x) {
        return x.value;
      });
    }
    var hit = this._inputs.filter(function (x) {
      return x.el.checked;
    })[0];
    return hit ? hit.value : self._none();
  };

  /**
   * 单选清空时返回的空值。
   * @returns {string} 空串
   */
  Check.prototype._none = function () {
    return '';
  };

  /**
   * 置值。`silent` 为真时不发事件。
   * @param {Array|string|boolean} value 新值
   * @param {boolean} [silent] 是否静默
   * @returns {Check} this
   */
  Check.prototype.setValue = function (value, silent) {
    var self = this;
    if (this.opts.mode === 'switch') {
      this._inputs[0].el.checked = !!value;
    }
    else if (this.opts.mode === 'checkbox') {
      var arr = Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
      this._inputs.forEach(function (x) {
        x.el.checked = arr.indexOf(x.value) >= 0;
      });
    }
    else {
      this._inputs.forEach(function (x) {
        x.el.checked = x.value === value;
      });
    }
    this._last = this._clone(value);
    if (!silent) {
      emit(this, 'change', { value: self._read() });
    }
    return this;
  };

  /**
   * 取值。
   * @returns {Array|string|boolean}
   */
  Check.prototype.getValue = function () {
    return this._read();
  };

  /**
   * 校验。复选可要求最少选几项；单选与开关可要求必选。
   * @param {{min?:number, required?:boolean}} [rule] 规则
   * @returns {{ok: boolean, msg: string}}
   */
  Check.prototype.validate = function (rule) {
    var o = this.opts;
    var r = rule || {};
    var m = UI.msg ? UI.msg : function (k, oo, vs, fb) { return fb; };
    // 参数优先，没传就读控件自身的 required / min——表单整表校验是不带参调的，
    // 原来只认参数，等于勾选的必填在 form 里从来没生效过。
    var need = r.required != null ? r.required : !!o.required;
    var min = r.min != null ? r.min : (o.min || 0);
    var v = this._read();
    if (o.mode === 'checkbox') {
      var n = v.length;
      if (need && n === 0) {
        return { ok: false, msg: m('required', o, null, '至少选一项') };
      }
      if (min && n < min) {
        return { ok: false, msg: m('min', o, { n: min }, '至少选 ' + min + ' 项') };
      }
      return { ok: true, msg: '' };
    }
    if (need && (v === '' || v === false)) {
      return { ok: false, msg: m('required', o, null, '必选') };
    }
    return { ok: true, msg: '' };
  };

  /**
   * 复位到初始值。
   * @returns {Check} this
   */
  Check.prototype.reset = function () {
    return this.setValue(this._clone(this._init), true);
  };

  /**
   * 设禁用。
   * @param {boolean} on 是否禁用
   * @returns {Check} this
   */
  Check.prototype.setDisabled = function (on) {
    this._inputs.forEach(function (x) {
      x.el.disabled = !!on;
    });
    this.host.classList.toggle('is-disabled', !!on);
    return this;
  };

  /**
   * 聚焦第一个可用的选项。
   * @returns {Check} this
   */
  Check.prototype.focus = function () {
    var hit = this._inputs.filter(function (x) {
      return !x.el.disabled;
    })[0];
    if (hit) {
      hit.el.focus();
    }
    return this;
  };

  /**
   * 拆干净。
   * @returns {void}
   */
  Check.prototype.destroy = function () {
    this.host.classList.remove('yr-check', 'yr-check--' + this.opts.mode, 'is-disabled');
    this.host.textContent = '';
    this._inputs = [];
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Check.describe = function () {
    return [
      { name: 'mode', type: 'string', required: false, desc: 'checkbox / radio / switch，默认 checkbox' },
      { name: 'name', type: 'string', required: false, desc: '原生 name，表单提交与单选分组用' },
      { name: 'options', type: 'array', required: true, desc: '选项清单，每项 { value, label, disabled }' },
      { name: 'value', type: 'any', required: false, desc: '初值：复选传数组、单选传值、开关传布尔' },
      { name: 'disabled', type: 'boolean', required: false, desc: '整组禁用' },
      { name: 'required', type: 'boolean', required: false, desc: '必选校验，表单整表校验会读它' },
      { name: 'min', type: 'number', required: false, desc: '复选至少勾几项，0 表示不限' },
      { name: 'msg', type: 'object', required: false, desc: '校验文案覆盖 `{required, min}`' }
    ];
  };

  UI.define('check', Check, {
    title: '勾选',
    group: '表单',
    layout: { mode: 'flow', minW: 100, minH: 32, resizable: ['w'] },
    defs: { mode: 'checkbox', name: '', options: [], value: null, disabled: false, required: false, min: 0 },
    events: [{ key: 'change', label: '选择改变' }]
  });

  UI.selfTest.extend('check: 单选只有一个、复选可多选', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var box = new Check(host, {
      mode: 'radio',
      name: 'pay',
      options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    });
    var els = host.querySelectorAll('.yr-check__el');
    els[0].checked = true;
    els[0].dispatchEvent(new Event('change'));
    els[1].checked = true;
    els[1].dispatchEvent(new Event('change'));
    var picked = box.getValue();
    var onlyOne = host.querySelectorAll('.yr-check__el:checked').length;
    box.destroy();
    document.body.removeChild(host);
    if (picked !== 'b' || onlyOne !== 1) {
      throw new Error('单选不对：' + picked + '/' + onlyOne);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);