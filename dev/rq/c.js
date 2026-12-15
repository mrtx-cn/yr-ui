/* 分批加载自检：并发去重专用片。两个 Promise 同时要它，脚本只能执行一次。 */
(function () {
  'use strict';
  window.__RQ__ = window.__RQ__ || [];
  window.__RQ__.push('c');
})();
