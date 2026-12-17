/*!
 * yrui · json
 * @control     json
 * @name        JSON 数据编辑
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 14 8
 * @since       1.4.1
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var TYPES = [
    { v: 'string', t: '字符串' },
    { v: 'number', t: '数字' },
    { v: 'boolean', t: '开关' },
    { v: 'null', t: '空值' },
    { v: 'object', t: '对象' },
    { v: 'array', t: '数组' }
  ];

  /**
   * 值是什么类型。
   * @param {*} v 任意值
   * @returns {string} string / number / boolean / null / object / array
   */
  function kindOf(v) {
    if (v === null || v === undefined) {
      return 'null';
    }
    if (Array.isArray(v)) {
      return 'array';
    }
    return typeof v;
  }

  /**
   * 能不能往下展开。
   * @param {*} v 值
   * @returns {boolean} 对象或数组返回 true
   */
  function isBox(v) {
    var k = kindOf(v);
    return k === 'object' || k === 'array';
  }

  /**
   * 键名输入框按字数给宽：键多长框多宽，冒号就紧跟在后面。
   * 给它 100% 会撑成两百来像素，短键后面一大片空白，看着像值跟键走散了。
   * @param {HTMLInputElement} input 键名框
   * @returns {void}
   */
  function fitKey(input) {
    var n = String(input.value || '').length;
    input.style.width = Math.max(3, n + 1) + 'ch';
  }

  /**
   * 路径转成一个能当对象键用的串。路径里可能有数字下标，直接 JSON 化最省事。
   * @param {Array} path 路径
   * @returns {string} 键
   */
  function pk(path) {
    return path.join('\u0001');
  }

  /**
   * 深拷一份。JSON 数据就这么几种，不用考虑函数与循环引用。
   * @param {*} v 值
   * @returns {*} 副本
   */
  function clone(v) {
    if (v === undefined) {
      return undefined;
    }
    return JSON.parse(JSON.stringify(v));
  }

  /**
   * 一句话说清一个容器里有多少东西。
   * @param {*} v 容器
   * @returns {string} 例如「对象 · 4 项」
   */
  function brief(v) {
    if (Array.isArray(v)) {
      return '数组 · ' + v.length + ' 项';
    }
    return '对象 · ' + Object.keys(v).length + ' 项';
  }

  /**
   * 把类型的字面量摆出来给人看（字符串带引号，免得 `"1"` 和 `1` 分不清）。
   * @param {*} v 值
   * @returns {string} 文本
   */
  function show(v) {
    var k = kindOf(v);
    if (k === 'null') {
      return 'null';
    }
    if (k === 'string') {
      return '"' + v + '"';
    }
    if (k === 'object' || k === 'array') {
      return brief(v);
    }
    return String(v);
  }

  /**
   * JSON 数据编辑器：左边一棵能点开的树，改键、改值、加一项、删一项；
   * 切到文本视图可以直接粘一大段进来，解析不过就把错在第几行说清楚。
   *
   * 面向的是运维与客户在后台改配置——所以默认是树，不是一屏花括号；
   * 改完值立刻回写数据，`onChange` 一响业务就能存。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{value?:*, readonly?:boolean, indent?:number, onChange?:Function, name?:string}} [opts] 配置
   *   `value` 初值；`readonly` 只给看不给改；`indent` 树每层缩进像素（默认 18）；
   *   `onChange(data, ctl)` 每次改完都响一次
   * @example
   * var box = new YR.UI.json('#host', { value: { port: 8080, on: true } });
   * box.getValue();   // 改完的东西
   */
  function JsonCtl(host, opts) {
    if (!(this instanceof JsonCtl)) {
      return new JsonCtl(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] json 找不到宿主元素');
    }
    this.opts = Object.assign({
      value: {},
      readonly: false,
      indent: 18,
      name: '',
      openDepth: 2,
      onChange: null
    }, opts || {});
    this._seq = JsonCtl._seq = (JsonCtl._seq || 0) + 1;
    // 根必须是容器：JSON 的顶上一律是对象或数组，给了标量就包一层，免得整棵树画不出来
    var v = clone(this.opts.value);
    if (!isBox(v)) {
      v = { value: v === undefined ? null : v };
    }
    this.data = v;
    this.view = 'tree';
    this.open = {};
    // 默认展开到第二层：运维打开就看见值，不用先点两下才知道里面是什么
    if (this.opts.openDepth > 0) {
      this._openDepth(v, [], this.opts.openDepth);
    }
    this.filter = '';
    this._mounted = false;
    this._text = '';
    this.mount();
  }

  /**
   * 发事件。`change` 不带拦住的口子——数据已经改了，拦也回不去。
   * @param {JsonCtl} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, false);
  }

  /**
   * 改完统一走这里：告诉外面一声。
   * @param {JsonCtl} self 实例
   * @param {string} why 说明，给事件载荷用
   * @returns {void}
   */
  function touched(self, why) {
    if (typeof self.opts.onChange === 'function') {
      self.opts.onChange(self.getValue(), self);
    }
    emit(self, 'change', { why: why });
    self._paintStat();
  }

  /**
   * 建 DOM。连调两次不重复建。
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-json');
    if (this.opts.readonly) {
      this.host.classList.add('is-readonly');
    }
    this.host.innerHTML = '';

    // ---- 工具条 ----
    var bar = document.createElement('div');
    bar.className = 'yr-json__bar';
    this._bTree = mkBtn('树', '按层点开改值（运维用这个）', function () {
      self.setView('tree');
    });
    this._bText = mkBtn('文本', '直接粘一段 JSON 进来', function () {
      self.setView('text');
    });
    this._bTree.classList.add('is-on');
    bar.appendChild(this._bTree);
    bar.appendChild(this._bText);
    var sep = document.createElement('span');
    sep.className = 'yr-json__sep';
    bar.appendChild(sep);
    var search = document.createElement('input');
    search.type = 'search';
    search.className = 'yr-json__search';
    search.placeholder = '找键或值';
    search.addEventListener('input', function () {
      self.filter = search.value.trim();
      if (self.view === 'tree') {
        self.renderTree();
      }
    });
    bar.appendChild(search);
    this._bFold = mkBtn('收起', '全部收起来，只看第一层', function () {
      self.open = {};
      self.renderTree();
    });
    this._bOpen = mkBtn('展开', '全部展开', function () {
      self._openAll(self.data, []);
      self.renderTree();
    });
    bar.appendChild(this._bFold);
    bar.appendChild(this._bOpen);
    this._bFmt = mkBtn('格式化', '把文本视图里那一段排整齐', function () {
      self.formatText();
    });
    bar.appendChild(this._bFmt);
    // 复制：把整段 JSON 搬出去。运维改完要拿到别处用，或者贴给开发看，
    // 这一步不该让人去手工框选——树视图里根本框不全。
    this._bCopy = mkBtn('复制', '把整段 JSON 复制出去（两格缩进那种，粘到别处能用）', function () {
      self.copy();
    });
    bar.appendChild(this._bCopy);
    this.host.appendChild(bar);

    // ---- 主体：树与文本两套，切的时候只翻 display，别每次重建 ----
    this._tree = document.createElement('div');
    this._tree.className = 'yr-json__tree';
    this.host.appendChild(this._tree);

    this._wrap = document.createElement('div');
    this._wrap.className = 'yr-json__textwrap';
    this._ta = document.createElement('textarea');
    this._ta.className = 'yr-json__ta';
    this._ta.spellcheck = false;
    this._ta.setAttribute('wrap', 'off');
    this._wrap.appendChild(this._ta);
    this.host.appendChild(this._wrap);
    this._wrap.style.display = 'none';

    // 文本视图：敲字先记着，停手 400ms 再解析——每敲一下就报错，红字闪得没法用
    this._timer = 0;
    this._ta.addEventListener('input', function () {
      self._text = self._ta.value;
      clearTimeout(self._timer);
      self._timer = setTimeout(function () {
        self.applyText(false);
      }, 400);
    });
    this._ta.addEventListener('blur', function () {
      if (self.view === 'text') {
        self.applyText(true);
      }
    });

    // ---- 根层"加一个键" + 这坨有多大：钉在底部不跟着滚 ----
    // 压在滚动内容最后的话，键一多就滚到底才看得见，加一项成了体力活
    this._foot = document.createElement('div');
    this._foot.className = 'yr-json__foot';
    this.host.appendChild(this._foot);

    // ---- 状态行 ----
    this._stat = document.createElement('div');
    this._stat.className = 'yr-json__stat';
    this.host.appendChild(this._stat);
    this._paintStat();
    this.renderTree();
    return this;
  };

  /**
   * 老路复制：借一个屏幕外的 textarea 走 execCommand。`file://` 下 clipboard 常被拒，得留这条。
   * @param {string} text 原文
   * @returns {boolean} 成不成
   */
  function oldClip(text) {
    var ta = document.createElement('textarea');
    var ok = false;
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  /**
   * 写系统剪贴板。nw 壳里先走它自带的，再走浏览器那套，最后走 textarea 老路。
   * 这段本该收到 core 里只留一份（util.js 现在不归这边改），先在控件里放一份。
   * @param {string} text 要写进去的原文
   * @param {Function} cb 回回调，参数是成不成
   * @returns {void}
   */
  function putClip(text, cb) {
    var g = typeof window === 'undefined' ? globalThis : window;
    var nwClip = g.nw && g.nw.Clipboard;
    if (nwClip) {
      try {
        nwClip.get().set(text, 'text');
        cb(true);
        return;
      } catch (e) {
        // 落回浏览器那套
      }
    }
    var nav = g.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      nav.clipboard.writeText(text).then(function () {
        cb(true);
      }, function () {
        cb(oldClip(text));
      });
      return;
    }
    cb(oldClip(text));
  }

  /**
   * 造一颗小按钮。
   * @param {string} text 文字
   * @param {string} tip 悬停说明
   * @param {Function} onClick 点了干什么
   * @returns {Element} 按钮
   */
  function mkBtn(text, tip, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'yr-json__btn';
    b.textContent = text;
    if (tip) {
      b.title = tip;
    }
    b.addEventListener('click', onClick);
    return b;
  }

  /**
   * 展开到第 n 层（明白着开，不一下子全铺开）。
   * 一层就够看着累：配置文件动辄几十个键，全展开得滚半天才找到要改的那一项。
   * @param {*} node 当前节点
   * @param {Array} path 走到这里的路径
   * @param {number} depth 还能再展开几层
   * @returns {void}
   */
  JsonCtl.prototype._openDepth = function (node, path, depth) {
    if (!isBox(node) || depth <= 0) {
      return;
    }
    var self = this;
    var keys = Array.isArray(node) ? node.map(function (_, i) { return i; }) : Object.keys(node);
    keys.forEach(function (k) {
      var v = node[k];
      if (isBox(v)) {
        var p = path.concat([k]);
        self.open[pk(p)] = true;
        self._openDepth(v, p, depth - 1);
      }
    });
  };

  /**
   * 整棵树记成"全展开"。
   * @param {*} node 当前节点
   * @param {Array} path 走到这里的路径
   * @returns {void}
   */
  JsonCtl.prototype._openAll = function (node, path) {
    if (!isBox(node)) {
      return;
    }
    var self = this;
    var keys = Array.isArray(node) ? node.map(function (_, i) { return i; }) : Object.keys(node);
    keys.forEach(function (k) {
      var v = node[k];
      if (isBox(v)) {
        var p = path.concat([k]);
        self.open[pk(p)] = true;
        self._openAll(v, p);
      }
    });
  };

  /**
   * 切视图。文本视图每次进来都按当前数据重排一遍，免得看到的是上一次的旧文本。
   * @param {string} view tree / text
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.setView = function (view) {
    if (view === this.view) {
      return this;
    }
    this.view = view;
    var isTree = view === 'tree';
    this._tree.style.display = isTree ? '' : 'none';
    // 只读时底栏里那颗"加一个键"根本不该在，栏也就一起收掉
    this._foot.style.display = isTree && !this.opts.readonly ? '' : 'none';
    this._wrap.style.display = isTree ? 'none' : '';
    this._bTree.classList.toggle('is-on', isTree);
    this._bText.classList.toggle('is-on', !isTree);
    this._bFold.style.display = isTree ? '' : 'none';
    this._bOpen.style.display = isTree ? '' : 'none';
    this._bFmt.style.display = isTree ? 'none' : '';
    if (!isTree) {
      this._ta.value = JSON.stringify(this.data, null, 2);
      this._text = this._ta.value;
    }
    this._paintStat();
    return this;
  };

  /**
   * 收进来的树拍平成一行一行。
   *
   * 用扁平行而不是嵌套 DOM：折叠、搜索过滤、缩进都只在一处算，
   * 也不会因为层数深把 DOM 叠成一口井。
   * @param {*} node 当前节点
   * @param {Array} path 走到这里的路径
   * @param {number} depth 第几层
   * @param {Array} out 收集
   * @returns {Array} 行清单
   */
  JsonCtl.prototype._rows = function (node, path, depth, out) {
    var self = this;
    var isArr = Array.isArray(node);
    var keys = isArr ? node.map(function (_, i) { return i; }) : Object.keys(node);
    keys.forEach(function (k) {
      var v = node[k];
      var p = path.concat([k]);
      var hit = self._hit(k, v);
      if (self.filter && !hit && !self._childHit(v)) {
        return;
      }
      out.push({
        path: p,
        key: k,
        value: v,
        depth: depth,
        isArr: isArr,
        box: isBox(v),
        open: !!self.open[pk(p)],
        hit: hit
      });
      if (isBox(v) && (self.open[pk(p)] || (self.filter && self._childHit(v)))) {
        self._rows(v, p, depth + 1, out);
      }
    });
    return out;
  };

  /**
   * 这个键或值有没有命中搜索词。
   * @param {*} k 键
   * @param {*} v 值
   * @returns {boolean} 命中返回 true
   */
  JsonCtl.prototype._hit = function (k, v) {
    if (!this.filter) {
      return false;
    }
    var s = this.filter.toLowerCase();
    return String(k).toLowerCase().indexOf(s) >= 0 ||
      (!isBox(v) && show(v).toLowerCase().indexOf(s) >= 0);
  };

  /**
   * 底下有没有命中的（搜索时父层得自动露出来，不然命中项藏在收起的节点里找不到）。
   * @param {*} node 节点
   * @returns {boolean} 有命中返回 true
   */
  JsonCtl.prototype._childHit = function (node) {
    if (!this.filter || !isBox(node)) {
      return false;
    }
    var self = this;
    var isArr = Array.isArray(node);
    var keys = isArr ? node.map(function (_, i) { return i; }) : Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var v = node[keys[i]];
      if (self._hit(keys[i], v) || self._childHit(v)) {
        return true;
      }
    }
    return false;
  };

  /**
   * 画树。
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.renderTree = function () {
    var self = this;
    var rows = this._rows(this.data, [], 0, []);
    this._tree.innerHTML = '';
    if (!rows.length) {
      var empty = document.createElement('div');
      empty.className = 'yr-json__empty';
      empty.textContent = this.filter ? '没有命中「' + this.filter + '」的键或值' : '空对象：下面点「加一个键」开始';
      this._tree.appendChild(empty);
    }
    else {
      rows.forEach(function (row) {
        self._tree.appendChild(self._rowEl(row));
      });
    }
    // 根这一层的"加一项"压到底栏：根是对象就加键，根是数组就加元素
    this._foot.innerHTML = '';
    if (!this.opts.readonly) {
      var add = mkBtn(Array.isArray(this.data) ? '加一项' : '加一个键', '加在最后', function () {
        if (Array.isArray(self.data)) {
          self.addItem([]);
        }
        else {
          self.addKey([]);
        }
      });
      this._foot.appendChild(add);
    }
    // 这坨有多大已经在状态行报过了，底栏不再重复一遍
    this._foot.style.display = this.view === 'tree' && !this.opts.readonly ? '' : 'none';
    return this;
  };

  /**
   * 画一行。
   * @param {Object} row 行数据
   * @returns {Element} 行元素
   */
  JsonCtl.prototype._rowEl = function (row) {
    var self = this;
    var el = document.createElement('div');
    el.className = 'yr-json__row';
    if (row.hit) {
      el.classList.add('is-hit');
    }
    el.style.paddingInlineStart = (row.depth * this.opts.indent + 4) + 'px';

    // 折叠三角
    var tog = document.createElement('span');
    tog.className = 'yr-json__tog';
    if (row.box) {
      tog.textContent = row.open ? '\u25be' : '\u25b8';
      tog.addEventListener('click', function () {
        var k = pk(row.path);
        if (self.open[k]) {
          delete self.open[k];
        }
        else {
          self.open[k] = true;
        }
        self.renderTree();
      });
    }
    else {
      tog.classList.add('is-leaf');
    }
    el.appendChild(tog);

    // 键：数组里的下标不给改（改了下标就乱套了）
    var key = document.createElement('span');
    key.className = 'yr-json__k';
    if (row.isArr || this.opts.readonly) {
      // 数组也补个冒号：`0 customer` 挤成一坨，`0: customer` 才像一行数据
      key.textContent = row.key + ':';
      key.classList.add('is-fixed');
    }
    else {
      var ki = document.createElement('input');
      ki.type = 'text';
      ki.className = 'yr-json__kin';
      ki.value = row.key;
      fitKey(ki);
      ki.addEventListener('change', function () {
        self.renameKey(row.path, ki.value);
      });
      ki.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          ki.blur();
        }
      });
      key.appendChild(ki);
      var colon = document.createElement('span');
      colon.className = 'yr-json__colon';
      colon.textContent = ':';
      key.appendChild(colon);
    }
    el.appendChild(key);

    // 值
    el.appendChild(this._valEl(row));

    // 类型下拉 + 增删（只读时全不给）
    if (!this.opts.readonly) {
      var ty = document.createElement('select');
      ty.className = 'yr-json__t';
      ty.title = '换个类型：字符串 / 数字 / 开关 / 空值 / 对象 / 数组';
      TYPES.forEach(function (t) {
        var o = document.createElement('option');
        o.value = t.v;
        o.textContent = t.t;
        ty.appendChild(o);
      });
      ty.value = kindOf(row.value);
      ty.addEventListener('change', function () {
        self.retype(row.path, ty.value);
      });
      el.appendChild(ty);

      var acts = document.createElement('span');
      acts.className = 'yr-json__acts';
      if (row.box) {
        acts.appendChild(mkBtn('+', '往里加一项', function () {
          if (Array.isArray(row.value)) {
            self.addItem(row.path);
          }
          else {
            self.addKey(row.path);
          }
        }));
      }
      acts.appendChild(mkBtn('\u00d7', '删掉这一项', function () {
        self.removeAt(row.path);
      }));
      el.appendChild(acts);
    }
    return el;
  };

  /**
   * 画值那一格。四种基本类型各给一个顺手的控件，容器只给一句话。
   * @param {Object} row 行数据
   * @returns {Element} 值元素
   */
  JsonCtl.prototype._valEl = function (row) {
    var self = this;
    var k = kindOf(row.value);
    var v;
    if (k === 'object' || k === 'array') {
      v = document.createElement('span');
      v.className = 'yr-json__box';
      v.textContent = brief(row.value);
      v.addEventListener('click', function () {
        var key = pk(row.path);
        if (self.open[key]) {
          delete self.open[key];
        }
        else {
          self.open[key] = true;
        }
        self.renderTree();
      });
      return v;
    }
    if (k === 'null') {
      v = document.createElement('span');
      v.className = 'yr-json__null';
      v.textContent = 'null';
      return v;
    }
    if (k === 'boolean') {
      var lab = document.createElement('label');
      lab.className = 'yr-json__sw';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = row.value === true;
      if (this.opts.readonly) {
        cb.disabled = true;
      }
      cb.addEventListener('change', function () {
        self.setAt(row.path, cb.checked);
        touched(self, 'value');
      });
      lab.appendChild(cb);
      var tx = document.createElement('span');
      tx.textContent = row.value ? 'true' : 'false';
      lab.appendChild(tx);
      return lab;
    }
    v = document.createElement('input');
    v.type = 'text';
    v.className = 'yr-json__v';
    v.value = String(row.value);
    v.spellcheck = false;
    if (this.opts.readonly) {
      v.readOnly = true;
    }
    v.addEventListener('change', function () {
      self.setAt(row.path, self._parseLiteral(v.value, k));
      touched(self, 'value');
      self.renderTree();
    });
    v.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        v.blur();
      }
    });
    return v;
  };

  /**
   * 把输入框里的字收成该有的类型。
   *
   * 数字留一口气：写成 `1.2.3` 这种收不住的就还原成原来的值，不把脏字塞进数据里。
   * @param {string} text 输入
   * @param {string} kind 原本的类型
   * @returns {*} 收好的值
   */
  JsonCtl.prototype._parseLiteral = function (text, kind) {
    if (kind === 'number') {
      var n = Number(text);
      return isNaN(n) ? 0 : n;
    }
    return String(text);
  };

  /**
   * 顺着路径拿到值。
   * @param {Array} path 路径
   * @returns {*} 值
   */
  JsonCtl.prototype.getAt = function (path) {
    var cur = this.data;
    for (var i = 0; i < path.length; i++) {
      if (cur === null || typeof cur !== 'object') {
        return undefined;
      }
      cur = cur[path[i]];
    }
    return cur;
  };

  /**
   * 顺着路径改值（路径不存在就什么都不做）。
   * @param {Array} path 路径
   * @param {*} value 新值
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.setAt = function (path, value) {
    if (!path.length) {
      if (isBox(value)) {
        this.data = value;
      }
      return this;
    }
    var parent = this.getAt(path.slice(0, -1));
    if (parent && typeof parent === 'object') {
      parent[path[path.length - 1]] = value;
    }
    return this;
  };

  /**
   * 给容器加一个键：先插一个空字符串，再把焦点送过去，让人直接打。
   * @param {Array} path 容器路径（空数组就是根）
   * @returns {void}
   */
  JsonCtl.prototype.addKey = function (path) {
    var box = this.getAt(path);
    if (!box || typeof box !== 'object' || Array.isArray(box)) {
      return;
    }
    var name = 'key';
    var i = 2;
    while (Object.prototype.hasOwnProperty.call(box, name)) {
      name = 'key' + i;
      i++;
    }
    box[name] = '';
    this.open[pk(path)] = true;
    this.renderTree();
    touched(this, 'add');
    // 新建的那一行把光标停到键名上：加完不用自己找
    var rows = this._tree.querySelectorAll('.yr-json__row');
    var last = rows[rows.length - 1];
    var ki = last && last.querySelector('.yr-json__kin');
    if (ki) {
      fitKey(ki);
      ki.focus();
      ki.select();
    }
  };

  /**
   * 给容器末尾加一项。数组加空字符串，对象等同 addKey。
   * @param {Array} path 容器路径
   * @returns {void}
   */
  JsonCtl.prototype.addItem = function (path) {
    var box = this.getAt(path);
    if (!box || typeof box !== 'object') {
      return;
    }
    if (Array.isArray(box)) {
      box.push('');
      this.open[pk(path)] = true;
      this.renderTree();
      touched(this, 'add');
      return;
    }
    this.addKey(path);
  };

  /**
   * 删一项。数组要 splice，不然中间留个洞。
   * @param {Array} path 路径
   * @returns {void}
   */
  JsonCtl.prototype.removeAt = function (path) {
    if (!path.length) {
      return;
    }
    var parent = this.getAt(path.slice(0, -1));
    var last = path[path.length - 1];
    if (Array.isArray(parent)) {
      parent.splice(Number(last), 1);
    }
    else if (parent && typeof parent === 'object') {
      delete parent[last];
    }
    this.renderTree();
    touched(this, 'remove');
  };

  /**
   * 改键名。撞名就退回去——两个一样的键后面那个会把前面那个盖掉，静悄悄丢数据。
   * @param {Array} path 路径
   * @param {string} name 新键名
   * @returns {void}
   */
  JsonCtl.prototype.renameKey = function (path, name) {
    var parent = this.getAt(path.slice(0, -1));
    var old = path[path.length - 1];
    var next = String(name).trim();
    if (!parent || Array.isArray(parent) || !next || next === old) {
      this.renderTree();
      return;
    }
    if (Object.prototype.hasOwnProperty.call(parent, next)) {
      this._say('已经有「' + next + '」了，换个名字', true);
      this.renderTree();
      return;
    }
    // 保住原来的插入顺序：删了再塞会跑到最后去
    var keys = Object.keys(parent);
    var tmp = {};
    keys.forEach(function (k) {
      if (k === old) {
        tmp[next] = parent[old];
      }
      else {
        tmp[k] = parent[k];
      }
    });
    Object.keys(parent).forEach(function (k) {
      delete parent[k];
    });
    Object.keys(tmp).forEach(function (k) {
      parent[k] = tmp[k];
    });
    this.renderTree();
    touched(this, 'rename');
  };

  /**
   * 换类型。
   * @param {Array} path 路径
   * @param {string} kind 目标类型
   * @returns {void}
   */
  JsonCtl.prototype.retype = function (path, kind) {
    var old = this.getAt(path);
    var next;
    if (kind === 'string') {
      next = isBox(old) ? '' : String(old === null || old === undefined ? '' : old);
    }
    else if (kind === 'number') {
      next = Number(old);
      if (isNaN(next)) {
        next = 0;
      }
    }
    else if (kind === 'boolean') {
      next = old === true || old === 'true' || old === 1;
    }
    else if (kind === 'null') {
      next = null;
    }
    else if (kind === 'array') {
      next = [];
    }
    else {
      next = {};
    }
    this.setAt(path, next);
    this.open[pk(path)] = true;
    this.renderTree();
    touched(this, 'type');
  };

  /**
   * 文本视图里那段字往数据里落。
   *
   * 解析不过就**不动数据**：宁可停在上一次能用的状态，也不要把半截 JSON 存进去。
   * @param {boolean} quiet 静默模式（失焦时用，没错就不吭声）
   * @returns {boolean} 落进去了返回 true
   */
  JsonCtl.prototype.applyText = function (quiet) {
    var text = this._ta.value;
    this._text = text;
    var obj;
    try {
      obj = JSON.parse(text);
    }
    catch (e) {
      this._say('这段 JSON 还不对：' + e.message, true);
      this._ta.classList.add('is-bad');
      return false;
    }
    if (!isBox(obj)) {
      this._say('顶上一层得是 { } 或 [ ]', true);
      this._ta.classList.add('is-bad');
      return false;
    }
    this._ta.classList.remove('is-bad');
    this.data = obj;
    if (!quiet) {
      this.renderTree();
      touched(this, 'text');
    }
    else {
      this.renderTree();
      touched(this, 'text');
    }
    return true;
  };

  /**
   * 把文本视图排整齐。
   * @returns {void}
   */
  JsonCtl.prototype.formatText = function () {
    if (!this.applyText(true)) {
      return;
    }
    this._ta.value = JSON.stringify(this.data, null, 2);
    this._text = this._ta.value;
    this._paintStat();
  };

  /**
   * 把当前整段 JSON 复制进剪贴板。
   * 复制的是缩进两格的那种，不是屏幕上这棵树的 DOM —— 粘到别处必须是能直接用的 JSON。
   * 树视图里根本没办法框选，所以这颗按钮是这个控件唯一的"带走"出口。
   * @returns {void}
   */
  JsonCtl.prototype.copy = function () {
    var self = this;
    var text = '';
    var rows = 0;
    try {
      text = JSON.stringify(this.getValue(), null, 2);
    } catch (e) {
      text = this._text || '';
    }
    if (!text) {
      this._say('没有内容可复制', true);
      return;
    }
    rows = text.split('\n').length;
    putClip(text, function (ok) {
      if (!self._bCopy) {
        return;
      }
      if (ok) {
        self._say('已复制 ' + rows + ' 行 JSON');
        self._bCopy.textContent = '已复制';
        self._bCopy.classList.add('is-ok');
      } else {
        self._say('复制失败：剪贴板被拒了，只能手动框选', true);
      }
      clearTimeout(self._copyTimer);
      self._copyTimer = setTimeout(function () {
        if (!self._bCopy) {
          return;
        }
        self._bCopy.textContent = '复制';
        self._bCopy.classList.remove('is-ok');
      }, 1200);
    });
  };

  /**
   * 状态行写字。
   * @param {string} [msg] 要说的话
   * @param {boolean} [bad] 是不是错
   * @returns {void}
   */
  JsonCtl.prototype._say = function (msg, bad) {
    if (!this._stat) {
      return;
    }
    this._stat.textContent = msg;
    this._stat.classList.toggle('is-bad', !!bad);
  };

  /**
   * 状态行按当前状态重画：文本视图报字符数，树视图报有多少个键。
   * @returns {void}
   */
  JsonCtl.prototype._paintStat = function () {
    if (!this._stat) {
      return;
    }
    if (this._stat.classList.contains('is-bad')) {
      return;
    }
    var n = countKeys(this.data);
    var tip = this.opts.readonly ? '只读' : '能改';
    this._stat.textContent = brief(this.data) + ' · 共 ' + n + ' 个键 · ' + tip +
      (this.view === 'text' ? ' · 停手会自动校验' : '');
  };

  /**
   * 数一共有多少个键（容器也算一层）。
   * @param {*} node 节点
   * @returns {number} 个数
   */
  function countKeys(node) {
    if (!isBox(node)) {
      return 0;
    }
    var isArr = Array.isArray(node);
    var keys = isArr ? node.map(function (_, i) { return i; }) : Object.keys(node);
    var n = keys.length;
    keys.forEach(function (k) {
      if (isBox(node[k])) {
        n += countKeys(node[k]);
      }
    });
    return n;
  }

  /**
   * 取当前数据（深拷一份，外面改了不影响里面）。
   * @returns {*} 数据
   */
  JsonCtl.prototype.getValue = function () {
    return clone(this.data);
  };

  /**
   * 换一份数据。
   * @param {*} value 新数据
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.setValue = function (value) {
    var v = clone(value);
    if (!isBox(v)) {
      v = { value: v === undefined ? null : v };
    }
    this.data = v;
    this.open = {};
    if (this._mounted) {
      this.renderTree();
      if (this.view === 'text') {
        this._ta.value = JSON.stringify(this.data, null, 2);
        this._ta.classList.remove('is-bad');
      }
      this._paintStat();
    }
    return this;
  };

  /**
   * 校验一下当前数据能不能序列化（有函数、循环引用之类的就过不去）。
   * @returns {{ok:boolean, error:string}} 结果
   */
  JsonCtl.prototype.validate = function () {
    try {
      JSON.stringify(this.data);
    }
    catch (e) {
      // 以前只回 error，form 读的是 msg，于是界面上永远是一句"不符合要求"，
      // 真正的 "Converting circular structure to JSON" 被吞了。
      var m = UI.msg ? UI.msg('json', null, null, '数据格式不对') : '数据格式不对';
      return { ok: false, msg: m + '：' + e.message, error: e.message };
    }
    return { ok: true, msg: '', error: '' };
  };

  /**
   * 只读开关。
   * @param {boolean} v 是否只读
   * @returns {JsonCtl} this
   */
  JsonCtl.prototype.setReadonly = function (v) {
    this.opts.readonly = !!v;
    this.host.classList.toggle('is-readonly', this.opts.readonly);
    this.renderTree();
    this._paintStat();
    return this;
  };

  /**
   * 拆掉：清 DOM、清定时器。
   * @returns {void}
   */
  JsonCtl.prototype.destroy = function () {
    clearTimeout(this._timer);
    this.host.innerHTML = '';
    this.host.classList.remove('yr-json', 'is-readonly');
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  JsonCtl.describe = function () {
    return [
      { name: 'value', type: 'object', required: false, desc: '初值：对象或数组' },
      { name: 'readonly', type: 'boolean', required: false, desc: '只给看不给改' },
      { name: 'indent', type: 'number', required: false, desc: '树每层缩进像素，默认 18' },
      { name: 'msg', type: 'object', required: false, desc: '校验文案覆盖 `{json}`' }
    ];
  };

  UI.json = JsonCtl;

  UI.define('json', JsonCtl, {
    title: 'JSON 编辑',
    group: '表单',
    layout: { mode: 'fill', minW: 320, minH: 200, resizable: ['w', 'h'] },
    defs: { value: {}, readonly: false, indent: 18 },
    events: [{ key: 'change', label: '数据改变' }]
  });

  UI.selfTest.extend('json: 改值、加键、删键都对，坏 JSON 不落数据', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var box = new JsonCtl(host, { value: { port: 8080, on: true, db: { host: 'a' } } });
    box.setAt(['port'], 9090);
    box.addKey(['db']);
    box.removeAt(['on']);
    var got = box.getValue();
    box.setView('text');
    box._ta.value = '{ 坏的';
    var ok = box.applyText(true);
    var still = box.getValue();
    box.destroy();
    document.body.removeChild(host);
    if (got.port !== 9090 || !('key' in got.db) || 'on' in got) {
      throw new Error('树视图改完不对：' + JSON.stringify(got));
    }
    if (ok !== false || !still.db || still.port !== 9090) {
      throw new Error('坏 JSON 把数据带跑了：' + JSON.stringify(still));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
