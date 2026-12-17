/*!
 * yrui · desk-data
 * @module      demo-desk
 * @name        桌面示例数据：控件清单里每一项的活样本
 * @dep         core,util
 * @since       1.4.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR = global.YR || {};
  var ED = YR.ED = YR.ED || {};

  /**
   * 一条样本的通用尾巴：块与块之间留口气。
   *
   * `UI.page` 不给 layout 的节点就是普通 div，按文档流竖着排——正好是"一窗一样本"
   * 想要的排版，不用手工算坐标。宽高归 layout 管，`UI.style` 的锁定名单会把它们忽略掉，
   * 所以这里只写外边距。
   * @param {string} [mb] 下外边距
   * @returns {Object} style 段
   */
  function gap(mb) {
    return { marginBottom: mb || '12px' };
  }

  /**
   * 表格这一类要显式宽度：grid 是挂载时按宿主宽度算列宽的，没宽就是零宽。
   * @param {number} w 宽
   * @param {number} h 高
   * @returns {Object} layout 段
   */
  function box(w, h) {
    return { w: w, h: h };
  }

  var ROWS = [
    { code: 'C-001', name: '宜昌亚荣', qty: 12, amt: 12800 },
    { code: 'C-002', name: '兴山建材', qty: 8, amt: 6400 },
    { code: 'C-003', name: '林生全车件', qty: 2, amt: 280 },
    { code: 'C-004', name: '远安物流', qty: 30, amt: 31500 }
  ];

  /**
   * 桌面图标清单。一项 = 一个图标 + 一扇窗。
   *
   * `page` 是 page 形态的窗口内容（走 `UI.page`，和编辑器摆出来的是同一种 schema）；
   * `dom` 是 node 形态（自己造 DOM 塞进去），给弹层类控件用——对话框、菜单、提示
   * 没有"摆在页面上"的形态，硬塞进 schema 只会得到一个看不见的节点。
   */
  ED.DESK = [
    // ---- 表单 ----
    {
      id: 'input', text: '输入框', char: '输', group: '表单', w: 700, h: 660,
      blurb: '普通、多行、必填，外加密码、搜索、数字、格式校验、只读、禁用——九种挤一屏',
      page: {
        children: [
          { id: 'a1', type: 'input', props: { placeholder: '普通输入框' }, style: gap() },
          { id: 'a2', type: 'input', props: { type: 'textarea', rows: 3, placeholder: '多行输入：这几行都能打' },
            style: gap() },
          { id: 'a3', type: 'input', props: { placeholder: '必填，空着提交会拦', required: true }, style: gap() },
          // 下面这几条是照 XUI 的 Input 示例补的：那边一屏摆了 19 种，咱们原来只摆了 3 种
          { id: 'a4', type: 'input', props: { type: 'password', placeholder: '密码：打出来是点' },
            style: gap() },
          { id: 'a5', type: 'input', props: {
            type: 'search', placeholder: '搜索：右边带清除叉', maxlength: 20
          }, style: gap() },
          { id: 'a6', type: 'input', props: { type: 'number', placeholder: '数字：只能填数字' },
            style: gap() },
          { id: 'a7', type: 'input', props: {
            placeholder: '手机号：格式不对提交被拦', pattern: '^1\\d{10}$'
          }, style: gap() },
          { id: 'a8', type: 'input', props: { value: '只读：能选能拷，不让改', readonly: true },
            style: gap() },
          { id: 'a9', type: 'input', props: { value: '禁用：灰的那一种', disabled: true } }
        ]
      }
    },
    {
      id: 'combo', text: '下拉输入', char: '选', group: '表单', w: 700, h: 470,
      blurb: '从上往下数：① 能打字的单选 ② 多选 ③ 禁用 ④ 最多两项 ⑤ 必填',
      page: {
        children: [
          { id: 'b1', type: 'combo', props: {
            placeholder: '① 点开还能打字搜',
            items: [{ v: 'A', text: '一号仓' }, { v: 'B', text: '二号仓' }, { v: 'C', text: '三号仓' }],
            filter: true
          }, style: gap() },
          { id: 'b2', type: 'combo', props: {
            multiple: true, placeholder: '② 能勾好几个',
            value: ['x'],
            items: [{ v: 'x', text: '华东' }, { v: 'y', text: '华中' }, { v: 'z', text: '西南' }]
          }, style: gap() },
          // XUI 的 ComboInput 摆了 24 种：这边补最常用的三条——禁用、多选上限、必填
          { id: 'b3', type: 'combo', props: {
            disabled: true, value: 'A',
            items: [{ v: 'A', text: '③ 禁用：灰的，点不动' }, { v: 'B', text: '二号仓' }]
          }, style: gap() },
          { id: 'b4', type: 'combo', props: {
            multiple: true, max: 2, placeholder: '④ 最多选两项，再点就不进了',
            items: [{ v: 'p', text: '甲' }, { v: 'q', text: '乙' }, { v: 'r', text: '丙' }, { v: 's', text: '丁' }]
          }, style: gap() },
          { id: 'b5', type: 'combo', props: {
            required: true, placeholder: '⑤ 必填：不选提交会被拦',
            items: [{ v: '1', text: '必选项一' }, { v: '2', text: '必选项二' }]
          } }
        ]
      }
    },
    {
      id: 'check', text: '勾选', char: '勾', group: '表单', w: 700, h: 420,
      blurb: '复选、单选、开关三种形态，外加整组禁用',
      page: {
        children: [
          { id: 'c1', type: 'check', props: {
            options: [{ value: 'vip', label: '重点客户' }, { value: 'pay', label: '已结清' }],
            value: ['vip']
          }, style: gap() },
          { id: 'c2', type: 'check', props: {
            mode: 'radio', name: 'pay-method',
            options: [{ value: 'cash', label: '现金' }, { value: 'card', label: '刷卡' }]
          }, style: gap() },
          // XUI 的 CheckBox 还摆了图标、阴影、全选联动：开关和禁用这两条最常用，先补上
          { id: 'c3', type: 'check', props: {
            mode: 'switch', options: [{ value: true, label: '启用到货提醒' }], value: true
          }, style: gap() },
          { id: 'c4', type: 'check', props: {
            disabled: true, options: [{ value: 'a', label: '禁用的一整组，点不动' }]
          } }
        ]
      }
    },
    {
      id: 'date', text: '日期时间', char: '历', group: '表单', w: 700, h: 450,
      blurb: '从上往下数：① 日期 ② 日期时间 ③ 起止区间 ④ 只许选 2026 年 ⑤ 禁用',
      page: {
        children: [
          { id: 'd1', type: 'date', props: { mode: 'date', value: '2026-06-01' }, style: gap() },
          { id: 'd2', type: 'date', props: { mode: 'datetime', value: '2026-06-01 08:30' }, style: gap() },
          // XUI 那边日期和时间是两个控件，这边 date 一个带三种 mode：把区间和边界补上
          { id: 'd3', type: 'date', props: { mode: 'range', value: '2026-06-01', value2: '2026-06-30' }, style: gap() },
          { id: 'd4', type: 'date', props: {
            mode: 'date', min: '2026-01-01', max: '2026-12-31'
          }, style: gap() },
          { id: 'd5', type: 'date', props: {
            mode: 'date', value: '2026-06-01', disabled: true
          } }
        ]
      }
    },
    {
      id: 'editor', text: '富文本', char: '稿', group: '表单', w: 700, h: 520,
      blurb: '① 带工具条，随便写 ② 只读：工具条还在，正文改不动',
      page: {
        children: [
          { id: 'e1', type: 'editor', props: { placeholder: '在这里写正文，工具条在上面' }, layout: box(620, 220) },
          // XUI 的 RichEditor 还摆了自定义命令条与禁用：只读这条最常用——审批过的正文就得锁住
          { id: 'e2', type: 'editor', props: {
            readonly: true, value: '这段是只读的：工具条还在，但正文改不动。审批过的单据就是这样。'
          }, layout: box(620, 120) }
        ]
      }
    },
    {
      id: 'json', text: 'JSON 编辑', char: 'J', group: '表单', w: 900, h: 760,
      blurb: '运维和客户在后台改配置用的那种：树里一层层点开改值，也能整段粘进来校验',
      page: {
        children: [
          { id: 'j1', type: 'json', props: {
            // 一眼就是真在用的配置：邮箱密码那一项是空的，运维进来就是补它
            value: {
              site: { name: '宜昌亚荣', port: 8080, https: true, home: '/www/mrtx.cn' },
              db: { host: '10.0.0.8', port: 5432, user: 'yrui', pool: 20, ssl: true },
              mail: { host: 'smtp.mrtx.cn', port: 465, user: 'noreply@mrtx.cn', pass: null },
              modules: ['customer', 'order', 'board'],
              backup: { at: '03:30', keep: 30 }
            }
          }, layout: box(840, 640) }
        ]
      }
    },
    {
      id: 'upload', text: '文件上传', char: '传', group: '表单', w: 700, h: 290,
      blurb: '选文件、看进度、图片视频点缩略图放大看',
      page: {
        children: [
          { id: 'f1', type: 'upload', props: { accept: 'image/*', maxCount: 3, multiple: true },
            layout: box(620, 130) }
        ]
      }
    },
    {
      id: 'form', text: '表单', char: '单', group: '表单', w: 700, h: 400,
      blurb: '① 竖排带标签 ② 横排：标签和控件挤一行，成对字段就用它',
      page: {
        children: [
          {
            id: 'g1', type: 'form',
            props: { labels: { g2: '客户名称', g3: '联系电话' }, labelWidth: 96 },
            children: [
              { id: 'g2', type: 'input', slot: 'body', props: { placeholder: '必填', required: true } },
              { id: 'g3', type: 'input', slot: 'body', props: { placeholder: '选填' } }
            ]
          },
          // 横排那一种：标签跟控件挤一行，"起止日期"这类成对字段就有了位置
          {
            id: 'g4', type: 'form',
            props: { inline: true, labels: { g5: '起', g6: '至' }, summary: false },
            children: [
              { id: 'g5', type: 'input', slot: 'body', props: { placeholder: '2026-01-01' } },
              { id: 'g6', type: 'input', slot: 'body', props: { placeholder: '2026-12-31' } }
            ]
          }
        ]
      }
    },

    // ---- 表格 ----
    {
      id: 'grid', text: '数据表格', char: '表', group: '表格', w: 700, h: 600,
      blurb: '① 普通表 ② 能勾选、行内改、列头筛，左边两列冻住',
      page: {
        children: [
          {
            id: 'h1', type: 'grid',
            props: {
              rowKey: 'code',
              columns: [
                { field: 'code', title: '编号', width: 110 },
                { field: 'name', title: '客户', width: 160 },
                { field: 'qty', title: '数量', width: 90, type: 'num', align: 'right' },
                { field: 'amt', title: '金额', width: 120, type: 'num', align: 'right' }
              ],
              data: ROWS
            },
            layout: box(620, 240)
          },
          // 第二张：行内能改、列头能筛、左边两列冻住。XUI 那边一张表就是一个格子；
          // 这张是"真能录数"的形态，客户看见"双击就改"才算信这框架能干活
          {
            id: 'h2', type: 'grid',
            props: {
              rowKey: 'code',
              selectable: 'multi',
              filterRow: true,
              columns: [
                { field: 'code', title: '编号', width: 96, frozen: 'left' },
                { field: 'name', title: '客户', width: 150, editor: 'text' },
                { field: 'qty', title: '数量', width: 84, type: 'num', align: 'right', editor: 'number' },
                { field: 'amt', title: '金额', width: 110, type: 'num', align: 'right' }
              ],
              data: ROWS
            },
            style: gap('8px'),
            layout: box(620, 250)
          }
        ]
      }
    },
    {
      id: 'pagebar', text: '分页条', char: '页', group: '表格', w: 700, h: 300,
      blurb: '总数、每页多少、翻到第几页',
      page: {
        children: [
          { id: 'i1', type: 'pagebar', props: { total: 1280, size: 20 }, layout: box(620, 48) }
        ]
      }
    },
    {
      id: 'pager', text: '分页器', char: '步', group: '表格', w: 700, h: 300,
      blurb: '一步一格的向导条，适合"填完三步再提交"',
      page: {
        children: [
          { id: 'j1', type: 'pager', props: { count: 4, index: 1, labels: ['填单', '核对', '提交', '完成'] },
            layout: box(620, 64) }
        ]
      }
    },

    // ---- 容器 ----
    {
      id: 'layout', text: '分栏', char: '栏', group: '容器', w: 700, h: 430,
      blurb: '① 左右两块，中间能拖，窗窄了自己改上下 ② 左栏能收起来',
      page: {
        children: [
          {
            id: 'k1', type: 'layout',
            props: {
              breakpoint: 300,
              panes: [{ id: 'l', title: '列表', size: 200 }, { id: 'r', title: '详情', fill: true }]
            },
            layout: box(620, 140),
            children: [
              { id: 'k2', type: 'input', slot: 'l', props: { placeholder: '左边这一栏' } },
              { id: 'k3', type: 'input', slot: 'r', props: { placeholder: '右边这一栏' } }
            ]
          },
          // 可折叠的那一栏：XUI 的 Fieldset/Group 都能收起来，这边靠 panes 上的 collapsible
          {
            id: 'k4', type: 'layout',
            props: {
              breakpoint: 300,
              panes: [
                { id: 'l2', title: '能收起来', size: 200, collapsible: true },
                { id: 'r2', title: '主区', fill: true }
              ]
            },
            style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--yr-color-line-strong)' },
            layout: box(620, 130),
            children: [
              { id: 'k5', type: 'input', slot: 'l2', props: { placeholder: '这一栏点标题右边能收' } },
              { id: 'k6', type: 'input', slot: 'r2', props: { placeholder: '主区一直在' } }
            ]
          }
        ]
      }
    },
    {
      id: 'tabs', text: '标签页', char: '签', group: '容器', w: 700, h: 420,
      blurb: '① 两个标签，带关闭叉 ② 不带叉，开局就停在第 2 页',
      page: {
        children: [
          {
            id: 'm1', type: 'tabs',
            props: { items: [{ id: 't1', title: '出库单' }, { id: 't2', title: '入库单' }], closable: true },
            layout: box(620, 150),
            children: [
              { id: 'm2', type: 'input', slot: 't1', props: { placeholder: '出库单里的字段' } },
              { id: 'm3', type: 'input', slot: 't2', props: { placeholder: '入库单里的字段' } }
            ]
          },
          // 不带关闭叉、并且开局就停在第 2 页：XUI 的 Tabs 也是这么演示 active 的
          {
            id: 'm4', type: 'tabs',
            props: {
              active: 't4',
              items: [{ id: 't3', title: '第一页' }, { id: 't4', title: '第二页（开局就在这）' }]
            },
            style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--yr-color-line-strong)' },
            layout: box(620, 130),
            children: [
              { id: 'm5', type: 'input', slot: 't3', props: { placeholder: '第一页里的字段' } },
              { id: 'm6', type: 'input', slot: 't4', props: { placeholder: '第二页里的字段' } }
            ]
          }
        ]
      }
    },
    {
      id: 'tree', text: '树', char: '树', group: '容器', w: 700, h: 470,
      blurb: '① 能勾，勾一半是半选 ② 能拖，按住往别处放',
      page: {
        children: [
          {
            id: 'n1', type: 'tree',
            props: {
              check: 'multi',
              data: [
                { id: 'w1', text: '一号库', open: true, children: [
                  { id: 'w1a', text: 'A 区' }, { id: 'w1b', text: 'B 区' }
                ] },
                { id: 'w2', text: '二号库', open: true, children: [{ id: 'w2a', text: 'C 区' }] }
              ]
            },
            layout: box(620, 165)
          },
          // 拖得动的那一棵：XUI 的 TreeView 摆的是 DragKey/DropKeys，这边一个 draggable 就开
          {
            id: 'n2', type: 'tree',
            props: {
              draggable: true,
              data: [
                { id: 'q1', text: '仓库甲', open: true,
                  children: [{ id: 'q1a', text: '拖我试试' }, { id: 'q1b', text: '甲二' }] },
                { id: 'q2', text: '仓库乙', open: true, children: [{ id: 'q2a', text: '乙一' }] }
              ]
            },
            style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--yr-color-line-strong)' },
            layout: box(620, 150)
          }
        ]
      }
    },
    {
      id: 'icons', text: '图标区', char: '图', group: '桌面', w: 700, h: 300,
      blurb: '这一页的桌面就是它铺出来的',
      page: {
        children: [
          {
            id: 'o1', type: 'icons',
            props: {
              landscape: 4,
              items: [
                { id: 'p1', text: '订单' }, { id: 'p2', text: '客户' },
                { id: 'p3', text: '库存' }, { id: 'p4', text: '报表' }
              ]
            },
            layout: box(620, 180)
          }
        ]
      }
    },

    // ---- 弹层：没有"摆在页面上"的形态，窗里给一个按钮，点开看 ----
    {
      id: 'dialog', text: '对话框', char: '框', group: '容器', w: 700, h: 300,
      blurb: '确认、抽屉、自定义按钮、不让关——点按钮各弹一个',
      dom: function (el) {
        el.appendChild(note('XUI 那边摆了 13 种，这边挑常开的四种：点一个弹一个。'));
        el.appendChild(button('确认框', function () {
          YR.UI.dialog({
            title: '作废这张单据？',
            content: '作废之后单据还在，但不能再提交。',
            mode: 'confirm'
          }).open();
        }));
        // 抽屉：从右边滑出来，适合"看一眼明细就回去"，不当道
        el.appendChild(button('抽屉', function () {
          YR.UI.dialog({
            title: '明细（抽屉）',
            mode: 'drawer',
            content: '抽屉从右边推出来，主页面还在，看两眼点叉就回去了。'
          }).open();
        }));
        // 自定义按钮：按钮上带 value，关窗时走 onClose 把它交回来
        el.appendChild(button('三个按钮的窗', function () {
          YR.UI.dialog({
            title: '保存还是放弃？',
            content: '三个按钮各回一个值，onClose 里收得到。',
            buttons: [
              { text: '取消', value: 'cancel' },
              { text: '放弃修改', type: 'danger', value: 'drop' },
              { text: '保存', type: 'primary', value: 'save' }
            ],
            onClose: function (v) {
              YR.UI.tip.toast('你选的是：' + v, { type: 'ok' });
            }
          }).open();
        }));
        // 不让关：处理中就该把人按在这儿，遮罩点到也不走
        el.appendChild(button('不让关的窗', function () {
          YR.UI.dialog({
            title: '正在提交…',
            content: 'closable: false 的窗，点遮罩、按 Esc、点叉都关不掉——得由程序关。',
            closable: false,
            mask: false
          }).open();
        }));
      }
    },
    {
      id: 'menu', text: '菜单', char: '菜', group: '容器', w: 700, h: 310,
      blurb: '按钮上的下拉带子菜单；灰区那块只认右键',
      dom: function (el) {
        el.appendChild(note('XUI 那边 MenuBar 与 PopMenu 是两件，这边一个控件两种绑法。'));
        var btn = button('点我出菜单', null);
        btn.id = 'demo-menu-anchor';
        el.appendChild(btn);
        new YR.UI.menu({
          target: '#demo-menu-anchor',
          items: [
            { id: 'new', text: '新建' },
            { id: 'open', text: '打开' },
            // 子菜单：XUI 的 MenuBar 演示的就是这一层一层往下挂
            {
              id: 'more', text: '更多工具', children: [
                { id: 'exp', text: '导出 Excel' },
                { id: 'prt', text: '打印预览' },
                { id: 'sync', text: '同步到云端', disabled: true }
              ]
            },
            { id: 'sep', sep: true },
            { id: 'del', text: '删除', disabled: true }
          ]
        });

        // 只认右键的那一种：表格行上右键出"删这一行"，左键还是原来的选中
        var zone = document.createElement('div');
        zone.id = 'demo-menu-zone';
        zone.textContent = '在这块灰区里点右键';
        zone.style.cssText = 'margin-top:12px;padding:18px;border:1px dashed var(--yr-color-line-strong);'
          + 'border-radius:8px;color:var(--yr-color-fg-weak)';
        el.appendChild(zone);
        new YR.UI.menu({
          target: '#demo-menu-zone',
          contextOnly: true,
          items: [
            { id: 'r1', text: '复制这一行' },
            { id: 'r2', text: '插一行到上面' },
            { id: 'r3', text: '删掉这一行' }
          ]
        });
      }
    },
    {
      id: 'tip', text: '提示', char: '提', group: '其他', w: 700, h: 300,
      blurb: '上排：四个方向的悬浮小字。下排：三种 toast',
      dom: function (el) {
        // XUI 没有独立的 tip 控件，这是咱们比它多出来的：一排方向、一排 toast
        var r1 = row();
        el.appendChild(r1);
        [['top', '朝上'], ['bottom', '朝下'], ['start', '朝左'], ['end', '朝右']].forEach(function (it) {
          var b = button('停在' + it[1] + '那颗上', null);
          b.id = 'demo-tip-' + it[0];
          r1.appendChild(b);
          new YR.UI.tip('#demo-tip-' + it[0], {
            text: 'place: ' + it[0] + ' —— 停 0.2 秒就出（默认 0.4）',
            place: it[0],
            delay: 200
          });
        });
        var r2 = row();
        el.appendChild(r2);
        r2.appendChild(button('成功 toast', function () {
          YR.UI.tip.toast('已保存', { type: 'ok' });
        }));
        r2.appendChild(button('警告 toast', function () {
          YR.UI.tip.toast('库存不足，只能出 12 件', { type: 'warn' });
        }));
        r2.appendChild(button('错误 toast', function () {
          YR.UI.tip.toast('保存失败：单号重复', { type: 'danger' });
        }));
      }
    },

    // ---- 样板：整页的东西，不是单个控件。给客户看的就是这三张 ----
    {
      id: 'board', text: '经营看板', char: '看', group: '样板',
      blurb: '四个数、一张趋势、一张环图、一张排行——老板早上先开的这一屏',
      app: 'apps/board.html'
    },
    {
      id: 'order', text: '订单台账', char: '单', group: '样板',
      blurb: '查询、翻页、选中、导出 Excel、打印台账——一套管理系统的正中央',
      app: 'apps/order.html'
    },
    {
      id: 'workbench', text: '客户工作台', char: '客', group: '样板',
      blurb: '左目录、中列表、右档案，改完保存就落到数据里',
      app: 'apps/customer.html'
    },

    // ---- 容器：代码块（文档里贴给客户看的那一段） ----
    {
      id: 'codeview', text: '代码块', char: '码', group: '容器', w: 900, h: 1020,
      blurb: 'JS / CSS / C# 三色染色、行号、一键复制；复制的是源码原文，粘出去就能跑',
      page: {
        children: [
          { id: 'cv1', type: 'codeview', style: gap('18px'), props: {
            lang: 'js',
            title: 'JavaScript · 批量审核勾选的行',
            code: [
              '// 勾中的行批量改状态；一行没勾就先提示，别静默失败',
              'function approve(grid) {',
              '  var picked = grid.getSelected();',
              '  if (!picked.length) {',
              "    YR.UI.tip.toast('先勾一行', { type: 'warn' });",
              '    return 0;',
              '  }',
              '  for (var i = 0; i < picked.length; i += 1) {',
              "    picked[i].state = '已审核';",
              '  }',
              '  grid.redraw();',
              '  return picked.length;',
              '}'
            ].join('\n')
          } },
          { id: 'cv2', type: 'codeview', style: gap('18px'), props: {
            lang: 'css',
            title: 'CSS · 一张卡片',
            code: [
              '/* 卡片：白底 + 一圈细线 + 贴地影，深色模式下自动跟着变 */',
              '.yr-card {',
              '  padding: var(--yr-space-4);',
              '  border: 1px solid var(--yr-color-line);',
              '  border-radius: var(--yr-radius-md);',
              '  background: var(--yr-color-surface);',
              '  box-shadow: var(--yr-shadow-1);',
              '}',
              '',
              '.yr-card:hover {',
              '  border-color: var(--yr-color-accent);',
              '}'
            ].join('\n')
          } },
          { id: 'cv3', type: 'codeview', style: gap(), props: {
            lang: 'cs',
            title: 'C# · 令牌只在这里解一次',
            code: [
              '// 令牌只在这里解一次，别处只管用；解不出来就返回 null',
              'public sealed class TokenStore',
              '{',
              '    private readonly Dictionary<string, string> _map = new();',
              '',
              '    public string? Resolve(string token)',
              '    {',
              '        if (string.IsNullOrWhiteSpace(token))',
              '        {',
              '            return null;',
              '        }',
              '        Console.WriteLine($"令牌 {token} 已过期");',
              '        return _map.TryGetValue(token, out var user) ? user : null;',
              '    }',
              '}'
            ].join('\n')
          } }
        ]
      }
    },

    // ---- 整页级的两条：不是单个控件，是"一页长什么样" ----
    {
      id: 'customer', text: '客户台账', char: '账', group: '示例',
      blurb: '编辑器开局给的就是这一页：表单 + 表格 + 分栏',
      demo: true
    },
    {
      id: 'triple', text: '窗口三形态', char: '窗', group: '示例',
      blurb: 'page 是本页控件、node 是业务造好的 DOM、url 是第三方页面',
      triple: true
    }
  ];

  /**
   * 一句灰色小字。
   * @param {string} text 文字
   * @returns {Element} 元素
   */
  function note(text) {
    var p = global.document.createElement('p');
    p.textContent = text;
    p.style.margin = '0 0 12px';
    p.style.color = 'var(--yr-color-fg-weak)';
    return p;
  }

  /**
   * 一行横排按钮的容器：按钮多了挤成一坨、换行还参差，套一层 flex 就齐了。
   * @returns {Element} 元素
   */
  function row() {
    var d = global.document.createElement('div');
    d.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px';
    return d;
  }

  /**
   * 一颗普通按钮。
   * @param {string} text 文字
   * @param {Function} onClick 点击回调，给 null 就是纯摆着
   * @returns {Element} 元素
   */
  function button(text, onClick) {
    var b = global.document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = text;
    b.style.marginRight = '8px';
    if (onClick) {
      b.addEventListener('click', onClick);
    }
    return b;
  }
}(typeof window === 'undefined' ? this : window));
