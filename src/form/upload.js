/*!
 * yrui · upload
 * @control     upload
 * @name        上传
 * @group       表单
 * @dep         core,util,skin
 * @size-budget 11.5 3.4
 * @since       1.1.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});
  var util = UI.util || (UI.util = {});

  // 文件名来自用户自己的机器，可能是 `C:\x\..\a.php` 这种带路径的串。
  // 列表里显示的名字只取最后一段、洗掉路径符与控制字符——显示名永远不参与拼地址。
  var BAD = /[\\/:*?"<>|\u0000-\u001f]/g;
  var NAME_MAX = 120;
  // 危险扩展名：可执行、脚本、网页。用户自己的机器上可能真有这些文件要传，
  // 但"接口收 .exe 上传"这件事九成九不是业务需要，默认拦下并明说（allowDanger 可放行）。
  var DANGER = /\.(exe|scr|com|pif|dll|msi|bat|cmd|ps1|vbs|hta|jar|js|mjs|html?|svg|sh)$/i;
  // 改扩展名的：名字叫 .jpg，浏览器嗅出来的内容类型还是可执行/脚本/网页。
  // `file.type` 是浏览器按扩展名给的，不可全信，但"名实不符"这一档它反而是唯一线索。
  var BADTYPE = /x-ms(download|dos|i)|x-bat|x-sh|javascript|html/i;

  /**
   * 净化文件名，只留给人看的那部分。
   * @param {string} name 原始文件名
   * @returns {string} 可安全显示的名字
   */
  function clean(name) {
    var s = String(name || '').split(/[\\/]/).pop() || '';
    s = s.replace(BAD, '').replace(/^\.+/, '').trim();
    if (s.length > NAME_MAX) {
      // 太长就缩中段、保住扩展名，否则一行文件名能把整个列表撑爆
      var i = s.lastIndexOf('.');
      s = i > 1 ? s.slice(0, NAME_MAX - 8) + '…' + s.slice(i) : s.slice(0, NAME_MAX);
    }
    return s || '未命名文件';
  }

  /**
   * 字节数转成人看的大小。
   * @param {number} n 字节
   * @returns {string} 例：1.2 MB
   */
  function size(n) {
    var k = 1024;
    if (n < k) {
      return n + ' B';
    }
    if (n < k * k) {
      return (n / k).toFixed(1) + ' KB';
    }
    return (n / k / k).toFixed(1) + ' MB';
  }

  /**
   * 按 accept 串判文件收不收。只认三种写法：`.png` 后缀、`image/*` 大类、完整 MIME。
   * @param {File} file 文件
   * @param {string} list accept 串
   * @returns {boolean} 收不收
   */
  function accept(file, list) {
    if (!list) {
      return true;
    }
    var name = String(file.name || '').toLowerCase();
    var type = String(file.type || '').toLowerCase();
    return list.split(',').some(function (one) {
      var s = one.trim().toLowerCase();
      if (!s) {
        return false;
      }
      if (s.charAt(0) === '.') {
        return name.slice(-s.length) === s;
      }
      return s.slice(-2) === '/*' ? type.indexOf(s.slice(0, -1)) === 0 : type === s;
    });
  }

  /**
   * 发事件。与其他控件同一套写法，`beforeupload` 可被 preventDefault 拦下。
   * @param {Upload} self 实例
   * @param {string} type 事件名，不带 yr: 前缀
   * @param {Object} [data] 载荷
   * @returns {boolean} 未被拦下返回 true
   */
  function emit(self, type, data) {
    var ev = new CustomEvent('yr:' + type, {
      detail: { target: self, type: type, data: data || {} },
      bubbles: true,
      cancelable: type === 'beforeupload'
    });
    self.host.dispatchEvent(ev);
    return !ev.defaultPrevented;
  }

  /**
   * 上传。拖拽区 + 多文件 + 逐文件进度，前端校验只当体验——服务端必须再校验一遍
   * （文件类型、大小、内容都可以在请求里伪造，见 docs\安全基线.md）。
   * @param {string|Element} host 宿主元素（容器）
   * @param {{multiple?:boolean, accept?:string, maxSize?:number, maxCount?:number,
   *          allowDanger?:boolean, url?:string, field?:string, method?:string, headers?:Object,
   *          data?:Object, auto?:boolean, withCredentials?:boolean, disabled?:boolean,
   *          required?:boolean, tip?:string}} [opts] 配置
   *   `url` 不给时只收文件不发送，由调用方自己拿去传（预览、转 base64、走网关都行）
   *   `allowDanger` 默认 false：可执行/脚本/网页类扩展名（含改了扩展名、浏览器仍嗅成这类内容的）一律拦下并提示，置 true 则放行但发 `yr:warn`
   * @example
   * var up = new YR.UI.upload('#host', { url: '/api/file', maxSize: 5 * 1024 * 1024 });
   * up.on('yr:done', function (e) { console.warn(e.detail.data.items); });
   * // 事件挂在宿主上，按事件模型的定案写法用 YR.UI.on（控件本身不提供 on 方法）
   * YR.UI.on(up.host, 'yr:done', function (e) { console.warn(e.detail.data.items); });
   */
  function Upload(host, opts) {
    if (!(this instanceof Upload)) {
      return new Upload(host, opts);
    }
    this.host = typeof host === 'string' ? UI.$(host) : host;
    if (!this.host) {
      throw new Error('[YRUI] upload 找不到宿主元素');
    }
    this.opts = Object.assign({
      multiple: true,
      accept: '',
      maxSize: 0,
      maxCount: 0,
      allowDanger: false,
      url: '',
      field: 'file',
      method: 'POST',
      headers: null,
      data: null,
      auto: false,
      withCredentials: false,
      disabled: false,
      required: false,
      tip: ''
    }, opts || {});
    this._items = [];
    this._msgTimer = 0;
    this.mount();
  }

  /**
   * 建 DOM 并挂事件。连调两次不重复建。
   * @returns {Upload} this
   */
  Upload.prototype.mount = function () {
    if (this.drop) {
      return this;
    }
    var self = this;
    var o = this.opts;
    this.host.classList.add('yr-upload');
    this.host.classList.toggle('is-disabled', !!o.disabled);

    this.drop = document.createElement('div');
    this.drop.className = 'yr-upload__drop';
    this.drop.tabIndex = 0;
    this.drop.setAttribute('role', 'button');
    this.drop.setAttribute('aria-label', '把文件拖到这里，或点击选择');

    var ico = document.createElement('span');
    ico.className = 'yr-upload__ico';
    ico.appendChild(util.iconEl('plus'));

    var tip = document.createElement('span');
    tip.className = 'yr-upload__tip';
    tip.textContent = o.tip || (o.multiple ? '把文件拖到这里，或点击选择（可多选）' : '把文件拖到这里，或点击选择');

    // 原生 input 留着：点击、键盘、粘贴文件都靠它，只是视觉上藏起来
    this.file = document.createElement('input');
    this.file.type = 'file';
    this.file.className = 'yr-upload__file';
    this.file.tabIndex = -1;
    this.file.multiple = !!o.multiple;
    if (o.accept) {
      this.file.accept = o.accept;
    }
    this.drop.appendChild(this.file);
    this.drop.appendChild(ico);
    this.drop.appendChild(tip);

    this.msg = document.createElement('div');
    this.msg.className = 'yr-upload__msg yr-hide';

    this.list = document.createElement('ul');
    this.list.className = 'yr-upload__list';

    this.host.appendChild(this.drop);
    this.host.appendChild(this.msg);
    this.host.appendChild(this.list);

    this.drop.addEventListener('click', function () {
      if (!o.disabled) {
        self.file.click();
      }
    });
    this.drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!o.disabled) {
          self.file.click();
        }
      }
    });
    this.file.addEventListener('change', function () {
      self.addFiles(self.file.files);
      // 不清空的话，同一个文件选第二次不触发 change
      self.file.value = '';
    });
    this.drop.addEventListener('dragover', function (e) {
      if (o.disabled) {
        return;
      }
      e.preventDefault();
      self.drop.classList.add('is-over');
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    this.drop.addEventListener('dragleave', function () {
      self.drop.classList.remove('is-over');
    });
    this.drop.addEventListener('drop', function (e) {
      if (o.disabled) {
        return;
      }
      e.preventDefault();
      self.drop.classList.remove('is-over');
      self.addFiles(e.dataTransfer && e.dataTransfer.files);
    });
    return this;
  };

  /**
   * 在框下打一行提示，3 秒后自己消失。
   * @param {string} text 提示文字
   * @returns {Upload} this
   */
  Upload.prototype._msg = function (text) {
    var self = this;
    if (this._msgTimer) {
      global.clearTimeout(this._msgTimer);
    }
    this.msg.textContent = text;
    this.msg.classList.remove('yr-hide');
    this._msgTimer = global.setTimeout(function () {
      self.msg.classList.add('yr-hide');
      self._msgTimer = 0;
    }, 3000);
    return this;
  };

  /**
   * 造一行文件条目。
   * @param {Object} item 条目
   * @returns {Element} li
   */
  Upload.prototype._row = function (item) {
    var self = this;
    var li = document.createElement('li');
    li.className = 'yr-upload__item';

    var nm = document.createElement('span');
    nm.className = 'yr-upload__nm';
    nm.textContent = item.name;
    nm.title = item.name;

    var sz = document.createElement('span');
    sz.className = 'yr-upload__sz';
    sz.textContent = size(item.size);

    var bar = document.createElement('span');
    bar.className = 'yr-upload__bar';
    var fill = document.createElement('i');
    fill.className = 'yr-upload__bar-f';
    bar.appendChild(fill);

    var pct = document.createElement('span');
    pct.className = 'yr-upload__pct';

    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'yr-upload__x';
    x.setAttribute('aria-label', '移除 ' + item.name);
    x.appendChild(util.iconEl('close'));
    x.addEventListener('click', function () {
      self.remove(item.id);
    });

    li.appendChild(nm);
    li.appendChild(sz);
    li.appendChild(bar);
    li.appendChild(pct);
    li.appendChild(x);
    item.el = { li: li, pct: pct, fill: fill };
    this.list.appendChild(li);
    return li;
  };

  /**
   * 按条目状态刷一次进度与配色。
   * @param {Object} item 条目
   * @returns {Upload} this
   */
  Upload.prototype._paint = function (item) {
    var el = item.el;
    if (!el) {
      return this;
    }
    el.fill.style.inlineSize = item.pct + '%';
    el.pct.textContent = item.status === 'done' ? '完成'
      : (item.status === 'err' ? '失败' : (item.status === 'cancel' ? '已取消' : item.pct + '%'));
    el.li.className = 'yr-upload__item is-' + item.status;
    return this;
  };

  /**
   * 收一批文件：先过一遍前端校验，收下的进列表，拒掉的打一行提示并发 reject。
   * @param {FileList|Array<File>} files 文件
   * @returns {Array<Object>} 收下的条目
   */
  Upload.prototype.addFiles = function (files) {
    var self = this;
    var o = this.opts;
    var got = [];
    var arr = Array.prototype.slice.call(files || []);
    arr.forEach(function (file) {
      if (o.disabled) {
        return;
      }
      if ((!o.multiple && self._items.length > 0) || (o.maxCount > 0 && self._items.length >= o.maxCount)) {
        self._msg(o.maxCount > 0 ? '最多 ' + o.maxCount + ' 个文件' : '只能传一个文件');
        emit(self, 'reject', { file: file, reason: 'count' });
        return;
      }
      if (o.maxSize > 0 && file.size > o.maxSize) {
        self._msg('“' + clean(file.name) + '”超过 ' + size(o.maxSize));
        emit(self, 'reject', { file: file, reason: 'size' });
        return;
      }
      if (!accept(file, o.accept)) {
        self._msg('“' + clean(file.name) + '”类型不对，只收 ' + o.accept);
        emit(self, 'reject', { file: file, reason: 'accept' });
        return;
      }
      // 危险类型：默认拦，`allowDanger` 放行但仍发一次 warn 让调用方看得见
      if (DANGER.test(file.name) || BADTYPE.test(file.type)) {
        if (!o.allowDanger) {
          self._msg('“' + clean(file.name) + '”是危险类型，已拦下');
          emit(self, 'reject', { file: file, reason: 'danger' });
          return;
        }
        emit(self, 'warn', { file: file });
      }
      var item = {
        id: 'u' + (++Upload._seq),
        file: file,
        name: clean(file.name),
        size: file.size,
        pct: 0,
        status: 'wait',
        xhr: null
      };
      self._items.push(item);
      self._row(item);
      self._paint(item);
      got.push(item);
      emit(self, 'add', { item: item });
      if (o.auto) {
        self.upload(item.id);
      }
    });
    if (got.length) {
      emit(self, 'change', { items: self.getFiles() });
    }
    return got;
  };

  /**
   * 逐个发完还没发的文件。
   * @param {string} [id] 只发这一个；不给就发全部
   * @returns {number} 这次真发出去的个数
   */
  Upload.prototype.upload = function (id) {
    var self = this;
    var o = this.opts;
    var list = id ? this._items.filter(function (it) {
      return it.id === id;
    }) : this._items;
    var sent = 0;
    list.forEach(function (item) {
      if (item.status === 'up' || item.status === 'done') {
        return;
      }
      if (!o.url) {
        // 没配地址就只收不发，调用方自己拿去用；这里给一次明确的事件而不是静默
        item.status = 'err';
        self._paint(item);
        emit(self, 'error', { item: item, reason: 'no-url' });
        return;
      }
      if (!emit(self, 'beforeupload', { item: item })) {
        return;
      }
      var xhr = new XMLHttpRequest();
      item.xhr = xhr;
      item.status = 'up';
      item.pct = 0;
      self._paint(item);
      xhr.open(o.method, o.url, true);
      if (o.withCredentials) {
        xhr.withCredentials = true;
      }
      if (o.headers) {
        Object.keys(o.headers).forEach(function (k) {
          xhr.setRequestHeader(k, o.headers[k]);
        });
      }
      xhr.upload.onprogress = function (e) {
        if (!e.lengthComputable) {
          return;
        }
        // 卡在 99：100 留给服务端回话，否则进度条满了却还在等响应，看着像卡死
        item.pct = e.loaded >= e.total ? 99 : Math.round(e.loaded / e.total * 100);
        self._paint(item);
        emit(self, 'progress', { item: item, pct: item.pct });
      };
      xhr.onload = function () {
        var ok = xhr.status >= 200 && xhr.status < 300;
        item.pct = ok ? 100 : item.pct;
        item.status = ok ? 'done' : 'err';
        item.xhr = null;
        self._paint(item);
        emit(self, ok ? 'success' : 'error', {
          item: item, status: xhr.status, res: xhr.responseText
        });
        self._maybeDone();
      };
      xhr.onerror = function () {
        item.status = 'err';
        item.xhr = null;
        self._paint(item);
        emit(self, 'error', { item: item, reason: 'net' });
        self._maybeDone();
      };
      xhr.onabort = function () {
        item.status = 'cancel';
        item.pct = 0;
        item.xhr = null;
        self._paint(item);
        emit(self, 'abort', { item: item });
        self._maybeDone();
      };
      var fd = new FormData();
      if (o.data) {
        Object.keys(o.data).forEach(function (k) {
          fd.append(k, o.data[k]);
        });
      }
      // 发净化后的名字：原始名可能是任意路径串，别把它原样带给服务端日志
      fd.append(o.field, item.file, item.name);
      xhr.send(fd);
      sent++;
    });
    return sent;
  };

  /**
   * 全部发完（没有还在传或等着的）就发一次 done。
   * @returns {Upload} this
   */
  Upload.prototype._maybeDone = function () {
    var busy = this._items.some(function (it) {
      return it.status === 'up' || it.status === 'wait';
    });
    if (!busy && this._items.length) {
      emit(this, 'done', { items: this.getFiles() });
    }
    return this;
  };

  /**
   * 中止某个（或全部）正在传的文件。
   * @param {string} [id] 条目 id；不给就全中
   * @returns {Upload} this
   */
  Upload.prototype.abort = function (id) {
    this._items.forEach(function (it) {
      if (it.xhr && (!id || it.id === id)) {
        it.xhr.abort();
      }
    });
    return this;
  };

  /**
   * 从列表里移除一个。
   * @param {string} id 条目 id
   * @returns {Upload} this
   */
  Upload.prototype.remove = function (id) {
    var out = null;
    this._items = this._items.filter(function (it) {
      if (it.id === id) {
        out = it;
        return false;
      }
      return true;
    });
    if (!out) {
      return this;
    }
    if (out.xhr) {
      out.xhr.abort();
    }
    if (out.el && out.el.li.parentNode) {
      out.el.li.parentNode.removeChild(out.el.li);
    }
    emit(this, 'remove', { item: out });
    emit(this, 'change', { items: this.getFiles() });
    return this;
  };

  /**
   * 清空列表。
   * @returns {Upload} this
   */
  Upload.prototype.clear = function () {
    this._items.forEach(function (it) {
      if (it.xhr) {
        it.xhr.abort();
      }
      if (it.el && it.el.li.parentNode) {
        it.el.li.parentNode.removeChild(it.el.li);
      }
    });
    this._items = [];
    emit(this, 'change', { items: [] });
    return this;
  };

  /**
   * 取当前列表（不含 File 本体，File 在条目的 `file` 上，需要就自己拿）。
   * @returns {Array<{id:string, name:string, size:number, pct:number, status:string}>} 副本
   */
  Upload.prototype.getFiles = function () {
    return this._items.map(function (it) {
      return { id: it.id, name: it.name, size: it.size, pct: it.pct, status: it.status };
    });
  };

  /**
   * 必填校验：要求至少一个文件，且没有失败的。
   * @returns {{ok:boolean, msg:string}} 结果
   */
  Upload.prototype.validate = function () {
    if (this.opts.required && !this._items.length) {
      return { ok: false, msg: '请选择文件' };
    }
    var bad = this._items.filter(function (it) {
      return it.status === 'err';
    });
    if (bad.length) {
      return { ok: false, msg: bad.length + ' 个文件上传失败' };
    }
    return { ok: true, msg: '' };
  };

  /**
   * 设禁用。
   * @param {boolean} on 是否禁用
   * @returns {Upload} this
   */
  Upload.prototype.setDisabled = function (on) {
    this.opts.disabled = !!on;
    this.host.classList.toggle('is-disabled', !!on);
    this.file.disabled = !!on;
    return this;
  };

  /**
   * 复位：清空列表并藏掉提示。
   * @returns {Upload} this
   */
  Upload.prototype.reset = function () {
    this.clear();
    this.msg.classList.add('yr-hide');
    return this;
  };

  /**
   * 拆掉并还原宿主。
   * @returns {void}
   */
  Upload.prototype.destroy = function () {
    this.abort();
    if (this._msgTimer) {
      global.clearTimeout(this._msgTimer);
      this._msgTimer = 0;
    }
    this.host.classList.remove('yr-upload', 'is-disabled');
    this.host.textContent = '';
    this._items = [];
    this.drop = null;
    this.file = null;
    this.list = null;
    this.msg = null;
  };

  /**
   * 属性契约，给拖拽编辑器读。
   * @returns {Array<Object>} 属性清单
   */
  Upload.describe = function () {
    return [
      { name: 'multiple', type: 'boolean', required: false, desc: '是否多选，默认 true' },
      { name: 'accept', type: 'string', required: false, desc: '`.png,.pdf` / `image/*` / 完整 MIME' },
      { name: 'maxSize', type: 'number', required: false, desc: '单文件上限（字节），0 为不限' },
      { name: 'maxCount', type: 'number', required: false, desc: '个数上限，0 为不限' },
      { name: 'allowDanger', type: 'boolean', required: false, desc: '放行可执行/脚本/网页类型，默认 false（拦下）' },
      { name: 'url', type: 'string', required: false, desc: '上传地址；不填只收不发' },
      { name: 'field', type: 'string', required: false, desc: '表单字段名，默认 file' },
      { name: 'method', type: 'string', required: false, desc: '请求方法，默认 POST' },
      { name: 'headers', type: 'object', required: false, desc: '附加请求头' },
      { name: 'data', type: 'object', required: false, desc: '附加表单字段' },
      { name: 'auto', type: 'boolean', required: false, desc: '选完立刻上传，默认 false' },
      { name: 'required', type: 'boolean', required: false, desc: '必填校验' },
      { name: 'disabled', type: 'boolean', required: false, desc: '禁用' }
    ];
  };

  Upload._seq = 0;

  UI.define('upload', Upload, {
    title: '文件上传',
    group: '表单',
    layout: { mode: 'flow', minW: 200, minH: 120, resizable: ['w', 'h'] },
    defs: {
      multiple: true, accept: '', maxSize: 0, maxCount: 0, allowDanger: false,
      url: '', field: 'file', method: 'POST', headers: null, data: null,
      auto: false, disabled: false
    },
    events: [{ key: 'change', label: '文件清单变化' }, { key: 'done', label: '上传完成' }, { key: 'remove', label: '移除文件' }]
  });

  UI.selfTest.extend('upload: 文件名净化与大小拦收', function () {
    var host = document.createElement('div');
    document.body.appendChild(host);
    var up = new Upload(host, { maxSize: 10 });
    var ok = up.addFiles([new File(['abc'], '../../a<b>.txt', { type: 'text/plain' })]);
    var big = up.addFiles([new File([new Array(64).join('x')], 'b.txt')]);
    var got = ok.length ? ok[0].name : '';
    var rows = host.querySelectorAll('.yr-upload__item').length;
    var bad = up.validate();
    up.destroy();
    document.body.removeChild(host);
    if (got !== 'ab.txt' || big.length || rows !== 1 || !bad.ok) {
      throw new Error('上传不对：' + got + '/' + big.length + '/' + rows);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
