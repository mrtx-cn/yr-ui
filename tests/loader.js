/*! tests\loader.js | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui | MIT */
/**
 * 测试数据加载器（`docs\测试与数据.md` 第三节）。
 *
 * 为什么要有两条通路：`file://` 下 `fetch` 会被 CORS 拦掉（Chrome、Firefox 都拦），
 * 而"测试页允许双击打开、不起服务器"是这个项目写死的原则。所以：
 *   - http/https：`fetch` 取 `testdata\<path>.json`
 *   - `file://` ：注入 `<path>.json.js`，读它挂上的 `YR_FIXTURES['<点分 id>']`
 * 两份文件由 `tools\make-fixtures.ps1` 从 json 派生，不手工维护。
 */
(function (global) {
  'use strict';

  var YR = global.YR = global.YR || {};
  var Test = YR.Test = YR.Test || {};
  var cache = {};

  /**
   * 把 `grid/multi-page` 归一成不带前缀、不带扩展名的路径。
   * @param {string} pathLike 允许写 `grid/multi-page`、`grid\multi-page`、`grid/multi-page.json`
   * @returns {string} 归一后的路径
   */
  function norm(pathLike) {
    return String(pathLike || '')
      .replace(/\\/g, '/')
      .replace(/^\.?\/+/, '')
      .replace(/^testdata\//, '')
      .replace(/\.json(\.js)?$/, '');
  }

  function url(path, ext) {
    return '../testdata/' + path + ext;
  }

  function isHttp() {
    return /^https?:$/.test(global.location.protocol);
  }

  /**
   * 取一份 fixture。
   * @param {string} pathLike 用例路径，如 `grid/multi-page`
   * @returns {Promise<Object>} 解析后的 fixture 对象
   */
  Test.load = function (pathLike) {
    var p = norm(pathLike);
    if (!p) { return Promise.reject(new Error('fixture 路径为空')); }
    if (cache[p]) { return Promise.resolve(cache[p]); }

    if (isHttp()) {
      return fetch(url(p, '.json')).then(function (res) {
        if (!res.ok) { throw new Error('fixture 取不到：' + p + '（HTTP ' + res.status + '）'); }
        return res.json();
      }).then(function (data) {
        cache[p] = data;
        return data;
      });
    }

    return new Promise(function (resolve, reject) {
      var id = p.replace(/\//g, '.');
      var s = global.document.createElement('script');
      s.src = url(p, '.json.js');
      s.onload = function () {
        var data = global.YR_FIXTURES && global.YR_FIXTURES[id];
        if (!data) {
          reject(new Error('fixture 没挂上：' + id + '（.json.js 里的 id 与路径不一致？）'));
          return;
        }
        cache[p] = data;
        resolve(data);
      };
      s.onerror = function () {
        reject(new Error('fixture 缺失：' + p + '.json.js（跑一次 tools\\make-fixtures.ps1）'));
      };
      global.document.head.appendChild(s);
    });
  };

  /**
   * 取清单（`testdata\index.json`）。测试页靠它列用例，不把文件名写死在页面里。
   * @returns {Promise<Object>} 清单对象
   */
  Test.index = function () {
    return Test.load('index');
  };

  /**
   * 清缓存。改了 fixture 不刷新页面重跑时用。
   * @returns {void}
   */
  Test.clear = function () {
    cache = {};
  };

  global.YR = YR;
})(window);
