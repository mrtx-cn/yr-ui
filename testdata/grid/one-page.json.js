window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["grid.one-page"] = {
  "schema": 1,
  "id": "grid.one-page",
  "title": "表格 · 20 行单页",
  "note": "不出现分页条",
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
        "code": "A001",
        "name": "物料 1",
        "qty": 8,
        "price": 15.75,
        "status": "停用",
        "date": "2026-12-02"
      },
      {
        "code": "A002",
        "name": "物料 2",
        "qty": 15,
        "price": 19.0,
        "status": "待审",
        "date": "2026-12-03"
      },
      {
        "code": "A003",
        "name": "物料 3",
        "qty": 22,
        "price": 22.25,
        "status": "正常",
        "date": "2026-12-04"
      },
      {
        "code": "A004",
        "name": "物料 4",
        "qty": 29,
        "price": 25.5,
        "status": "停用",
        "date": "2026-12-05"
      },
      {
        "code": "A005",
        "name": "物料 5",
        "qty": 36,
        "price": 28.75,
        "status": "待审",
        "date": "2026-12-06"
      },
      {
        "code": "A006",
        "name": "物料 6",
        "qty": 43,
        "price": 32.0,
        "status": "正常",
        "date": "2026-12-07"
      },
      {
        "code": "A007",
        "name": "物料 7",
        "qty": 50,
        "price": 35.25,
        "status": "停用",
        "date": "2026-12-08"
      },
      {
        "code": "A008",
        "name": "物料 8",
        "qty": 57,
        "price": 38.5,
        "status": "待审",
        "date": "2026-12-09"
      },
      {
        "code": "A009",
        "name": "物料 9",
        "qty": 64,
        "price": 41.75,
        "status": "正常",
        "date": "2026-12-10"
      },
      {
        "code": "A010",
        "name": "物料 10",
        "qty": 71,
        "price": 45.0,
        "status": "停用",
        "date": "2026-12-11"
      },
      {
        "code": "A011",
        "name": "物料 11",
        "qty": 78,
        "price": 48.25,
        "status": "待审",
        "date": "2026-12-12"
      },
      {
        "code": "A012",
        "name": "物料 12",
        "qty": 85,
        "price": 51.5,
        "status": "正常",
        "date": "2026-12-13"
      },
      {
        "code": "A013",
        "name": "物料 13",
        "qty": 2,
        "price": 54.75,
        "status": "停用",
        "date": "2026-12-14"
      },
      {
        "code": "A014",
        "name": "物料 14",
        "qty": 9,
        "price": 58.0,
        "status": "待审",
        "date": "2026-12-15"
      },
      {
        "code": "A015",
        "name": "物料 15",
        "qty": 16,
        "price": 61.25,
        "status": "正常",
        "date": "2026-12-16"
      },
      {
        "code": "A016",
        "name": "物料 16",
        "qty": 23,
        "price": 64.5,
        "status": "停用",
        "date": "2026-12-17"
      },
      {
        "code": "A017",
        "name": "物料 17",
        "qty": 30,
        "price": 67.75,
        "status": "待审",
        "date": "2026-12-18"
      },
      {
        "code": "A018",
        "name": "物料 18",
        "qty": 37,
        "price": 71.0,
        "status": "正常",
        "date": "2026-12-19"
      },
      {
        "code": "A019",
        "name": "物料 19",
        "qty": 44,
        "price": 74.25,
        "status": "停用",
        "date": "2026-12-20"
      },
      {
        "code": "A020",
        "name": "物料 20",
        "qty": 51,
        "price": 77.5,
        "status": "待审",
        "date": "2026-12-21"
      }
    ],
    "pageSize": 20
  },
  "expect": {
    "rowCount": 20,
    "pagerVisible": false
  }
};
