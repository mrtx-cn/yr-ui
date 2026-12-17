/*!
 * yrui · msg
 * @control     msg
 * @name        校验文案
 * @group       表单
 * @dep         core
 * @size-budget 1.6 0.6
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 校验提示的默认中文。控件不写死文案，一律来这里取，口径只在这一处改：
// 优先级 控件选项里的 msg[键] > 本文件的字典 > 调用处传的兜底 > 键名本身。
// 加载顺序在 form 各控件之前；缺了本文件控件也不会炸，会退回各自的老文案。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  // 同一种错只许有一种说法。原先"不能为空 / 此项必填 / 必选 / 请填写内容"
  // 四种说法散在六个控件里，客户看着像四套系统拼的。
  var D = {
    required: '必填',
    pattern: '格式不对',
    number: '要填数字',
    min: '至少要选 {n} 项',
    range: '超出可选范围',
    file: '请选择文件',
    json: '数据格式不对'
  };

  UI.msgDict = D;

  /**
   * 取一条提示文案。占位符写成 `{n}` 这种形式，由 `vars` 替换。
   * @param {string} key 字典键，如 `required`
   * @param {Object} [opts] 控件选项，读其中的 `msg`
   * @param {Object} [vars] 占位替换，如 `{n: 2}`
   * @param {string} [fallback] 全都没命中时的兜底
   * @returns {string} 文案
   * @example
   * UI.msg('min', { msg: { min: '两份起勾' } }, { n: 2 }); // '两份起勾'
   */
  UI.msg = function (key, opts, vars, fallback) {
    var m = opts && opts.msg;
    var s = m && typeof m[key] === 'string' ? m[key] : D[key];
    if (typeof s !== 'string') {
      s = fallback || key;
    }
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (all, k) {
        return vars[k] == null ? '' : String(vars[k]);
      });
    }
    return s;
  };

  /**
   * 改默认口径。整个项目想把"必填"说成"请填写"，调这一句就全改了。
   * @param {Object} patch 要覆盖的键值
   * @returns {Object} 覆盖后的字典
   * @example
   * UI.msgSet({ required: '请填写' });
   */
  UI.msgSet = function (patch) {
    Object.assign(D, patch || {});
    return D;
  };

  UI.selfTest.extend('msg: 取文案、覆盖、占位替换', function () {
    var a = UI.msg('required');
    var b = UI.msg('required', { msg: { required: '请填手机号' } });
    var c = UI.msg('min', null, { n: 3 });
    UI.msgSet({ required: '请填写' });
    var d = UI.msg('required');
    UI.msgSet({ required: '必填' });
    if (a !== '必填' || b !== '请填手机号' || c !== '至少要选 3 项' || d !== '请填写') {
      throw new Error('文案取值不对：' + [a, b, c, d].join(' / '));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
