/*!
 * yrui · print
 * @control     print
 * @name        打印与套打
 * @group       桌面
 * @dep         core, util, skin
 * @size-budget 9 1.6
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 打印不是控件：没有宿主、没有常驻 DOM，只是"把一份文档交给打印机"。两条铁律：
//   1. 不开新窗口——GeckoView 壳里 window.open 会把当前页换掉（docs\参考资料与来源.md），
//      一律用隐藏 iframe 承载，打完留着复用。
//   2. 打印帧里不写内联脚本——srcdoc 继承宿主 CSP，内联脚本会被拦；纸面排版只能靠 <style>。
// 套打（预印刷票据）按 mm 绝对定位，物理坐标钉死 direction:ltr，不随 RTL 镜像。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  /**
   * 屏幕 px 与毫米的换算。96 dpi 是 CSS 的约定值，不读设备真实 dpi——
   * 预览只求比例对，求绝对准确要看打印对话框里的纸。
   * @type {number}
   */
  var MMPX = 96 / 25.4;

  // 纸型：单位 mm，值为 [宽, 高]（竖放）。键名小写，传进来时统一转小写再查。
  var PRESETS = {
    a3: [297, 420],
    a4: [210, 297],
    a5: [148, 210],
    b5: [176, 250],
    letter: [216, 279],
    legal: [216, 356],
    fp241: [241, 93],
    fp241x140: [241, 140],
    receipt80: [72, 200]
  };

  var DEFAULTS = {
    paper: 'a4',
    size: null,
    margin: '12mm',
    landscape: false,
    title: '',
    footer: '',
    inline: 'key',
    offset: null,
    zoom: 0,
    autoPrint: true
  };

  // 压进克隆件的内联样式。投影、圆角、动画在纸上没有意义，压了反而把纸张版面撑乱。
  // 边框只压宽与型，不压色：宿主页没定义边框时计算值是 `currentColor`，
  // 一压上去表格线就跟着文字色变（强调列会打出蓝框），纸面统一用基线里的 #333 更干净。
  var PAINT = [
    'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style',
    'line-height', 'letter-spacing', 'text-align', 'text-decoration-line', 'vertical-align',
    'white-space', 'display', 'list-style-type',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left'
  ];

  var BASE = [
    ':root{direction:ltr;color-scheme:light}',
    'html,body{margin:0;padding:0;background:#fff;color:#000}',
    'body{font:10.5pt/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans SC",sans-serif;',
    '-webkit-print-color-adjust:exact;print-color-adjust:exact}',
    'h1{font-size:18pt}h2{font-size:15pt}h3{font-size:12.5pt}',
    'h1,h2,h3{break-after:avoid;margin:0 0 6pt}',
    'p{margin:0 0 6pt}',
    'table{inline-size:100%;border-collapse:collapse}',
    'th,td{border:.5pt solid #333;padding:3pt 4pt;text-align:start;vertical-align:top}',
    'th{background:#f0f0f0;font-weight:600}',
    'thead{display:table-header-group}tfoot{display:table-footer-group}',
    'tr,img,svg{break-inside:avoid}',
    '.yr-print__page{break-after:page}.yr-print__page:last-child{break-after:auto}',
    '.yr-print__foot{position:fixed;inset-block-end:8mm;inset-inline-start:0;inline-size:100%;',
    'text-align:center;font-size:8.5pt;color:#555}',
    '.yr-print__sheet{position:relative;inline-size:100%;block-size:100%;overflow:hidden}',
    '.yr-print__abs{position:absolute;margin:0;padding:0;line-height:1.25}'
  ].join('\n');

  var CFG = {};
  var LISTENERS = {};
  var KEY;
  for (KEY in DEFAULTS) {
    if (Object.prototype.hasOwnProperty.call(DEFAULTS, KEY)) {
      CFG[KEY] = DEFAULTS[KEY];
    }
  }

  var print = UI.print || (UI.print = {});
  var frameEl = null;
  var pvEl = null;
  var pvEsc = null;
  var PV = null;
  var seq = 0;

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function mmOr(v) {
    if (v === null || v === undefined) {
      return '0';
    }
    return typeof v === 'number' ? v + 'mm' : String(v);
  }

  /**
   * 派发内部事件。非控件没有宿主元素，所以不走 UI.emit（与 net 同一套口径）。
   * @param {string} name 事件名
   * @param {Object} data 载荷
   * @returns {boolean} 是否未被拦下；`beforeprint` 的回调返回 false 即中止本次打印
   */
  function fire(name, data) {
    var list = LISTENERS[name];
    if (!list || !list.length) {
      return true;
    }
    for (var i = 0; i < list.length; i++) {
      try {
        if (list[i](data) === false) {
          return false;
        }
      } catch (e) {
        // 订阅者自己的异常不打断打印流程，否则一个写错的回调能让整页打不出来
        continue;
      }
    }
    return true;
  }

  /**
   * 摊平选项：默认值 → 全局配置 → 本次调用，后者盖前者。
   * @param {Object} [opts] 本次选项
   * @returns {Object} 归一化后的选项
   */
  function norm(opts) {
    var p = {};
    var k;
    for (k in CFG) {
      if (has(CFG, k)) {
        p[k] = CFG[k];
      }
    }
    if (opts) {
      for (k in opts) {
        if (has(opts, k)) {
          p[k] = opts[k];
        }
      }
    }
    var off = p.offset || {};
    p.offset = { x: num(off.x), y: num(off.y) };
    return p;
  }

  /**
   * 纸张的实际宽高（mm）。`landscape` 交换长短边，`size` 直接给 `[宽, 高]` 优先于纸型名。
   * @param {Object} p 选项
   * @returns {{w:number,h:number}} 宽高（mm）
   */
  function dims(p) {
    var s = p.size || PRESETS[String(p.paper).toLowerCase()] || PRESETS.a4;
    var w = num(s[0]);
    var h = num(s[1]);
    if (p.landscape) {
      var t = w;
      w = h;
      h = t;
    }
    return { w: w, h: h };
  }

  /**
   * 页边距 CSS 值。三种写法都收：数字（按 mm）、字符串（原样）、`{t,r,b,l}` 四边。
   * @param {*} m 边距
   * @returns {string} CSS 值
   */
  function marginCss(m) {
    if (m && typeof m === 'object') {
      var t = m.t !== undefined ? m.t : m.top;
      var r = m.r !== undefined ? m.r : m.right;
      var b = m.b !== undefined ? m.b : m.bottom;
      var l = m.l !== undefined ? m.l : m.left;
      return [mmOr(t), mmOr(r), mmOr(b), mmOr(l)].join(' ');
    }
    return mmOr(m);
  }

  /**
   * 纸面样式：`@page` 加一套打印基线。单拿这一份去拼自己的文档也行。
   * @param {Object} [opts] 选项（纸型、边距、横竖）
   * @returns {string} CSS 文本
   */
  print.page = function (opts) {
    var p = norm(opts);
    var d = dims(p);
    return '@page{size:' + d.w + 'mm ' + d.h + 'mm;margin:' + marginCss(p.margin) + '}\n' + BASE;
  };

  /**
   * 拼整份打印文档。`whole` 为真时调用方给的就是完整文档，这里不再套壳。
   * @param {Object} p 选项
   * @param {string} body 正文 HTML
   * @param {string} [extra] 追加样式
   * @returns {string} 完整文档
   */
  function doc(p, body, extra) {
    var lang = (document.documentElement && document.documentElement.lang) || 'zh-CN';
    var foot = p.footer ? '<div class="yr-print__foot">' + UI.util.esc(p.footer) + '</div>' : '';
    return '<!DOCTYPE html><html lang="' + lang + '"><head><meta charset="utf-8">' +
      '<title>' + UI.util.esc(p.title || document.title || '') + '</title>' +
      '<style>' + print.page(p) + (extra ? '\n' + extra : '') + '</style>' +
      '</head><body>' + body + foot + '</body></html>';
  }

  /**
   * 取（或建）复用的打印帧。用完不销毁：建 iframe 比写内容贵得多，
   * 连打十张报表时复用一个帧能省掉十次文档冷启动。
   * @returns {Element} iframe
   */
  function frame() {
    if (frameEl && frameEl.parentNode) {
      return frameEl;
    }
    frameEl = UI.el('iframe', { class: 'yr-print__frame', title: '打印', 'aria-hidden': 'true' });
    document.body.appendChild(frameEl);
    return frameEl;
  }

  /**
   * 把文档写进打印帧，等它排完版再交给打印机。
   * 同步调用 print() 会打到空白页——iframe 的 load 之后还得让出一拍给布局与字体。
   * @param {Object} p 选项
   * @param {string} html 完整文档
   * @returns {Promise<Window|null>} 子文档 window；被 beforeprint 拦下时为 null
   */
  function deliver(p, html) {
    var f = frame();
    return new Promise(function (resolve, reject) {
      var settled = false;
      function onLoad() {
        if (settled) {
          return;
        }
        settled = true;
        f.removeEventListener('load', onLoad);
        var win = f.contentWindow;
        setTimeout(function () {
          if (!fire('beforeprint', { win: win, opts: p })) {
            resolve(null);
            return;
          }
          if (p.autoPrint) {
            try {
              win.addEventListener('afterprint', function () {
                fire('afterprint', { win: win });
              }, { once: true });
              win.focus();
              win.print();
            } catch (e) {
              fire('error', { error: e });
              reject(e);
              return;
            }
          }
          fire('print', { win: win });
          resolve(win);
        }, 0);
      }
      f.addEventListener('load', onLoad);
      // 内容来自调用方给定或本层自拼，不经 innerHTML；srcdoc 是把整份文档交给子文档的唯一正路
      // 末尾拼个序号，保证同内容重复打印也会触发 load（srcdoc 赋同值不触发）
      f.srcdoc = html + '<!--' + (++seq) + '-->'; // yr-style-ok JS13 打印文档整份交给子文档，不是往宿主页插 HTML
    });
  }

  /**
   * 这两个值压上去等于把纸面基线抹掉：宿主页的表格单元格边框/内边距多是 0，
   * 原样压过来整张表就挤成一团、边框全没。纸面基线自带 `.5pt` 边框与 `3pt 4pt` 内边距，
   * 这里放过 0 与 none，让基线兜住——真要无边框，用 `inline:'off'` 或自己在片段里写样式。
   * @param {string} prop CSS 属性名
   * @param {string} v 计算值
   * @returns {boolean} 是否跳过
   */
  function skipZero(prop, v) {
    if (prop.indexOf('border-') === 0) {
      return v === 'none' || v === '0px';
    }
    return prop.indexOf('padding-') === 0 && v === '0px';
  }

  /**
   * 把计算样式压到克隆件上。浏览器打印不带页面的样式表，不压就会打出一堆无样式字符。
   * @param {Element} src 源节点
   * @param {Element} dst 克隆节点
   * @param {string} mode `key`（默认，压打印相关项）/ `all`（全量，含定位，慎用）
   * @returns {void}
   */
  function paint(src, dst, mode) {
    var cs = global.getComputedStyle ? global.getComputedStyle(src) : null;
    if (cs) {
      var i;
      if (mode === 'all') {
        for (i = 0; i < cs.length; i++) {
          dst.style.setProperty(cs[i], cs.getPropertyValue(cs[i]));
        }
      } else {
        for (i = 0; i < PAINT.length; i++) {
          var v = cs.getPropertyValue(PAINT[i]);
          if (v && !skipZero(PAINT[i], v)) {
            dst.style.setProperty(PAINT[i], v);
          }
        }
      }
    }
    var a = src.children || [];
    var b = dst.children || [];
    for (var j = 0; j < a.length && j < b.length; j++) {
      paint(a[j], b[j], mode);
    }
  }

  /**
   * 节点 → 正文 HTML。外层包一层，避免多根节点被文档 body 打散。
   * @param {Element|string} node 节点或选择器
   * @param {Object} p 选项
   * @returns {string} 正文
   */
  function elBody(node, p) {
    var src = typeof node === 'string' ? UI.$(node) : node;
    if (!src || !src.cloneNode) {
      throw new Error('[YRUI] print.el 找不到要打印的节点');
    }
    var copy = src.cloneNode(true);
    if (p.inline !== 'off') {
      paint(src, copy, p.inline);
    }
    var wrap = document.createElement('div');
    wrap.className = 'yr-print__src';
    wrap.appendChild(copy);
    return wrap.outerHTML;
  }

  /**
   * 套打正文：每个字段一个绝对定位块，定位规则按序号生成在 `<style>` 里。
   * 不用内联 style 属性——那是 CSP 的麻烦，也过不了风格门禁。
   * @param {Object} p 选项
   * @param {Object} o 套打选项（`items` / `offset`）
   * @returns {{body:string,css:string}} 正文与样式
   */
  function sheetBody(p, o) {
    var items = o.items || [];
    var cls = 'yr-print__s' + (++seq);
    var body = ['<div class="yr-print__sheet">'];
    var css = [];
    var off = o.offset || p.offset || {};
    if (off.x || off.y) {
      css.push('.yr-print__sheet{inset-inline-start:' + num(off.x) + 'mm;inset-block-start:' +
        num(off.y) + 'mm}');
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i] || {};
      var k = cls + i;
      css.push('.' + k + '{inset-inline-start:' + num(it.x) + 'mm;inset-block-start:' +
        num(it.y) + 'mm;' +
        (it.w ? 'inline-size:' + num(it.w) + 'mm;' : '') +
        (it.size ? 'font-size:' + num(it.size) + 'pt;' : '') +
        (it.bold ? 'font-weight:600;' : '') +
        (it.align ? 'text-align:' + it.align + ';' : '') +
        (it.wrap === false ? 'white-space:nowrap;' : '') + '}');
      body.push('<div class="yr-print__abs ' + k + '">' +
        (it.html !== null && it.html !== undefined ? String(it.html) : UI.util.esc(it.text)) +
        '</div>');
    }
    body.push('</div>');
    return { body: body.join(''), css: css.join('\n') };
  }

  // ---------------------------------------------------------------------
  // 一、对外四件：配置、事件、打印、套打
  // ---------------------------------------------------------------------

  /**
   * 改全局默认。只写要改的键。
   * @param {Object} next 新默认
   * @returns {Object} print
   */
  print.configure = function (next) {
    if (next) {
      for (var k in next) {
        if (has(next, k)) {
          CFG[k] = next[k];
        }
      }
    }
    return print;
  };

  /**
   * 取当前默认快照（给的是拷贝，改它不影响实际配置）。
   * @returns {Object} 默认值
   */
  print.state = function () {
    return clone(CFG);
  };

  /**
   * 订阅打印事件。`beforeprint` 返回 false 中止本次；`afterprint` 不保证每台机器都来
   * （部分内核不打这个事件），需要确定时机就在 `print` 之后自己收尾。
   * @param {string} name beforeprint / print / afterprint / error
   * @param {Function} fn 回调
   * @returns {Object} print
   */
  print.on = function (name, fn) {
    if (typeof fn !== 'function') {
      return print;
    }
    (LISTENERS[name] || (LISTENERS[name] = [])).push(fn);
    return print;
  };

  /**
   * 退订。不传 fn 就清空该事件的全部订阅。
   * @param {string} name 事件名
   * @param {Function} [fn] 要退的回调
   * @returns {Object} print
   */
  print.off = function (name, fn) {
    if (!fn) {
      delete LISTENERS[name];
      return print;
    }
    var list = LISTENERS[name] || [];
    var i = list.indexOf(fn);
    if (i >= 0) {
      list.splice(i, 1);
    }
    return print;
  };

  /**
   * 打印节点。默认把计算样式压进克隆件，所以 `grid` 这类靠 CSS 类吃饭的组件也能直接打。
   * @param {Element|string} node 节点或选择器
   * @param {Object} [opts] 选项：纸型、边距、横竖、页脚、`inline`（`key`/`all`/`off`）
   * @returns {Promise<Window|null>} 子文档 window
   * @example
   * YR.UI.print.el('#report', { paper: 'a5', landscape: true, footer: '兴山县 · 内部资料' });
   */
  print.el = function (node, opts) {
    var p = norm(opts);
    return deliver(p, doc(p, elBody(node, p)));
  };

  /**
   * 打印一段 HTML 片段。片段里不要写内联脚本（srcdoc 继承宿主 CSP，会被拦）。
   * 传整份 `<!DOCTYPE html>` 文档时原样交付，不再套壳。
   * @param {string} html 片段或完整文档
   * @param {Object} [opts] 选项
   * @returns {Promise<Window|null>} 子文档 window
   */
  print.html = function (html, opts) {
    var p = norm(opts);
    var s = html === null || html === undefined ? '' : String(html);
    var whole = /<html[\s>]/i.test(s);
    return deliver(p, whole ? s : doc(p, s));
  };

  /**
   * 套打：在预印刷纸上按 mm 定点填字段（票据、快递单、证明）。
   * 打印机进纸有偏差时用 `offset` 整体平移，别去逐个改坐标。
   * @param {Object} opts `{paper, offset:{x,y}, items:[{text|html,x,y,w,size,bold,align,wrap}]}`
   * @returns {Promise<Window|null>} 子文档 window
   * @example
   * YR.UI.print.sheet({
   *   paper: 'fp241x140',
   *   offset: { x: 0.8, y: -0.5 },
   *   items: [{ text: '宜昌亚荣软件开发有限公司', x: 8, y: 6, size: 10.5, bold: true }]
   * });
   */
  print.sheet = function (opts) {
    var p = norm(opts);
    var built = sheetBody(p, opts || {});
    return deliver(p, doc(p, built.body, built.css));
  };

  // ---------------------------------------------------------------------
  // 二、屏幕预演
  // ---------------------------------------------------------------------

  /**
   * 按纸型与新内容重放一次打印。预演里点"打印"走的就是这里。
   * @returns {Promise<Window|null>} 子文档 window
   */
  function replay() {
    if (!PV) {
      return Promise.resolve(null);
    }
    if (PV.what === 'sheet') {
      return print.sheet(PV.opts);
    }
    if (PV.what === 'el') {
      return print.el(PV.src, PV.opts);
    }
    return print.html(PV.src, PV.opts);
  }

  /**
   * 组装预演文档（不打印）。
   * @param {string} what `html` / `el` / `sheet`
   * @param {*} src 内容来源
   * @param {Object} opts 选项
   * @returns {string} 完整文档
   */
  function compose(what, src, opts) {
    var p = norm(opts);
    if (what === 'sheet') {
      var built = sheetBody(p, src || {});
      return doc(p, built.body, built.css);
    }
    if (what === 'el') {
      return doc(p, elBody(src, p));
    }
    var s = src === null || src === undefined ? '' : String(src);
    return /<html[\s>]/i.test(s) ? s : doc(p, s);
  }

  /**
   * 关掉预演浮层。
   * @returns {void}
   */
  function closePv() {
    if (pvEsc) {
      document.removeEventListener('keydown', pvEsc);
      pvEsc = null;
    }
    if (pvEl && pvEl.parentNode) {
      pvEl.parentNode.removeChild(pvEl);
    }
    pvEl = null;
  }

  /**
   * 屏幕预演：屏幕宽是纸宽的近两倍，直接按 1:1 摆出来只能看见一角，
   * 所以按容器可见区自动缩一档；内容本身仍按真实纸宽排版，比例与打印一致。
   * @param {string} what `html` / `el` / `sheet`
   * @param {*} src 内容来源（`sheet` 时是套打选项本身）
   * @param {Object} [opts] 选项；`zoom` 给 0 表示按容器自动算
   * @returns {Element} 浮层根节点
   */
  print.preview = function (what, src, opts) {
    var p = norm(opts);
    var d = dims(p);
    var paperW = d.w * MMPX;
    var paperH = d.h * MMPX;
    var f = UI.el('iframe', { class: 'yr-print__pv-frame', title: '打印预览', tabindex: '-1' });
    f.style.inlineSize = paperW + 'px';
    f.style.blockSize = paperH + 'px';
    var paper = UI.el('div', { class: 'yr-print__pv-paper' }, f);
    var body = UI.el('div', { class: 'yr-print__pv-body' }, paper);
    var label = '预览 · ' + String(p.paper).toUpperCase() + ' ' + d.w + '×' + d.h + 'mm' +
      (p.landscape ? ' 横' : '');
    var main = UI.el('button', { class: 'yr-print__btn yr-print__btn--main', type: 'button', text: '打印' });
    var shut = UI.el('button', { class: 'yr-print__btn', type: 'button', text: '关闭' });
    var bar = UI.el('div', { class: 'yr-print__pv-bar' },
      [UI.el('span', { class: 'yr-print__pv-title', text: label }), main, shut]);
    pvEl = UI.el('div', { class: 'yr-print__pv', role: 'dialog', 'aria-modal': 'true' }, [bar, body]);
    document.body.appendChild(pvEl);
    PV = { what: what, src: src, opts: opts };

    var zoom = p.zoom > 0 ? p.zoom : 1;
    if (!(p.zoom > 0)) {
      var roomW = body.clientWidth - 32;
      var roomH = body.clientHeight - 32;
      zoom = Math.min(1, roomW / paperW, roomH / paperH);
    }
    f.style.transform = 'scale(' + zoom + ')';
    paper.style.inlineSize = (paperW * zoom) + 'px';
    paper.style.blockSize = (paperH * zoom) + 'px';
    // 预演帧只显示不打印，内容与本层打印走同一个 compose，所见即所印
    f.srcdoc = compose(what, src, opts); // yr-style-ok JS13 预演帧内容由本层 compose 产出，不来自用户输入

    main.addEventListener('click', function () {
      replay();
    });
    shut.addEventListener('click', closePv);
    pvEl.addEventListener('click', function (e) {
      if (e.target === pvEl) {
        closePv();
      }
    });
    pvEsc = function (e) {
      if (e.key === 'Escape') {
        closePv();
      }
    };
    document.addEventListener('keydown', pvEsc);
    return pvEl;
  };

  /**
   * 拆掉复用的打印帧与预演浮层。页面卸载时不用管，浏览器会一起收。
   * @returns {Object} print
   */
  print.close = function () {
    if (frameEl && frameEl.parentNode) {
      frameEl.parentNode.removeChild(frameEl);
    }
    frameEl = null;
    closePv();
    PV = null;
    return print;
  };

  /**
   * 能力探测。壳里真机是否弹得出打印面板，只能实测——这一项给业务一个先问再做的机会。
   * @returns {Object} `{ srcdoc, print, mmPerPx }`
   */
  print.probe = function () {
    var f = document.createElement('iframe');
    return {
      srcdoc: 'srcdoc' in f,
      print: typeof global.print === 'function',
      mmPerPx: MMPX
    };
  };

  UI.selfTest.extend('print: 纸型、边距与套打定位', function () {
    var cssText = print.page({ paper: 'a5', margin: { t: 10, r: 8, b: 10, l: 8 } });
    var land = print.page({ paper: 'a4', landscape: true });
    var state = print.state();
    if (cssText.indexOf('@page{size:148mm 210mm;margin:10mm 8mm 10mm 8mm}') !== 0) {
      throw new Error('@page 不对：' + cssText.split('\n')[0]);
    }
    if (land.indexOf('size:297mm 210mm') < 0) {
      throw new Error('横版没换长短边：' + land.split('\n')[0]);
    }
    if (state.paper !== 'a4' || state.autoPrint !== true) {
      throw new Error('默认快照不对：' + JSON.stringify(state));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);