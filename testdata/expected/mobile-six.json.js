window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["expected.mobile-six"] = {
    "schema":  1,
    "id":  "expected.mobile-six",
    "title":  "六档尺寸回归基线",
    "note":  "尺寸取自 docs\\项目目标.md 第五节验收口径 2。数字由 tools\\six-baseline.ps1 -Record 在真 Gecko 里实测回填（样张 dev\\mobile-six.html：6 列 60 行、每页 20、带任务栏）；cols 只数数据列（不含 # 行号列），rows 只数完整可见行，taskbar 是任务栏实际高度。禁止手填猜数。",
    "state":  "measured",
    "cases":  [
                  {
                      "size":  "375x667",
                      "viewport":  [
                                       375,
                                       667
                                   ],
                      "cols":  3,
                      "rows":  15,
                      "pages":  3,
                      "taskbar":  40
                  },
                  {
                      "size":  "402x874",
                      "viewport":  [
                                       402,
                                       874
                                   ],
                      "cols":  4,
                      "rows":  20,
                      "pages":  3,
                      "taskbar":  40
                  },
                  {
                      "size":  "430x932",
                      "viewport":  [
                                       430,
                                       932
                                   ],
                      "cols":  4,
                      "rows":  20,
                      "pages":  3,
                      "taskbar":  40
                  },
                  {
                      "size":  "568x320",
                      "viewport":  [
                                       568,
                                       320
                                   ],
                      "cols":  5,
                      "rows":  4,
                      "pages":  3,
                      "taskbar":  40
                  },
                  {
                      "size":  "667x375",
                      "viewport":  [
                                       667,
                                       375
                                   ],
                      "cols":  6,
                      "rows":  6,
                      "pages":  3,
                      "taskbar":  40
                  },
                  {
                      "size":  "812x375",
                      "viewport":  [
                                       812,
                                       375
                                   ],
                      "cols":  6,
                      "rows":  6,
                      "pages":  3,
                      "taskbar":  40
                  }
              ]
};
