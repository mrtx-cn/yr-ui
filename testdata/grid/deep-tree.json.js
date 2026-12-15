window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["grid.deep-tree"] = {
  "schema": 1,
  "id": "grid.deep-tree",
  "title": "表格 · 5 层树",
  "note": "5 层展开/收起、缩进、父行折叠后子行不占位",
  "payload": {
    "columns": [
      {
        "title": "名称",
        "field": "name",
        "width": 260,
        "tree": true
      },
      {
        "title": "编码",
        "field": "code",
        "width": 140
      }
    ],
    "rows": [
      {
        "code": "T1",
        "name": "一级 · 华中",
        "children": [
          {
            "code": "T11",
            "name": "二级 · 湖北",
            "children": [
              {
                "code": "T111",
                "name": "三级 · 宜昌",
                "children": [
                  {
                    "code": "T1111",
                    "name": "四级 · 西陵",
                    "children": [
                      {
                        "code": "T11111",
                        "name": "五级 · 某街道"
                      }
                    ]
                  }
                ]
              }
            ]
          },
          {
            "code": "T12",
            "name": "二级 · 湖南"
          }
        ]
      },
      {
        "code": "T2",
        "name": "一级 · 华东",
        "children": [
          {
            "code": "T21",
            "name": "二级 · 江苏"
          }
        ]
      }
    ],
    "dataTree": true,
    "childrenField": "children"
  },
  "expect": {
    "depth": 5,
    "topRows": 2
  }
};
