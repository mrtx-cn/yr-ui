/*!
 * yrui · editor
 * @control     editor
 * @name        富文本
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 13.5 4.8
 * @since       1.1.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var util = UI.util || (UI.util = {});

  // 白名单同时是"认的标签"和"输出用哪个标签"：B/I 统一成 strong/em、DIV 统一成 p。
  // 允许的标签与属性照 docs\安全基线.md 2.2 那份定案，不多放一个——
  // 粘进来的一堆 span / font / style 一律拆壳留字，从 Word 抄 30 层嵌套样式进来之后谁也改不动。
  var TAG = {
    P: 'p', DIV: 'p', BR: 'br', STRONG: 'strong', B: 'strong', EM: 'em', I: 'em',
    U: 'u', S: 's', CODE: 'code', PRE: 'pre', BLOCKQUOTE: 'blockquote',
    H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h4', H5: 'h5', H6: 'h6',
    UL: 'ul', OL: 'ol', LI: 'li',
    TABLE: 'table', THEAD: 'thead', TBODY: 'tbody', TR: 'tr', TH: 'th', TD: 'td',
    A: 'a', IMG: 'img'
  };
  // 这些整棵扔掉，连里面的字都不留：粘过来的页面常带脚本、外链样式、内嵌框架
  var DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|FORM|INPUT|BUTTON|SVG|TEXTAREA|SELECT|AUDIO|VIDEO)$/;

  // 图标是常量字符串，不是外部数据（安全基线 2.1）
  var ICON = {
    ul: '<path d="M9 6h11M9 12h11M9 18h11"/>' +
      '<circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none"/>' +
      '<circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none"/>' +
      '<circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
    link: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l1.4-1.4a4.5 4.5 0 0 0-6.4-6.4l-.8.8"/>' +
      '<path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0L5.7 11.9a4.5 4.5 0 0 0 6.4 6.4l.8-.8"/>'
  };

  var TOOLS = {
    bold: { label: '粗体', text: 'B', cls: 'is-b' },
    italic: { label: '斜体', text: 'I', cls: 'is-i' },
    ul: { label: '无序列表', icon: 'ul' },
    ol: { label: '有序列表', text: '1.' },
    link: { label: '链接', icon: 'link' }
  };

  /**
   * 造一个图标 svg。内容是常量字符串，不是外部数据（安全基线 2.1）。
   * @param {string} name 图标名
   * @returns {SVGElement} svg
   */
  function ico(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICON[name] || ''; // yr-style-ok JS10 常量表，无外部数据
    return svg;
  }

  /**
   * 地址白名单。只放行 http/https/mailto/tel 与站内相对路径，
   * `javascript:` / `data:` 一律不给 href（点了就是执行别人的脚本）。
   * @param {string} url 原地址
   * @returns {string} 可用地址；不合法返回空串
   */
  function safe(url) {
    var u = String(url || '').trim();
    if (!u) {
      return '';
    }
    if (/^(https?:|mailto:|tel:)/i.test(u)) {
      return u;
    }
    return /^(\/|#|\.\/|\.\.\/)/.test(u) ? u : '';
  }

  /**
   * 取图片地址。图片额外放行 `data:image/*`（`安全基线.md` 2.2，服务端仍须二次校验）。
   * @param {Element} n 源元素
   * @returns {string} 可用地址；不合法返回空串
   */
  function src(n) {
    var u = String(n.getAttribute('src') || '').trim();
    return /^data:image\//i.test(u) ? u : safe(u);
  }

  /**
   * 搬表格的合并格数。只认正整数，写别的当没有。
   * @param {Element} from 源单元格
   * @param {Element} to 输出单元格
   * @param {string} name 属性名
   * @returns {void}
   */
  function span(from, to, name) {
    var v = parseInt(from.getAttribute(name), 10);
    if (v > 1) {
      to.setAttribute(name, String(v));
    }
  }

  /**
   * 把节点搬进输出，未知标签拆壳留字。
   * @param {Node} srcNode 源节点
   * @param {Node} dst 输出父节点
   * @returns {void}
   */
  function walk(srcNode, dst) {
    var kids = srcNode.childNodes;
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (n.nodeType === 3) {
        // 文字原样搬：pre / code 里的换行与缩进是内容，压掉就毁了
        if (n.nodeValue) {
          dst.appendChild(document.createTextNode(n.nodeValue));
        }
        continue;
      }
      if (n.nodeType !== 1) {
        continue;
      }
      var tag = n.tagName.toUpperCase();
      if (DROP.test(tag)) {
        continue;
      }
      var to = TAG[tag];
      if (!to) {
        walk(n, dst);
        continue;
      }
      if (to === 'br') {
        dst.appendChild(document.createElement('br'));
        continue;
      }
      if (to === 'a') {
        var href = safe(n.getAttribute('href'));
        if (!href) {
          walk(n, dst);
          continue;
        }
        var a = document.createElement('a');
        a.setAttribute('href', href);
        a.setAttribute('rel', 'noopener noreferrer');
        a.setAttribute('target', '_blank');
        if (n.getAttribute('title')) {
          a.setAttribute('title', n.getAttribute('title'));
        }
        walk(n, a);
        dst.appendChild(a);
        continue;
      }
      if (to === 'img') {
        var url = src(n);
        if (!url) {
          continue;
        }
        var img = document.createElement('img');
        img.setAttribute('src', url);
        img.setAttribute('alt', n.getAttribute('alt') || '');
        img.setAttribute('loading', 'lazy');
        dst.appendChild(img);
        continue;
      }
      var el = document.createElement(to);
      if (to === 'td' || to === 'th') {
        span(n, el, 'colspan');
        span(n, el, 'rowspan');
      }
      walk(n, el);
      if (!el.firstChild && (to === 'strong' || to === 'em' || to === 'u' || to === 's' || to === 'code')) {
        continue;
      }
      dst.appendChild(el);
    }
  }

  /**
   * HTML → 净化过的片段。
   * @param {string} src HTML
   * @returns {DocumentFragment} 片段
   */
  function frag(src) {
    var out = document.createDocumentFragment();
    if (!src) {
      return out;
    }
    var doc = new DOMParser().parseFromString('<body>' + src + '</body>', 'text/html');
    walk(doc.body, out);
    return out;
  }

  /**
   * 纯文本 → 段落。没带 HTML 的粘贴走这条路。
   * @param {string} s 纯文本
   * @returns {string} HTML
   */
  function plain(s) {
    return String(s).split(/\n/).map(function (line) {
      return '<p>' + util.esc(line) + '</p>';
    }).join('');
  }

  /**
   * 往上找最近的某标签祖先，不越过编辑区。
   * @param {Node} node 起点
   * @param {string} tag 标签名（小写）
   * @param {Node} stop 边界的父节点
   * @returns {Element|null} 找到的元素
   */
  function up(node, tag, stop) {
    var n = node;
    while (n && n !== stop) {
      if (n.nodeType === 1 && n.tagName.toLowerCase() === tag) {
        return n;
      }
      n = n.parentNode;
    }
    return null;
  }

  /**
   * 发事件。`beforechange` 可被 preventDefault 拦下。
   * @param {Editor} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    return UI.emit(self.host, type, { target: self, type: type, data: data || {} }, type === 'beforechange');
  }

  /**
   * 轻量富文本。`contenteditable` + 自己用 Range 拼标签，不走 `document.execCommand`
   * （早就标了废弃，行为还各浏览器不一样），也不引 GPL 编辑器。
   * 粘贴一律过白名单重建，脏 HTML 进不来。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{value?:string, placeholder?:string, tools?:Array<string>, required?:boolean,
   *          readonly?:boolean, disabled?:boolean}} [opts] 配置
   * @example
   * var ed = new YR.UI.editor('#host', { placeholder: '正文' });
   * ed.setValue('<p>已有的<b>正文</b></p>');   // 存进去的会先过一遍白名单
   * ed.getValue();                              // 取出来也是净化过的
   */
  function Editor(host, opts) {
    if (!(this instanceof Editor)) {
      return new Editor(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] editor 找不到宿主元素');
    }
    this.opts = Object.assign({
      value: '',
      placeholder: '在这里写…',
      tools: ['bold', 'italic', 'ul', 'ol', 'link'],
      required: false,
      readonly: false,
      disabled: false
    }, opts || {});
    this._init = this.opts.value === undefined ? '' : String(this.opts.value);
    this._dirty = false;
    this._saved = null;
    this._hintTimer = 0;
    this.mount();
  }

  /**
   * 建 DOM 并挂事件。连调两次不重复建。
   * @returns {Editor} this
   */
  Editor.prototype.mount = function () {
    if (this.body) {
      return this;
    }
    var self = this;
    var o = this.opts;
    this.host.classList.add('yr-editor');

    this.bar = document.createElement('div');
    this.bar.className = 'yr-editor__bar';
    this.bar.setAttribute('role', 'toolbar');
    this.bar.setAttribute('aria-label', '格式');

    o.tools.forEach(function (k) {
      var t = TOOLS[k];
      if (!t) {
        return;
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'yr-editor__btn' + (t.cls ? ' ' + t.cls : '');
      b.title = t.label;
      b.setAttribute('aria-label', t.label);
      if (t.icon) {
        b.appendChild(ico(t.icon));
      } else {
        b.textContent = t.text;
      }
      // 按下不能抢走焦点：一丢焦点，选区就没了，"给谁加粗"就无从判断
      b.addEventListener('mousedown', function (e) {
        e.preventDefault();
      });
      b.addEventListener('click', function () {
        self._cmd(k);
      });
      self.bar.appendChild(b);
    });

    this.body = document.createElement('div');
    this.body.className = 'yr-editor__body';
    this.body.setAttribute('role', 'textbox');
    this.body.setAttribute('aria-multiline', 'true');
    this.body.spellcheck = false;
    this.body.dataset.ph = o.placeholder;

    this.pop = document.createElement('div');
    this.pop.className = 'yr-editor__pop yr-hide';
    this.url = document.createElement('input');
    this.url.type = 'text';
    this.url.className = 'yr-editor__url';
    this.url.placeholder = 'https://';
    this.url.setAttribute('aria-label', '链接地址');
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'yr-editor__ok';
    ok.textContent = '确定';
    ok.addEventListener('click', function () {
      self._link();
    });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'yr-editor__no';
    no.textContent = '取消';
    no.addEventListener('click', function () {
      self._closeLink();
    });
    this.pop.appendChild(this.url);
    this.pop.appendChild(ok);
    this.pop.appendChild(no);
    this.url.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        self._link();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        self._closeLink();
      }
    });

    this.hint = document.createElement('div');
    this.hint.className = 'yr-editor__hint yr-hide';

    this.host.appendChild(this.bar);
    this.host.appendChild(this.pop);
    this.host.appendChild(this.body);
    this.host.appendChild(this.hint);

    this.body.addEventListener('input', function () {
      self._dirty = true;
      self._sync();
      emit(self, 'input', { value: self.getValue() });
    });
    this.body.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        var k = String(e.key).toLowerCase();
        if (k === 'b' || k === 'i') {
          e.preventDefault();
          self._cmd(k === 'b' ? 'bold' : 'italic');
        }
      }
    });
    this.body.addEventListener('paste', function (e) {
      self._onPaste(e);
    });
    this.body.addEventListener('blur', function () {
      if (self._dirty) {
        self._dirty = false;
        emit(self, 'change', { value: self.getValue() });
      }
    });

    this.setDisabled(o.disabled || o.readonly);
    this.setValue(this._init, true);
    return this;
  };

  /**
   * 打一行提示，3 秒后自己消失。
   * @param {string} text 提示文字
   * @returns {Editor} this
   */
  Editor.prototype._hintMsg = function (text) {
    var self = this;
    if (this._hintTimer) {
      global.clearTimeout(this._hintTimer);
    }
    this.hint.textContent = text;
    this.hint.classList.remove('yr-hide');
    this._hintTimer = global.setTimeout(function () {
      self.hint.classList.add('yr-hide');
      self._hintTimer = 0;
    }, 3000);
    return this;
  };

  /**
   * 刷占位态。contenteditable 没有 placeholder，只能自己看空不空。
   * @returns {Editor} this
   */
  Editor.prototype._sync = function () {
    this.body.classList.toggle('is-empty', !String(this.body.textContent || '').trim());
    return this;
  };

  /**
   * 取编辑区里的选区；选区不在编辑区里就返回 null。
   * @returns {Range|null} 选区
   */
  Editor.prototype._sel = function () {
    var s = global.getSelection ? global.getSelection() : null;
    if (!s || !s.rangeCount) {
      return null;
    }
    var r = s.getRangeAt(0);
    return this.body.contains(r.commonAncestorContainer) ? r : null;
  };

  /**
   * 取选区；没有就把光标放到末尾（点工具栏时焦点可能已经不在正文里）。
   * @returns {Range} 选区
   */
  Editor.prototype._caret = function () {
    var r = this._sel();
    var s = global.getSelection();
    if (r) {
      return r;
    }
    r = document.createRange();
    r.selectNodeContents(this.body);
    r.collapse(false);
    s.removeAllRanges();
    s.addRange(r);
    return r;
  };

  /**
   * 把选区记下来，等浮层里填完地址再回来用。
   * @returns {Editor} this
   */
  Editor.prototype._remember = function () {
    var r = this._caret();
    this._saved = r.cloneRange();
    return this;
  };

  /**
   * 拿选区跨到的顶层块（段落 / 已有列表项）。
   * @param {Range} r 选区
   * @returns {Array<Element>} 块元素
   */
  Editor.prototype._blocks = function (r) {
    if (!this.body.children.length && String(this.body.textContent || '').trim()) {
      // 正文只有裸文本（第一次输入时常见），先包一层段落，列表才有东西可换
      var p = document.createElement('p');
      while (this.body.firstChild) {
        p.appendChild(this.body.firstChild);
      }
      this.body.appendChild(p);
    }
    var out = [];
    var kids = this.body.children;
    for (var i = 0; i < kids.length; i++) {
      if (r.intersectsNode(kids[i])) {
        out.push(kids[i]);
      }
    }
    return out;
  };

  /**
   * 加粗 / 斜体：选中就包一层壳，已经包着就拆掉。
   * @param {string} tag strong 或 em
   * @returns {Editor} this
   */
  Editor.prototype._wrap = function (tag) {
    var r = this._caret();
    if (!r || r.collapsed) {
      return this;
    }
    var s = global.getSelection();
    var on = up(r.startContainer, tag, this.body);
    if (on) {
      var p = on.parentNode;
      var first = on.firstChild;
      var last = on.lastChild;
      while (on.firstChild) {
        p.insertBefore(on.firstChild, on);
      }
      p.removeChild(on);
      s.removeAllRanges();
      if (first && last) {
        var r1 = document.createRange();
        r1.setStartBefore(first);
        r1.setEndAfter(last);
        s.addRange(r1);
      }
      return this;
    }
    var el = document.createElement(tag);
    el.appendChild(r.extractContents());
    r.insertNode(el);
    var r2 = document.createRange();
    r2.selectNodeContents(el);
    s.removeAllRanges();
    s.addRange(r2);
    return this;
  };

  /**
   * 列表：不在列表里就变成列表；已是同类列表就退回段落；是另一种列表就换标签。
   * @param {string} tag ul 或 ol
   * @returns {Editor} this
   */
  Editor.prototype._list = function (tag) {
    var r = this._caret();
    if (!r) {
      return this;
    }
    var li = up(r.startContainer, 'li', this.body);
    if (li) {
      var old = li.parentNode;
      if (old.tagName.toLowerCase() === tag) {
        while (old.firstChild) {
          var one = old.firstChild;
          var p = document.createElement('p');
          while (one.firstChild) {
            p.appendChild(one.firstChild);
          }
          old.parentNode.insertBefore(p, old);
          old.removeChild(one);
        }
        old.parentNode.removeChild(old);
      } else {
        var nl = document.createElement(tag);
        while (old.firstChild) {
          nl.appendChild(old.firstChild);
        }
        old.parentNode.replaceChild(nl, old);
      }
      return this;
    }
    var blocks = this._blocks(r);
    if (!blocks.length) {
      return this;
    }
    var list = document.createElement(tag);
    blocks[0].parentNode.insertBefore(list, blocks[0]);
    blocks.forEach(function (b) {
      var it = document.createElement('li');
      while (b.firstChild) {
        it.appendChild(b.firstChild);
      }
      list.appendChild(it);
      if (b.parentNode) {
        b.parentNode.removeChild(b);
      }
    });
    var s = global.getSelection();
    var r2 = document.createRange();
    r2.selectNodeContents(list);
    s.removeAllRanges();
    s.addRange(r2);
    return this;
  };

  /**
   * 打开链接浮层。
   * @returns {Editor} this
   */
  Editor.prototype._openLink = function () {
    if (this.opts.disabled || this.opts.readonly) {
      return this;
    }
    this._remember();
    this.url.value = '';
    this.pop.classList.remove('yr-hide');
    this.url.focus();
    return this;
  };

  /**
   * 关掉链接浮层并回正文。
   * @returns {Editor} this
   */
  Editor.prototype._closeLink = function () {
    this.pop.classList.add('yr-hide');
    this._saved = null;
    this.body.focus();
    return this;
  };

  /**
   * 按浮层里的地址造链接。选中部分变成链接文字，没选中就把地址本身当文字。
   * @returns {Editor} this
   */
  Editor.prototype._link = function () {
    var href = safe(this.url.value);
    if (!href) {
      this._hintMsg('只认 http / https / mailto / tel 或站内相对地址');
      return this;
    }
    var r = this._saved || this._caret();
    this.pop.classList.add('yr-hide');
    this._saved = null;
    this.body.focus();
    var s = global.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    var a = document.createElement('a');
    a.setAttribute('href', href);
    a.setAttribute('rel', 'noopener noreferrer');
    a.setAttribute('target', '_blank');
    if (r.collapsed) {
      a.textContent = href;
    } else {
      a.appendChild(r.extractContents());
    }
    r.insertNode(a);
    var r2 = document.createRange();
    r2.selectNodeContents(a);
    s.removeAllRanges();
    s.addRange(r2);
    emit(this, 'link', { href: href });
    this._dirty = true;
    return this;
  };

  /**
   * 工具栏分发。
   * @param {string} kind 按钮标识
   * @returns {Editor} this
   */
  Editor.prototype._cmd = function (kind) {
    if (this.opts.disabled || this.opts.readonly) {
      return this;
    }
    if (kind === 'link') {
      return this._openLink();
    }
    if (kind === 'ul' || kind === 'ol') {
      this._list(kind);
    } else {
      this._wrap(kind === 'bold' ? 'strong' : 'em');
    }
    this._dirty = true;
    this._sync();
    return this;
  };

  /**
   * 粘贴：有 HTML 就白名单重建，没有就把纯文本按段落铺开。
   * 用事件里带的 clipboardData，不申请读剪贴板权限（`file://` 下也能用）。
   * @param {ClipboardEvent} e 粘贴事件
   * @returns {void}
   */
  Editor.prototype._onPaste = function (e) {
    var cd = e.clipboardData;
    if (!cd || this.opts.disabled || this.opts.readonly) {
      return;
    }
    var html = cd.getData('text/html');
    var txt = cd.getData('text/plain');
    if (!html && !txt) {
      return;
    }
    e.preventDefault();
    this.insert(frag(html || plain(txt)));
    this._dirty = true;
    this._sync();
  };

  /**
   * 在光标处插入一段（HTML 字符串或节点 / 片段），插完光标落到内容之后。
   * @param {string|Node} node HTML 或节点
   * @returns {Editor} this
   */
  Editor.prototype.insert = function (node) {
    var r = this._caret();
    r.deleteContents();
    var piece = typeof node === 'string' ? frag(node) : node;
    var last = piece.nodeType === 11 ? piece.lastChild : piece;
    r.insertNode(piece);
    if (last) {
      var r2 = document.createRange();
      r2.setStartAfter(last);
      r2.collapse(true);
      var s = global.getSelection();
      s.removeAllRanges();
      s.addRange(r2);
    }
    this._sync();
    return this;
  };

  /**
   * 取值（净化过的 HTML）。
   * @returns {string} HTML
   */
  Editor.prototype.getValue = function () {
    var box = document.createElement('div');
    box.appendChild(frag(this.body.innerHTML));
    return box.innerHTML;
  };

  /**
   * 取纯文本。
   * @returns {string} 文字
   */
  Editor.prototype.getText = function () {
    return String(this.body.textContent || '');
  };

  /**
   * 设值。内容先过白名单，外部接口送进来的脏 HTML 进不了树上。
   * @param {string} v HTML
   * @param {boolean} [silent] 不校验也不发 change
   * @returns {Editor} this
   */
  Editor.prototype.setValue = function (v, silent) {
    var src = v == null ? '' : String(v);
    if (!silent && !emit(this, 'beforechange', { value: src })) {
      return this;
    }
    while (this.body.firstChild) {
      this.body.removeChild(this.body.firstChild);
    }
    this.body.appendChild(frag(src));
    // 内容换了，落在旧节点上的光标已经悬空；不挪走的话下一次插入会跑到文首去
    var s = global.getSelection ? global.getSelection() : null;
    if (s && s.rangeCount && this.body.contains(s.getRangeAt(0).startContainer)) {
      var r = document.createRange();
      r.selectNodeContents(this.body);
      r.collapse(false);
      s.removeAllRanges();
      s.addRange(r);
    }
    this._sync();
    if (!silent) {
      this._dirty = false;
      emit(this, 'change', { value: this.getValue(), source: 'set' });
    }
    return this;
  };

  /**
   * 必填校验。
   * @returns {{ok:boolean, msg:string}} 结果
   */
  Editor.prototype.validate = function () {
    if (this.opts.required && !this.getText().trim()) {
      var m = UI.msg ? UI.msg : function (k, oo, vs, fb) { return fb; };
      return { ok: false, msg: m('required', this.opts, null, '必填') };
    }
    return { ok: true, msg: '' };
  };

  /**
   * 设禁用（同时收起工具栏）。
   * @param {boolean} on 是否禁用
   * @returns {Editor} this
   */
  Editor.prototype.setDisabled = function (on) {
    var off = !!on;
    this.opts.disabled = off;
    this.host.classList.toggle('is-disabled', off);
    this.body.contentEditable = off || this.opts.readonly ? 'false' : 'true';
    return this;
  };

  /**
   * 复位到初始值。
   * @returns {Editor} this
   */
  Editor.prototype.reset = function () {
    return this.setValue(this._init, true);
  };

  /**
   * 聚焦。
   * @returns {Editor} this
   */
  Editor.prototype.focus = function () {
    this.body.focus();
    return this;
  };

  /**
   * 拆掉并还原宿主。
   * @returns {void}
   */
  Editor.prototype.destroy = function () {
    if (this._hintTimer) {
      global.clearTimeout(this._hintTimer);
      this._hintTimer = 0;
    }
    this.host.classList.remove('yr-editor', 'is-disabled');
    this.host.textContent = '';
    this.bar = null;
    this.body = null;
    this.pop = null;
    this.url = null;
    this.hint = null;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Editor.describe = function () {
    return [
      { name: 'value', type: 'string', required: false, desc: '初始 HTML，会先过白名单' },
      { name: 'placeholder', type: 'string', required: false, desc: '占位文字' },
      { name: 'tools', type: 'array', required: false, desc: '工具栏按钮：bold/italic/ul/ol/link' },
      { name: 'required', type: 'boolean', required: false, desc: '必填校验' },
      { name: 'readonly', type: 'boolean', required: false, desc: '只读' },
      { name: 'disabled', type: 'boolean', required: false, desc: '禁用' },
      { name: 'msg', type: 'object', required: false, desc: '校验文案覆盖 `{required}`' }
    ];
  };

  UI.define('editor', Editor, {
    title: '富文本',
    group: '表单',
    layout: { mode: 'flow', minW: 240, minH: 160, resizable: ['w', 'h'] },
    defs: {
      value: '', placeholder: '在这里写…', tools: ['bold', 'italic', 'ul', 'ol', 'link'],
      required: false, readonly: false, disabled: false
    },
    events: [{ key: 'change', label: '内容改变' }, { key: 'beforechange', label: '改前（可拦）' }, { key: 'link', label: '插入链接' }]
  });

  UI.selfTest.extend('editor: 白名单净化与列表切换', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var ed = new Editor(host, {});
    ed.setValue('<p onclick="x()">a<script>x()</script><a href="data:text/html,x">b</a></p>', true);
    var got = ed.getValue();
    ed.setValue('<p>c</p>', true);
    var p = host.querySelector('.yr-editor__body p');
    var r = document.createRange();
    r.selectNodeContents(p);
    var s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    ed._cmd('ul');
    var lis = host.querySelectorAll('.yr-editor__body li').length;
    ed.destroy();
    document.body.removeChild(host);
    var dirty = got.indexOf('script') >= 0 || got.indexOf('onclick') >= 0 || got.indexOf('data:') >= 0;
    if (dirty || lis !== 1) {
      throw new Error('富文本不对：' + got + ' / ' + lis);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
