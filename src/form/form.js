/*!
 * yrui · form
 * @control     form
 * @name        表单
 * @group       表单
 * @dep         core,skin
 * @size-budget 10.3 3
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 表单容器：把一堆控件收成一个整体，负责整表取值、整表校验、定位第一个错项、错误汇总。
// 不碰网络、不碰权限——提交是事件，发不发请求由业务决定（请求走 net 那一层）。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  /**
   * 表单容器。子控件按鸭子类型认：有 getValue / setValue / validate 就算是字段。
   * @param {string|Element} host 宿主元素
   * @param {{labels?:Object, rules?:Object, labelWidth?:number, columns?:number,
   *   inline?:boolean, summary?:boolean, wrap?:boolean, observe?:boolean}} [opts] 配置
   * @example
   * var f = new YR.UI.form('#box', { labels: { cust: '客户' }, labelWidth: 96 });
   * f.on('submit', function (e) { YR.UI.net.post('/save', f.getValues()); });
   */
  function Form(host, opts) {
    if (!(this instanceof Form)) {
      return new Form(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] form 找不到宿主元素');
    }
    this.o = Object.assign({
      labels: {},
      rules: {},
      labelWidth: 96,
      columns: 1,
      inline: false,
      summary: true,
      wrap: true,
      observe: true,
      show: null
    }, opts || {});
    this.items = [];
    this.mount();
  }

  /**
   * 发事件。走宿主元素，与其它控件同一套监听方式。
   * @param {Form} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {boolean} 事件是否未被拦下
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, Object.assign({ target: self, type: type }, data || {}), true);
  }

  /**
   * 建骨架。重复调用不重建。
   * @returns {Form} this
   */
  Form.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var h = this.host;
    h.classList.add('yr-form');
    h.classList.toggle('yr-form--inline', !!this.o.inline);
    h.style.setProperty('--yr-form-cols', String(Math.max(1, this.o.columns)));
    h.style.setProperty('--yr-form-lw', this.o.labelWidth + 'px');

    // 汇总条在正文之前：出错时一眼看到"共几处"，点一条直接跳过去
    this.sumEl = document.createElement('div');
    this.sumEl.className = 'yr-form__sum';
    this.sumEl.hidden = true;
    this.sumEl.setAttribute('role', 'alert');
    h.appendChild(this.sumEl);

    this.body = document.createElement('div');
    this.body.className = 'yr-form__body';
    // 声明式写法是把字段直接写在宿主里的，先整体收进正文再挂正文，
    // 否则这些字段不在正文里，扫描一个也找不到。
    Array.prototype.slice.call(h.childNodes).forEach(function (n) {
      if (n !== self.sumEl) {
        self.body.appendChild(n);
      }
    });
    h.appendChild(this.body);

    this.el = h;
    this.scan();

    // 声明式页面是先建控件、后插子节点（core 的 UI.page 就这么干），
    // 所以字段是陆续来的：盯住宿主的增删，来了就重扫。
    if (this.o.observe && global.MutationObserver) {
      this._mo = new MutationObserver(UI.util.debounce(function () {
        if (self.sigOf() === self.sig) {
          return;
        }
        self.scan();
      }, 30));
      this._mo.observe(h, { childList: true, subtree: true });
    }
    return this;
  };

  /**
   * 字段键：优先 `data-field`，其次 `data-yr-id`（page schema 的节点 id）。
   * @param {Element} el 控件宿主
   * @returns {string} 键，没有就返回空串
   */
  Form.prototype.keyOf = function (el) {
    return el.getAttribute('data-field') || el.getAttribute('data-yr-id') || '';
  };

  /**
   * 字段的显示名：labels 里写了的用写的，没写用键。
   * @param {string} key 字段键
   * @returns {string} 显示名
   */
  Form.prototype.labelOf = function (key) {
    return this.o.labels[key] || key;
  };

  /**
   * 重扫字段。包行只在第一次做，重扫不会把已有行再包一层。
   * @returns {Form} this
   */
  Form.prototype.scan = function () {
    var self = this;
    var nodes = UI.$$('[data-yr], [data-yr-id], [data-field]', this.el);
    var list = [];
    nodes.forEach(function (el) {
      var inst = UI.instanceOf(el);
      if (!inst || typeof inst.getValue !== 'function') {
        return;
      }
      var key = self.keyOf(el);
      if (!key) {
        return;
      }
      var one = { key: key, inst: inst, el: el, label: self.labelOf(key) };
      if (self.o.wrap) {
        self.row(one);
      }
      list.push(one);
    });
    this.items = list;
    this.syncLabels();
    this.sig = this.sigOf();
    return this;
  };

  /**
   * 字段签名（键 + 声明式控件名）。只用来判断"值不值得重扫"：
   * 汇总条、错误提示都是正文里的增删，字段一个没变，重扫纯属白跑；
   * 没有这一道，盯 DOM 的重扫会被自己写的汇总条反复唤起，白烧 CPU。
   * @returns {string}
   */
  Form.prototype.sigOf = function () {
    return UI.$$('[data-yr], [data-yr-id], [data-field]', this.el).map(function (el) {
      return (el.getAttribute('data-field') || el.id || '') + ':' + (el.getAttribute('data-yr') || '');
    }).join('|');
  };

  /**
   * 给字段包行：标签 + 控件 + 错误位。已经包过就复用。
   * @param {Object} item 字段记录
   * @returns {Element} 行元素
   */
  Form.prototype.row = function (item) {
    var el = item.el;
    var parent = el.parentNode;
    if (parent && parent.classList && parent.classList.contains('yr-form__row')) {
      item.row = parent;
      item.errEl = parent.querySelector('.yr-form__err');
      item.labelEl = parent.querySelector('.yr-form__label');
      return parent;
    }
    var row = document.createElement('div');
    row.className = 'yr-form__row';
    row.dataset.key = item.key;
    var lb = document.createElement('span');
    lb.className = 'yr-form__label';
    lb.textContent = item.label;
    var box = document.createElement('div');
    box.className = 'yr-form__field';
    var err = document.createElement('div');
    err.className = 'yr-form__err';
    err.hidden = true;

    parent.insertBefore(row, el);
    box.appendChild(el);
    row.appendChild(lb);
    row.appendChild(box);
    row.appendChild(err);

    item.row = row;
    item.errEl = err;
    item.labelEl = lb;
    return row;
  };

  /**
   * labels 改了之后把标签文字同步过去（不重建 DOM）。
   * @returns {Form} this
   */
  Form.prototype.syncLabels = function () {
    var self = this;
    this.items.forEach(function (it) {
      if (it.labelEl && it.labelEl.textContent !== self.labelOf(it.key)) {
        it.labelEl.textContent = self.labelOf(it.key);
      }
    });
    return this;
  };

  /**
   * 取字段清单（键、实例、行元素）。
   * @returns {Array<Object>} 字段记录
   */
  Form.prototype.fields = function () {
    return this.items.slice();
  };

  /**
   * 取某个字段。
   * @param {string} key 字段键
   * @returns {Object|null} 字段记录
   */
  Form.prototype.field = function (key) {
    for (var i = 0; i < this.items.length; i++) {
      if (this.items[i].key === key) {
        return this.items[i];
      }
    }
    return null;
  };

  /**
   * 整表取值。
   * @returns {Object} `{字段键: 值}`
   */
  Form.prototype.getValues = function () {
    var out = {};
    this.items.forEach(function (it) {
      out[it.key] = it.inst.getValue();
    });
    return out;
  };

  /**
   * 整表回填。默认静默：不发 change，免得一填就触发校验。
   * @param {Object} values `{字段键: 值}`
   * @param {boolean} [silent] 是否静默，默认 true
   * @returns {Form} this
   */
  Form.prototype.setValues = function (values, silent) {
    var quiet = silent !== false;
    var data = values || {};
    this.items.forEach(function (it) {
      if (!Object.prototype.hasOwnProperty.call(data, it.key)) {
        return;
      }
      if (typeof it.inst.setValue === 'function') {
        it.inst.setValue(data[it.key], quiet);
      }
    });
    return this;
  };

  /**
   * 这条错误要不要按某种方式呈现。
   * `show` 给空就是老行为：字段下那行红字 + 顶部汇总条。
   * 给了数组就只认数组里的，比如手机端只写 `['bubble']` —— 红字一行会把行撑高，
   * 窄屏上一屏本来能放八行，撑完只剩四行。
   * @param {string} kind `inline` / `summary` / `bubble`
   * @returns {boolean} 要不要
   */
  Form.prototype.hasShow = function (kind) {
    var s = this.o.show;
    if (!s) {
      return kind === 'inline' || kind === 'summary';
    }
    return (Array.isArray(s) ? s : [s]).indexOf(kind) >= 0;
  };

  /**
   * 落一条字段错误：宿主加 `is-error`，下面显示文案，行上标出来。
   * @param {string} key 字段键
   * @param {string} [msg] 文案，空串表示清掉
   * @returns {Form} this
   */
  Form.prototype.setError = function (key, msg) {
    var it = this.field(key);
    if (!it || !it.row) {
      return this;
    }
    var bad = !!msg;
    // 红边不占位置，任何呈现方式下都留着；占位置的只有下面那行字
    it.row.classList.toggle('is-error', bad);
    it.el.classList.toggle('is-error', bad);
    if (it.errEl) {
      if (this.hasShow('inline')) {
        it.errEl.textContent = bad ? msg : '';
        it.errEl.hidden = !bad;
      } else if (!it.errEl.hidden) {
        // 切到气泡模式后，上一轮行内留下的红字得抹掉，否则位置还是被占着
        it.errEl.textContent = '';
        it.errEl.hidden = true;
      }
    }
    if (UI.bubble) {
      if (bad && this.hasShow('bubble')) {
        UI.bubble.show(it.el, msg);
      } else {
        UI.bubble.hide(it.el);
      }
    }
    return this;
  };

  /**
   * 清掉全部字段错误与汇总条。
   * @returns {Form} this
   */
  Form.prototype.clearErrors = function () {
    var self = this;
    this.items.forEach(function (it) {
      self.setError(it.key, '');
    });
    this.renderSummary([]);
    return this;
  };

  /**
   * 跑一条表单级规则。规则收到值和整表值，返回空串表示通过。
   * @param {string} key 字段键
   * @param {*} value 字段值
   * @param {Object} values 整表值
   * @returns {string} 错误文案，空串表示通过
   */
  Form.prototype.rule = function (key, value, values) {
    var r = this.o.rules ? this.o.rules[key] : null;
    if (!r) {
      return '';
    }
    var list = Array.isArray(r) ? r : [r];
    for (var i = 0; i < list.length; i++) {
      var fn = list[i];
      if (typeof fn !== 'function') {
        continue;
      }
      var got = fn(value, values, this.field(key));
      if (typeof got === 'string' && got) {
        return got;
      }
      if (got && got.ok === false) {
        return got.msg || '不符合要求';
      }
    }
    return '';
  };

  /**
   * 整表校验。字段自己的 validate 先跑，再跑表单级规则。
   * 结果同时落到界面（错误文案 + 汇总条），调完看返回值即可。
   * @returns {{ok: boolean, errors: Array<Object>, first: Object|null}} 结果
   * @example
   * var r = f.validate();
   * if (!r.ok) { f.firstInvalid(); }
   */
  Form.prototype.validate = function () {
    var self = this;
    var values = this.getValues();
    var errors = [];
    this.items.forEach(function (it) {
      var one = '';
      if (typeof it.inst.validate === 'function') {
        var got = it.inst.validate();
        if (got && got.ok === false) {
          one = got.msg || got.error || '不符合要求';
        }
      }
      if (!one) {
        one = self.rule(it.key, values[it.key], values);
      }
      self.setError(it.key, one);
      if (one) {
        errors.push({ key: it.key, label: it.label, msg: one, el: it.el });
      }
    });
    var empty = this.items.length === 0;
    var out = { ok: !empty && errors.length === 0, errors: errors };
    out.first = errors[0] || null;
    this.renderSummary(errors);
    return out;
  };

  /**
   * 汇总条：列出错误项，点一行跳到那一项。
   * @param {Array<Object>} errors 错误清单
   * @returns {Form} this
   */
  Form.prototype.renderSummary = function (errors) {
    var self = this;
    if (!this.o.summary || !this.hasShow('summary') || !this.sumEl) {
      // 从"汇总条"切到"只气泡"时，旧的条得收起来，不然它一直挂着
      if (this.sumEl) {
        this.sumEl.hidden = true;
      }
      return this;
    }
    this.sumEl.textContent = '';
    this.sumEl.hidden = !errors.length;
    if (!errors.length) {
      return this;
    }
    var head = document.createElement('div');
    head.className = 'yr-form__sumhd';
    head.textContent = '有 ' + errors.length + ' 处要改';
    this.sumEl.appendChild(head);
    var ul = document.createElement('ul');
    ul.className = 'yr-form__sumlist';
    errors.forEach(function (e) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'yr-form__sumitem';
      btn.textContent = e.label + '：' + e.msg;
      btn.addEventListener('click', function () {
        self.focusKey(e.key);
      });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    this.sumEl.appendChild(ul);
    return this;
  };

  /**
   * 聚焦某个字段并滚到可见处。
   * @param {string} key 字段键
   * @returns {boolean} 找到并已聚焦返回 true
   */
  Form.prototype.focusKey = function (key) {
    var it = this.field(key);
    if (!it) {
      return false;
    }
    if (typeof it.inst.focus === 'function') {
      it.inst.focus();
    }
    var box = it.row || it.el;
    if (box && typeof box.scrollIntoView === 'function') {
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return true;
  };

  /**
   * 定位第一个错项：聚焦 + 滚动。汇总条被点也一样走这里。
   * @returns {Object|null} 聚焦的那个错误，没有错项返回 null
   */
  Form.prototype.firstInvalid = function () {
    var r = this.validate();
    if (!r.first) {
      return null;
    }
    this.focusKey(r.first.key);
    return r.first;
  };

  /**
   * 校验并提交。通过发 `submit`（可拦），不通过发 `invalid` 并定位第一个错项。
   * @returns {{ok: boolean, errors: Array<Object>}} 校验结果
   * @example
   * f.on('submit', function () { f.setDisabled(true); });
   */
  Form.prototype.submit = function () {
    var r = this.validate();
    if (!r.ok) {
      emit(this, 'invalid', { count: r.errors.length, first: r.first });
      if (r.first) {
        this.focusKey(r.first.key);
      }
      return r;
    }
    emit(this, 'submit', { values: this.getValues() });
    return r;
  };

  /**
   * 加监听。事件走宿主元素上的 `yr:<事件名>`，与其它控件同一路。
   * @param {string} type 事件名 submit / invalid / reset
   * @param {Function} fn 处理函数
   * @returns {Form} this
   * @example
   * form.on('invalid', function (e) { form.focusKey(e.detail.first.key); });
   */
  Form.prototype.on = function (type, fn) {
    this.host.addEventListener('yr:' + type, fn);
    return this;
  };

  /**
   * 复位全部字段。控件自己实现 reset 的用它，没有就回到空值。
   * @returns {Form} this
   */
  Form.prototype.reset = function () {
    this.items.forEach(function (it) {
      if (typeof it.inst.reset === 'function') {
        it.inst.reset();
      } else if (typeof it.inst.setValue === 'function') {
        it.inst.setValue('', true);
      }
    });
    this.clearErrors();
    emit(this, 'reset');
    return this;
  };

  /**
   * 整表启停。
   * @param {boolean} on 是否禁用
   * @returns {Form} this
   */
  Form.prototype.setDisabled = function (on) {
    var self = this;
    this.host.classList.toggle('is-disabled', !!on);
    this.items.forEach(function (it) {
      if (typeof it.inst.setDisabled === 'function') {
        it.inst.setDisabled(on);
      }
    });
    return this;
  };

  /**
   * 槽：字段区。给 `UI.page` 放子节点用。
   * @param {string} [key] 槽键，只认 body / default / 空
   * @returns {Element|null} 字段容器
   */
  Form.prototype.slot = function (key) {
    if (key && key !== 'body' && key !== 'default') {
      return null;
    }
    return this.body || null;
  };

  /**
   * 现有槽清单。
   * @returns {Array<string>} 槽键
   */
  Form.prototype.slotKeys = function () {
    return ['body'];
  };

  /**
   * 拆掉。控件实例由各自的宿主负责销毁，这里只还原容器。
   * @returns {void}
   */
  Form.prototype.destroy = function () {
    var self = this;
    if (this._mo) {
      this._mo.disconnect();
      this._mo = null;
    }
    // 气泡挂在 body 上，不走宿主，得自己一个个收——否则窗口关了它还浮着
    if (UI.bubble) {
      this.items.forEach(function (it) {
        UI.bubble.hide(it.el);
      });
    }
    self.host.classList.remove('yr-form', 'yr-form--inline', 'is-disabled');
    this.host.style.removeProperty('--yr-form-cols');
    this.host.style.removeProperty('--yr-form-lw');
    this.host.replaceChildren();
    this.items = [];
    this.sumEl = null;
    this.body = null;
    this.el = null;
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Form.describe = function () {
    return [
      { name: 'labels', type: 'object', required: false, desc: '字段显示名 `{键: 文案}`，键取 data-field 或节点 id' },
      { name: 'rules', type: 'object', required: false, desc: '表单级规则 `{键: 函数或函数数组}`，返回空串放行' },
      { name: 'labelWidth', type: 'number', required: false, desc: '标签列宽，默认 96' },
      { name: 'columns', type: 'number', required: false, desc: '每行几列，默认 1' },
      { name: 'inline', type: 'boolean', required: false, desc: '标签与控件同行、标签自适应宽度' },
      { name: 'summary', type: 'boolean', required: false, desc: '顶部错误汇总条，默认 true' },
      { name: 'wrap', type: 'boolean', required: false, desc: '自动给字段包行（标签 + 控件 + 错误位），默认 true' },
      { name: 'observe', type: 'boolean', required: false, desc: '盯住正文增删自动重扫字段，默认 true' },
      {
        name: 'show',
        type: 'array',
        required: false,
        desc: '错误呈现方式：`inline`（字段下红字）/ `summary`（顶部汇总条）/ `bubble`（浮起气泡，不占位置）。' +
          '不给＝老的 inline + summary；给数组就只认数组里的'
      }
    ];
  };

  UI.define('form', Form, {
    title: '表单',
    group: '表单',
    container: true,
    layout: { mode: 'block', minW: 240, minH: 120, resizable: ['w', 'h'] },
    defs: {
      labels: {}, rules: {}, labelWidth: 96, columns: 1,
      inline: false, summary: true, wrap: true, observe: true
    },
    slots: [{ key: 'body', label: '字段', multiple: true }],
    events: [
      { key: 'submit', label: '校验通过提交' },
      { key: 'invalid', label: '校验未通过' },
      { key: 'reset', label: '复位' }
    ]
  });

  UI.selfTest.extend('form: 整表取值、校验、定位第一个错项', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var a = document.createElement('div');
    a.setAttribute('data-yr-id', 'name');
    var b = document.createElement('div');
    b.setAttribute('data-yr-id', 'qty');
    host.appendChild(a);
    host.appendChild(b);
    var i1 = new UI.input(a, { required: true });
    var i2 = new UI.input(b, { required: true, value: '7' });
    var f = new Form(host, { labels: { name: '客户' } });
    i1.setValue('', true);
    var r = f.validate();
    var vals = f.getValues();
    var rows = host.querySelectorAll('.yr-form__row').length;
    var sumShown = !f.sumEl.hidden;
    var first = f.firstInvalid();
    f.setValues({ qty: '9' });
    var after = f.getValues().qty;
    f.destroy();
    document.body.removeChild(host);
    if (r.ok !== false || r.errors.length !== 1 || r.errors[0].key !== 'name') {
      throw new Error('校验结果不对：' + JSON.stringify(r.errors));
    }
    if (vals.qty !== '7' || rows !== 2 || !sumShown || !first) {
      throw new Error('行 / 汇总 / 定位不对：' + rows + '/' + sumShown + '/' + !!first);
    }
    if (after !== '9') {
      throw new Error('回填没生效：' + after);
    }
  });

  UI.selfTest.extend('form: 表单级规则与自定义文案', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var a = document.createElement('div');
    a.setAttribute('data-field', 'pwd2');
    host.appendChild(a);
    var i1 = new UI.input(a, { value: 'abc' });
    var f = new Form(host, {
      labels: { pwd2: '确认密码' },
      rules: {
        pwd2: function (v) {
          return v === 'abc' ? '两次不一样' : '';
        }
      }
    });
    var r = f.validate();
    var msg = host.querySelector('.yr-form__err').textContent;
    f.destroy();
    document.body.removeChild(host);
    if (r.ok !== false || msg !== '两次不一样') {
      throw new Error('规则没接上：' + msg);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);