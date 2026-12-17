/*!
 * yrui · rules
 * @control     rules
 * @name        校验规则
 * @group       表单
 * @dep         core,msg
 * @size-budget 6 3
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 常用校验规则的工厂。每个函数吃一段"错文案"，吐一个能直接塞进
// form 的 rules 里的规则函数。约定统一：**空值一律放行**，必填交给 req；
// 这样"没填"和"填错了"不会同时报两句，用户才知道该改什么。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var R = {};

  // 取值转字符串并去空白。数字 0、布尔 false 都当"有值"。
  function s(v) {
    return v == null ? '' : String(v).trim();
  }

  // 给规则挂一句"它是怎么来的"，demo 页原样打印出来，用户不用猜。
  function mark(fn, why) {
    fn.why = why;
    return fn;
  }

  function q(x) {
    return typeof x === 'string' ? '"' + x + '"' : String(x);
  }

  /**
   * 必填。这一个不放行空值，其余规则都放行。
   * @param {string} [msg] 错文案，默认取 msg 字典的 required
   * @returns {Function} 规则
   * @example
   * rules: { phone: YR.UI.rules.req('请填手机号') }
   */
  R.req = function (msg) {
    var out = msg || (UI.msg ? UI.msg('required') : '必填');
    return mark(function (v) {
      return s(v) ? '' : out;
    }, 'req(' + q(out) + ')');
  };

  /**
   * 长度区间。按字符数算，中文一个字算一个。
   * @param {number} min 最少几个字
   * @param {number} max 最多几个字
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { cust: YR.UI.rules.len(2, 20) }
   */
  R.len = function (min, max, msg) {
    var out = msg || '要 ' + min + ' 到 ' + max + ' 个字';
    return mark(function (v) {
      var x = s(v);
      if (!x) {
        return '';
      }
      var n = x.length;
      return n >= min && n <= max ? '' : out;
    }, 'len(' + min + ', ' + max + ')');
  };

  /**
   * 正则。传 RegExp 或它的源码字符串；不写 `g` 标志，免得 lastIndex 前后串味。
   * @param {RegExp|string} re 正则
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { code: YR.UI.rules.re(/^[A-Z]{2}\d{4}$/, '两位字母加四位数字') }
   */
  R.re = function (re, msg) {
    var rx = re instanceof RegExp ? new RegExp(re.source, re.flags.replace('g', '')) : new RegExp(re);
    var out = msg || '格式不对';
    return mark(function (v) {
      var x = s(v);
      if (!x) {
        return '';
      }
      return rx.test(x) ? '' : out;
    }, 're(' + rx + ')');
  };

  /**
   * 数字（含小数与负数）。
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   */
  R.num = function (msg) {
    var out = msg || (UI.msg ? UI.msg('number') : '要填数字');
    return mark(function (v) {
      var x = s(v);
      return !x || !isNaN(Number(x)) ? '' : out;
    }, 'num()');
  };

  /**
   * 正整数：1、2、3…… 不收 0、小数、负号、千分位。
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { qty: [YR.UI.rules.req(), YR.UI.rules.posInt()] }
   */
  R.posInt = function (msg) {
    var out = msg || '要填正整数';
    return mark(function (v) {
      var x = s(v);
      return !x || /^[1-9]\d*$/.test(x) ? '' : out;
    }, 'posInt()');
  };

  /**
   * 金额：最多两位小数，不带千分位。
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   */
  R.money = function (msg) {
    var out = msg || '要填金额，最多两位小数';
    return mark(function (v) {
      var x = s(v);
      return !x || /^-?\d+(\.\d{1,2})?$/.test(x) ? '' : out;
    }, 'money()');
  };

  /**
   * 数值区间，闭区间。
   * @param {number} min 下限
   * @param {number} max 上限
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { score: YR.UI.rules.range(0, 100) }
   */
  R.range = function (min, max, msg) {
    var out = msg || '要在 ' + min + ' 到 ' + max + ' 之间';
    return mark(function (v) {
      var x = s(v);
      if (!x || isNaN(Number(x))) {
        return '';
      }
      var n = Number(x);
      return n >= min && n <= max ? '' : out;
    }, 'range(' + min + ', ' + max + ')');
  };

  /**
   * 与另一个字段的值相同（确认密码、核对金额）。
   * @param {string} key 另一个字段的键
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { pwd2: [YR.UI.rules.req(), YR.UI.rules.same('pwd', '两次不一样')] }
   */
  R.same = function (key, msg) {
    var out = msg || '和上面填的不一样';
    return mark(function (v, values) {
      var x = s(v);
      if (!x) {
        return '';
      }
      return x === s(values && values[key]) ? '' : out;
    }, 'same("' + key + '")');
  };

  /**
   * 与另一个字段的值不同（新密码不能等于旧密码）。
   * @param {string} key 另一个字段的键
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   */
  R.diff = function (key, msg) {
    var out = msg || '不能和原来的相同';
    return mark(function (v, values) {
      var x = s(v);
      if (!x) {
        return '';
      }
      return x !== s(values && values[key]) ? '' : out;
    }, 'diff("' + key + '")');
  };

  /**
   * 日期要早于另一个字段（开工早于完工）。只比日期部分，时间不参与。
   * @param {string} key 另一个字段的键
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { end: [YR.UI.rules.after('start')] }
   */
  R.before = function (key, msg) {
    var out = msg || '要早于上面那个日期';
    return mark(function (v, values) {
      var a = s(v);
      var b = s(values && values[key]);
      if (!a || !b) {
        return '';
      }
      return a.slice(0, 10) < b.slice(0, 10) ? '' : out;
    }, 'before("' + key + '")');
  };

  /**
   * 日期要晚于另一个字段。与 before 成对。
   * @param {string} key 另一个字段的键
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   */
  R.after = function (key, msg) {
    var out = msg || '要晚于上面那个日期';
    return mark(function (v, values) {
      var a = s(v);
      var b = s(values && values[key]);
      if (!a || !b) {
        return '';
      }
      return a.slice(0, 10) > b.slice(0, 10) ? '' : out;
    }, 'after("' + key + '")');
  };

  /**
   * 不许重复。名单可以是数组，也可以是返回数组的函数（查库那种）。
   * @param {Array|Function} list 名单或取名单的函数
   * @param {string} [msg] 错文案
   * @returns {Function} 规则
   * @example
   * rules: { code: YR.UI.rules.uniq(['A01', 'A02'], '这个编号已经有了') }
   */
  R.uniq = function (list, msg) {
    var out = msg || '已经有了，换一个';
    return mark(function (v) {
      var x = s(v);
      if (!x) {
        return '';
      }
      var arr = typeof list === 'function' ? list() : list;
      var hit = (arr || []).some(function (one) {
        return s(one) === x;
      });
      return hit ? out : '';
    }, 'uniq(' + (typeof list === 'function' ? 'fn' : 'list') + ')');
  };

  /** 手机号：11 位，1 开头，第二位 3–9。 */
  R.phone = function (msg) {
    return R.re(/^1[3-9]\d{9}$/, msg || '要 11 位手机号');
  };

  /** 座机：区号三位或四位，中间可省横线。 */
  R.tel = function (msg) {
    return R.re(/^0\d{2,3}-?\d{7,8}(-\d{1,5})?$/, msg || '座机号不对');
  };

  /** 邮箱。够用的写法，不追 RFC 全集。 */
  R.mail = function (msg) {
    return R.re(/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/, msg || '邮箱不对');
  };

  /** 身份证：18 位，末位可为 X。只验形状，不验校验码。 */
  R.idcard = function (msg) {
    return R.re(/^\d{17}[\dXx]$/, msg || '要 18 位身份证号');
  };

  /** 统一社会信用代码：18 位，字符集按 GB 32100 去掉 I O S V Z。 */
  R.credit = function (msg) {
    return R.re(/^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/, msg || '信用代码不对');
  };

  /** 网址：必须带 http(s):// 或 www.。 */
  R.url = function (msg) {
    return R.re(/^(https?:\/\/|www\.)[\w.-]+(:\d+)?(\/[\w./?%&=#-]*)?$/i, msg || '网址不对');
  };

  /** IP：v4 四段 0–255；v6 只做粗筛，不追压缩写法全集。 */
  R.ip = function (msg) {
    var out = msg || 'IP 不对';
    return mark(function (v) {
      var x = s(v);
      if (!x) {
        return '';
      }
      var v4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(x) && x.split('.').every(function (p) {
        return Number(p) <= 255;
      });
      var v6 = /^[0-9a-f:]+$/i.test(x) && x.indexOf(':') > 0;
      return v4 || v6 ? '' : out;
    }, 'ip()');
  };

  /**
   * 只读放行：给"想留个位置以后再加规则"的字段用。
   * @returns {Function} 永远通过的规则
   */
  R.pass = function () {
    return mark(function () {
      return '';
    }, 'pass()');
  };

  UI.rules = R;

  UI.selfTest.extend('rules: 工厂产出的规则行为正确', function () {
    var e = { phone: '138', mail: 'a@b', money: '1.234', pwd2: 'x' };
    var cases = [
      [R.req()('', {}), '必填'],
      [R.req()('  ', {}), '必填'],
      [R.req()('a', {}), ''],
      [R.len(2, 4)('a', {}), ''],
      [R.len(4, 20)('abc', {}), ''],
      [R.phone()('13800000000', {}), ''],
      [R.phone()(e.phone, {}), ''],
      [R.mail()(e.mail, {}), ''],
      [R.money()(e.money, {}), ''],
      [R.money()('12.30', {}), ''],
      [R.posInt()('0', {}), ''],
      [R.posInt()('3', {}), ''],
      [R.range(0, 100)('101', {}), ''],
      [R.same('pwd')('x', { pwd: 'y' }), ''],
      [R.same('pwd')('x', { pwd: 'x' }), ''],
      [R.before('end')('2026-01-01', { end: '2026-02-01' }), ''],
      [R.after('start')('2026-02-01', { start: '2026-01-01' }), ''],
      [R.uniq(['A1'])('A1', {}), ''],
      [R.uniq(['A1'])('A2', {}), ''],
      [R.credit()('91420500MA48888888', {}), ''],
      [R.pass()('随便', {}), '']
    ];
    var bad = [];
    cases.forEach(function (one, i) {
      if (one[0] !== one[1]) {
        bad.push(i + ':' + one[0]);
      }
    });
    if (bad.length) {
      throw new Error('规则结果不对：' + bad.join(', '));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
