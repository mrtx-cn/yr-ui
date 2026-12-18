/*!
 * yrui · util
 * @control     util
 * @name        工具库
 * @group       内核
 * @dep         core
 * @size-budget 9.5 0.4
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 公共工具：DOM 片段与转义、编号与字节格式化、事件派发、方向判定、内联 SVG 图标表。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var util = UI.util || (UI.util = {});

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  // ---------------------------------------------------------------------
  // 一、时间（全球化约定.md：只认 UTC，零时区机制）
  // 全部走 getUTC*，一旦用了 getHours() 就会把本机时区叠进来，
  // 海外机器上直接错——这是唯一的技术要点，换实现的人也照这条抄。
  // ---------------------------------------------------------------------

  /**
   * 时间戳格式化为 UTC 字符串。
   * @param {number} ts 毫秒时间戳
   * @param {string} [pattern] 格式串，支持 YYYY MM DD HH mm ss SSS
   * @returns {string} 默认 '2026-12-11 12:43:28 UTC'
   * @example
   * util.fmtUTC(Date.UTC(2026, 11, 11, 12, 43, 28)); // '2026-12-11 12:43:28 UTC'
   */
  util.fmtUTC = function (ts, pattern) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) {
      return '';
    }
    if (!pattern) {
      return util.fmtUTC(ts, 'YYYY-MM-DD HH:mm:ss') + ' UTC';
    }
    var map = {
      YYYY: String(d.getUTCFullYear()),
      MM: pad2(d.getUTCMonth() + 1),
      DD: pad2(d.getUTCDate()),
      HH: pad2(d.getUTCHours()),
      mm: pad2(d.getUTCMinutes()),
      ss: pad2(d.getUTCSeconds()),
      SSS: ('00' + d.getUTCMilliseconds()).slice(-3)
    };
    return pattern.replace(/YYYY|SSS|MM|DD|HH|mm|ss/g, function (tok) {
      return map[tok];
    });
  };

  /**
   * 字符串转时间戳，按 UTC 解释。
   * 只认带 Z 或带偏移量的 ISO 串；裸串 '2026-12-11 20:43:28' 返回 NaN，
   * 因为"裸串算哪个时区"是业务决策，框架不猜（见 扩展接口约定.md 第三节）。
   * @param {string|number} s 时间字符串或时间戳
   * @returns {number} 毫秒时间戳，无法解析返回 NaN
   */
  util.parseUTC = function (s) {
    if (typeof s === 'number') {
      return s;
    }
    if (typeof s !== 'string' || !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
      return NaN;
    }
    return Date.parse(s);
  };

  /**
   * 相对时间。
   * @param {number} deltaMs 差值（毫秒，正数表示过去）
   * @param {string} [lang] 语言，默认文档语言
   * @returns {string} 如 '3 小时前'
   */
  util.rel = function (deltaMs, lang) {
    var zh = !lang || lang.indexOf('zh') === 0;
    var abs = Math.abs(deltaMs);
    var sec = Math.floor(abs / 1000);
    var units = zh
      ? [[60, '秒'], [60, '分钟'], [24, '小时'], [30, '天'], [12, '个月'], [Infinity, '年']]
      : [[60, 'second'], [60, 'minute'], [24, 'hour'], [30, 'day'], [12, 'month'], [Infinity, 'year']];
    var val = sec;
    var name = units[0][1];
    for (var i = 0; i < units.length; i++) {
      name = units[i][1];
      if (val < units[i][0]) {
        break;
      }
      val = Math.floor(val / units[i][0]);
    }
    if (sec < 60) {
      val = sec;
      name = zh ? '秒' : 'second';
    }
    var suffix = zh ? '前' : ' ago';
    var unitText = zh ? name : name + (val > 1 ? 's' : '');
    return Math.round(val) + ' ' + unitText + suffix;
  };

  // ---------------------------------------------------------------------
  // 二、数字
  // ---------------------------------------------------------------------

  /**
   * 数字格式化，默认走 Intl.NumberFormat（不自己写千分位）。
   * @param {number} n 数字
   * @param {Object} [opts] Intl.NumberFormat 选项，另支持 opts.lang
   * @returns {string}
   */
  util.fmtNum = function (n, opts) {
    var o = opts || {};
    var lang = o.lang || (global.document ? document.documentElement.lang : '') || 'zh-CN';
    var intlOpts = {};
    var key;
    for (key in o) {
      if (Object.prototype.hasOwnProperty.call(o, key) && key !== 'lang') {
        intlOpts[key] = o[key];
      }
    }
    try {
      return new Intl.NumberFormat(lang, intlOpts).format(n);
    } catch (err) {
      return String(n);
    }
  };

  /**
   * 限幅。
   * @param {number} v 值
   * @param {number} min 下界
   * @param {number} max 上界
   * @returns {number}
   */
  util.clamp = function (v, min, max) {
    return v < min ? min : (v > max ? max : v);
  };

  /**
   * '12px' → 12。
   * @param {string|number} v 带单位的值
   * @returns {number} 数值，无法解析返回 0
   */
  util.px = function (v) {
    var n = parseFloat(v);
    return isNaN(n) ? 0 : n;
  };

  /**
   * 宽松转数字。
   * @param {*} v 任意值
   * @param {number} [def] 兜底值
   * @returns {number}
   */
  util.num = function (v, def) {
    var n = parseFloat(v);
    return isNaN(n) ? (def === undefined ? 0 : def) : n;
  };

  // ---------------------------------------------------------------------
  // 三、字符串与对象
  // ---------------------------------------------------------------------

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  /**
   * HTML 转义。框架的默认输出路径：任何要进 HTML 的外部数据先过它。
   * @param {*} s 任意值
   * @returns {string} 转义后的字符串
   */
  util.esc = function (s) {
    if (s === null || s === undefined) {
      return '';
    }
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ESC_MAP[ch];
    });
  };

  /**
   * 判断是否纯对象（不含数组、Date、类实例）。
   * @param {*} v 任意值
   * @returns {boolean}
   */
  util.isPlain = function (v) {
    if (!v || typeof v !== 'object') {
      return false;
    }
    var proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  };

  /**
   * 深合并。只合并纯对象，数组整体替换；不碰原型链。
   * @param {Object} target 目标（会被改）
   * @param {Object} source 来源
   * @returns {Object} target
   */
  util.deepMerge = function (target, source) {
    if (!util.isPlain(source)) {
      return target;
    }
    var key;
    for (key in source) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) {
        continue;
      }
      var sv = source[key];
      if (util.isPlain(sv) && util.isPlain(target[key])) {
        util.deepMerge(target[key], sv);
      } else if (Array.isArray(sv)) {
        target[key] = sv.slice();
      } else {
        target[key] = sv;
      }
    }
    return target;
  };

  var seq = 0;

  /**
   * 递增 id，给 aria-* 关联用（不用随机数：同一页面里可预测更好排查）。
   * @param {string} [prefix] 前缀
   * @returns {string} 如 'yr-7'
   */
  util.uid = function (prefix) {
    seq++;
    return (prefix || 'yr') + '-' + seq;
  };

  // ---------------------------------------------------------------------
  // 四、节奏控制
  // ---------------------------------------------------------------------

  /**
   * 防抖。
   * @param {Function} fn 回调
   * @param {number} [wait] 等待毫秒，默认 200
   * @returns {Function} 包装后的函数，带 cancel() / flush()
   */
  util.debounce = function (fn, wait) {
    var timer = null;
    var lastArgs = null;
    var delay = wait === undefined ? 200 : wait;
    function wrapped() {
      lastArgs = arguments;
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(function () {
        timer = null;
        fn.apply(null, lastArgs);
      }, delay);
    }
    wrapped.cancel = function () {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    wrapped.flush = function () {
      wrapped.cancel();
      if (lastArgs) {
        fn.apply(null, lastArgs);
      }
    };
    return wrapped;
  };

  /**
   * 节流（尾部补一次，保证最后一次输入不丢）。
   * @param {Function} fn 回调
   * @param {number} [wait] 间隔毫秒，默认 100
   * @returns {Function} 包装后的函数，带 cancel()
   */
  util.throttle = function (fn, wait) {
    var last = 0;
    var timer = null;
    var delay = wait === undefined ? 100 : wait;
    function wrapped() {
      var args = arguments;
      var now = Date.now();
      var left = delay - (now - last);
      if (left <= 0) {
        last = now;
        fn.apply(null, args);
        return;
      }
      if (!timer) {
        timer = setTimeout(function () {
          timer = null;
          last = Date.now();
          fn.apply(null, args);
        }, left);
      }
    }
    wrapped.cancel = function () {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    return wrapped;
  };

  // ---------------------------------------------------------------------
  // 五、方向（RTL）
  // 控件 CSS 一律逻辑属性，方向由浏览器自己镜像；但**由 JS 算出来的坐标**
  // 浏览器替不了——浮层该贴哪一边、拖拽落在前还是后、子菜单往哪边展开，
  // 都得自己问一句"我现在是哪一边"。这一节只提供这一句。
  // ---------------------------------------------------------------------

  /**
   * 元素当前是不是从右往左排版（RTL）。
   * 读计算后的 `direction`，所以子容器单独写 `dir="ltr"` 也认——这正是
   * "整页 RTL 里夹一段 LTR"必须正确的那条（见 `src\skin\rtl.css`）。
   * @param {Element|string} [el] 元素或选择器，默认文档根
   * @returns {boolean} 是 RTL 返回 true
   * @example
   * util.isRtl();        // 整页 <html dir="rtl"> 时为 true
   * util.isRtl('#card'); // 该元素实际生效的方向（含祖先）
   */
  util.isRtl = function (el) {
    var node = typeof el === 'string' ? document.querySelector(el) : el;
    if (!node) {
      node = global.document.documentElement;
    }
    var cs = global.getComputedStyle ? global.getComputedStyle(node) : null;
    var d = cs && cs.direction;
    // 没挂到文档上的元素量不出 direction（空串）：按文档根算，
    // 别因为在 RTL 页里造了个游离节点就当成 LTR。
    if (!d) {
      return util.isRtl(global.document.documentElement);
    }
    return d === 'rtl';
  };

  // ---------------------------------------------------------------------
  // 六、图标（内置 sprite，换图标集请替换 icon.get@1）
  // ---------------------------------------------------------------------
  var ICONS = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 8h.01"/>',
    warn: '<path d="M12 3l9 17H3z"/><path d="M12 9v5M12 17h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3' +
      'M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/>' +
      '<path d="M3 10h18M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    download: '<path d="M12 4v11M7 12l5 5 5-5M4 20h16"/>',
    truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/>' +
      '<circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14h2"/>'
  };

  /**
   * 取图标 SVG 内容（24×24，描边走 currentColor）。
   * @param {string} name 图标名
   * @returns {string} SVG 内部片段；未知名返回空串
   */
  util.icon = function (name) {
    return ICONS[name] || '';
  };

  /**
   * 造一个完整 svg 元素，供控件直接用。
   * @param {string} name 图标名
   * @param {string} [cls] 类名
   * @returns {SVGElement}
   */
  util.iconEl = function (name, cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) {
      svg.setAttribute('class', cls);
    }
    // 内置图标是常量字符串，不是外部数据，这里的 innerHTML 安全（安全基线 2.1）
    svg.innerHTML = ICONS[name] || ''; // yr-style-ok JS10 常量表，无外部数据
    return svg;
  };

  // ---------------------------------------------------------------------
  // 七、九扩展点默认实现（扩展接口约定.md 第二节）
  // 这里是唯一允许直接引用具体函数的表。
  // ---------------------------------------------------------------------

  UI._def('time.fmt@1', function (ms, opts) {
    return util.fmtUTC(ms, opts && opts.pattern);
  });

  UI._def('time.parse@1', function (s) {
    return util.parseUTC(s);
  });

  UI._def('time.rel@1', function (deltaMs, lang) {
    return util.rel(deltaMs, lang);
  });

  UI._def('num.fmt@1', function (n, opts) {
    return util.fmtNum(n, opts);
  });

  UI._def('i18n.load@1', function (lang) {
    if (global.__YRU_I18N__ && global.__YRU_I18N__[lang]) {
      return Promise.resolve(global.__YRU_I18N__[lang]);
    }
    var base = util.i18nBase || 'i18n/';
    return UI._defLoad(base + lang + '.json');
  });

  UI._def('i18n.miss@1', function (key) {
    return key;
  });

  UI._def('data.load@1', function (url, opts) {
    return UI._defLoad(url, opts);
  });

  UI._def('icon.get@1', function (name) {
    return util.icon(name);
  });

  UI._def('log@1', function (level, msg, data) {
    var text = '[YRUI] ' + msg;
    if (level === 'error' || level === 'warn') {
      var fn = console[level] || console.error;
      fn.call(console, text, data === undefined ? '' : data);
      return;
    }
    if (UI.debug) {
      console.debug(text, data === undefined ? '' : data);
    }
  });

  // responseType 白名单。写别的值按 json 处理，不让拼错的值静默变成文本。
  var RES_TYPES = ['json', 'text', 'blob', 'none'];

  /**
   * 默认取数实现：GET 一份 JSON。
   *
   * 第二参数是 `fetch` 的 init 子集（`method` / `headers` / `body` / `credentials` / `mode`），
   * 给表格的 `ajaxURL` 用——后端要 POST、要带 token 头时，不用各自再写一份 XHR。
   * `body` 给对象就按 JSON 提交并补 `Content-Type`；给字符串原样发。
   *
   * 另加四个 fetch 不原生支持的开关，给 `net` 那层做策略：
   * `timeout`（毫秒，到点 abort）、`signal`（外部取消信号，与 timeout 合并成一路）、
   * `responseType`（json / text / blob / none）、`withMeta`（连状态码与响应头一起回）。
   * 出错一律抛出带 `status` / `code` / `url` / `data` 的错误对象，`net` 据此决定重不重试。
   * @param {string} url 地址
   * @param {Object} [opts] 请求参数
   * @returns {Promise<*>} 解析后的数据；`withMeta` 为真时形状是 `{status,headers,data}`
   */
  UI._defLoad = function (url, opts) {
    if (global.location && global.location.protocol === 'file:') {
      return Promise.reject(new Error('[YRUI] file:// 下取不到 ' + url
        + '，请注入 __YRU_DATA__ 或替换 data.load@1'));
    }
    var o = opts || {};
    var init = { headers: { Accept: 'application/json' } };
    if (o.method) {
      init.method = String(o.method).toUpperCase();
    }
    if (o.headers) {
      init.headers = Object.assign(init.headers, o.headers);
    }
    if (o.body !== undefined && o.body !== null) {
      if (typeof o.body === 'string') {
        init.body = o.body;
      } else {
        init.body = JSON.stringify(o.body);
        // 只在自己补了 Content-Type 时才加，业务传了就不动它
        if (!init.headers['Content-Type'] && !init.headers['content-type']) {
          init.headers['Content-Type'] = 'application/json';
        }
      }
    }
    if (o.credentials) {
      init.credentials = o.credentials;
    }
    if (o.mode) {
      init.mode = o.mode;
    }

    var method = init.method || 'GET';
    var type = RES_TYPES.indexOf(o.responseType) >= 0 ? o.responseType : 'json';
    var ctrl = null;
    var timer = 0;
    var relay = null;
    var timedOut = false;

    // 超时与外部取消合成一路：自己造一个 controller，外部 signal 一响就转发给它。
    // 这样 net 层只要传 signal，换掉 data.load@1 的实现后也照样能取消。
    if (global.AbortController) {
      ctrl = new AbortController();
      init.signal = ctrl.signal;
      if (o.signal) {
        if (o.signal.aborted) {
          ctrl.abort();
        } else {
          relay = function () {
            ctrl.abort();
          };
          o.signal.addEventListener('abort', relay);
        }
      }
      if (o.timeout > 0) {
        timer = global.setTimeout(function () {
          timedOut = true;
          ctrl.abort();
        }, o.timeout);
      }
    }

    function stop() {
      if (timer) {
        global.clearTimeout(timer);
        timer = 0;
      }
      if (relay) {
        o.signal.removeEventListener('abort', relay);
        relay = null;
      }
    }

    function headObj(res) {
      var out = {};
      if (res && res.headers && res.headers.forEach) {
        res.headers.forEach(function (v, k) {
          out[k] = v;
        });
      }
      return out;
    }

    function fail(res, status, code, data) {
      var err = new Error('[YRUI] ' + (code === 'http' ? 'HTTP ' + status + '：' : '')
        + url);
      err.name = 'YRNetError';
      err.status = status;
      err.code = code;
      err.url = url;
      err.method = method;
      err.headers = headObj(res);
      if (data !== undefined) {
        err.data = data;
      }
      return err;
    }

    function pack(res, data) {
      if (!o.withMeta) {
        return data;
      }
      return { status: res ? res.status : 0, headers: headObj(res), data: data };
    }

    /**
     * 按 responseType 解包；空体一律给 null（204 与 304 都没有体）。
     * @param {Response} res 响应
     * @returns {Promise<*>} 解出来的数据
     */
    function body(res) {
      if (type === 'none' || res.status === 204 || res.status === 304) {
        return Promise.resolve(null);
      }
      if (type === 'blob') {
        return res.blob();
      }
      if (type === 'text') {
        return res.text();
      }
      return res.text().then(function (raw) {
        if (!raw) {
          return null;
        }
        try {
          return JSON.parse(raw);
        } catch (err) {
          throw fail(res, res.status, 'parse', raw);
        }
      });
    }

    return fetch(url, init).then(function (res) {
      stop();
      if (!res.ok) {
        var handled;
        if (o.errorBody) {
          // 后端的错误体通常是 {code,msg}，读出来塞进 err.data，业务提示能直接用
          handled = res.text().then(function (raw) {
            var data = raw || '';
            if (data) {
              try {
                data = JSON.parse(data);
              } catch (err) {
                // 不是 JSON 就留原文，照样给业务看
              }
            }
            throw fail(res, res.status, 'http', data);
          });
          return handled;
        }
        throw fail(res, res.status, 'http');
      }
      return body(res).then(function (data) {
        return pack(res, data);
      });
    }, function (err) {
      stop();
      if (err && err.name === 'YRNetError') {
        throw err;
      }
      if (err && err.name === 'AbortError') {
        throw fail(null, 0, timedOut ? 'timeout' : 'abort');
      }
      throw fail(null, 0, 'network', err);
    });
  };

  // ---------------------------------------------------------------------
  // 八、剪贴板
  // 这个壳里浏览器那套经常被拒：file:// 与 chrome-extension:// 都不算安全上下文，
  // navigator.clipboard.writeText 会直接抛。所以顺序是 nw 自带 → 浏览器 → textarea 老路。
  // 全仓只此一份，控件里别再各写一套（JSON 编辑器和编辑器代码抽屉都调这里）。
  // ---------------------------------------------------------------------

  /**
   * 把一段文本写进系统剪贴板。
   * 三层兜底，谁成谁算：nw.Clipboard → navigator.clipboard.writeText → textarea + execCommand。
   * @param {string} text 要写进去的原文
   * @param {Function} [cb] 回回调，参数是成不成；不给就不管结果
   * @returns {void}
   */
  UI.copy = function (text, cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    var s = text == null ? '' : String(text);
    var nwClip = global.nw && global.nw.Clipboard;
    if (nwClip) {
      try {
        nwClip.get().set(s, 'text');
        done(true);
        return;
      } catch (e) {
        // 落回浏览器那套
      }
    }
    var nav = global.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      nav.clipboard.writeText(s).then(function () {
        done(true);
      }, function () {
        done(util.copyOld(s));
      });
      return;
    }
    done(util.copyOld(s));
  };

  /**
   * 老路复制：借一个屏幕外的 textarea 走 execCommand。
   * 只给 UI.copy 兜底用，外面别直接调。
   * @param {string} text 原文
   * @returns {boolean} 成不成
   */
  util.copyOld = function (text) {
    var d = global.document;
    if (!d || !d.body) {
      return false;
    }
    var ta = d.createElement('textarea');
    var ok = false;
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    d.body.appendChild(ta);
    ta.select();
    try {
      ok = d.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    d.body.removeChild(ta);
    return ok;
  };

  // ---------------------------------------------------------------------
  // 九、自检
  // ---------------------------------------------------------------------

  UI.selfTest.extend('util: fmtUTC 固定样本（2026-12-11 12:43:28 UTC）', function () {
    var got = UI.ext('time.fmt@1')(Date.UTC(2026, 11, 11, 12, 43, 28));
    if (got !== '2026-12-11 12:43:28 UTC') {
      throw new Error('得到 ' + got);
    }
  });

  UI.selfTest.extend('util: parseUTC 拒绝裸串', function () {
    if (!isNaN(UI.ext('time.parse@1')('2026-12-11 20:43:28'))) {
      throw new Error('裸串被当成了合法时间，时区归属不该由框架猜');
    }
  });

  UI.selfTest.extend('util: esc 转义五个字符', function () {
    if (UI.util.esc('<a href="x">&\'</a>') !== '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;') {
      throw new Error('转义结果不对');
    }
  });

  UI.selfTest.extend('util: copy 是个函数，且空值不炸', function () {
    if (typeof UI.copy !== 'function') {
      throw new Error('UI.copy 不在');
    }
    // 空值只该安静地走一遍，不该抛
    UI.copy('');
  });

  UI.selfTest.extend('util: 扩展点替换与恢复', function () {
    var before = UI.ext('time.fmt@1')(0);
    UI.extend('time.fmt@1', function () {
      return 'X';
    });
    if (UI.ext('time.fmt@1')(0) !== 'X') {
      throw new Error('替换未生效');
    }
    UI.extend('time.fmt@1', null);
    if (UI.ext('time.fmt@1')(0) !== before) {
      throw new Error('恢复默认失败');
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
