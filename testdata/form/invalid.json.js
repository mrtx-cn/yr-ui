window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["form.invalid"] = {
  "schema": 1,
  "id": "form.invalid",
  "title": "表单 · 校验失败",
  "note": "必填为空、格式错、超长三种失败态一起出，验证错误提示与 aria",
  "payload": {
    "fields": [
      {
        "id": "user",
        "type": "input",
        "label": "用户名",
        "value": "",
        "required": true
      },
      {
        "id": "email",
        "type": "input",
        "label": "邮箱",
        "value": "not-an-email",
        "rule": "email"
      },
      {
        "id": "memo",
        "type": "input",
        "label": "备注",
        "value": "长长长长长长长长长长长长",
        "maxLength": 8
      },
      {
        "id": "start",
        "type": "date",
        "label": "开始日期",
        "value": "",
        "required": true
      }
    ]
  },
  "expect": {
    "fieldCount": 4,
    "invalidCount": 4,
    "ariaInvalid": true
  }
};
