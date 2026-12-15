/*!
 * yrui · skin
 * @control     skin
 * @name        皮肤
 * @group       内核
 * @dep         core,util
 * @size-budget 6 7
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 皮肤：亮色 ios / 暗色 dm 两套主题的切换、跟随系统、按域批量换肤。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var KEY_THEME = 'yr-theme';
  var KEY_FSCALE = 'yr-fscale';
  var KEY_PALETTE = 'yr-palette';
  var FSCALES = [100, 110, 120, 130];
  var PREFS = ['light', 'dark', 'auto'];
  var PALETTES = ['dm', 'ios'];

  // 两套主题并行：dm 是生产主题（克制、体积算进所有包），ios 是展示主题
  // （更圆的观感与动画，独立 CSS 按需加载，不进任何生产包）。
  var state = { theme: 'light', pref: 'auto', palette: 'dm', fscale: 100 };
  var media = null;
  // 记下 skin.js 自己的地址，ios 展示主题的 CSS 就放在它旁边，部署时整目录搬走即可
  var selfUrl = (document.currentScript && document.currentScript.src) || '';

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
   * 把偏好解析成实际亮暗。auto 跟系统，light/dark 固定。
   * @param {string} pref 偏好值
   * @returns {string} 'light' 或 'dark'
   */
  function resolve(pref) {
    if (pref === 'light' || pref === 'dark') {
      return pref;
    }
    // init 之前就有人调 setTheme 时 media 还是空，这里补建，否则会先闪一下亮色
    if (!media && global.matchMedia) {
      media = global.matchMedia('(prefers-color-scheme: dark)');
    }
    if (media && media.matches) {
      return 'dark';
    }
    return 'light';
  }

  /**
   * 需要时才把 ios 展示主题的 CSS 挂上来。生产包永远不带这份文件。
   * 路径三级回退：页面显式指定（<html data-yr-ios="...">）→ skin.js 同目录 → 当前目录的默认名。
   * 之所以不用固定相对路径：src 下是 skin.ios.css，dist 下压成了 skin.ios.min.css，
   * 而打包后 skin.js 可能被并进 yrui.full.min.js，文件名已经推不出来。
   * @returns {void}
   */
  function ensureIOS() {
    if (!global.document || !document.head || document.getElementById('yr-skin-ios')) {
      return;
    }
    var hint = document.documentElement.dataset.yrIos;
    var href = hint || 'skin.ios.css';
    if (!hint && /skin(\.min)?\.js(\?.*)?$/.test(selfUrl)) {
      href = selfUrl.replace(/skin(\.min)?\.js(\?.*)?$/, 'skin.ios.css');
    }
    var link = document.createElement('link');
    link.id = 'yr-skin-ios';
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }

  /**
   * 落 DOM：只改 dataset，不重绘、不重载 CSS。
   * @param {string} theme 实际亮暗
   * @returns {void}
   */
  function paint(theme) {
    document.documentElement.dataset.yrTheme = theme;
    document.documentElement.dataset.yrPalette = state.palette;
    state.theme = theme;
    if (state.palette === 'ios') {
      ensureIOS();
    }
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
    state.pref = PREFS.indexOf(pref) >= 0 ? pref : 'auto';
    var pal = readPref(KEY_PALETTE);
    // iso 是 ios 的旧写法（曾经手误叫 iso），认下来当 ios 用，别让人重选一遍
    state.palette = pal === 'iso' ? 'ios' : (PALETTES.indexOf(pal) >= 0 ? pal : 'dm');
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
   * 取当前偏好（auto/light/dark），与 theme() 的实际亮暗区分开。
   * @returns {string} 偏好值
   */
  function pref() {
    return state.pref;
  }

  /**
   * 取当前主题包：'dm'（生产，默认）或 'ios'（展示）。
   * @returns {string} 主题包名
   */
  function palette() {
    return state.palette;
  }

  /**
   * 设置主题偏好。
   * @param {string} pref 'auto' | 'light' | 'dark'
   * @returns {string} 生效后的实际亮暗 'light' 或 'dark'
   * @example
   * YR.UI.skin.setTheme('dark');
   */
  function setTheme(pref) {
    // iso 曾经被当成主题名用过，这里当 auto 处理，不让老调用直接抛错
    var val = pref === 'iso' || pref === 'dm' ? 'auto' : pref;
    if (PREFS.indexOf(val) < 0) {
      throw new Error('[YRUI] 未知主题偏好：' + pref);
    }
    state.pref = val;
    writePref(KEY_THEME, val);
    paint(resolve(val));
    broadcast();
    return state.theme;
  }

  /**
   * 切换主题包。ios 展示主题的 CSS 在这里才第一次请求，生产包不含它。
   * @param {string} name 'dm' | 'ios'（iso 作旧写法接受）
   * @returns {string} 生效后的主题包名
   * @example
   * YR.UI.skin.setPalette('ios');
   */
  function setPalette(name) {
    var val = name === 'iso' ? 'ios' : name;
    if (PALETTES.indexOf(val) < 0) {
      throw new Error('[YRUI] 未知主题包：' + name);
    }
    state.palette = val;
    writePref(KEY_PALETTE, val);
    paint(state.theme);
    broadcast();
    return state.palette;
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
    pref: pref,
    palette: palette,
    setTheme: setTheme,
    setPalette: setPalette,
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
