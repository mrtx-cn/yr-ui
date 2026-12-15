window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["grid.empty"] = {
  "schema": 1,
  "id": "grid.empty",
  "title": "表格 · 空表",
  "note": "空态占位、表头仍在、分页条隐藏",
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
    "rows": []
  },
  "expect": {
    "rowCount": 0,
    "headVisible": true,
    "pagerVisible": false
  }
};
