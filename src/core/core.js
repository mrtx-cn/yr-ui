/*!
 * yrui · core
 * @control     core
 * @name        内核
 * @group       内核
 * @dep
 * @size-budget 13 3
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 内核：控件注册与实例查找、声明式初始化、令牌读取、DOM 与主题的公共入口。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  // 版本号唯一真源是 tools\pack.config.json 的 version；这里必须与它逐字一致，
  // tools\check-size.ps1 会拿源码、配置、dist\manifest.json 三处对比，不一致直接判红。
  // 曾经这里停在 0.1.0、配置已经是 0.2.0-dev，升级后浏览器缓存不会刷新
  // （分片 URL 带 ?v=<version>），会出现旧 JS 配新页面，而且报错时版本号还是假的。
  UI.version = '0.2.0-dev';

  // ---------------------------------------------------------------------
  // 一、扩展点（扩展接口约定.md 第一节）
  // 默认实现由 util.js 用 UI._def() 注入，本文件不写任何具体实现，
  // 这样"框架内部只能经 ext() 取实现"这条纪律在源码层面就成立。
  // ---------------------------------------------------------------------
  var DEF = Object.create(null);
  var OVR = new Map();

  /**
   * 注册默认实现。仅框架内部使用（util.js / 未来的控件）。
   * @param {string} id 扩展点 id，含 @n 版本后缀
   * @param {Function} fn 默认实现
   */
  UI._def = function (id, fn) {
    DEF[id] = fn;
  };

  /**
   * 替换或恢复扩展点实现。
   * @param {string} id 白名单内的扩展点 id
   * @param {Function|null} fn 替换实现；传 null 恢复默认
   * @returns {Object} YR.UI，便于链式调用
   * @throws {Error} id 不在白名单时抛错，不静默失效
   * @example
   * YR.UI.extend('time.fmt@1', function (ms) { return new Date(ms).toISOString(); });
   */
  UI.extend = function (id, fn) {
    if (!(id in DEF)) {
      throw new Error('[YRUI] 未知扩展点：' + id);
    }
    if (fn === null || fn === undefined) {
      OVR.delete(id);
    } else if (typeof fn === 'function') {
      OVR.set(id, fn);
    } else {
      throw new TypeError('[YRUI] 扩展点实现必须是函数或 null：' + id);
    }
    return UI;
  };

  /**
   * 取扩展点当前实现。框架内部唯一取用入口，禁止直调默认实现。
   * @param {string} id 扩展点 id
   * @returns {Function} 替换实现或默认实现
   */
  UI.ext = function (id) {
    var fn = OVR.get(id) || DEF[id];
    if (typeof fn !== 'function') {
      throw new Error('[YRUI] 扩展点未注册：' + id);
    }
    return fn;
  };

  // ---------------------------------------------------------------------
  // 二、DOM
  // 不做选择器引擎（不抄 Sizzle），浏览器原生够用。
  // ---------------------------------------------------------------------

  /**
   * querySelector 包装。
   * @param {string} sel CSS 选择器
   * @param {Element|Document} [root] 查找根，默认 document
   * @returns {Element|null}
   */
  UI.$ = function (sel, root) {
    return (root || document).querySelector(sel);
  };

  /**
   * querySelectorAll 包装，返回真数组（可直接 forEach / map）。
   * @param {string} sel CSS 选择器
   * @param {Element|Document} [root] 查找根，默认 document
   * @returns {Element[]}
   */
  UI.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  /**
   * 建节点。
   * 文本一律走 textContent，不接受 html 选项——这是安全基线里的默认输出路径，
   * 想插富文本必须自己去净化，框架不给这个口子。
   * @param {string} tag 标签名
   * @param {Object} [attrs] 属性表。class/text/style(对象)/其余走 setAttribute
   * @param {Array|Node|string} [children] 子节点
   * @returns {Element}
   * @example
   * YR.UI.el('button', { class: 'yr-btn', text: '确定' });
   */
  UI.el = function (tag, attrs, children) {
    var node = document.createElement(tag);
    var key;
    if (attrs) {
      for (key in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, key)) {
          continue;
        }
        var val = attrs[key];
        if (val === null || val === undefined || val === false) {
          continue;
        }
        if (key === 'class' || key === 'className') {
          node.className = val;
        } else if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'style' && typeof val === 'object') {
          for (var prop in val) {
            if (Object.prototype.hasOwnProperty.call(val, prop)) {
              node.style.setProperty(prop, val[prop]);
            }
          }
        } else {
          node.setAttribute(key, val === true ? '' : String(val));
        }
      }
    }
    appendChildren(node, children);
    return node;
  };

  /**
   * 受保护的样式属性：位置、尺寸、层叠这三类归 `layout` 与画布管。
   * 只在这里定义一份，`UI.page` 渲染与编辑器属性面板都查它，别处不要再抄。
   * @type {Array<string>}
   */
  UI.STYLE_LOCKED = ['position', 'inset', 'left', 'top', 'right', 'bottom',
    'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
    'transform', 'z-index'];

  /**
   * 样式键归一成 CSS 属性名（`setProperty` 只认 kebab，不认 camelCase）。
   * @param {string} k 键名
   * @returns {string} kebab 键名
   */
  UI.cssName = function (k) {
    return String(k).replace(/[A-Z]/g, function (m) {
      return '-' + m.toLowerCase();
    });
  };

  /**
   * 把一份内联样式写到元素上。
   * 这是"摆得出布局、摆不出精确外观"时唯一能落手的地方，所以只挡真正会跟 layout 打架的那几条，
   * 其余照写；颜色字号也允许，但约定优先用 `--yr-*` 令牌（见 `docs\编辑器适配约定.md`）。
   * @param {Element} el 元素
   * @param {Object} style `{ 属性: 值 }`，键 kebab 或 camelCase 都认
   * @param {Array<string>} [prev] 上一次写上去的键；给了就先擦掉再写，免得删掉的项还赖着
   * @returns {Array<string>} 这次真正写上去的 CSS 属性名
   * @example
   * YR.UI.style(el, { borderRadius: '6px', '--tb': '4px' });
   */
  UI.style = function (el, style, prev) {
    if (prev && prev.length) {
      prev.forEach(function (n) {
        el.style.removeProperty(n);
      });
    }
    var keys = [];
    if (!style || typeof style !== 'object') {
      return keys;
    }
    for (var k in style) {
      if (!Object.prototype.hasOwnProperty.call(style, k)) {
        continue;
      }
      var name = UI.cssName(k);
      var v = style[k];
      if (v === null || v === undefined || v === '') {
        continue;
      }
      if (UI.STYLE_LOCKED.indexOf(name) >= 0) {
        UI.ext('log@1')('warn', '内联样式里的 ' + name + ' 归 layout 管，已忽略', el);
        continue;
      }
      el.style.setProperty(name, String(v));
      keys.push(name);
    }
    return keys;
  };

  /**
   * 递归追加子节点。字符串按文本处理，不用 innerHTML。
   * @param {Element} node 父节点
   * @param {Array|Node|string} [children] 子节点
   */
  function appendChildren(node, children) {
    if (children === null || children === undefined) {
      return;
    }
    if (Array.isArray(children)) {
      for (var i = 0; i < children.length; i++) {
        appendChildren(node, children[i]);
      }
      return;
    }
    if (typeof children === 'string' || typeof children === 'number') {
      node.appendChild(document.createTextNode(String(children)));
      return;
    }
    if (children.nodeType) {
      node.appendChild(children);
    }
  }

  // ---------------------------------------------------------------------
  // 三、事件
  // 每个监听配一个 AbortController：解绑只需 abort()，不会漏掉 passive/capture
  // 组合，也不用记第三个参数到底是什么。
  // ---------------------------------------------------------------------
  var EVENTS = new WeakMap();
  var SEQ = 0;

  /**
   * 绑定事件。
   * @param {EventTarget} el 目标
   * @param {string} type 事件名
   * @param {Function} fn 处理函数
   * @param {Object|boolean} [opts] 同 addEventListener 第三参数
   * @returns {Function} 解绑函数（幂等）
   */
  UI.on = function (el, type, fn, opts) {
    var ctrl = new AbortController();
    var options = opts && typeof opts === 'object' ? Object.assign({}, opts) : (opts ? { capture: true } : {});
    options.signal = ctrl.signal;
    el.addEventListener(type, fn, options);

    var map = EVENTS.get(el);
    if (!map) {
      map = new Map();
      EVENTS.set(el, map);
    }
    // key 里带序号：同一 type+capture 绑第二次时不能把第一条的记录顶掉，
    // 否则 off 只撤得掉后一条，前一条变成谁都管不着的野监听
    var key = type + '|' + (options.capture ? '1' : '0') + '|' + (++SEQ);
    map.set(key, ctrl);

    return function () {
      ctrl.abort();
      var m = EVENTS.get(el);
      if (m) {
        m.delete(key);
      }
    };
  };

  /**
   * 解绑事件。
   * @param {EventTarget} el 目标
   * @param {string} type 事件名
   * @param {boolean} [capture] 是否捕获阶段（须与绑定时一致）
   * @returns {void}
   */
  UI.off = function (el, type, capture) {
    var map = EVENTS.get(el);
    if (!map) {
      return;
    }
    // 一个 type+capture 可能绑过好几个（同一控件同一事件挂了两个处理函数很常见），
    // 所以要全部撤掉，不能只撤最后一个——按 key 只存一个 ctrl 的写法会漏。
    var prefix = type + '|' + (capture ? '1' : '0') + '|';
    map.forEach(function (ctrl, key) {
      if (key.indexOf(prefix) === 0) {
        ctrl.abort();
        map.delete(key);
      }
    });
  };

  /**
   * 解绑某元素上的全部监听。destroy() 里用它一把清干净。
   * @param {EventTarget} el 目标
   * @returns {void}
   */
  UI.offAll = function (el) {
    var map = EVENTS.get(el);
    if (!map) {
      return;
    }
    map.forEach(function (ctrl) {
      ctrl.abort();
    });
    map.clear();
  };

  /**
   * 发一个 `yr:<type>` 事件。
   *
   * 控件的事件分发原来各写各的：有的把载荷塞进 `detail.data`、有的平铺进 `detail`，
   * cancelable 有的按 `before` 前缀猜、有的写死一个名字，返回值有 true/false 也有 undefined。
   * 这里只统一"怎么发"——detail 的形状由调用方决定，行为与返回值口径一并固定：
   * 返回 `true` 表示没被 `preventDefault` 拦下。
   *
   * @param {EventTarget} el 派发目标
   * @param {string} type 事件名，不带 `yr:` 前缀
   * @param {Object} [detail] 载荷（原样塞进 event.detail）
   * @param {boolean} [cancelable] 是否可被拦下
   * @returns {boolean} 未被拦下返回 true
   */
  UI.emit = function (el, type, detail, cancelable) {
    var ev = new CustomEvent('yr:' + type, {
      detail: detail || {},
      bubbles: true,
      cancelable: !!cancelable
    });
    el.dispatchEvent(ev);
    return !ev.defaultPrevented;
  };

  // ---------------------------------------------------------------------
  // 四、时序
  // ---------------------------------------------------------------------

  /**
   * DOM 就绪。已就绪时走微任务，保证不会同步回调打乱调用栈。
   * @param {Function} fn 回调
   * @returns {void}
   */
  UI.ready = function (fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        fn();
      }, { once: true });
    } else {
      UI.nextTick(fn);
    }
  };

  /**
   * 微任务。
   * @param {Function} fn 回调
   * @returns {Promise<void>}
   */
  UI.nextTick = function (fn) {
    return Promise.resolve().then(fn);
  };

  var rafQueue = [];
  var rafPending = false;

  /**
   * 合帧。同一帧内多次调用只触发一次回调，滚动与拖拽必须用它，
   * 否则 1000 行表格的滚动会把主线程打满（见 性能基线.md）。
   * @param {Function} fn 回调，同帧合并
   * @returns {void}
   */
  UI.raf = function (fn) {
    rafQueue.push(fn);
    if (rafPending) {
      return;
    }
    rafPending = true;
    requestAnimationFrame(function () {
      var list = rafQueue;
      rafQueue = [];
      rafPending = false;
      for (var i = 0; i < list.length; i++) {
        list[i]();
      }
    });
  };

  // ---------------------------------------------------------------------
  // 五、令牌读取
  // 读一次 getComputedStyle 约 0.1ms，但表格每行都读就会爆，所以带缓存。
  // 主题/缩放变化时由 skin.js 调 UI.token.clear() 失效。
  // ---------------------------------------------------------------------
  var tokenCache = new Map();

  /**
   * 读 `--yr-*` 令牌值。
   * @param {string} name 令牌名，可写 '--yr-color-accent' 或 'color-accent'
   * @param {Element} [el] 从哪个元素读，默认 :root
   * @returns {string} 去空白后的值；未定义返回空串
   */
  UI.token = function (name, el) {
    var key = (name.indexOf('--') === 0 ? name : '--yr-' + name);
    var cached = tokenCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    var raw = getComputedStyle(el || document.documentElement).getPropertyValue(key);
    var val = (raw || '').trim();
    tokenCache.set(key, val);
    return val;
  };

  /**
   * 清空令牌缓存。换主题、改 --fscale 后必须调，否则读到旧值。
   * @returns {void}
   */
  UI.token.clear = function () {
    tokenCache.clear();
  };

  // ---------------------------------------------------------------------
  // 六、控件注册与声明式初始化
  // ---------------------------------------------------------------------
  var REGISTRY = new Map();
  var INSTANCES = new WeakMap();
  var METAS = new Map();
  // 已经给 mount 包过登记的构造器原型，重复 define 同一个 id 也只包一次
  var WRAPPED = new WeakSet();

  /**
   * 注册控件构造器。控件文件自己调用，core 不反过来依赖控件。
   * @param {string} id 控件 id，等于文件名
   * @param {Function} ctor 构造器，建议带静态 describe()
   * @param {Object} [meta] 编辑器元数据（title / group / icon / container / layout / slots / events / defs），形状见 `UI.meta`
   * @returns {Function} ctor
   */
  UI.define = function (id, ctor, meta) {
    // 没写 update 的控件，按"拆了再按新配置建一次"给一个默认增量（`编辑器适配约定.md` 第四节）。
    // 控件自己写了 update（shell 的窗口清单、dialog 的就地改）就用它的，这里不覆盖。
    if (ctor && ctor.prototype && !ctor.prototype.update &&
        typeof ctor.prototype.mount === 'function' && typeof ctor.prototype.destroy === 'function') {
      /**
       * 按新配置更新控件。默认实现走 `UI.renew`（拆了按合并后的配置重建），
       * 宿主、实例、焦点都留住；控件自己写了 update 的用自己那份，这里不覆盖。
       * @param {Object} next 新选项，只写要改的键
       * @returns {Object} 控件实例（还是它自己）
       */
      ctor.prototype.update = function (next) {
        return UI.renew(this, next);
      };
    }
    REGISTRY.set(id, ctor);
    if (meta) {
      METAS.set(id, meta);
    }
    UI[id] = ctor;
    wrapRegister(ctor);
    return ctor;
  };

  /**
   * 给控件的 mount 包一层"宿主 → 实例"登记。
   * 控件各写各的构造函数、没有共同基类，所以包 mount（每个控件都必然有它）而不是包 new。
   * 声明式扫描与页面 schema 本来就会登记，这一步补的是程序化 `new UI.input('#x')` 那条路：
   * 不登记的话 `UI.instanceOf(el)` 查不到实例，容器类控件（form）就没法按宿主认字段。
   * @param {Function} ctor 控件构造器
   * @returns {void}
   */
  function wrapRegister(ctor) {
    var proto = ctor && ctor.prototype;
    if (!proto || typeof proto.mount !== 'function' || WRAPPED.has(proto)) {
      return;
    }
    WRAPPED.add(proto);
    var orig = proto.mount;
    proto.mount = function () {
      var out = orig.apply(this, arguments);
      if (this.host && this.host.nodeType === 1) {
        INSTANCES.set(this.host, this);
      }
      return out;
    };
  }

  /**
   * 取已注册控件。
   * @param {string} id 控件 id
   * @returns {Function|undefined}
   */
  UI.get = function (id) {
    return REGISTRY.get(id);
  };

  /**
   * 取已注册的全部控件 id，按注册顺序。
   * @returns {Array<string>} id 清单
   */
  UI.ids = function () {
    return Array.from(REGISTRY.keys());
  };

  // describe() 里写的粗类型 → 编辑器认的七种（`编辑器适配约定.md` 第三节）。
  // list / enum / color 原样透传：它们各自要求现成的候选值与取值格式，面板据此选控件。
  // array 与 object 一律当 json：光看类型分不出"字符串列表"还是"列定义"，宁可给编辑器
  // 一个 JSON 编辑器，也不猜成 list 猜错。function 同理——存不进 JSON，编辑器只读不写。
  var META_TYPE = {
    string: 'string', number: 'number', boolean: 'boolean',
    list: 'list', enum: 'enum', color: 'color',
    array: 'json', object: 'json', function: 'json'
  };
  var META_ZERO = { string: '', number: 0, boolean: false, enum: '', color: '', list: null, json: null };

  /**
   * 从 describe() 的描述里截一个短标题：取第一个逗号 / 顿号 / 斜杠 / 括号之前的一段。
   * 想精修就在 describe() 里直接给 `label`，优先级更高。
   * @param {string} desc 描述
   * @param {string} key 属性名，描述为空时兜底
   * @returns {string} 短标题
   */
  function labelOf(desc, key) {
    var s = String(desc || '').split(/[，,、/（(]/)[0].trim();
    return s || key;
  }

  /**
   * 取一个控件的编辑器元数据。
   * 纯函数：不读 DOM、不看实例状态——属性面板 100% 由它生成（`编辑器适配约定.md` 8.2）。
   * `props` 取自 `describe()`；`default` 优先用注册时声明的 `defs`，没声明就按类型给零值，
   * 并把 `defaultFrom` 记成 `type`：编辑器据此提示"默认值未声明"，而不是静默塞一个假默认值。
   * @param {string} id 控件 id
   * @returns {Object|null} `{id,title,group,icon,container,layout,props,slots,events}`，未注册返回 null
   */
  UI.meta = function (id) {
    var ctor = REGISTRY.get(id);
    if (!ctor) {
      return null;
    }
    var m = METAS.get(id) || {};
    var defs = m.defs || {};
    var list = typeof ctor.describe === 'function' ? (ctor.describe() || []) : [];
    var props = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var t = META_TYPE[p.type] || 'json';
      var declared = Object.prototype.hasOwnProperty.call(defs, p.name);
      var one = {
        key: p.name,
        label: p.label || labelOf(p.desc, p.name),
        type: t,
        default: declared ? defs[p.name] : META_ZERO[t],
        defaultFrom: declared ? 'declared' : 'type',
        required: !!p.required,
        desc: p.desc || '',
        // enum / list 的候选值必须现在就带出来：面板不许运行时再去问控件
        // （`编辑器适配约定.md` 第三节"不允许运行时才去查"）
        options: p.options || null
      };
      // 数值范围与单位有就带上，没有就不留空键，免得面板要为 undefined 分支
      if (typeof p.min === 'number') { one.min = p.min; }
      if (typeof p.max === 'number') { one.max = p.max; }
      if (p.unit) { one.unit = p.unit; }
      props.push(one);
    }
    return {
      id: id,
      title: m.title || id,
      group: m.group || '未分组',
      icon: m.icon || '',
      container: m.container === true,
      layout: m.layout || { mode: 'flow', minW: 80, minH: 32, resizable: ['w', 'h'] },
      props: props,
      slots: m.slots ? m.slots.slice() : [],
      events: m.events ? m.events.slice() : []
    };
  };

  /**
   * 全部控件的元数据（给编辑器一次性拉清单）。
   * @returns {Array<Object>} 元数据清单
   */
  UI.metas = function () {
    var out = [];
    UI.ids().forEach(function (id) {
      out.push(UI.meta(id));
    });
    return out;
  };

  /**
   * 取某元素上挂的控件实例。
   * @param {Element} el 宿主元素
   * @returns {Object|undefined}
   */
  UI.instanceOf = function (el) {
    return INSTANCES.get(el);
  };

  // ---------------------------------------------------------------------
  // 六之一、增量更新（`编辑器适配约定.md` 第四节）
  // 控件只要 mount / destroy 幂等，就能靠"拆了按新配置再建一次"拿到 update；
  // 想更省的自己写 update，core 只在注册时补缺，不覆盖已有实现。
  // ---------------------------------------------------------------------

  /**
   * 记下控件内部的焦点位置：宿主到焦点元素的下标路径 + 输入框选区。
   * 路径只认元素下标，结构一变就自己在还原时放弃——宁可别聚焦，也别聚焦到错的地方。
   * @param {Element} host 宿主
   * @returns {Object|null} 快照
   */
  function focusSnap(host) {
    var doc = global.document;
    var a = doc && doc.activeElement;
    if (!a || a === host || !host.contains(a)) {
      return null;
    }
    var path = [];
    var cur = a;
    while (cur && cur !== host) {
      if (!cur.parentNode) {
        return null;
      }
      path.unshift(Array.prototype.indexOf.call(cur.parentNode.children, cur));
      cur = cur.parentNode;
    }
    var snap = { path: path, tag: a.tagName };
    // 光标位置也要还回去：只把焦点抢回来、光标跳到行首，一样算丢
    if (typeof a.selectionStart === 'number') {
      snap.sel = [a.selectionStart, a.selectionEnd];
    }
    return snap;
  }

  /**
   * 按快照把焦点与选区还回去。
   * @param {Element} host 宿主
   * @param {Object|null} snap 快照
   * @returns {boolean} 还原成功返回 true
   */
  function focusBack(host, snap) {
    if (!snap) {
      return false;
    }
    var el = host;
    for (var i = 0; i < snap.path.length; i++) {
      el = el.children[snap.path[i]];
      if (!el) {
        return false;
      }
    }
    if (el.tagName !== snap.tag || typeof el.focus !== 'function') {
      return false;
    }
    el.focus();
    if (snap.sel && typeof el.setSelectionRange === 'function') {
      try {
        el.setSelectionRange(snap.sel[0], snap.sel[1]);
      }
      catch (e) {
        // number / color 这类输入框不支持选区，忽略
      }
    }
    return true;
  }

  /**
   * 按新配置更新一个控件：合并选项 → 重挂 → 焦点与当前值都留住。
   * 三条保证：宿主元素与实例引用不变（`UI.instanceOf(host)` 仍是它）、
   * 更新期间不发 `change`（不然编辑器改属性会被自己的回调再改一遍）、
   * 焦点在控件内且结构没变时，焦点与光标位置原样还原。
   * @param {Object} inst 控件实例
   * @param {Object} next 新选项（只写要改的键）
   * @returns {Object} 传进来的实例
   * @example
   * var box = new YR.UI.input('#host', { placeholder: '客户' });
   * YR.UI.renew(box, { placeholder: '客户名称', required: true });
   */
  UI.renew = function (inst, next) {
    if (!inst) {
      return inst;
    }
    // 菜单、对话框这类"自己挂到 body 上"的控件没有宿主，照样能按新配置重建
    var host = inst.host || null;
    var snap = host ? focusSnap(host) : null;
    var patch = Object.assign({}, next || {});
    // 没显式改 value 就沿用当下的值：改个占位文字把用户手里的输入打回初值，是最烦人的那种"顺带损坏"
    if (!('value' in patch) && typeof inst.getValue === 'function') {
      try {
        patch.value = inst.getValue();
      }
      catch (e) {
        // 读不出来的控件（还没挂载等）就不带值
      }
    }
    var quiet = true;
    /**
     * 更新窗口内把 change 掐掉，别让"改属性"变成一次业务变更。
     * @param {Event} ev 事件
     * @returns {void}
     */
    function mute(ev) {
      if (quiet) {
        ev.stopImmediatePropagation();
      }
    }
    var ctor = inst.constructor;
    // 选项字段各控件叫法不一（`opts` 与 `o`），谁在就合谁，别逼 18 个文件改名
    var bagKey = inst.opts ? 'opts' : (inst.o ? 'o' : null);
    var merged = Object.assign({}, (bagKey ? inst[bagKey] : null) || {}, patch);
    if (host) {
      host.addEventListener('yr:change', mute, true);
    }
    try {
      if (typeof inst.destroy === 'function') {
        inst.destroy();
      }
      // 重新走一遍构造，而不是只调 mount：好几个控件是"mount 建骨架 + 构造里再填一次"
      // （pagebar 的 render、layout 的 setPanes、tree 的 render），只调 mount 会留下一副空架子
      if (host) {
        ctor.call(inst, host, merged);
      }
      else {
        ctor.call(inst, merged);
      }
    }
    finally {
      quiet = false;
      if (host) {
        host.removeEventListener('yr:change', mute, true);
      }
    }
    focusBack(host, snap);
    return inst;
  };

  /**
   * 扫描并初始化 `data-yr` 声明式节点（组包规范 3.3）。
   * data-yr-options 只接受 JSON 字面量，解析失败记错误并跳过该节点，绝不 eval。
   * @param {Element|Document} [root] 扫描范围，默认 document
   * @returns {number} 成功初始化的节点数
   */
  UI.scan = function (root) {
    var nodes = UI.$$('[data-yr]', root || document);
    var done = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var id = el.getAttribute('data-yr');
      var ctor = REGISTRY.get(id);
      if (!ctor) {
        UI.ext('log@1')('warn', '控件未加载，跳过声明式节点：' + id, el);
        continue;
      }
      var opts = {};
      var raw = el.getAttribute('data-yr-options');
      if (raw) {
        try {
          opts = JSON.parse(raw);
        } catch (err) {
          UI.ext('log@1')('error', 'data-yr-options 不是合法 JSON：' + id, err);
          continue;
        }
      }
      var inst = new ctor(el, opts);
      INSTANCES.set(el, inst);
      done++;
    }
    return done;
  };

  // ---------------------------------------------------------------------
  // 六之二、页面 schema 解释器（M4 / E0，契约见 docs\编辑器适配约定.md 第五节）
  // ---------------------------------------------------------------------

  /**
   * 按页面 schema 渲染控件树。
   * 只认 `id` / `type` / `props` / `children` 四个字段，`props` 原样交给控件构造器——
   * 解释器不认识任何控件的私有属性，加控件不用改这里。
   * 不带 `type` 的节点是纯分组容器，子节点按顺序排进去；带 `type` 的节点还挂着子节点时，
   * 只记一条告警并忽略：容器插槽属于 E1，不在这里假装支持嵌套。
   * @param {Object|Array<Object>} tree 页面根节点（或节点数组）
   * @param {Element|string} host 挂载点元素或选择器
   * @returns {Promise<{el: Element, nodes: Array<Object>, destroy: Function}>} 渲染句柄
   * @example
   * YR.UI.page({ children: [{ type: 'input', props: { label: '客户' } }] }, '#main');
   */
  UI.page = function (tree, host) {
    var box = typeof host === 'string' ? UI.$(host) : host;
    if (!box) {
      return Promise.reject(new Error('[YRUI] page 找不到挂载点'));
    }
    var roots = Array.isArray(tree) ? tree : (tree ? [tree] : []);
    var seen = new Set();
    var need = [];

    /**
     * 先扫一遍：把没加载的控件攒起来，一次 require 掉，并顺手查 id 重复。
     * @param {Array<Object>} list 节点数组
     * @returns {void}
     */
    function collect(list) {
      for (var i = 0; i < list.length; i++) {
        var node = list[i];
        if (!node) { continue; }
        if (node.id) {
          if (seen.has(node.id)) {
            UI.ext('log@1')('warn', 'page schema 节点 id 重复：' + node.id);
          }
          seen.add(node.id);
        }
        if (node.type && !REGISTRY.get(node.type) && need.indexOf(node.type) < 0) {
          need.push(node.type);
        }
        if (node.children && node.children.length) {
          collect(node.children);
        }
      }
    }
    collect(roots);

    return (need.length ? UI.require(need) : Promise.resolve()).then(function () {
      var made = [];

      /**
       * 把控件节点的孩子按各自声明的 slot 分派到槽里。逐个落而不是按槽分组：
       * 同一槽里的先后顺序就是 schema 里的顺序，分组会打乱它。
       * @param {Array<Object>} list 子节点
       * @param {Object} inst 父控件的实例
       * @param {Element} hostEl 父控件宿主（只在告警里用）
       * @returns {void}
       */
      function split(list, inst, hostEl) {
        var miss = 0;
        for (var i = 0; i < list.length; i++) {
          var kid = list[i];
          if (!kid) { continue; }
          var slotEl = kid.slot && typeof inst.slot === 'function' ? inst.slot(kid.slot) : null;
          if (slotEl) {
            draw([kid], slotEl);
          } else {
            miss++;
            UI.ext('log@1')('warn', '容器插槽对不上：' + (kid.type || '分组') +
              ' 的 slot=' + (kid.slot || '没写'), hostEl);
          }
        }
        if (miss) {
          UI.ext('log@1')('warn', '有 ' + miss + ' 个子节点没落进槽，已跳过', hostEl);
        }
      }

      /**
       * 逐节点渲染。分组节点自己就是个 div；控件节点的 el 直接交给构造器当宿主，
       * 这样生成出来的 DOM 与手工 `new` 完全一致（E0 的判据）。
       * @param {Array<Object>} list 节点数组
       * @param {Element} parent 父元素
       * @returns {void}
       */
      function draw(list, parent) {
        for (var i = 0; i < list.length; i++) {
          var node = list[i];
          if (!node) { continue; }
          var el = document.createElement('div');
          // 控件节点的 div 不挂自己的类：它要完完全全等于手工 new 出来那个宿主，
          // 多一个 class 就等于渲染结果与直接 new 不一致（E0 判据）
          if (node.id) { el.setAttribute('data-yr-id', String(node.id)); }
          // 节点自带 layout 就先把尺寸落到宿主上，再让控件挂上去量。
          // 表格、分页条这类控件是"mount 时就按宿主宽度算列宽"的，晚一步设宽就是零宽。
          if (node.layout && typeof node.layout.w === 'number') {
            el.style.width = node.layout.w + 'px';
            el.style.height = node.layout.h + 'px';
            if (typeof node.layout.x === 'number') {
              el.style.left = node.layout.x + 'px';
              el.style.top = node.layout.y + 'px';
            }
          }
          if (node.style) {
            // 记下这次写上去的键：下次改样式要先擦旧的，不然删掉的那几条会赖着不走
            el.__yrStyleKeys = UI.style(el, node.style);
          }
          parent.appendChild(el);
          var rec = { id: node.id, type: node.type, el: el, inst: null };
          made.push(rec);
          var kids = node.children || [];
          if (!node.type) {
            el.className = 'yr-node yr-node--group';
          } else {
            var ctor = REGISTRY.get(node.type);
            if (!ctor) {
              throw new Error('[YRUI] page 渲染失败，控件未注册：' + node.type);
            }
            rec.inst = new ctor(el, node.props || {});
            INSTANCES.set(el, rec.inst);
            if (kids.length) {
              // 控件节点的孩子各自写 slot 指名落哪个槽（见 docs 第五节）：
              // 槽由控件自己给（slot(key) 返回元素），给不出就不硬塞——塞了也看不见
              split(kids, rec.inst, el);
              kids = [];
            }
          }
          if (kids.length) {
            draw(kids, el);
          }
        }
      }
      draw(roots, box);

      return {
        el: box,
        nodes: made,
        destroy: function () {
          // 逆序销毁：先清子节点的实例与监听，再删父节点，避免中间态里子控件访问已删的宿主
          for (var i = made.length - 1; i >= 0; i--) {
            var one = made[i];
            if (one.inst && typeof one.inst.destroy === 'function') {
              one.inst.destroy();
            }
            INSTANCES.delete(one.el);
            if (one.el.parentNode) {
              one.el.parentNode.removeChild(one.el);
            }
          }
          made.length = 0;
        }
      };
    });
  };

  // ---------------------------------------------------------------------
  // 七、分批加载器（组包规范 13.3 / 13.8）
  // 只从 manifest.json 读路径，不允许业务直连分片地址。
  // ---------------------------------------------------------------------
  var LOADED = new Set();
  var PENDING = new Map();
  var INLINED = new Set(['core', 'util', 'skin']);
  var MANIFEST = null;
  var CFG = { base: '', manifest: 'manifest.json', concurrency: 4, anim: '' };

  (function detectBase() {
    var cur = document.currentScript;
    if (cur && cur.src) {
      CFG.base = cur.src.replace(/[^/]*$/, '');
    }
  })();

  /**
   * 读清单。file:// 下读不到 JSON 文件，走注水版（测试与数据.md 双通路）。
   * @returns {Promise<Object>} manifest 对象
   */
  function loadManifest() {
    if (MANIFEST) {
      return Promise.resolve(MANIFEST);
    }
    if (global.__YRU_MANIFEST__) {
      MANIFEST = global.__YRU_MANIFEST__;
      return Promise.resolve(MANIFEST);
    }
    return UI.ext('data.load@1')(CFG.base + CFG.manifest).then(function (mf) {
      MANIFEST = mf;
      return mf;
    });
  }

  /**
   * 注入一个 <link>。CSS 先到是硬要求：先出裸元素再"跳"成有样式，比慢一点更难看。
   * @param {string} id 控件 id
   * @param {Object} chunk 清单里的分片项
   * @returns {Promise<void>}
   */
  function injectCSS(id, chunk) {
    if (!chunk.css) {
      return Promise.resolve();
    }
    if (document.querySelector('link[data-yrui-ctl="' + id + '"]')) {
      return Promise.resolve();
    }
    return injectOnce('link', {
      rel: 'stylesheet',
      href: CFG.base + chunk.css + '?v=' + (chunk.cssVer || '')
    }, id, 'data-yrui-ctl');
  }

  /**
   * 注入一个 <script>。用动态标签而不是 fetch+eval：CSP 允许，file:// 也能用。
   * @param {string} id 控件 id
   * @param {Object} chunk 清单里的分片项
   * @returns {Promise<void>}
   */
  function injectJS(id, chunk) {
    if (!chunk.js) {
      return Promise.resolve();
    }
    return injectOnce('script', {
      src: CFG.base + chunk.js + '?v=' + (chunk.ver || '')
    }, id, 'data-yrui-ctl');
  }

  /**
   * 注入单个资源，失败重试一次（组包规范 13.3）。
   * @param {string} tag 标签名
   * @param {Object} attrs 属性
   * @param {string} id 归属控件 id
   * @param {string} markAttr 幂等标记属性名
   * @returns {Promise<void>}
   */
  function injectOnce(tag, attrs, id, markAttr) {
    var url = attrs.src || attrs.href;
    function attempt(left) {
      return new Promise(function (resolve, reject) {
        var node = document.createElement(tag);
        var key;
        for (key in attrs) {
          if (Object.prototype.hasOwnProperty.call(attrs, key)) {
            node.setAttribute(key, attrs[key]);
          }
        }
        node.setAttribute(markAttr, id);
        node.onload = function () {
          resolve();
        };
        node.onerror = function () {
          node.remove();
          if (left > 0) {
            attempt(left - 1).then(resolve, reject);
            return;
          }
          reject(loadError(id, url, tag));
        };
        (tag === 'link' ? document.head : document.head).appendChild(node);
      });
    }
    return attempt(1);
  }

  /**
   * 造一个带上下文的加载错误。静默吞掉会让用户面对空白桌面（13.7）。
   * @param {string} id 控件 id
   * @param {string} url 失败地址
   * @param {string} kind 资源类型
   * @returns {Error}
   */
  function loadError(id, url, kind) {
    var err = new Error('[YRUI] ' + kind + ' 加载失败：' + id + ' → ' + url);
    err.id = id;
    err.url = url;
    err.status = 0;
    return err;
  }

  /**
   * 加载单个控件：先补齐依赖，再 CSS，再 JS。
   * @param {string} id 控件 id
   * @returns {Promise<void>}
   */
  function loadOne(id) {
    if (LOADED.has(id) || INLINED.has(id)) {
      LOADED.add(id);
      return Promise.resolve();
    }
    if (PENDING.has(id)) {
      return PENDING.get(id);
    }
    var task = loadManifest().then(function (mf) {
      var list = mf.chunks || [];
      var chunk = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          chunk = list[i];
          break;
        }
      }
      if (!chunk) {
        throw loadError(id, CFG.manifest, 'manifest');
      }
      var deps = chunk.dep || [];
      return deps.reduce(function (chain, dep) {
        return chain.then(function () {
          return loadOne(dep);
        });
      }, Promise.resolve()).then(function () {
        return injectCSS(id, chunk);
      }).then(function () {
        return injectJS(id, chunk);
      });
    }).then(function () {
      LOADED.add(id);
    });
    PENDING.set(id, task);
    var cleanup = function () {
      PENDING.delete(id);
    };
    task.then(cleanup, cleanup);
    return task;
  }

  /**
   * 按需加载控件。自动补依赖；已加载的立即 resolve，不发请求。
   * @param {string|string[]} ids 控件 id 或 id 数组
   * @returns {Promise<void[]>}
   * @example
   * await YR.UI.require('grid');
   * await YR.UI.require(['grid', 'tree']);
   */
  UI.require = function (ids) {
    var list = Array.isArray(ids) ? ids : [ids];
    var queue = list.slice();
    var results = [];
    // 并发上限 4：再多会跟首屏关键资源抢带宽
    function next() {
      if (!queue.length) {
        return Promise.resolve();
      }
      var batch = queue.splice(0, CFG.concurrency);
      return Promise.all(batch.map(loadOne)).then(function (r) {
        results = results.concat(r);
        return next();
      });
    }
    return next().then(function () {
      return results;
    });
  };

  /**
   * 配置加载器。只在打包产物目录与源码目录不一致时才需要调。
   * 必须定义在 UI.require 之后——挂属性要求宿主先存在。
   * @param {{base?: string, manifest?: string}} opts 配置
   * @returns {void}
   */
  UI.require.config = function (opts) {
    if (opts.base !== undefined) {
      CFG.base = opts.base;
    }
    if (opts.manifest !== undefined) {
      CFG.manifest = opts.manifest;
    }
    MANIFEST = null;
  };

  /**
   * 加载清单里的全部分片，等价于引 yrui.all.min.js。
   * @returns {Promise<void[]>}
   */
  UI.require.all = function () {
    return loadManifest().then(function (mf) {
      var ids = (mf.chunks || []).map(function (c) {
        return c.id;
      });
      return UI.require(ids);
    });
  };

  // ---------------------------------------------------------------------
  // 七之二、装饰动效（P2，组包规范 12.3）
  // ---------------------------------------------------------------------
  var ANIM_ON = false;
  var ANIM_TOLD = false;

  /**
   * 系统的"减少动态效果"开关。
   * @returns {boolean} 用户要求减少动效时返回 true
   */
  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * 空闲时执行。首帧之后再做，P2 就不该跟首屏抢线程。
   * @param {Function} fn 回调
   * @returns {void}
   */
  function idle(fn) {
    if (typeof global.requestIdleCallback === 'function') {
      global.requestIdleCallback(fn);
      return;
    }
    setTimeout(fn, 200);
  }

  /**
   * 注入动效样式表。已经在页上的不再插第二份。
   * @returns {void}
   */
  function injectAnim() {
    if (document.querySelector('link[data-yr-anim]')) {
      return;
    }
    var node = document.createElement('link');
    node.rel = 'stylesheet';
    node.href = CFG.anim;
    node.setAttribute('data-yr-anim', '1');
    document.head.appendChild(node);
  }

  /**
   * 走日志扩展点记一条，扩展点不在时静默。
   * `log@1` 的默认实现在 `util.js`（core 是最小包，不保证 util 已进包），
   * 直接 `UI.ext('log@1')(...)` 在没有 util 的页面上会抛"扩展点未注册"，
   * 一条日志把功能带崩是最不该发生的事故。
   * @param {string} level 级别
   * @param {string} msg 文案
   * @param {*} [data] 附加上下文
   * @returns {void}
   */
  function logExt(level, msg, data) {
    try {
      UI.ext('log@1')(level, msg, data);
    } catch (err) {
      // 没有日志通道不是错误：core 单独引用的页面本来就只该拿到核心能力
    }
  }

  /**
   * 开/关装饰性动效包（P2）。不带参数时按系统的"减少动态效果"判断。
   *
   * 只影响 `anim.css` 里那些"加不加都能用"的增强（淡入、弹入、呼吸），
   * 交互反馈（按压缩放、focus 描边）不在这里，它们在控件 CSS 里始终生效。
   * 地址要先给一次：`UI.anim.config({url:'dist/yrui.anim.min.css'})`——
   * 框架不猜文件位置，因为在 `src\` 下和在 `dist\` 下文件名不一样，猜错就是一次 404。
   *
   * @param {boolean} [on] 省略则按 prefers-reduced-motion
   * @returns {boolean} 动效是否会加载
   */
  UI.anim = function (on) {
    var want = typeof on === 'boolean' ? on : !prefersReducedMotion();
    var root = document.documentElement;
    if (!want) {
      // 挂了标记，已经加载过的样式也要停住——"关掉了还在动"是最典型的假开关
      root.setAttribute('data-yr-anim', 'off');
      ANIM_ON = false;
      return false;
    }
    root.removeAttribute('data-yr-anim');
    if (!CFG.anim) {
      if (!ANIM_TOLD) {
        ANIM_TOLD = true;
        logExt('info', '[YRUI] 动画包地址未配置：先调 UI.anim.config({ url })，见组包规范 12.3');
      }
      return false;
    }
    if (!ANIM_ON) {
      ANIM_ON = true;
      idle(injectAnim);
    }
    return true;
  };

  /**
   * 配置动效包。必须定义在 UI.anim 之后——挂属性要求宿主先存在。
   * @param {{url?: string}} opts 配置，`url` 为动效样式表地址
   * @returns {void}
   */
  UI.anim.config = function (opts) {
    if (opts && opts.url !== undefined) {
      CFG.anim = opts.url;
    }
  };

  // ---------------------------------------------------------------------
  // 八、自检
  // 任意扩展点替换组合下都要能跑通（扩展接口约定.md 五-4）。
  // ---------------------------------------------------------------------
  var TESTS = [];

  /**
   * 跑自检。先于 extend 定义——extend 要挂在它身上。
   * @returns {{pass: boolean, items: Array}} 结果
   */
  UI.selfTest = function () {
    var items = [];
    var pass = true;
    for (var i = 0; i < TESTS.length; i++) {
      try {
        TESTS[i].fn();
        items.push({ name: TESTS[i].name, ok: true });
      } catch (err) {
        pass = false;
        items.push({ name: TESTS[i].name, ok: false, error: err.message });
      }
    }
    return { pass: pass, items: items };
  };

  /**
   * 追加自检项。控件的自检在此登记，不各写各的入口。
   * @param {string} name 用例名
   * @param {Function} fn 断言函数，失败请 throw
   * @returns {void}
   */
  UI.selfTest.extend = function (name, fn) {
    TESTS.push({ name: name, fn: fn });
  };

  UI.selfTest.extend('core: 未知扩展点必须抛错', function () {
    var threw = false;
    try {
      UI.extend('no.such@1', function () {});
    } catch (e) {
      threw = true;
    }
    if (!threw) {
      throw new Error('未知 id 没有抛错，会静默失效');
    }
  });

  UI.selfTest.extend('core: el() 的 text 走 textContent', function () {
    var node = UI.el('div', { text: '<b>x</b>' });
    if (node.textContent !== '<b>x</b>' || node.children.length !== 0) {
      throw new Error('文本被当成 HTML 解析了');
    }
  });

  UI.selfTest.extend('core: emit() 的返回值与拦截口径', function () {
    // 事件名走变量：`gen-api` 会把 emit 后面的字面量当成事件契约登记，探针名不该进契约
    var host = UI.el('div');
    var name = 'probe';
    var got = null;
    UI.on(host, 'yr:' + name, function (e) {
      got = e.detail;
      e.preventDefault();
    });
    if (UI.emit(host, name, { a: 1 }, true) !== false) {
      throw new Error('cancelable 的事件被拦下了，emit 却还返回 true');
    }
    if (!got || got.a !== 1) {
      throw new Error('detail 没原样带出来');
    }
    UI.off(host, 'yr:' + name);
    // 不可拦的事件：同一个处理函数再 preventDefault 也没用，必须返回 true
    var name2 = 'probe2';
    UI.on(host, 'yr:' + name2, function (e) {
      e.preventDefault();
    });
    if (UI.emit(host, name2, null, false) !== true) {
      throw new Error('不可拦的事件不该被拦下');
    }
    UI.offAll(host);
  });

  UI.selfTest.extend('core: on() 同一事件绑两次，off() 两条都撤', function () {
    var host = UI.el('div');
    var name = 'probe';
    var a = 0;
    var b = 0;
    UI.on(host, 'yr:' + name, function () { a++; });
    UI.on(host, 'yr:' + name, function () { b++; });
    UI.emit(host, name);
    if (a !== 1 || b !== 1) {
      throw new Error('两次绑定没都生效');
    }
    UI.off(host, 'yr:' + name);
    UI.emit(host, name);
    if (a !== 1 || b !== 1) {
      throw new Error('off() 漏撤一条：第二绑定的记录把第一条顶掉了');
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
