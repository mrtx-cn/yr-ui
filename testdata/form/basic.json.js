window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["form.basic"] = {
  "schema": 1,
  "id": "form.basic",
  "title": "表单 · 基础",
  "note": "输入 / 下拉 / 复选 / 日期四件的正常态取值",
  "payload": {
    "fields": [
      {
        "id": "user",
        "type": "input",
        "label": "用户名",
        "value": "ygl",
        "required": true,
        "maxLength": 32
      },
      {
        "id": "dept",
        "type": "combo",
        "label": "部门",
        "value": "dev",
        "options": [
          {
            "text": "开发部",
            "value": "dev"
          },
          {
            "text": "运维部",
            "value": "ops"
          }
        ]
      },
      {
        "id": "notify",
        "type": "check",
        "label": "接收通知",
        "value": [
          "mail",
          "sms"
        ],
        "options": [
          {
            "text": "邮件",
            "value": "mail"
          },
          {
            "text": "短信",
            "value": "sms"
          },
          {
            "text": "不接收",
            "value": "none"
          }
        ]
      },
      {
        "id": "start",
        "type": "date",
        "label": "开始日期",
        "value": "2026-12-15",
        "format": "yyyy-MM-dd"
      }
    ]
  },
  "expect": {
    "fieldCount": 4,
    "allValid": true
  }
};
