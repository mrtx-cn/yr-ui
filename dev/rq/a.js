/* 分批加载自检用的最小分片：只做一件事——把"我执行过了"记下来。
   fixture 而不是真控件，是为了让这页在干净克隆上也跑得动（dist\ 是产物，不入库）。 */
(function () {
  'use strict';
  window.__RQ__ = window.__RQ__ || [];
  window.__RQ__.push('a');
})();
