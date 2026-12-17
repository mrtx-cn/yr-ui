/*!
 * yrui · codeview
 * @control     codeview
 * @name        代码块
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 11 3
 * @since       0.3.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  // ---------------------------------------------------------------------
  // 一、词法表
  //
  // 只认三种语言：文档里九成代码是这三种。刻意不做自动识别——让调用方用
  // `lang` 说清楚，省掉一整套猜测逻辑，也省掉猜错的风险（猜错比不染更糟）。
  //
  // 刻意不识别正则字面量：`/` 到底是除法还是正则开头，取决于前一个 token，
  // 这是 highlight.js 反复栽跟头的地方。不认它，正则内容按普通字符显示——
  // 难看一点，但绝不会把 `a / b` 后面半篇当成注释吞掉。
  //
  // 定位是"文档里给人看代码"，不是"编辑器"：不解析、不校验、不重排缩进。
  // 源码是什么样就什么样，只加颜色。
  // ---------------------------------------------------------------------

  var KW_JS = ('var let const function return if else for while do switch case break continue '
    + 'new this typeof instanceof in of class extends super try catch finally throw '
    + 'delete void yield await async import export from default null true false '
    + 'undefined NaN Infinity static get set arguments').split(' ');

  var KW_CS = ('using namespace class struct interface enum public private protected internal '
    + 'static readonly const override virtual abstract sealed partial async await return '
    + 'if else for foreach while do switch case break continue new this base try catch '
    + 'finally throw typeof sizeof default null true false var int string bool double '
    + 'float decimal long short byte char object void in out ref is as get set value '
    + 'where record init').split(' ');

  var LANG_NAME = { js: 'JavaScript', css: 'CSS', cs: 'C#' };

  // C# 预处理指令：整行当注释染，跟 VS 的观感一致
  var RE_CS_DIR = /^#(region|endregion|if|else|endif|pragma|nullable|warning|error|line)/;

  /**
   * 转义 HTML 特殊字符。染色与不染色走同一条路，保证输出永远是纯文本节点。
   * @param {string} s 原文
   * @returns {string} 可安全塞进 innerHTML 的文本
   */
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * 标识符首字符。
   * @param {string} c 单字符
   * @returns {boolean}
   */
  function isIdStart(c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';
  }

  /**
   * 标识符后续字符。
   * @param {string} c 单字符
   * @returns {boolean}
   */
  function isIdPart(c) {
    return isIdStart(c) || (c >= '0' && c <= '9');
  }

  /**
   * 吃一个标识符。
   * @param {string} code 源码
   * @param {number} i 起始位置
   * @returns {number} 结束位置（不含）
   */
  function eatId(code, i) {
    var n = code.length;
    var j = i + 1;
    while (j < n && isIdPart(code.charAt(j))) {
      j += 1;
    }
    return j;
  }

  /**
   * 吃一个 CSS 标识符。
   * CSS 的属性名和自定义属性是**带连字符**的（`box-shadow`、`--yr-space-4`），
   * 用 JS 那套规则去认会被拆成 `box` + `-` + `shadow` 三段，中间那个连字符
   * 变成普通色——一眼就能看出染色坏了。所以 CSS 单独一套，允许 `-`。
   * @param {string} code 源码
   * @param {number} i 起始位置
   * @returns {number} 结束位置（不含）
   */
  function eatCssId(code, i) {
    var n = code.length;
    var j = i + 1;
    while (j < n && (isIdPart(code.charAt(j)) || code.charAt(j) === '-')) {
      j += 1;
    }
    return j;
  }

  /**
   * CSS 标识符首字符：字母、下划线，或者连字符（`-webkit-` / `--var`）。
   * @param {string} c 单字符
   * @returns {boolean}
   */
  function isCssIdStart(c) {
    return isIdStart(c) || c === '-';
  }

  /**
   * 数字起点。`.` 后必须跟数字才算（`arr.length` 里的点不算）。
   * @param {string} code 源码
   * @param {number} i 位置
   * @returns {boolean}
   */
  function isNumStart(code, i) {
    var c = code.charAt(i);
    if (c >= '0' && c <= '9') {
      return true;
    }
    return c === '.' && code.charAt(i + 1) >= '0' && code.charAt(i + 1) <= '9';
  }

  /**
   * 吃一个数字，连同后面的单位（CSS 的 px/em/%）和指数。
   * @param {string} code 源码
   * @param {number} i 起始位置
   * @returns {number} 结束位置（不含）
   */
  function eatNum(code, i) {
    var n = code.length;
    var j = i;
    while (j < n && ((code.charAt(j) >= '0' && code.charAt(j) <= '9') || code.charAt(j) === '.')) {
      j += 1;
    }
    // 单位：px em rem % vh vw s ms deg fr —— 只认字母和 %
    if (code.charAt(j) === '%') {
      return j + 1;
    }
    var u = j;
    while (u < n && code.charAt(u) >= 'a' && code.charAt(u) <= 'z') {
      u += 1;
    }
    return u > j ? u : j;
  }

  /**
   * 吃一个引号串。反斜杠转义；单行串遇换行即止——未闭合的串不能把后文全吞了。
   * @param {string} code 源码
   * @param {number} i 起始位置（引号本身）
   * @param {string} q 引号字符
   * @param {boolean} multi 允许跨行（模板串）
   * @returns {number} 结束位置（不含）
   */
  function eatQuoted(code, i, q, multi) {
    var n = code.length;
    var j = i + 1;
    while (j < n) {
      var c = code.charAt(j);
      if (c === '\\') {
        j += 2;
        continue;
      }
      if (c === q) {
        return j + 1;
      }
      if (c === '\n' && !multi) {
        return j;
      }
      j += 1;
    }
    return n;
  }

  /**
   * 吃一个 C# 逐字串（`@"..."`，内部 `""` 表示一个引号）。
   * @param {string} code 源码
   * @param {number} i 起始位置（引号本身）
   * @returns {number} 结束位置（不含）
   */
  function eatVerbatim(code, i) {
    var n = code.length;
    var j = i + 1;
    while (j < n) {
      if (code.charAt(j) === '"') {
        if (code.charAt(j + 1) === '"') {
          j += 2;
          continue;
        }
        return j + 1;
      }
      j += 1;
    }
    return n;
  }

  /**
   * 行注释：吃到行尾。
   * @param {string} code 源码
   * @param {number} i 起始位置
   * @returns {number} 结束位置（不含）
   */
  function eatLineEnd(code, i) {
    var e = code.indexOf('\n', i);
    return e < 0 ? code.length : e;
  }

  /**
   * 块注释：吃到闭合，没闭合就吃到尾。
   * @param {string} code 源码
   * @param {number} i 起始位置
   * @param {string} close 闭合串
   * @returns {number} 结束位置（不含）
   */
  function eatBlock(code, i, close) {
    var e = code.indexOf(close, i + close.length);
    return e < 0 ? code.length : e + close.length;
  }

  /**
   * 收集器：把字符攒成片段，遇到要染色的就切一刀。
   * @constructor
   */
  function Sink() {
    this.list = [];
    this.buf = '';
  }

  /**
   * 追加纯文本。
   * @param {string} s 文本
   * @returns {void}
   */
  Sink.prototype.text = function (s) {
    this.buf += s;
  };

  /**
   * 追一段要染色的。
   * @param {string} c 类名后缀（k/s/c/n/f）
   * @param {string} v 文本
   * @returns {void}
   */
  Sink.prototype.mark = function (c, v) {
    if (this.buf) {
      this.list.push({ c: '', v: this.buf });
      this.buf = '';
    }
    this.list.push({ c: c, v: v });
  };

  /**
   * 收尾，吐出片段表。
   * @returns {Array<{c:string, v:string}>} 片段
   */
  Sink.prototype.done = function () {
    if (this.buf) {
      this.list.push({ c: '', v: this.buf });
      this.buf = '';
    }
    return this.list;
  };

  /**
   * JS / TS 词法。
   * @param {string} code 源码
   * @returns {Array<{c:string, v:string}>} 片段
   */
  function lexJs(code) {
    var n = code.length;
    var i = 0;
    var s = new Sink();
    while (i < n) {
      var ch = code.charAt(i);
      if (ch === '/' && code.charAt(i + 1) === '/') {
        var e1 = eatLineEnd(code, i);
        s.mark('c', code.slice(i, e1));
        i = e1;
      } else if (ch === '/' && code.charAt(i + 1) === '*') {
        var e2 = eatBlock(code, i, '*/');
        s.mark('c', code.slice(i, e2));
        i = e2;
      } else if (ch === '"' || ch === "'" || ch === '`') {
        var e3 = eatQuoted(code, i, ch, ch === '`');
        s.mark('s', code.slice(i, e3));
        i = e3;
      } else if (isNumStart(code, i)) {
        var e4 = eatNum(code, i);
        s.mark('n', code.slice(i, e4));
        i = e4;
      } else if (isIdStart(ch)) {
        var e5 = eatId(code, i);
        var w = code.slice(i, e5);
        var k = e5;
        while (k < n && (code.charAt(k) === ' ' || code.charAt(k) === '\t')) {
          k += 1;
        }
        if (KW_JS.indexOf(w) >= 0) {
          s.mark('k', w);
        } else if (code.charAt(k) === '(') {
          // 后面跟括号就是函数名——这一条让 API 名一眼跳出来，比染关键字还管用
          s.mark('f', w);
        } else {
          s.text(w);
        }
        i = e5;
      } else {
        s.text(ch);
        i += 1;
      }
    }
    return s.done();
  }

  /**
   * CSS 词法。属性名靠一个"进大括号后等冒号"的小状态机认出来。
   * @param {string} code 源码
   * @returns {Array<{c:string, v:string}>} 片段
   */
  function lexCss(code) {
    var n = code.length;
    var i = 0;
    var s = new Sink();
    var depth = 0;
    var wantProp = false;
    while (i < n) {
      var ch = code.charAt(i);
      if (ch === '/' && code.charAt(i + 1) === '*') {
        var e1 = eatBlock(code, i, '*/');
        s.mark('c', code.slice(i, e1));
        i = e1;
      } else if (ch === '"' || ch === "'") {
        var e2 = eatQuoted(code, i, ch, false);
        s.mark('s', code.slice(i, e2));
        i = e2;
      } else if (ch === '@') {
        var j1 = i + 1;
        while (j1 < n && isIdPart(code.charAt(j1))) {
          j1 += 1;
        }
        s.mark('k', code.slice(i, j1));
        i = j1;
      } else if (ch === '#' && /^[0-9a-fA-F]{3,8}$/.test(code.substr(i + 1, 3))) {
        // 颜色值：3/6/8 位十六进制
        var j2 = i + 1;
        while (j2 < n && /[0-9a-fA-F]/.test(code.charAt(j2))) {
          j2 += 1;
        }
        s.mark('n', code.slice(i, j2));
        i = j2;
      } else if (isNumStart(code, i)) {
        var e3 = eatNum(code, i);
        s.mark('n', code.slice(i, e3));
        i = e3;
      } else if (ch === '{') {
        depth += 1;
        wantProp = true;
        s.text(ch);
        i += 1;
      } else if (ch === '}') {
        depth = Math.max(0, depth - 1);
        wantProp = false;
        s.text(ch);
        i += 1;
      } else if (ch === ';') {
        wantProp = depth > 0;
        s.text(ch);
        i += 1;
      } else if (ch === ':') {
        wantProp = false;
        s.text(ch);
        i += 1;
      } else if (isCssIdStart(ch)) {
        var e4 = eatCssId(code, i);
        var w2 = code.slice(i, e4);
        if (depth > 0 && wantProp) {
          s.mark('f', w2);
          wantProp = false;
        } else {
          s.text(w2);
        }
        i = e4;
      } else {
        s.text(ch);
        i += 1;
      }
    }
    return s.done();
  }

  /**
   * C# 词法。多出来的活是四种字符串写法：普通、逐字 `@"..."`、插值 `$"..."`、
   * 原始 `"""..."""`——.NET 项目里这四种都会出现，漏一种就整段染色跑偏。
   * @param {string} code 源码
   * @returns {Array<{c:string, v:string}>} 片段
   */
  function lexCs(code) {
    var n = code.length;
    var i = 0;
    var s = new Sink();
    while (i < n) {
      var ch = code.charAt(i);
      if (ch === '/' && code.charAt(i + 1) === '/') {
        var e1 = eatLineEnd(code, i);
        s.mark('c', code.slice(i, e1));
        i = e1;
      } else if (ch === '/' && code.charAt(i + 1) === '*') {
        var e2 = eatBlock(code, i, '*/');
        s.mark('c', code.slice(i, e2));
        i = e2;
      } else if (code.substr(i, 3) === '"""') {
        var e3 = eatBlock(code, i, '"""');
        s.mark('s', code.slice(i, e3));
        i = e3;
      } else if (code.substr(i, 2) === '@"' || code.substr(i, 2) === '$"' ||
          code.substr(i, 3) === '$@"' || code.substr(i, 3) === '@$"') {
        // 前缀可能两个字符也可能三个，定位到真正的引号再吃
        var q = code.indexOf('"', i);
        var e4 = eatVerbatim(code, q);
        var word0 = code.slice(i, q);
        s.mark('s', word0 + code.slice(q, e4));
        i = e4;
      } else if (ch === '"' || ch === "'") {
        var e5 = eatQuoted(code, i, ch, false);
        s.mark('s', code.slice(i, e5));
        i = e5;
      } else if (ch === '#' && RE_CS_DIR.test(code.substr(i, 12))) {
        var e6 = eatLineEnd(code, i);
        s.mark('c', code.slice(i, e6));
        i = e6;
      } else if (isNumStart(code, i)) {
        var e7 = eatNum(code, i);
        s.mark('n', code.slice(i, e7));
        i = e7;
      } else if (isIdStart(ch)) {
        var e8 = eatId(code, i);
        var w = code.slice(i, e8);
        var k = e8;
        while (k < n && (code.charAt(k) === ' ' || code.charAt(k) === '\t')) {
          k += 1;
        }
        if (KW_CS.indexOf(w) >= 0) {
          s.mark('k', w);
        } else if (code.charAt(k) === '(') {
          s.mark('f', w);
        } else {
          s.text(w);
        }
        i = e8;
      } else {
        s.text(ch);
        i += 1;
      }
    }
    return s.done();
  }

  var LEX = { js: lexJs, css: lexCss, cs: lexCs };

  /**
   * 把源码变成染色后的 HTML。
   * 任何异常都退回纯转义文本——宁可没颜色，也不能把用户的代码显示坏。
   * @param {string} code 源码
   * @param {string} lang 语言
   * @returns {string} HTML 片段
   */
  function toHtml(code, lang) {
    var toks;
    try {
      toks = (LEX[lang] || lexJs)(code);
    } catch (e) {
      return esc(code);
    }
    var h = '';
    for (var i = 0; i < toks.length; i += 1) {
      if (toks[i].c) {
        h += '<span class="yr-cv-' + toks[i].c + '">' + esc(toks[i].v) + '</span>';
      } else {
        h += esc(toks[i].v);
      }
    }
    return h;
  }

  // ---------------------------------------------------------------------
  // 二、控件
  // ---------------------------------------------------------------------

  /**
   * 代码块。只读展示：染色、行号、一键复制。
   * @param {string|Element} host 宿主元素
   * @param {{code?:string, lang?:string, title?:string, line?:boolean, wrap?:boolean, maxH?:number}} [opts] 配置
   * @example
   * new YR.UI.codeview('#code', { lang: 'cs', code: 'public class A { }' });
   */
  function CodeView(host, opts) {
    if (!(this instanceof CodeView)) {
      return new CodeView(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] codeview 找不到宿主元素');
    }
    this.o = Object.assign({
      code: '',
      lang: 'js',
      title: '',
      line: true,
      wrap: false,
      maxH: 0,
      fs: '',
      font: ''
    }, opts || {});
    this._mounted = false;
    this._seq = 0;
    this.mount();
  }

  /**
   * 建 DOM。连调两次不重复建。
   * @returns {CodeView} this
   */
  CodeView.prototype.mount = function () {
    if (this._mounted) {
      return this;
    }
    var self = this;
    this._mounted = true;
    this.host.classList.add('yr-cv');
    this.host.textContent = '';

    var bar = document.createElement('div');
    bar.className = 'yr-cv__bar';
    this._langEl = document.createElement('span');
    this._langEl.className = 'yr-cv__lang';
    bar.appendChild(this._langEl);

    this._copyEl = document.createElement('button');
    this._copyEl.type = 'button';
    this._copyEl.className = 'yr-cv__copy';
    this._copyEl.textContent = '复制';
    this._copyEl.title = '复制这段代码';
    this._copyEl.addEventListener('click', function () {
      self.copy();
    });
    bar.appendChild(this._copyEl);
    this.host.appendChild(bar);

    this._scroll = document.createElement('div');
    this._scroll.className = 'yr-cv__scroll';
    var grid = document.createElement('div');
    grid.className = 'yr-cv__grid';
    this._lns = document.createElement('div');
    this._lns.className = 'yr-cv__lns';
    this._lns.setAttribute('aria-hidden', 'true');
    this._pre = document.createElement('pre');
    this._pre.className = 'yr-cv__pre';
    this._code = document.createElement('code');
    this._pre.appendChild(this._code);
    grid.appendChild(this._lns);
    grid.appendChild(this._pre);
    this._scroll.appendChild(grid);
    this.host.appendChild(this._scroll);

    this.paint();
    return this;
  };

  /**
   * 按当前配置重画。源码变了、语言变了都走这里，不重建 DOM。
   * @returns {CodeView} this
   */
  CodeView.prototype.paint = function () {
    var code = this.o.code == null ? '' : String(this.o.code);
    this._applyFont();
    this._langEl.textContent = this.o.title || LANG_NAME[this.o.lang] || String(this.o.lang);
    this._pre.classList.toggle('is-wrap', !!this.o.wrap);
    this._scroll.style.maxBlockSize = this.o.maxH > 0 ? this.o.maxH + 'px' : '';
    this._lns.hidden = this.o.line === false;

    // 染色结果全部由 esc() 与固定标签拼出，不含任何外部 HTML（安全基线 2.1）
    this._code.innerHTML = toHtml(code, this.o.lang); // yr-style-ok JS10 片段经 esc() 转义，标签为常量
    this._lns.textContent = this._lineNumbers(code);
    return this;
  };

  /**
   * 按 `fs` / `font` 两个入口变量定字号与字体族。
   * 数字必须包成 `calc(Npx * var(--fscale))`：直接写 `16px` 在用户把缩放档调到
   * 120% 时这一块就不动了，跟页面其他地方脱节——这正是"字号要跟网页一致"最容易翻车的地方。
   * @returns {CodeView} this
   */
  CodeView.prototype._applyFont = function () {
    var fs = this.o.fs;
    var v = '';
    if (typeof fs === 'number' && isFinite(fs) && fs > 0) {
      v = 'calc(' + fs + 'px * var(--fscale))';
    } else if (fs === 'base' || fs === 'sm') {
      v = 'var(--yr-font-size-' + fs + ')';
    } else if (fs) {
      v = String(fs);
    }
    if (v) {
      this.host.style.setProperty('--yr-cv-fs', v);
    } else {
      this.host.style.removeProperty('--yr-cv-fs');
    }
    var font = this.o.font;
    if (font) {
      this.host.style.setProperty('--yr-cv-font', String(font));
    } else {
      this.host.style.removeProperty('--yr-cv-font');
    }
    return this;
  };

  /**
   * 造行号文本。行数按换行数算，与代码区共用同一行高，逐行对齐。
   * @param {string} code 源码
   * @returns {string} 每行一个数字，换行分隔
   */
  CodeView.prototype._lineNumbers = function (code) {
    var rows = code.split('\n').length;
    var out = [];
    for (var i = 1; i <= rows; i += 1) {
      out.push(String(i));
    }
    return out.join('\n');
  };

  /**
   * 复制源码。
   * 复制的永远是原始文本，不是染色后的 HTML——粘出去的必须是能直接跑的代码。
   * @returns {CodeView} this
   */
  CodeView.prototype.copy = function () {
    var self = this;
    var text = this.o.code == null ? '' : String(this.o.code);
    /**
     * 按钮上给一秒半的反馈，然后自己复位。
     * @param {boolean} ok 成没成
     * @returns {void}
     */
    function done(ok) {
      self._copyEl.textContent = ok ? '已复制' : '复制失败';
      self._copyEl.classList.toggle('is-done', ok);
      clearTimeout(self._seq);
      self._seq = setTimeout(function () {
        self._copyEl.textContent = '复制';
        self._copyEl.classList.remove('is-done');
      }, 1400);
    }
    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        done(true);
      }, function () {
        done(fallbackCopy(text));
      });
    } else {
      done(fallbackCopy(text));
    }
    return this;
  };

  /**
   * 老路复制。`file://` 下 clipboard 常被拒，留一条 textarea 兜底。
   * @param {string} text 文本
   * @returns {boolean} 成没成
   */
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  /**
   * 增量更新：合并配置后重画。
   * @param {Object} next 只写要改的键
   * @returns {CodeView} this
   */
  CodeView.prototype.update = function (next) {
    Object.assign(this.o, next || {});
    if (this._mounted) {
      this.paint();
    }
    return this;
  };

  /**
   * 拆干净，可再 mount。
   * @returns {void}
   */
  CodeView.prototype.destroy = function () {
    clearTimeout(this._seq);
    this.host.classList.remove('yr-cv');
    this.host.textContent = '';
    this._langEl = null;
    this._copyEl = null;
    this._scroll = null;
    this._lns = null;
    this._pre = null;
    this._code = null;
    this._mounted = false;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  CodeView.describe = function () {
    return [
      { name: 'code', type: 'string', required: true, desc: '源码原文；复制按钮复制的就是它' },
      { name: 'lang', type: 'string', required: false, desc: '`js`（默认）/ `css` / `cs`' },
      { name: 'title', type: 'string', required: false, desc: '顶栏文字，不给就显示语言名' },
      { name: 'line', type: 'boolean', required: false, desc: '要不要行号，默认要' },
      { name: 'wrap', type: 'boolean', required: false, desc: '长行要不要折行，默认不折（改左右滚）' },
      { name: 'maxH', type: 'number', required: false, desc: '最大高度（像素），超过就内部滚动；0 不限' },
      { name: 'fs', type: 'string', required: false, desc: '字号：不给跟随主题字号档；`base` 取正文号；填数字按 px 并随缩放档联动' },
      { name: 'font', type: 'string', required: false, desc: '字体族，不给用 --yr-font-mono。只换族不换等宽特性，代码才不会错位' }
    ];
  };

  UI.define('codeview', CodeView, {
    title: '代码块',
    group: '容器',
    layout: { mode: 'flow', minW: 240, minH: 96, resizable: ['w', 'h'] },
    defs: { code: '', lang: 'js', title: '', line: true, wrap: false, maxH: 0, fs: '', font: '' }
  });

  UI.selfTest.extend('codeview: 染色不改源码、复制拿原文、行号对得上', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var src = 'var a = 1; // 注释\nfunction run() { return "x"; }';
    var cv = new CodeView(host, { code: src, lang: 'js' });
    var painted = cv._code.textContent;
    var rows = cv._lns.textContent.split('\n').length;
    var btn = host.querySelector('.yr-cv__copy');
    var kw = host.querySelectorAll('.yr-cv-k').length;
    var str = host.querySelectorAll('.yr-cv-s').length;
    cv.destroy();
    host.remove();
    // 染色只加标签不改字：去标签后的文本必须与原文逐字相同
    if (painted !== src) {
      throw new Error('染色改动了源码：' + JSON.stringify(painted));
    }
    if (!btn || rows !== 2 || kw < 3 || str !== 1) {
      throw new Error('结构或染色不对：按钮' + !!btn + ' 行' + rows + ' 关键字' + kw + ' 字符串' + str);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);