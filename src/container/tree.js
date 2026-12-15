/*!
 * yrui · tree
 * @control     tree
 * @name        树
 * @group       容器
 * @dep         core,util,skin
 * @size-budget 10 2.2
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */

(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var SEQ = 0;

  /**
   * 树。异步子节点、复选半选、拖拽移动、全键盘。
   * @param {string|Element} host 宿主元素
   * @param {{data?:Array, check?:string, loadChildren?:Function, draggable?:boolean}} [opts] 配置
   * @example
   * var t = new YR.UI.tree('#host', {
   *   check: 'multi',
   *   data: [{ id: '1', text: '一号库', children: [{ id: '1-1', text: 'A 区' }] }],
   *   loadChildren: function (n) { return fetch('/api/' + n.id).then(function (r) { return r.json(); }); }
   * });
   * t.on('check', function (e) { ... });
   */
  function Tree(host, opts) {
    if (!(this instanceof Tree)) {
      return new Tree(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] tree 找不到宿主元素');
    }
    this.o = Object.assign({ data: [], check: 'none', draggable: false }, opts || {});
    this._seq = ++SEQ;
    this._drag = null;
    this.data = this._norm(this.o.data);
    this.mount();
  }

  /**
   * 发事件。
   * @param {Tree} self 实例
   * @param {string} type 事件名
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    var ev = new CustomEvent('yr:' + type, {
      detail: Object.assign({ target: self, type: type }, data || {}),
      bubbles: true,
      cancelable: type === 'beforemove'
    });
    self.host.dispatchEvent(ev);
    return !ev.defaultPrevented;
  }

  /**
   * 归一化：补默认字段、给每层算好父引用。
   * @param {Array} list 原始节点
   * @returns {Array} 节点
   */
  Tree.prototype._norm = function (list) {
    var self = this;
    return (list || []).map(function (n) {
      var node = Object.assign({ open: false, checked: false }, n);
      node.leaf = node.leaf === undefined ? !(node.children && node.children.length) : !!node.leaf;
      if (node.children) {
        node.children = self._norm(node.children);
      }
      return node;
    });
  };

  /**
   * 建骨架。重复调用不重建。
   * @returns {Tree} this
   */
  Tree.prototype.mount = function () {
    if (this.el) {
      return this;
    }
    var self = this;
    var h = this.host;

    h.classList.add('yr-tree');
    h.setAttribute('role', 'tree');
    if (this.o.check !== 'none') {
      h.setAttribute('aria-multiselectable', 'true');
    }
    h.replaceChildren();

    h.addEventListener('click', function (e) {
      var row = e.target.closest('.yr-tree__row');
      if (!row) {
        return;
      }
      var id = row.parentNode.dataset.id;
      if (e.target.closest('.yr-tree__tw')) {
        self.toggle(id);
        return;
      }
      if (e.target.closest('.yr-tree__ck')) {
        self.toggleCheck(id);
        return;
      }
      self.select(id);
      if (!e.target.closest('.yr-tree__ck')) {
        self.toggle(id);
      }
    });
    h.addEventListener('keydown', function (e) {
      self._key(e);
    });
    this._bindDrag();
    this.render();
    this.el = h;
    return this;
  };

  /**
   * 整棵重绘。节点不多时最省事，也保证状态不漂。
   * @returns {Tree} this
   */
  Tree.prototype.render = function () {
    var self = this;
    var frag = document.createDocumentFragment();
    var build = function (list, parent) {
      list.forEach(function (n) {
        var box = document.createElement('div');
        box.className = 'yr-tree__node';
        box.dataset.id = n.id;
        box.setAttribute('role', 'treeitem');
        if (!n.leaf) {
          box.setAttribute('aria-expanded', n.open ? 'true' : 'false');
        }
        var row = document.createElement('div');
        row.className = 'yr-tree__row' + (n.id === self._sel ? ' is-on' : '');

        var tw = document.createElement('span');
        tw.className = 'yr-tree__tw' + (n.leaf ? ' is-leaf' : '') + (n.open ? ' is-open' : '');
        tw.textContent = '›';
        tw.setAttribute('aria-hidden', 'true');
        row.appendChild(tw);

        if (self.o.check !== 'none') {
          var ck = document.createElement('span');
          ck.className = 'yr-tree__ck is-' + (n.checked === 'mix' ? 'mix' : (n.checked ? 'on' : 'off'));
          ck.setAttribute('role', 'checkbox');
          ck.setAttribute('aria-checked', n.checked === 'mix' ? 'mixed' : (n.checked ? 'true' : 'false'));
          row.appendChild(ck);
        }

        var t = document.createElement('span');
        t.className = 'yr-tree__t';
        t.textContent = n.text;
        row.appendChild(t);
        box.appendChild(row);

        if (!n.leaf) {
          var g = document.createElement('div');
          g.className = 'yr-tree__g';
          g.setAttribute('role', 'group');
          if (!n.open) {
            g.hidden = true;
          }
          if (n.loading) {
            var ld = document.createElement('div');
            ld.className = 'yr-tree__ld';
            ld.textContent = '载入中…';
            g.appendChild(ld);
          } else if (n.children) {
            build(n.children, g);
          }
          box.appendChild(g);
          n._g = g;
        }
        n._row = row;
        n._box = box;
        parent.appendChild(box);
      });
    };
    build(this.data, frag);
    this.host.replaceChildren(frag);
    return this;
  };

  /**
   * 按 id 找节点（含子层）。
   * @param {string} id 节点 id
   * @returns {Object|null} 节点
   */
  Tree.prototype.find = function (id) {
    var hit = null;
    var walk = function (list) {
      list.forEach(function (n) {
        if (n.id === id) {
          hit = n;
        } else if (n.children) {
          walk(n.children);
        }
      });
    };
    walk(this.data);
    return hit;
  };

  /**
   * 展开 / 收起。没子节点且配了 `loadChildren` 就去取。
   * @param {string} id 节点 id
   * @param {boolean} [on] 指定状态，不传就切换
   * @returns {Tree} this
   */
  Tree.prototype.toggle = function (id, on) {
    var self = this;
    var n = this.find(id);
    if (!n || n.leaf) {
      return this;
    }
    var want = on === undefined ? !n.open : !!on;
    if (!want) {
      n.open = false;
      n._box.setAttribute('aria-expanded', 'false');
      n._row.querySelector('.yr-tree__tw').classList.remove('is-open');
      n._g.hidden = true;
      emit(this, 'collapse', { id: id, node: n });
      return this;
    }
    if (n.children) {
      n.open = true;
      n._box.setAttribute('aria-expanded', 'true');
      n._row.querySelector('.yr-tree__tw').classList.add('is-open');
      n._g.hidden = false;
      emit(this, 'expand', { id: id, node: n });
      return this;
    }
    var load = this.o.loadChildren;
    if (!load) {
      // 没子节点也没加载器：当成叶子，免得点开一片空白
      n.leaf = true;
      this.render();
      return this;
    }
    n.loading = true;
    this.render();
    Promise.resolve(load(n)).then(function (kids) {
      n.loading = false;
      n.children = self._norm(kids || []);
      n.open = true;
      self.render();
      emit(self, 'expand', { id: id, node: n });
      emit(self, 'load', { id: id, count: n.children.length });
    }, function () {
      n.loading = false;
      self.render();
      emit(self, 'load', { id: id, count: -1 });
    });
    return this;
  };

  /**
   * 选中一个节点。
   * @param {string} id 节点 id
   * @returns {Tree} this
   */
  Tree.prototype.select = function (id) {
    if (this._sel === id) {
      return this;
    }
    var old = this.find(this._sel);
    if (old && old._row) {
      old._row.classList.remove('is-on');
    }
    this._sel = id;
    var n = this.find(id);
    if (n) {
      n._row.classList.add('is-on');
      n._row.tabIndex = 0;
      n._row.focus();
    }
    emit(this, 'select', { id: id, node: n });
    return this;
  };

  /**
   * 取选中的 id。
   * @returns {string} id
   */
  Tree.prototype.getSelected = function () {
    return this._sel || '';
  };

  /**
   * 勾选 / 取消。复选时往上算半选。
   * @param {string} id 节点 id
   * @param {boolean} [on] 指定状态，不传就切换
   * @returns {Tree} this
   */
  Tree.prototype.toggleCheck = function (id, on) {
    var n = this.find(id);
    if (!n) {
      return this;
    }
    this._check(n, on === undefined ? n.checked !== true : !!on);
    this._rollup(this.data);
    this.render();
    emit(this, 'check', { ids: this.getChecked() });
    return this;
  };

  /**
   * 递归落勾选值。
   * @param {Object} n 节点
   * @param {boolean} on 勾或不勾
   * @returns {void}
   */
  Tree.prototype._check = function (n, on) {
    var self = this;
    n.checked = on;
    (n.children || []).forEach(function (c) {
      self._check(c, on);
    });
  };

  /**
   * 由子推父：全勾为勾，部分为半选。
   * @param {Array} list 节点表
   * @returns {string} 本层聚合态
   */
  Tree.prototype._rollup = function (list) {
    var self = this;
    var all = [];
    list.forEach(function (n) {
      var state = n.children && n.children.length ? self._rollup(n.children) : (n.checked ? 'on' : 'off');
      if (n.children && n.children.length) {
        n.checked = state === 'on' ? true : (state === 'off' ? false : 'mix');
        if (n.checked === 'mix') {
          n._hit = true;
        }
      }
      all.push(n.checked === 'mix' ? 'mix' : (n.checked ? 'on' : 'off'));
    });
    if (all.indexOf('off') >= 0 && all.indexOf('on') < 0 && all.indexOf('mix') < 0) {
      return 'off';
    }
    if (all.indexOf('on') >= 0 && all.indexOf('off') < 0 && all.indexOf('mix') < 0) {
      return 'on';
    }
    return 'mix';
  };

  /**
   * 取所有勾上的叶子节点 id。
   * @returns {Array<string>} id 表
   */
  Tree.prototype.getChecked = function () {
    var out = [];
    var walk = function (list) {
      list.forEach(function (n) {
        if (n.checked === true && !n.children) {
          out.push(n.id);
        } else if (n.children) {
          walk(n.children);
        }
      });
    };
    walk(this.data);
    return out;
  };

  /**
   * 可见行（DOM 顺序，去掉折叠起来的）。
   * @returns {Array<Object>} 节点表
   */
  Tree.prototype._visible = function () {
    return Array.prototype.filter.call(this.host.querySelectorAll('.yr-tree__node'), function (box) {
      var p = box.parentElement;
      while (p && p !== this.host) {
        if (p.classList.contains('yr-tree__g') && p.hidden) {
          return false;
        }
        p = p.parentElement;
      }
      return true;
    }, this).map(function (box) {
      return { id: box.dataset.id, row: box.querySelector('.yr-tree__row') };
    });
  };

  /**
   * 键盘：上下走、左右开合、空格勾选、`Home` / `End` 到两端。
   * @param {KeyboardEvent} e 事件
   * @returns {void}
   */
  Tree.prototype._key = function (e) {
    var vis = this._visible();
    if (!vis.length) {
      return;
    }
    var i = 0;
    vis.forEach(function (v, k) {
      if (v.id === this._sel) {
        i = k;
      }
    }, this);
    var k = e.key;
    var cur = this.find(vis[i].id);
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      var next = vis[Math.max(0, Math.min(vis.length - 1, i + (k === 'ArrowDown' ? 1 : -1)))];
      this.select(next.id);
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      if (cur && !cur.open && !cur.leaf) {
        this.toggle(cur.id, true);
      } else if (cur && cur.children) {
        this.select(cur.children[0].id);
      }
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      if (cur && cur.open) {
        this.toggle(cur.id, false);
      } else {
        var up = vis[i].row.parentElement.parentElement.closest('.yr-tree__node');
        if (up) {
          this.select(up.dataset.id);
        }
      }
    } else if (k === 'Home' || k === 'End') {
      e.preventDefault();
      this.select(vis[k === 'Home' ? 0 : vis.length - 1].id);
    } else if (k === ' ' && this.o.check !== 'none') {
      e.preventDefault();
      this.toggleCheck(cur.id);
    } else if (k === 'Enter') {
      e.preventDefault();
      emit(this, 'activate', { id: cur && cur.id });
    }
  };

  /**
   * 拖拽移动：落点是另一个节点的上 / 中 / 下三档，中档表示放进子层。
   * @returns {Tree} this
   */
  Tree.prototype._bindDrag = function () {
    var self = this;
    if (!this.o.draggable) {
      return this;
    }
    var clear = function () {
      Array.prototype.forEach.call(self.host.querySelectorAll('.is-drop-before, .is-drop-after, .is-drop-in'),
        function (n) {
          n.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-in');
        });
    };
    this.host.addEventListener('pointerdown', function (e) {
      var row = e.target.closest('.yr-tree__row');
      if (!row || e.button !== 0) {
        return;
      }
      self._drag = { id: row.parentNode.dataset.id, x: e.clientX, y: e.clientY, moved: false };
    });
    this.host.addEventListener('pointermove', function (e) {
      var d = self._drag;
      if (!d) {
        return;
      }
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x) < 6 && Math.abs(e.clientY - d.y) < 6) {
          return;
        }
        d.moved = true;
      }
      var over = document.elementFromPoint(e.clientX, e.clientY);
      var box = over && over.closest ? over.closest('.yr-tree__node') : null;
      clear();
      if (!box || box.dataset.id === d.id) {
        d.pos = '';
        return;
      }
      var r = box.querySelector('.yr-tree__row').getBoundingClientRect();
      var y = (e.clientY - r.top) / r.height;
      d.pos = y < 0.28 ? 'before' : (y > 0.72 ? 'after' : 'in');
      d.over = box.dataset.id;
      box.classList.add('is-drop-' + d.pos);
    });
    this.host.addEventListener('pointerup', function () {
      var d = self._drag;
      self._drag = null;
      if (!d || !d.moved || !d.pos) {
        clear();
        return;
      }
      var target = self.find(d.over);
      var mine = self.find(d.id);
      clear();
      if (!target || !mine || target.id === mine.id) {
        return;
      }
      if (!emit(self, 'beforemove', { id: mine.id, to: target.id, pos: d.pos })) {
        return;
      }
      self._detach(mine);
      if (d.pos === 'in') {
        target.children = target.children || [];
        target.children.push(mine);
        target.leaf = false;
        target.open = true;
      } else {
        self._attachNear(target, mine, d.pos === 'after');
      }
      self.render();
      emit(self, 'move', { id: mine.id, to: target.id, pos: d.pos });
    });
    return this;
  };

  /**
   * 从树上摘掉一个节点。
   * @param {Object} node 节点
   * @returns {boolean} 摘到了返回 true
   */
  Tree.prototype._detach = function (node) {
    var done = false;
    var walk = function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i] === node) {
          list.splice(i, 1);
          done = true;
          return;
        }
        if (list[i].children) {
          walk(list[i].children);
        }
      }
    };
    walk(this.data);
    return done;
  };

  /**
   * 插到某节点前面或后面（同一父层）。
   * @param {Object} target 目标节点
   * @param {Object} node 被移动的节点
   * @param {boolean} after 插在后还是前
   * @returns {void}
   */
  Tree.prototype._attachNear = function (target, node, after) {
    var done = false;
    var walk = function (list, parent) {
      for (var i = 0; i < list.length; i++) {
        if (list[i] === target) {
          list.splice(i + (after ? 1 : 0), 0, node);
          done = true;
          return;
        }
        if (list[i].children) {
          walk(list[i].children, list[i]);
        }
      }
      if (!done && parent) {
        parent.children = parent.children || [];
      }
    };
    walk(this.data, null);
  };

  /**
   * 换一棵树。
   * @param {Array} data 节点表
   * @returns {Tree} this
   */
  Tree.prototype.setData = function (data) {
    this.data = this._norm(data);
    this._sel = '';
    this.render();
    return this;
  };

  /**
   * 加监听。
   * @param {string} type 事件名
   * @param {Function} fn 处理函数
   * @returns {Tree} this
   */
  Tree.prototype.on = function (type, fn) {
    this.host.addEventListener('yr:' + type, fn);
    return this;
  };

  /**
   * 拆掉。
   * @returns {void}
   */
  Tree.prototype.destroy = function () {
    this.host.classList.remove('yr-tree');
    this.host.replaceChildren();
    this.el = null;
    this.data = [];
  };

  /**
   * 属性契约。
   * @returns {Array<Object>} 属性清单
   */
  Tree.describe = function () {
    return [
      { name: 'data', type: 'array', required: true, desc: '节点 `[{ id, text, children, leaf, open, checked }]`' },
      { name: 'check', type: 'string', required: false, desc: '`none`（默认）/ `multi`，`multi` 带半选' },
      { name: 'loadChildren', type: 'function', required: false, desc: '异步取子节点，接节点返回数组或 Promise' },
      { name: 'draggable', type: 'boolean', required: false, desc: '是否可拖拽改层级，默认 false' }
    ];
  };

  UI.define('tree', Tree, {
    title: '树',
    group: '容器',
    layout: { mode: 'block', minW: 160, minH: 120, resizable: ['w', 'h'] },
    defs: { data: [], check: 'none', draggable: false },
    events: [{ key: 'expand', label: '展开' }, { key: 'collapse', label: '收起' },
      { key: 'select', label: '选中' }, { key: 'check', label: '勾选' }]
  });

  UI.selfTest.extend('tree: 折叠与复选半选', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var t = new Tree(host, {
      check: 'multi',
      data: [{ id: 'a', text: 'A', children: [{ id: 'a1', text: 'A1' }, { id: 'a2', text: 'A2' }] }]
    });
    t.toggle('a', true);
    var open = t.find('a').open;
    t.toggleCheck('a1');
    var half = t.find('a').checked;
    t.toggleCheck('a2');
    var full = t.find('a').checked;
    var ids = t.getChecked().join(',');
    t.destroy();
    host.remove();
    if (!open || half !== 'mix' || full !== true || ids !== 'a1,a2') {
      throw new Error('树不对：' + open + '/' + half + '/' + full + '/' + ids);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);