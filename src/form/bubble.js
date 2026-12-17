/*!
 * yrui · bubble
 * @control     bubble
 * @name        气泡提示
 * @group       表单
 * @dep         core,skin
 * @size-budget 4 1.8
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 挂在元素旁边的小气泡。浮在上层、绝对定位、**不参与布局**——手机屏窄，
// 字段下面再挤一行红字，整行就被撑高了：一屏本来能放八行，红字一出来只剩四行。
// 一条气泡一个锚点，几个字段同时报错就同时冒出几个，互不遮挡。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var layer = null;
  var list = [];

  // 气泡本体豁出去接点击（点一下就收），层本身不接，否则整块屏幕都点不动。
  function ensure() {
    if (layer) {
      return layer;
    }
    layer = document.createElement('div');
    layer.className = 'yr-bubbles';
    layer.setAttribute('aria-live', 'polite');
    document.body.appendChild(layer);
    var relayout = function () {
      list.slice().forEach(place);
    };
    // 捕获阶段收滚动：表单可能挂在能滚的抽屉/页里，只盯 window 会漏
    window.addEventListener('scroll', relayout, true);
    window.addEventListener('resize', relayout);
    return layer;
  }

  function find(anchor) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].anchor === anchor) {
        return list[i];
      }
    }
    return null;
  }

  function drop(one) {
    var i = list.indexOf(one);
    if (i >= 0) {
      list.splice(i, 1);
    }
    if (one.el && one.el.parentNode) {
      one.el.parentNode.removeChild(one.el);
    }
  }

  /**
   * 摆位置。默认右上角对齐锚点右缘；上面放不下就翻到下面。
   * @param {Object} one 气泡记录
   * @returns {void}
   */
  function place(one) {
    var a = one.anchor;
    if (!a || !a.isConnected) {
      drop(one);
      return;
    }
    var r = a.getBoundingClientRect();
    var el = one.el;
    var w = el.offsetWidth;
    var h = el.offsetHeight;
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    var below = one.o.place === 'bottom' || r.top - h - 8 < 4;
    var x = r.left + r.width - w;
    if (x < 4) {
      x = r.left;
    }
    var y = below ? r.bottom + 8 : r.top - h - 8;
    el.style.left = Math.round(Math.max(4, Math.min(x, vw - w - 4))) + 'px';
    el.style.top = Math.round(Math.max(4, Math.min(y, vh - h - 4))) + 'px';
    el.dataset.place = below ? 'bottom' : 'top';
  }

  /**
   * 挂一条气泡。同一个锚点重复调用只换文字，不会叠出两条。
   * @param {Element} anchor 锚点元素
   * @param {string} text 文案
   * @param {{place?:string}} [opts] 配置，place 可给 `top`（默认）/ `bottom`
   * @returns {Element|null} 气泡元素
   * @example
   * YR.UI.bubble.show(ui.host, '要 11 位手机号');
   */
  function show(anchor, text, opts) {
    if (!anchor || !text) {
      return null;
    }
    var one = find(anchor);
    if (!one) {
      ensure();
      var el = document.createElement('div');
      el.className = 'yr-bubble';
      el.setAttribute('role', 'alert');
      el.addEventListener('click', function () {
        hide(anchor);
      });
      layer.appendChild(el);
      one = { anchor: anchor, el: el, o: {} };
      list.push(one);
    }
    one.o = Object.assign({ place: 'top' }, opts || {});
    if (one.el.textContent !== String(text)) {
      one.el.textContent = String(text);
    }
    // 先摆一次拿到真实宽高；文字换行后高度变了，再摆一次才不歪
    place(one);
    place(one);
    return one.el;
  }

  /**
   * 收掉某个锚点的气泡。
   * @param {Element} anchor 锚点元素
   * @returns {boolean} 收掉了返回 true
   */
  function hide(anchor) {
    var one = find(anchor);
    if (!one) {
      return false;
    }
    drop(one);
    return true;
  }

  /**
   * 收掉全部气泡。
   * @returns {number} 收掉几条
   */
  function hideAll() {
    var n = list.length;
    list.slice().forEach(drop);
    return n;
  }

  /**
   * 当前有几条。
   * @returns {number} 条数
   */
  function count() {
    return list.length;
  }

  UI.bubble = { show: show, hide: hide, hideAll: hideAll, count: count };

  UI.selfTest.extend('bubble: 挂上、换字不叠、收掉', function () {
    var host = document.createElement('button');
    host.textContent = 'x';
    document.body.appendChild(host);
    UI.bubble.show(host, '第一条');
    UI.bubble.show(host, '第二条');
    var one = UI.bubble.count() === 1;
    var txt = host && document.querySelector('.yr-bubble') ? document.querySelector('.yr-bubble').textContent : '';
    var hid = UI.bubble.hide(host);
    var clean = UI.bubble.count() === 0;
    host.remove();
    if (!one || txt !== '第二条' || !hid || !clean) {
      throw new Error('气泡不对：' + one + '/' + txt + '/' + hid + '/' + clean);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
