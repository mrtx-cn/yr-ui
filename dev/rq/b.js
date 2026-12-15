/* 分批加载自检：依赖 a 的第二片。顺序断言靠 __RQ__ 里 'a' 在 'b' 前面。 */
(function () {
  'use strict';
  window.__RQ__ = window.__RQ__ || [];
  window.__RQ__.push('b');
})();
