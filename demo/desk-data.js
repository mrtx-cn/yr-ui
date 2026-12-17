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
      id: 'input', text: '输入框', char: '输', group: '表单',
      blurb: '三种基本形态：普通、多行、必填（必填那条空着提交会被拦）',
      page: {
        children: [
          { id: 'a1', type: 'input', props: { placeholder: '普通输入框' }, style: gap() },
          { id: 'a2', type: 'input', props: { type: 'textarea', rows: 3, placeholder: '多行输入：这几行都能打' },
            style: gap() },
          { id: 'a3', type: 'input', props: { placeholder: '必填，空着提交会拦', required: true }, style: gap() }
        ]
      }
    },
    {
      id: 'combo', text: '下拉输入', char: '选', group: '表单',
      blurb: '可打字的单选，和多选两个',
      page: {
        children: [
          { id: 'b1', type: 'combo', props: {
            items: [{ v: 'A', text: '一号仓' }, { v: 'B', text: '二号仓' }, { v: 'C', text: '三号仓' }],
            filter: true
          }, style: gap() },
          { id: 'b2', type: 'combo', props: {
            multiple: true,
            items: [{ v: 'x', text: '华东' }, { v: 'y', text: '华中' }, { v: 'z', text: '西南' }]
          }, style: gap() }
        ]
      }
    },
    {
      id: 'check', text: '勾选', char: '勾', group: '表单',
      blurb: '多选与单选，`mode` 一个字的事',
      page: {
        children: [
          { id: 'c1', type: 'check', props: {
            options: [{ value: 'vip', label: '重点客户' }, { value: 'pay', label: '已结清' }],
            value: ['vip']
          }, style: gap() },
          { id: 'c2', type: 'check', props: {
            mode: 'radio', name: 'pay-method',
            options: [{ value: 'cash', label: '现金' }, { value: 'card', label: '刷卡' }]
          }, style: gap() }
        ]
      }
    },
    {
      id: 'date', text: '日期时间', char: '历', group: '表单',
      blurb: '日期、日期时间，日历自己弹',
      page: {
        children: [
          { id: 'd1', type: 'date', props: { mode: 'date' }, style: gap() },
          { id: 'd2', type: 'date', props: { mode: 'datetime' }, style: gap() }
        ]
      }
    },
    {
      id: 'editor', text: '富文本', char: '稿', group: '表单',
      blurb: '带工具栏的富文本，内容是一段 HTML',
      page: {
        children: [
          { id: 'e1', type: 'editor', props: { placeholder: '在这里写正文，工具条在上面' }, layout: box(620, 220) }
        ]
      }
    },
    {
      id: 'upload', text: '文件上传', char: '传', group: '表单',
      blurb: '选文件、看进度、图片视频点缩略图放大看',
      page: {
        children: [
          { id: 'f1', type: 'upload', props: { accept: 'image/*', maxCount: 3, multiple: true },
            layout: box(620, 130) }
        ]
      }
    },
    {
      id: 'form', text: '表单', char: '单', group: '表单',
      blurb: '带标签的一排字段，校验挂在这一层上',
      page: {
        children: [
          {
            id: 'g1', type: 'form',
            props: { labels: { name: '客户名称', tel: '联系电话' }, labelWidth: 96 },
            children: [
              { id: 'g2', type: 'input', slot: 'body', props: { placeholder: '必填', required: true } },
              { id: 'g3', type: 'input', slot: 'body', props: { placeholder: '选填' } }
            ]
          }
        ]
      }
    },

    // ---- 表格 ----
    {
      id: 'grid', text: '数据表格', char: '表', group: '表格',
      blurb: '列、行、汇总、冻结——表格的绝大多数事都在这一个里',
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
                { field: 'amt', title: '金额', width: 120, type: 'num', align: 'right', bottomCalc: 'sum' }
              ],
              data: ROWS
            },
            layout: box(620, 240)
          }
        ]
      }
    },
    {
      id: 'pagebar', text: '分页条', char: '页', group: '表格',
      blurb: '总数、每页多少、翻到第几页',
      page: {
        children: [
          { id: 'i1', type: 'pagebar', props: { total: 1280, size: 20 }, layout: box(620, 48) }
        ]
      }
    },
    {
      id: 'pager', text: '分页器', char: '步', group: '表格',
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
      id: 'layout', text: '分栏', char: '栏', group: '容器',
      blurb: '左右两块，中间能拖；窄了自动改上下',
      page: {
        children: [
          {
            id: 'k1', type: 'layout',
            props: {
              breakpoint: 300,
              panes: [{ id: 'l', title: '列表', size: 200 }, { id: 'r', title: '详情', fill: true }]
            },
            layout: box(620, 200),
            children: [
              { id: 'k2', type: 'input', slot: 'l', props: { placeholder: '左边这一栏' } },
              { id: 'k3', type: 'input', slot: 'r', props: { placeholder: '右边这一栏' } }
            ]
          }
        ]
      }
    },
    {
      id: 'tabs', text: '标签页', char: '签', group: '容器',
      blurb: '一页顶多页，标签能关',
      page: {
        children: [
          {
            id: 'm1', type: 'tabs',
            props: { items: [{ id: 't1', title: '出库单' }, { id: 't2', title: '入库单' }], closable: true },
            layout: box(620, 180),
            children: [
              { id: 'm2', type: 'input', slot: 't1', props: { placeholder: '出库单里的字段' } },
              { id: 'm3', type: 'input', slot: 't2', props: { placeholder: '入库单里的字段' } }
            ]
          }
        ]
      }
    },
    {
      id: 'tree', text: '树', char: '树', group: '容器',
      blurb: '两层结构，可勾选、可拖',
      page: {
        children: [
          {
            id: 'n1', type: 'tree',
            props: {
              check: 'multi',
              data: [
                { id: 'w1', text: '一号库', children: [
                  { id: 'w1a', text: 'A 区' }, { id: 'w1b', text: 'B 区' }
                ] },
                { id: 'w2', text: '二号库', children: [{ id: 'w2a', text: 'C 区' }] }
              ]
            },
            layout: box(620, 200)
          }
        ]
      }
    },
    {
      id: 'icons', text: '图标区', char: '图', group: '桌面',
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
      id: 'dialog', text: '对话框', char: '框', group: '容器',
      blurb: '问一句、填一点、报个错——点按钮看',
      dom: function (el) {
        el.appendChild(note('点下面的按钮，弹一个真的对话框。'));
        el.appendChild(button('打开对话框', function () {
          YR.UI.dialog({
            title: '作废这张单据？',
            content: '作废之后单据还在，但不能再提交。',
            mode: 'confirm'
          }).open();
        }));
      }
    },
    {
      id: 'menu', text: '菜单', char: '菜', group: '容器',
      blurb: '挂在按钮上的下拉，右击也行',
      dom: function (el) {
        el.appendChild(note('点按钮出下拉菜单。'));
        var btn = button('点我出菜单', null);
        btn.id = 'demo-menu-anchor';
        el.appendChild(btn);
        new YR.UI.menu({
          target: '#demo-menu-anchor',
          items: [
            { id: 'new', text: '新建' },
            { id: 'open', text: '打开' },
            { id: 'sep', sep: true },
            { id: 'del', text: '删除', disabled: true }
          ]
        });
      }
    },
    {
      id: 'tip', text: '提示', char: '提', group: '其他',
      blurb: '鼠标停上去才出来的小字，和右下角那种 toast',
      dom: function (el) {
        var btn = button('把鼠标停在这个按钮上', null);
        btn.id = 'demo-tip-anchor';
        el.appendChild(btn);
        el.appendChild(button('弹一个 toast', function () {
          YR.UI.tip.toast('已保存', { type: 'ok' });
        }));
        new YR.UI.tip('#demo-tip-anchor', { text: '这就是提示，place 换方向', place: 'top' });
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
