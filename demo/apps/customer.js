/*!
 * yrui · demo-app-customer
 * @module      demo-app
 * @name        样板应用：客户档案工作台
 * @dep         core,util,input,combo,tree,tabs,grid,pagebar,dialog,tip
 * @since       1.4.1
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var UI = global.YR.UI;
  var doc = global.document;

  // ---------------------------------------------------------------------
  // 一、演示数据
  // ---------------------------------------------------------------------

  var LEVELS = ['重点', '普通', '潜在'];

  var REGION = [
    { id: 'yc', text: '宜昌城区' },
    { id: 'xs', text: '兴山 · 秭归' },
    { id: 'wa', text: '外省客户' }
  ];

  var CUST = [
    { id: 'c1', name: '宜昌亚荣软件', region: 'yc', level: '重点', owner: '王敏', tel: '0717-6321888',
      addr: '西陵区东山大道 100 号', note: '年度框架协议，年底续签', lastAt: '2026-12-15' },
    { id: 'c2', name: '兴山建材', region: 'xs', level: '重点', owner: '李强', tel: '0717-2581666',
      addr: '兴山县古夫镇工业园', note: '走量，账期 60 天', lastAt: '2026-12-12' },
    { id: 'c3', name: '林生全车件', region: 'yc', level: '普通', owner: '陈静', tel: '13907201357',
      addr: '伍家岗区共联商贸城', note: '小单多，注意运费', lastAt: '2026-11-28' },
    { id: 'c4', name: '远安物流', region: 'yc', level: '普通', owner: '周涛', tel: '0717-3811596',
      addr: '远安县鸣凤镇', note: '', lastAt: '2026-12-08' },
    { id: 'c5', name: '秭归果业', region: 'xs', level: '潜在', owner: '赵磊', tel: '13872594412',
      addr: '秭归县茅坪镇', note: '九十月旺季才要货', lastAt: '2026-10-06' },
    { id: 'c6', name: '长阳机电', region: 'yc', level: '普通', owner: '王敏', tel: '0717-5332781',
      addr: '长阳县龙舟坪镇', note: '', lastAt: '2026-12-01' },
    { id: 'c7', name: '五峰茶业', region: 'xs', level: '潜在', owner: '李强', tel: '13986833210',
      addr: '五峰县渔洋关镇', note: '先寄样品', lastAt: '2026-11-19' },
    { id: 'c8', name: '宜都化工', region: 'yc', level: '重点', owner: '陈静', tel: '0717-4822006',
      addr: '宜都市枝城镇化工园', note: '要纸质对账单', lastAt: '2026-12-16' },
    { id: 'c9', name: '武汉朗成', region: 'wa', level: '普通', owner: '周涛', tel: '027-87335119',
      addr: '武汉市洪山区光谷大道 33 号', note: '', lastAt: '2026-11-30' },
    { id: 'c10', name: '荆州恒润', region: 'wa', level: '潜在', owner: '赵磊', tel: '0716-8267013',
      addr: '荆州市沙市区江津路', note: '同行介绍，待上门', lastAt: '2026-10-22' }
  ];

  var TITLES = ['采购经理', '车间主任', '总经理', '库管', '财务'];
  var XING = ['陈', '刘', '张', '李', '王', '周', '杨'];

  /**
   * 每家客户两三个联系人：不用手写四十条，按编号派生就够真。
   * @param {Object} c 客户
   * @param {number} i 序号
   * @returns {Array<Object>} 联系人
   */
  function makeContacts(c, i) {
    var out = [];
    var n = 2 + (i % 2);
    for (var k = 0; k < n; k++) {
      out.push({
        cid: c.id + '-' + (k + 1),
        name: XING[(i + k) % XING.length] + ['立', '敏', '伟', '娜', '强'][(i + k) % 5],
        title: TITLES[(i + k) % TITLES.length],
        tel: '1' + (3 + (i + k) % 5) + '90' + (10000000 + i * 7919 + k * 131)
      });
    }
    return out;
  }

  /**
   * 每家客户两条跟进记录。
   * @param {Object} c 客户
   * @param {number} i 序号
   * @returns {Array<Object>} 记录
   */
  function makeFollow(c, i) {
    return [
      { at: c.lastAt, by: c.owner, text: '电话回访，' + (i % 2 ? '说下月再定' : '已确认用量') },
      { at: '2026-11-' + (10 + i), by: c.owner, text: '上门送样品，' + LEVELS[i % 3] + '客户按常规周期跟' }
    ];
  }

  var CONTACTS = {};
  var FOLLOW = {};
  CUST.forEach(function (c, i) {
    CONTACTS[c.id] = makeContacts(c, i);
    FOLLOW[c.id] = makeFollow(c, i);
  });

  /**
   * 左侧目录：地区下面挂客户。名字改了树也要跟着改，所以每次重建。
   * @returns {Array<Object>} 树数据
   */
  function buildTree() {
    return REGION.map(function (g) {
      return {
        id: g.id,
        text: g.text,
        open: true,
        children: CUST.filter(function (c) {
          return c.region === g.id;
        }).map(function (c) {
          return { id: c.id, text: c.name };
        })
      };
    });
  }

  /**
   * 按 id 找客户。
   * @param {string} id 编号
   * @returns {Object|null} 客户
   */
  function byId(id) {
    var out = CUST.filter(function (c) {
      return c.id === id;
    });
    return out.length ? out[0] : null;
  }

  /**
   * 把中文等级压成一位字母，专供头像配色。
   * 业务上说"重点/普通/潜在"，样式上就好写 a/b/c 三个变体。
   * @param {string} level 等级
   * @returns {string} `a` / `b` / `c`
   */
  function lvKey(level) {
    return { 重点: 'a', 普通: 'b', 潜在: 'c' }[level] || 'c';
  }

  // ---------------------------------------------------------------------
  // 二、装配
  // ---------------------------------------------------------------------

  // 示例页把错误摆在页面上：白屏比报错更难查
  global.addEventListener('error', function (e) {
    // ResizeObserver 的循环提示是浏览器自己抱怨，不是本页出错
    if (String(e.message || '').indexOf('ResizeObserver') >= 0) {
      return;
    }
    var b = doc.getElementById('err');
    if (!b) {
      b = doc.createElement('div');
      b.id = 'err';
      b.className = 'chk';
      doc.body.appendChild(b);
    }
    b.hidden = false;
    b.textContent = '页面脚本出错：' + (e.message || '未知') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0);
  });

  /**
   * 造一行表单：左边标签、右边控件挂点。
   * @param {string} label 标签
   * @param {boolean} req 必填标星
   * @param {string} id 控件宿主 id
   * @returns {Element} 行
   */
  function formRow(label, req, id) {
    var r = doc.createElement('div');
    r.className = 'form__r';
    var l = doc.createElement('label');
    l.className = 'form__l' + (req ? ' form__l--req' : '');
    l.textContent = label;
    var v = doc.createElement('div');
    v.className = 'form__v';
    v.id = id;
    r.appendChild(l);
    r.appendChild(v);
    return r;
  }

  /**
   * 一颗按钮。
   * @param {string} text 文字
   * @param {string} [kind] 变体
   * @param {Function} [fn] 点击回调
   * @returns {Element} 按钮
   */
  function btn(text, kind, fn) {
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (kind ? ' btn--' + kind : '');
    b.textContent = text;
    if (fn) {
      b.addEventListener('click', fn);
    }
    return b;
  }

  /**
   * 等级小牌。
   * @param {string} v 等级
   * @returns {Element} 节点
   */
  function levelTag(v) {
    var s = doc.createElement('span');
    s.className = 'tag tag--' + ({ 重点: 'wait', 普通: 'done', 潜在: 'void' }[v] || 'void');
    s.textContent = v;
    return s;
  }

  UI.ready(function () {
    var filter = '';
    var curId = '';
    // 树与右栏互相点亮：不加这道闸，两边会来回触发
    var busy = false;

    var tree = new UI.tree('#tree', { data: buildTree() });

    var list = new UI.grid('#list', {
      rowKey: 'id',
      height: '100%',
      selectable: 'single',
      rowHeight: 34,
      columns: [
        { field: 'name', title: '客户名称', minWidth: 110 },
        { field: 'level', title: '等级', width: 70, formatter: levelTag },
        { field: 'tel', title: '电话', width: 116 },
        { field: 'owner', title: '负责', width: 62 }
      ],
      data: CUST.slice()
    });

    // 档案面板
    var pFile = doc.createElement('div');
    pFile.appendChild(formRow('客户名称', true, 'fName'));
    pFile.appendChild(formRow('客户等级', false, 'fLevel'));
    pFile.appendChild(formRow('负责人', false, 'fOwner'));
    pFile.appendChild(formRow('联系电话', true, 'fTel'));
    pFile.appendChild(formRow('地址', false, 'fAddr'));
    pFile.appendChild(formRow('备注', false, 'fNote'));
    var acts = doc.createElement('div');
    acts.className = 'form__acts';
    var bSave = btn('保存', 'primary');
    var bRev = btn('还原');
    acts.appendChild(bSave);
    acts.appendChild(bRev);
    pFile.appendChild(acts);

    var pCt = doc.createElement('div');
    pCt.className = 'pane-box';
    pCt.id = 'ct';

    var pFo = doc.createElement('div');
    pFo.className = 'pane-box';
    pFo.id = 'fo';

    new UI.tabs('#pane', {
      items: [
        { id: 'file', title: '档案', content: pFile },
        { id: 'ct', title: '联系人', content: pCt },
        { id: 'fo', title: '跟进', content: pFo }
      ]
    });

    // 控件要在宿主进了文档之后建：tabs 里没激活的面板还在，只是不可见，够用
    var fName = new UI.input('#fName', { placeholder: '客户全称' });
    var fLevel = new UI.combo('#fLevel', {
      items: LEVELS.map(function (v) {
        return { v: v, text: v };
      })
    });
    var fOwner = new UI.input('#fOwner');
    var fTel = new UI.input('#fTel');
    var fAddr = new UI.input('#fAddr');
    var fNote = new UI.input('#fNote', { type: 'textarea', rows: 3 });

    var ctGrid = new UI.grid('#ct', {
      rowKey: 'cid',
      height: '100%',
      rowHeight: 32,
      columns: [
        { field: 'name', title: '姓名', minWidth: 62, editor: 'text' },
        {
          field: 'title', title: '职位', minWidth: 76, editor: 'select',
          options: TITLES.map(function (t) {
            return { value: t, text: t };
          })
        },
        { field: 'tel', title: '电话', width: 104, editor: 'text' }
      ],
      data: []
    });

    var foGrid = new UI.grid('#fo', {
      rowKey: 'at',
      height: '100%',
      rowHeight: 32,
      columns: [
        { field: 'at', title: '日期', width: 96 },
        { field: 'text', title: '跟进内容', minWidth: 120 },
        { field: 'by', title: '人', width: 54 }
      ],
      data: []
    });

    /**
     * 按当前目录筛选刷新中间那张表。
     * @returns {void}
     */
    function refreshList() {
      var rows = filter ? CUST.filter(function (c) {
        return c.region === filter;
      }) : CUST;
      list.setData(rows);
      // 抬头不只剩一个总数：顺带把等级分布摊开，重点几家普通几家一眼看清
      var lv = { 重点: 0, 普通: 0, 潜在: 0 };
      rows.forEach(function (c) {
        if (lv[c.level] != null) {
          lv[c.level]++;
        }
      });
      doc.getElementById('listSum').textContent = rows.length + ' 家 · 重点 ' + lv.重点
        + ' / 普通 ' + lv.普通 + ' / 潜在 ' + lv.潜在;
    }

    /**
     * 把某个客户装进右栏。
     * @param {string} id 客户编号
     * @returns {void}
     */
    function show(id) {
      var c = byId(id);
      if (!c) {
        return;
      }
      curId = id;
      // 抬头三个人位：头像取名字首字（按等级换色），副行放等级/负责人/地区
      var av = doc.getElementById('entAv');
      av.textContent = c.name.slice(0, 1);
      av.className = 'ent__av ent__av--' + lvKey(c.level);
      doc.getElementById('entNm').textContent = c.name;
      // 副行只放"等级 + 负责人"：再塞地址第三栏就溢出来被裁了，地址档案里有
      doc.getElementById('entSu').textContent = c.level + '客户 · 负责人 ' + c.owner;
      fName.setValue(c.name, true);
      fLevel.setValue(c.level, true);
      fOwner.setValue(c.owner, true);
      fTel.setValue(c.tel, true);
      fAddr.setValue(c.addr, true);
      fNote.setValue(c.note, true);
      ctGrid.setData(CONTACTS[id] || []);
      foGrid.setData(FOLLOW[id] || []);
      list.selectRow(id);
      // 目录上也点亮这一家：一眼能看出正看的是哪条
      busy = true;
      tree.select(id);
      busy = false;
      doc.getElementById('fLine').textContent = '正在看：' + c.name + ' · ' + c.level + '客户 · 负责人 ' + c.owner;
    }

    tree.on('select', function (e) {
      if (busy) {
        return;
      }
      var d = e.detail || {};
      var id = d.id;
      var isGroup = REGION.filter(function (g) {
        return g.id === id;
      }).length > 0;
      if (isGroup) {
        filter = id;
        refreshList();
        doc.getElementById('fLine').textContent = '目录切到：' + d.node.text + ' · ' + list.getTotal() + ' 家';
        return;
      }
      // 点客户：目录跟着切到它所在地区，再把它装进右栏
      var c = byId(id);
      if (c) {
        filter = c.region;
        refreshList();
        show(id);
      }
    });

    list.on('rowclick', function (e) {
      var r = e.detail && e.detail.row;
      if (r) {
        show(r.id);
      }
    });

    ctGrid.on('edit', function () {
      // 行对象就是内存里那一条，改完不需要再写回，只要告诉人一声
      UI.tip.toast('联系人已改好', { type: 'ok' });
    });

    /**
     * 保存档案。校验不过就停在这儿，别把空名字写进数据。
     * @returns {string} `ok` / `noname` / `notel` / `nocur`
     */
    function save() {
      var c = byId(curId);
      if (!c) {
        UI.tip.toast('先在左边挑一个客户', { type: 'warn' });
        return 'nocur';
      }
      var n = String(fName.getValue() || '').trim();
      var tel = String(fTel.getValue() || '').trim();
      if (!n) {
        UI.tip.toast('客户名称不能空着', { type: 'warn' });
        return 'noname';
      }
      if (!tel) {
        UI.tip.toast('联系电话不能空着', { type: 'warn' });
        return 'notel';
      }
      c.name = n;
      c.tel = tel;
      c.level = String(fLevel.getValue() || c.level);
      c.owner = String(fOwner.getValue() || '');
      c.addr = String(fAddr.getValue() || '');
      c.note = String(fNote.getValue() || '');
      refreshList();
      tree.setData(buildTree());
      // 名字或等级改了，抬头跟着走（show() 干的就是这件事，顺手复用）
      show(c.id);
      UI.tip.toast('已保存：' + c.name, { type: 'ok' });
      return 'ok';
    }

    bSave.addEventListener('click', save);
    bRev.addEventListener('click', function () {
      show(curId);
    });

    doc.getElementById('bAdd').addEventListener('click', function () {
      var box = doc.createElement('div');
      box.className = 'form__r';
      var v = doc.createElement('div');
      v.className = 'form__v';
      v.id = 'nName';
      box.appendChild(v);
      var dlg = new UI.dialog({
        title: '新建客户',
        content: box,
        width: 380,
        buttons: [{ text: '取消', value: 'cancel' }, { text: '建', type: 'primary', value: 'ok' }],
        onClose: function (val) {
          if (val !== 'ok') {
            return;
          }
          var nm = String(nName.getValue() || '').trim();
          if (!nm) {
            UI.tip.toast('名字总得有', { type: 'warn' });
            return;
          }
          var id = 'n' + (CUST.length + 1);
          CUST.unshift({
            id: id, name: nm, region: filter || 'yc', level: '潜在', owner: '王敏',
            tel: '', addr: '', note: '', lastAt: new Date().toISOString().slice(0, 10)
          });
          CONTACTS[id] = [];
          FOLLOW[id] = [];
          filter = '';
          refreshList();
          tree.setData(buildTree());
          show(id);
          doc.getElementById('fLine').textContent = '新客户建好了，电话补上再保存';
        }
      });
      dlg.open();
      var nName = new UI.input('#nName', { placeholder: '客户全称' });
      nName.focus();
    });

    doc.getElementById('bFollow').addEventListener('click', function () {
      var c = byId(curId);
      if (!c) {
        UI.tip.toast('先在左边挑一个客户', { type: 'warn' });
        return;
      }
      var box = doc.createElement('div');
      var v = doc.createElement('div');
      v.className = 'form__v';
      v.id = 'nText';
      box.appendChild(v);
      var dlg = new UI.dialog({
        title: '给「' + c.name + '」记一条跟进',
        content: box,
        width: 420,
        buttons: [{ text: '取消', value: 'cancel' }, { text: '记下', type: 'primary', value: 'ok' }],
        onClose: function (val) {
          if (val !== 'ok') {
            return;
          }
          var t = String(nText.getValue() || '').trim();
          if (!t) {
            UI.tip.toast('内容空着就不记了', { type: 'warn' });
            return;
          }
          var at = new Date().toISOString().slice(0, 10);
          FOLLOW[c.id] = FOLLOW[c.id] || [];
          FOLLOW[c.id].unshift({ at: at, text: t, by: '王敏' });
          c.lastAt = at;
          foGrid.setData(FOLLOW[c.id]);
          refreshList();
          UI.tip.toast('已记下', { type: 'ok' });
        }
      });
      dlg.open();
      var nText = new UI.input('#nText', { type: 'textarea', rows: 3, placeholder: '聊了什么、下一步做什么' });
      nText.focus();
    });

    refreshList();
    show('c1');

    // -------------------------------------------------------------------
    // 三、自检：?selftest=1 或 #selftest
    // -------------------------------------------------------------------
    if (selfTest()) {
      setTimeout(function () {
        runSelf({
          tree: tree, list: list, ctGrid: ctGrid,
          api: { show: show, save: save, setName: function (v) { fName.setValue(v, true); } }
        });
      }, 400);
    }
  });

  /**
   * 要不要跑自检。
   * @returns {boolean} 跑不跑
   */
  function selfTest() {
    if (global.location.hash === '#selftest') {
      return true;
    }
    try {
      return new URLSearchParams(global.location.search).get('selftest') === '1';
    } catch (e) {
      return false;
    }
  }

  /**
   * 现场体检。
   * @param {Object} t 本页要用的实例与函数
   * @returns {void}
   */
  function runSelf(t) {
    var out = [];
    var add = function (name, ok, why) {
      out.push({ name: name, ok: !!ok, why: ok ? '' : String(why === undefined ? '' : why) });
    };
    var who = doc.getElementById('entNm');

    add('目录画出 3 个地区 10 家客户', doc.querySelectorAll('#tree .yr-tree__row').length === 13,
      doc.querySelectorAll('#tree .yr-tree__row').length + ' 行');
    add('列表首屏 10 家', t.list.getTotal() === 10, t.list.getTotal());
    add('右栏默认装的是第一家', who.textContent === '宜昌亚荣软件', who.textContent);

    t.tree.select('wa');
    add('点"外省客户"只剩 2 家', t.list.getTotal() === 2, t.list.getTotal());

    t.tree.select('c3');
    add('点客户把它装进右栏', who.textContent === '林生全车件', who.textContent);
    add('联系人表跟着换', t.ctGrid.getTotal() > 0, t.ctGrid.getTotal());

    t.api.setName('林生全车件（改）');
    add('改名字保存成功', t.api.save() === 'ok');
    add('列表里的名字跟着变', t.list.getData().some(function (r) {
      return r.name === '林生全车件（改）';
    }));

    t.api.setName('');
    add('名字空着不许存', t.api.save() === 'noname');
    t.api.setName('林生全车件（改）');

    var ul = doc.getElementById('chkList');
    doc.getElementById('chk').hidden = false;
    ul.innerHTML = '';
    out.forEach(function (r) {
      var li = doc.createElement('li');
      var s = doc.createElement('span');
      s.className = r.ok ? 'ok' : 'no';
      s.textContent = (r.ok ? '✓ ' : '✗ ') + r.name;
      li.appendChild(s);
      if (r.why) {
        var w = doc.createElement('span');
        w.className = 'why';
        w.textContent = r.why;
        li.appendChild(w);
      }
      ul.appendChild(li);
    });
    global.__appSelftest = {
      pass: out.filter(function (r) {
        return r.ok;
      }).length,
      total: out.length,
      rows: out
    };
  }
}(typeof window === 'undefined' ? this : window));
