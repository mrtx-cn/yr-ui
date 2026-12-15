window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["index"] = {
    "schema":  1,
    "id":  "index",
    "title":  "fixture 清单",
    "note":  "由 tools\\make-fixtures.ps1 生成，别手改",
    "count":  15,
    "items":  [
                  {
                      "id":  "error.forbidden-403",
                      "title":  "错误 · 无权限 403",
                      "path":  "error/forbidden-403.json",
                      "bytes":  404,
                      "note":  "验 403 态：不提示重试（重试也没用），给\"换账号\"出口"
                  },
                  {
                      "id":  "error.server-500",
                      "title":  "错误 · 服务端 500",
                      "path":  "error/server-500.json",
                      "bytes":  389,
                      "note":  "验 5xx 态：文案不暴露堆栈，只给请求号"
                  },
                  {
                      "id":  "error.timeout",
                      "title":  "错误 · 超时",
                      "path":  "error/timeout.json",
                      "bytes":  400,
                      "note":  "不是真发请求：把这份对象当加载器的返回值，验超时态渲染与重试按钮"
                  },
                  {
                      "id":  "expected.mobile-six",
                      "title":  "六档尺寸回归基线",
                      "path":  "expected/mobile-six.json",
                      "bytes":  2826,
                      "note":  "尺寸取自 docs\\项目目标.md 第五节验收口径 2。数字由 tools\\six-baseline.ps1 -Record 在真 Gecko 里实测回填（样张 dev\\mobile-six.html：6 列 60 行、每页 20、带任务栏）；cols 只数数据列（不含 # 行号列），rows 只数完整可见行，taskbar 是任务栏实际高度。禁止手填猜数。"
                  },
                  {
                      "id":  "form.basic",
                      "title":  "表单 · 基础",
                      "path":  "form/basic.json",
                      "bytes":  1330,
                      "note":  "输入 / 下拉 / 复选 / 日期四件的正常态取值"
                  },
                  {
                      "id":  "form.invalid",
                      "title":  "表单 · 校验失败",
                      "path":  "form/invalid.json",
                      "bytes":  910,
                      "note":  "必填为空、格式错、超长三种失败态一起出，验证错误提示与 aria"
                  },
                  {
                      "id":  "grid.cjk-long",
                      "title":  "表格 · 中文长文本",
                      "path":  "grid/cjk-long.json",
                      "bytes":  2017,
                      "note":  "省略号、换行、行高一致；长串不可断词怎么处置"
                  },
                  {
                      "id":  "grid.deep-tree",
                      "title":  "表格 · 5 层树",
                      "path":  "grid/deep-tree.json",
                      "bytes":  1529,
                      "note":  "5 层展开/收起、缩进、父行折叠后子行不占位"
                  },
                  {
                      "id":  "grid.edge-chars",
                      "title":  "表格 · 特殊字符",
                      "path":  "grid/edge-chars.json",
                      "bytes":  1934,
                      "note":  "emoji、零宽字符、组合符、RTL 混排、HTML 片段、制表符不撑破列宽也不执行"
                  },
                  {
                      "id":  "grid.empty",
                      "title":  "表格 · 空表",
                      "path":  "grid/empty.json",
                      "bytes":  899,
                      "note":  "空态占位、表头仍在、分页条隐藏"
                  },
                  {
                      "id":  "grid.huge",
                      "title":  "表格 · 10000 行（虚拟滚动）",
                      "path":  "grid/huge.json",
                      "bytes":  1124724,
                      "note":  "按公式确定性生成：code=H00001..H10000，name=高性能行 N，qty=(N*17)%500，price=(N%1000)/10+1，status 四态循环，date 取 2026-10 起的日期。虚拟滚动卡不卡、首屏渲染时间可测"
                  },
                  {
                      "id":  "grid.multi-page",
                      "title":  "表格 · 500 行分页",
                      "path":  "grid/multi-page.json",
                      "bytes":  88253,
                      "note":  "验证分页条、页码跳转、翻页后选中态清空"
                  },
                  {
                      "id":  "grid.one-page",
                      "title":  "表格 · 20 行单页",
                      "path":  "grid/one-page.json",
                      "bytes":  4259,
                      "note":  "不出现分页条"
                  },
                  {
                      "id":  "grid.wide-cols",
                      "title":  "表格 · 30 列",
                      "path":  "grid/wide-cols.json",
                      "bytes":  12016,
                      "note":  "横向滚动、列冻结、列宽拖拽；表宽约 2700px，桌面也要滚"
                  },
                  {
                      "id":  "security.xss-cases",
                      "title":  "安全 · 富文本净化样本集",
                      "path":  "security/xss-cases.json",
                      "bytes":  5774,
                      "note":  "每条给一段恶意或被剥离的 HTML，喂给 editor.setValue 后取 getValue，断言输出里不许出现 forbid、必须留住 keep。页面见 dev\\editor-xss.html。样本只覆盖净化器该做的事（标签与属性白名单、协议白名单、实体不解码），不覆盖服务端职责。"
                  }
              ]
};
