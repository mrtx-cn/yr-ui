/*!
 * yrui · skin
 * @control     skin
 * @name        皮肤
 * @group       内核
 * @dep         core util
 * @size-budget 6 7
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var KEY_THEME = 'yr-theme';
  var KEY_FSCALE = 'yr-fscale';
  var FSCALES = [100, 110, 120, 130];

  var state = { theme: 'light', pref: 'auto', fscale: 100 };
  var media = null;

  /**
   * 读本地偏好。主题与缩放是唯一允许落 localStorage 的两项（yr-style-ok JS09），
   * 不含任何业务数据（安全基线 5.2）。
   * @param {string} key 键名
   * @returns {string} 值，取不到返回空串
   */
  function readPref(key) {
    try {
      return global.localStorage ? (global.localStorage.getItem(key) || '') : ''; // yr-style-ok JS09 仅存主题
    } catch (err) {
      return '';
    }
  }

  /**
   * 写本地偏好。隐私模式或无 localStorage 时静默跳过（yr-style-ok JS09），
   * 主题仍然本次生效，只是刷新后回默认。
   * @param {string} key 键名
   * @param {string} val 值
   * @returns {void}
   */
  function writePref(key, val) {
    try {
      if (global.localStorage) { // yr-style-ok JS09 仅存主题
        global.localStorage.setItem(key, val); // yr-style-ok JS09 仅存主题
      }
    } catch (err) {
      /* 忽略：存不了不影响使用 */
    }
  }

  /**
   * 把偏好解析成实际主题。'auto' 跟系统，其余原样。
   * @param {string} pref 偏好值
   * @returns {string} 'light' 或 'dark'
   */
  function resolve(pref) {
    if (pref === 'light' || pref === 'dark') {
      return pref;
    }
    if (media && media.matches) {
      return 'dark';
    }
    return 'light';
  }

  /**
   * 落到 DOM：只改 dataset，不重绘、不重载 CSS。
   * @param {string} theme 实际主题
   * @returns {void}
   */
  function paint(theme) {
    document.documentElement.dataset.yrTheme = theme;
    state.theme = theme;
    // 令牌缓存里存的是具体色值，换肤后必须失效，否则读到上一个主题的颜色
    UI.token.clear();
  }

  /**
   * 广播皮肤变化，控件自己决定要不要重算（比如重画画布）。
   * @returns {void}
   */
  function broadcast() {
    document.dispatchEvent(new CustomEvent('yr:skin', {
      detail: { theme: state.theme, pref: state.pref, fscale: state.fscale }
    }));
  }

  /**
   * 初始化：应用已存偏好，并跟随系统变化（仅当偏好为 auto）。
   * 首帧防闪靠页面内联脚本先设 data-yr-theme，这里只做后续接管。
   * @returns {void}
   */
  function init() {
    media = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;
    var pref = readPref(KEY_THEME);
    state.pref = pref === 'light' || pref === 'dark' ? pref : 'auto';
    paint(resolve(state.pref));

    if (media && media.addEventListener) {
      UI.on(media, 'change', function () {
        if (state.pref === 'auto') {
          paint(resolve(state.pref));
          broadcast();
        }
      });
    }

    var fs = parseInt(readPref(KEY_FSCALE), 10);
    setFScale(FSCALES.indexOf(fs) >= 0 ? fs : 100, true);
  }

  /**
   * 取当前实际主题。
   * @returns {string} 'light' 或 'dark'
   */
  function theme() {
    return state.theme;
  }

  /**
   * 设置主题。
   * @param {string} pref 'light' | 'dark' | 'auto'
   * @returns {string} 生效后的实际主题
   * @example
   * YR.UI.skin.setTheme('dark');
   */
  function setTheme(pref) {
    if (pref !== 'light' && pref !== 'dark' && pref !== 'auto') {
      throw new Error('[YRUI] 未知主题偏好：' + pref);
    }
    state.pref = pref;
    writePref(KEY_THEME, pref);
    paint(resolve(pref));
    broadcast();
    return state.theme;
  }

  /**
   * 亮暗互切。当前是 auto 时，先按实际主题的反面固定下来。
   * @returns {string} 生效后的实际主题
   */
  function toggle() {
    return setTheme(state.theme === 'dark' ? 'light' : 'dark');
  }

  /**
   * 取当前缩放档位。
   * @returns {number} 100 / 110 / 120 / 130
   */
  function fscale() {
    return state.fscale;
  }

  /**
   * 设置缩放档位。只允许四档：再细分会让布局在小屏上挤爆。
   * @param {number} val 100 / 110 / 120 / 130
   * @param {boolean} [silent] 内部初始化用，不回写存储、不广播
   * @returns {number} 生效档位
   */
  function setFScale(val, silent) {
    var v = FSCALES.indexOf(val) >= 0 ? val : 100;
    document.documentElement.dataset.yrFscale = String(v);
    state.fscale = v;
    UI.token.clear();
    if (!silent) {
      writePref(KEY_FSCALE, String(v));
      broadcast();
    }
    return v;
  }

  UI.skin = {
    init: init,
    theme: theme,
    setTheme: setTheme,
    toggle: toggle,
    fscale: fscale,
    setFScale: setFScale
  };

  UI.selfTest.extend('skin: 只接受四档缩放', function () {
    var before = UI.skin.fscale();
    UI.skin.setFScale(115, true);
    var got = UI.skin.fscale();
    UI.skin.setFScale(before, true);
    if (got !== 100) {
      throw new Error('非法档位没有被收敛到 100');
    }
  });

  // 有 DOM 才自动接管；无 DOM 环境（自检脚本、Node）跳过
  if (global.document && document.documentElement) {
    UI.ready(init);
  }
})(typeof window !== 'undefined' ? window : globalThis);