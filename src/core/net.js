/*!
 * yrui · net
 * @control     net
 * @name        请求层
 * @group       内核
 * @dep         core, util
 * @size-budget 7 0
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 策略层：超时、幂等重试、并发去重、令牌注入、401 一次重放、错误规范化、全局取消。
// 传输一律经 UI.ext('data.load@1')——本文件不出现 fetch，业务换掉取数实现时这层跟着走。
// 定位：业务页与控制台共用的唯一请求出口，不是哪个控件的私人通道。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var net = UI.net || (UI.net = {});

  // 可写配置。state() 只回数据字段，钩子式回调不进快照。
  var CFG = {
    base: '',
    timeout: 15000,
    retries: 0,
    retryDelay: 400,
    retryMax: 8000,
    headers: {},
    token: '',
    tokenIn: 'header',
    tokenKey: 'Authorization',
    tokenPrefix: 'Bearer ',
    credentials: '',
    dedupe: true
  };

  // 只有这些方法能自动重试：POST 打两次可能建两条单，不替业务做主。
  var IDEMPOTENT = { GET: 1, HEAD: 1, OPTIONS: 1, PUT: 1, DELETE: 1 };

  var FLY = new Map();      // 去重：key -> 共享的 Promise
  var ALIVE = new Map();    // 取消：自增 id -> { ctrl, method, url }
  var LISTENERS = {};       // before / after / error / abort / unauthorized
  var seq = 0;

  /**
   * 派发内部事件。非控件没有宿主元素，所以不走 UI.emit。
   * @param {string} name 事件名
   * @param {Object} ctx 请求上下文
   * @returns {boolean} 订阅者返回 false 时为 false（只有 before / unauthorized 认这个值）
   */
  function fire(name, ctx) {
    var list = LISTENERS[name];
    if (!list || !list.length) {
      return true;
    }
    var keep = true;
    for (var i = 0; i < list.length; i++) {
      if (list[i](ctx) === false) {
        keep = false;
      }
    }
    return keep;
  }

  /**
   * 造一个规范错误。业务只判断 code / status，不去解析文案。
   * @param {Object} info code / status / data / headers / message
   * @param {Object} ctx 请求上下文
   * @returns {Error} 带 status / code / url / method / retried 的错误
   */
  function shape(info, ctx) {
    var text = info.message || ('[YRUI] 请求失败（' + (info.code || 'error') + '）：'
      + (ctx ? ctx.url : ''));
    var err = new Error(text);
    err.name = 'YRNetError';
    err.code = info.code || 'error';
    err.status = info.status || 0;
    err.url = ctx ? ctx.url : '';
    err.method = ctx ? ctx.method : 'GET';
    err.retried = ctx ? ctx.n : 0;
    if (info.data !== undefined) {
      err.data = info.data;
    }
    if (info.headers) {
      err.headers = info.headers;
    }
    return err;
  }

  /**
   * 参数序列化成查询串。数组按 `k=a&k=b` 展开，空值跳过，Date 走 UTC ISO。
   * @param {Object} params 参数表
   * @returns {string} 不带问号的查询串
   */
  function query(params) {
    if (!params) {
      return '';
    }
    var parts = [];

    function push(k, v) {
      if (v === undefined || v === null || v === '') {
        return;
      }
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(
        v instanceof Date ? v.toISOString() : String(v)));
    }

    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (Array.isArray(v)) {
        v.forEach(function (one) {
          push(k, one);
        });
      } else {
        push(k, v);
      }
    });
    return parts.join('&');
  }

  /**
   * 拼完整地址：绝对地址原样给，相对地址接 base，最后挂查询串。
   * @param {string} url 地址
   * @param {Object} [params] 查询参数
   * @returns {string} 完整地址
   */
  net.url = function (url, params) {
    var u = String(url || '');
    if (!/^(https?:)?\/\//i.test(u) && CFG.base) {
      u = CFG.base.replace(/\/+$/, '') + (u.charAt(0) === '/' ? '' : '/') + u;
    }
    var q = query(params);
    if (!q) {
      return u;
    }
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + q;
  };

  /**
   * 改配置。只写要改的键；`headers` 与已有值合并，其余覆盖。
   * @param {Object} opts 配置项，键同 state() 列出的那些
   * @returns {Object} net，便于链式调用
   * @example
   * YR.UI.net.configure({ base: '/api', timeout: 8000, tokenIn: 'query', tokenKey: 'tk' });
   */
  net.configure = function (opts) {
    if (!opts) {
      return net;
    }
    Object.keys(opts).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(CFG, k)) {
        return;
      }
      if (k === 'headers') {
        Object.assign(CFG.headers, opts.headers || {});
      } else {
        CFG[k] = opts[k];
      }
    });
    return net;
  };

  /**
   * 取当前配置快照。给的是拷贝，改它不影响实际配置。
   * @returns {Object} 配置
   */
  net.state = function () {
    var out = {};
    Object.keys(CFG).forEach(function (k) {
      out[k] = k === 'headers' ? Object.assign({}, CFG.headers) : CFG[k];
    });
    return out;
  };

  /**
   * 订阅请求事件。
   * `before` 返回 false 拦下这次请求；`unauthorized` 返回 false 表示令牌已换好、请求重放一次。
   * @param {string} name before / after / error / abort / unauthorized
   * @param {Function} fn 回调，收请求上下文
   * @returns {Object} net
   */
  net.on = function (name, fn) {
    if (typeof fn !== 'function') {
      return net;
    }
    (LISTENERS[name] || (LISTENERS[name] = [])).push(fn);
    return net;
  };

  /**
   * 退订。不传 fn 就清空该事件的全部订阅。
   * @param {string} name 事件名
   * @param {Function} [fn] 要退的回调
   * @returns {Object} net
   */
  net.off = function (name, fn) {
    if (!fn) {
      delete LISTENERS[name];
      return net;
    }
    var list = LISTENERS[name] || [];
    var i = list.indexOf(fn);
    if (i >= 0) {
      list.splice(i, 1);
    }
    return net;
  };

  // ---------------------------------------------------------------------
  // 一、主流程
  // ---------------------------------------------------------------------

  /**
   * 把一次调用的选项摊成上下文：地址、头、体、超时、重试次数都在这里一次定死。
   * @param {string} url 地址
   * @param {Object} opts 调用方选项
   * @returns {Object} 上下文
   */
  function context(url, opts) {
    var o = opts || {};
    var method = String(o.method || 'GET').toUpperCase();
    var headers = Object.assign({}, CFG.headers, o.headers || {});
    var params = Object.assign({}, o.params || {});

    if (CFG.token) {
      if (CFG.tokenIn === 'query') {
        // V26 的口径：不用 Cookie，令牌走请求参数。这里照办，不替业务记账
        params[CFG.tokenKey] = CFG.token;
      } else if (CFG.tokenIn === 'header') {
        headers[CFG.tokenKey] = CFG.tokenPrefix + CFG.token;
      }
    }

    var body = o.body;
    var bodyText = body === undefined || body === null ? ''
      : (typeof body === 'string' ? body : JSON.stringify(body));

    return {
      url: net.url(url, params),
      path: String(url || ''),
      method: method,
      headers: headers,
      body: body,
      bodyText: bodyText,
      timeout: typeof o.timeout === 'number' ? o.timeout : CFG.timeout,
      retries: typeof o.retries === 'number' ? o.retries : CFG.retries,
      dedupe: o.dedupe === undefined ? CFG.dedupe : o.dedupe,
      raw: !!o.raw,
      quiet: !!o.quiet,
      responseType: o.responseType || 'json',
      credentials: o.credentials || CFG.credentials,
      n: 0,
      replayed: false,
      ctrl: global.AbortController ? new AbortController() : null
    };
  }

  /**
   * 值不值得重试：网络抖、超时、5xx、429 才重；4xx 重试就是白费流量。
   * @param {Object} err 规范错误
   * @param {Object} ctx 上下文
   * @returns {boolean}
   */
  function retriable(err, ctx) {
    if (!IDEMPOTENT[ctx.method] || ctx.n >= ctx.retries) {
      return false;
    }
    if (ctx.ctrl && ctx.ctrl.signal.aborted) {
      return false;
    }
    if (err.code === 'abort' || err.code === 'parse' || err.code === 'canceled') {
      return false;
    }
    if (err.code === 'network' || err.code === 'timeout') {
      return true;
    }
    return err.status === 429 || err.status >= 500;
  }

  /**
   * 第 n 次重试前等多久：指数退避加一点抖动，封顶 retryMax。
   * @param {number} n 已重试次数
   * @returns {number} 毫秒
   */
  function backoff(n) {
    var ms = Math.min(CFG.retryDelay * Math.pow(2, n - 1), CFG.retryMax);
    return ms + Math.floor(Math.random() * (CFG.retryDelay / 2));
  }

  /**
   * 真正发一次。超时由本地计时器兜底——换掉 data.load@1 后对方不认 timeout 也不会挂死。
   * @param {Object} ctx 上下文
   * @returns {Promise<*>} 取数结果
   */
  function send(ctx) {
    var init = {
      method: ctx.method,
      headers: ctx.headers,
      responseType: ctx.responseType,
      withMeta: true,
      errorBody: true,
      timeout: ctx.timeout,
      signal: ctx.ctrl ? ctx.ctrl.signal : undefined
    };
    if (ctx.body !== undefined && ctx.body !== null) {
      init.body = ctx.body;
    }
    if (ctx.credentials) {
      init.credentials = ctx.credentials;
    }

    var p = UI.ext('data.load@1')(ctx.url, init);
    if (!ctx.timeout) {
      return p;
    }
    return new Promise(function (resolve, reject) {
      var timer = global.setTimeout(function () {
        ctx.timedOut = true;
        if (ctx.ctrl) {
          ctx.ctrl.abort();
        }
        reject(shape({ code: 'timeout', status: 0 }, ctx));
      }, ctx.timeout);
      p.then(function (v) {
        global.clearTimeout(timer);
        resolve(v);
      }, function (e) {
        global.clearTimeout(timer);
        reject(e);
      });
    });
  }

  /**
   * 认返回形状：带 meta 的结果是 `{status, headers, data}`，否则就是裸数据。
   * @param {*} v 取数结果
   * @returns {boolean}
   */
  function isMeta(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v)
      && typeof v.status === 'number'
      && Object.prototype.hasOwnProperty.call(v, 'data');
  }

  /**
   * 单次尝试：解包、规范错误、按需重试、401 放行一次重放。
   * @param {Object} ctx 上下文
   * @returns {Promise<*>} 数据
   */
  function attempt(ctx) {
    return send(ctx).then(function (v) {
      var meta = isMeta(v) ? v : null;
      var data = meta ? meta.data : v;
      ctx.status = meta ? meta.status : 200;
      ctx.headersOut = meta ? meta.headers : {};
      fire('after', ctx);
      if (ctx.raw) {
        return { status: ctx.status, headers: ctx.headersOut, data: data };
      }
      return data;
    }, function (err) {
      var code = ctx.timedOut ? 'timeout'
        : (err && err.name === 'AbortError' ? 'abort' : 'network');
      var e = err && err.name === 'YRNetError' ? err : shape({ code: code, data: err }, ctx);
      // 桩或替换实现抛的错可能没填这几项，统一补齐，业务拿到的形状必须是稳定的
      if (!e.url) {
        e.url = ctx.url;
      }
      if (!e.method) {
        e.method = ctx.method;
      }
      if (!e.status) {
        e.status = 0;
      }
      e.retried = ctx.n;

      // 401：给业务一次换令牌的机会，换完原样重放一次；业务不接招就照常抛
      if (e.status === 401 && !ctx.replayed && fire('unauthorized', ctx) === false) {
        ctx.replayed = true;
        ctx.n++;
        return attempt(ctx);
      }
      if (!retriable(e, ctx)) {
        throw e;
      }
      ctx.n++;
      var wait = backoff(ctx.n);
      if (!ctx.quiet) {
        UI.ext('log@1')('warn', '请求重试 ' + ctx.n + '/' + ctx.retries
          + '（' + wait + 'ms 后）：' + ctx.url);
      }
      return new Promise(function (resolve) {
        global.setTimeout(resolve, wait);
      }).then(function () {
        return attempt(ctx);
      });
    });
  }

  /**
   * 发请求。同 key 在飞行中会共用同一个 Promise（默认只对幂等方法生效）。
   * @param {string} url 地址（相对地址接 base）
   * @param {Object} [opts] 请求选项
   * @returns {Promise<*>} 响应数据；`raw` 为真时是 `{status,headers,data}`
   * @example
   * YR.UI.net.request('/goods', { params: { page: 1 }, retries: 2 }).then(function (list) {});
   */
  net.request = function (url, opts) {
    var ctx = context(url, opts);
    if (!fire('before', ctx)) {
      return Promise.reject(shape({ code: 'canceled' }, ctx));
    }
    var key = ctx.method + ' ' + ctx.url + ' ' + ctx.bodyText;
    // dedupe: true 是总开关；具体哪些方法参与由 IDEMPOTENT 定，'all' 才允许 POST 也合并
    var share = ctx.dedupe === 'all' || (!!ctx.dedupe && !!IDEMPOTENT[ctx.method]);
    if (share && FLY.has(key)) {
      return FLY.get(key);
    }

    var id = ++seq;
    if (ctx.ctrl) {
      ALIVE.set(id, { ctrl: ctx.ctrl, method: ctx.method, url: ctx.url });
    }
    var p = attempt(ctx).then(function (data) {
      FLY.delete(key);
      ALIVE.delete(id);
      return data;
    }, function (err) {
      FLY.delete(key);
      ALIVE.delete(id);
      if (!ctx.quiet && err.code !== 'canceled') {
        UI.ext('log@1')('error', '请求失败（' + err.code + '）：' + ctx.url, err.data);
      }
      fire(err.code === 'abort' || err.code === 'canceled' ? 'abort' : 'error', ctx);
      throw err;
    });
    if (share) {
      FLY.set(key, p);
    }
    return p;
  };

  /**
   * GET。第二个参数是查询参数，第三个是其余选项。
   * @param {string} url 地址
   * @param {Object} [params] 查询参数
   * @param {Object} [opts] 其余选项
   * @returns {Promise<*>} 数据
   */
  net.get = function (url, params, opts) {
    return net.request(url, Object.assign({}, opts, { method: 'GET', params: params }));
  };

  /**
   * POST。请求体给对象就按 JSON 发。
   * @param {string} url 地址
   * @param {*} [body] 请求体
   * @param {Object} [opts] 其余选项
   * @returns {Promise<*>} 数据
   */
  net.post = function (url, body, opts) {
    return net.request(url, Object.assign({}, opts, { method: 'POST', body: body }));
  };

  /**
   * PUT。
   * @param {string} url 地址
   * @param {*} [body] 请求体
   * @param {Object} [opts] 其余选项
   * @returns {Promise<*>} 数据
   */
  net.put = function (url, body, opts) {
    return net.request(url, Object.assign({}, opts, { method: 'PUT', body: body }));
  };

  /**
   * DELETE。属性名不用 `delete`：保留字当键名老引擎会难受。
   * @param {string} url 地址
   * @param {Object} [params] 查询参数
   * @param {Object} [opts] 其余选项
   * @returns {Promise<*>} 数据
   */
  net.del = function (url, params, opts) {
    return net.request(url, Object.assign({}, opts, { method: 'DELETE', params: params }));
  };

  /**
   * 取消飞行中的请求。传 method 与 url 就只取消匹配的那些。
   * @param {Object} [match] `{ method, url }`，不传取消全部
   * @returns {number} 实际取消的条数
   */
  net.cancel = function (match) {
    var n = 0;
    ALIVE.forEach(function (rec, id) {
      if (match) {
        if (match.method && match.method.toUpperCase() !== rec.method) {
          return;
        }
        if (match.url && match.url !== rec.url) {
          return;
        }
      }
      rec.ctrl.abort();
      ALIVE.delete(id);
      n++;
    });
    return n;
  };

  /**
   * 取消全部飞行中的请求。
   * @returns {number} 实际取消的条数
   */
  net.cancelAll = function () {
    return net.cancel();
  };

  /**
   * 飞行中请求的清单，排障用。
   * @returns {Array<Object>} `{ method, url }`
   */
  net.pending = function () {
    var out = [];
    ALIVE.forEach(function (rec) {
      out.push({ method: rec.method, url: rec.url });
    });
    return out;
  };

  // ---------------------------------------------------------------------
  // 二、自检
  // 自检框架是同步的，能同步验的都放这儿；要靠 Promise 的放 dev\net-test.html。
  // ---------------------------------------------------------------------

  UI.selfTest.extend('net: 参数序列化与地址拼接', function () {
    var got = net.url('goods', { a: 1, b: [2, 3], c: '', d: null });
    if (got !== 'goods?a=1&b=2&b=3') {
      throw new Error('得到 ' + got);
    }
  });

  UI.selfTest.extend('net: Date 参数按 UTC 序列化', function () {
    var got = net.url('x', { t: new Date(Date.UTC(2026, 11, 11, 12, 43, 28)) });
    if (got.indexOf('2026-12-11T12%3A43%3A28.000Z') < 0) {
      throw new Error('得到 ' + got);
    }
  });

  UI.selfTest.extend('net: 未登记的配置键不进门', function () {
    net.configure({ base: '/b', noSuchKey: 1 });
    var st = net.state();
    net.configure({ base: '' });
    if (st.base !== '/b' || Object.prototype.hasOwnProperty.call(st, 'noSuchKey')) {
      throw new Error('配置被乱写');
    }
  });

  UI.selfTest.extend('net: 空身取消返回 0 而不是报错', function () {
    if (net.cancelAll() !== 0 || net.pending().length !== 0) {
      throw new Error('空队列取消没返回 0');
    }
  });

  UI.selfTest.extend('net: before 拦得住请求', function () {
    net.on('before', function () {
      return false;
    });
    var p = net.get('never');
    net.off('before');
    var alive = net.pending().length;
    // 拦下的请求必须当场了断：不进飞行队列、不占去重位
    var rejected = typeof p.then === 'function';
    p.catch(function () {
      // 自检框架是同步的，这里只是把 rejection 吃掉，异步断言在 dev\net-test.html
    });
    if (alive !== 0 || !rejected) {
      throw new Error('before 返回 false 没拦住，或返回的不是 Promise');
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);