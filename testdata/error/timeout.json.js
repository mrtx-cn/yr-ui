window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["error.timeout"] = {
  "schema": 1,
  "id": "error.timeout",
  "title": "错误 · 超时",
  "note": "不是真发请求：把这份对象当加载器的返回值，验超时态渲染与重试按钮",
  "payload": {
    "ok": false,
    "status": 0,
    "code": "ETIMEDOUT",
    "message": "请求超时（30000 ms）",
    "retryable": true
  },
  "expect": {
    "showRetry": true,
    "showCode": "ETIMEDOUT"
  }
};
