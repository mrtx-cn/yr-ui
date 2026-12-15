window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["error.server-500"] = {
  "schema": 1,
  "id": "error.server-500",
  "title": "错误 · 服务端 500",
  "note": "验 5xx 态：文案不暴露堆栈，只给请求号",
  "payload": {
    "ok": false,
    "status": 500,
    "code": "E_SERVER",
    "message": "服务内部错误",
    "traceId": "r-20261215-0001",
    "retryable": true
  },
  "expect": {
    "showRetry": true,
    "leakStack": false
  }
};
