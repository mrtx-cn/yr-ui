window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["grid.cjk-long"] = {
  "schema": 1,
  "id": "grid.cjk-long",
  "title": "表格 · 中文长文本",
  "note": "省略号、换行、行高一致；长串不可断词怎么处置",
  "payload": {
    "columns": [
      {
        "title": "编码",
        "field": "code",
        "width": 90
      },
      {
        "title": "名称（长）",
        "field": "name",
        "width": 220
      },
      {
        "title": "备注（含换行）",
        "field": "memo",
        "formatter": "textarea",
        "width": 280
      },
      {
        "title": "数量",
        "field": "qty",
        "width": 80
      },
      {
        "title": "金额",
        "field": "price",
        "formatter": "money",
        "width": 110
      },
      {
        "title": "状态",
        "field": "status",
        "width": 80
      }
    ],
    "rows": [
      {
        "code": "C001",
        "name": "宜昌亚荣软件开发有限公司 · 智慧园区综合管理平台（二期）前端重构与可视化看板建设服务采购合同",
        "memo": "第一行：这条说明故意写得很长，用来验证单元格在宽度不足时是否出省略号、什么时候才换行。\n第二行：手动换行必须保留，行高要一致，不能一行突然变两行高。",
        "qty": 1,
        "price": 128000,
        "status": "正常",
        "date": "2026-12-01"
      },
      {
        "code": "C002",
        "name": "短名",
        "memo": "对照行：这一格的文字很短，用来比行高",
        "qty": 2,
        "price": 3.5,
        "status": "正常",
        "date": "2026-12-02"
      },
      {
        "code": "C003",
        "name": "超长无空格英文串 WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
        "memo": "不可断词的长串要么溢出要么强制断，二选一，不许撑破表格",
        "qty": 3,
        "price": 42,
        "status": "待审",
        "date": "2026-12-03"
      }
    ]
  },
  "expect": {
    "rowCount": 3,
    "rowHeightUniform": true
  }
};
