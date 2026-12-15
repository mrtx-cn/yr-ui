window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["grid.edge-chars"] = {
  "schema": 1,
  "id": "grid.edge-chars",
  "title": "表格 · 特殊字符",
  "note": "emoji、零宽字符、组合符、RTL 混排、HTML 片段、制表符不撑破列宽也不执行",
  "payload": {
    "columns": [
      {
        "title": "编码",
        "field": "code",
        "width": 110
      },
      {
        "title": "名称",
        "field": "name",
        "width": 180
      },
      {
        "title": "数量",
        "field": "qty",
        "width": 90,
        "align": "right"
      },
      {
        "title": "单价",
        "field": "price",
        "formatter": "money",
        "width": 100,
        "align": "right"
      },
      {
        "title": "状态",
        "field": "status",
        "width": 90
      },
      {
        "title": "日期",
        "field": "date",
        "width": 130
      }
    ],
    "rows": [
      {
        "code": "E001",
        "name": "😀 表情开头",
        "memo": "零宽字符：​中间‍有零宽",
        "qty": 1,
        "price": 0.1,
        "status": "正常",
        "date": "2026-12-04"
      },
      {
        "code": "E002",
        "name": "组合符 áë",
        "memo": "RTL 混排：مرحبا ABC שלום",
        "qty": 2,
        "price": 9.99,
        "status": "待审",
        "date": "2026-12-05"
      },
      {
        "code": "E003",
        "name": "<script>alert(1)</script>",
        "memo": "HTML 片段必须当文本显示，不许执行",
        "qty": 3,
        "price": 1000,
        "status": "冻结",
        "date": "2026-12-06"
      },
      {
        "code": "E004",
        "name": "制表符\t与反斜杠 \\ 与引号 \"",
        "memo": "JSON 转义后仍要原样显示",
        "qty": 4,
        "price": -12.5,
        "status": "正常",
        "date": "2026-12-07"
      }
    ]
  },
  "expect": {
    "rowCount": 4,
    "noScriptExecuted": true,
    "rtlIsolated": true
  }
};
