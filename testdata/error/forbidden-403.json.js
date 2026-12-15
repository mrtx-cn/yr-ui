window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["error.forbidden-403"] = {
  "schema": 1,
  "id": "error.forbidden-403",
  "title": "错误 · 无权限 403",
  "note": "验 403 态：不提示重试（重试也没用），给\"换账号\"出口",
  "payload": {
    "ok": false,
    "status": 403,
    "code": "E_FORBIDDEN",
    "message": "没有查看该数据的权限",
    "retryable": false
  },
  "expect": {
    "showRetry": false,
    "showSwitchAccount": true
  }
};
