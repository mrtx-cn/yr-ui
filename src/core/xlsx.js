/*!
 * yrui · xlsx
 * @control     xlsx
 * @name        Excel 导出
 * @group       内核
 * @dep         core
 * @size-budget 9.5 0
 * @since       1.0.0
 * @license     MIT | (c) 2026 宜昌亚荣软件开发有限公司 | www.mrtx.cn/yrui
 */
// 零依赖 xlsx：自己拼 OOXML 五件套 + store 模式 zip（不压缩，Excel 照样认）。
// 不引 SheetJS 那类库（体积与许可都不合适），也不做 xls 老格式——那是另一个坑。
// 文本一律走 inlineStr，省掉 sharedStrings 这张表；中文靠 UTF-8 直出。
(function (global) {
  'use strict';

  var YR = global.YR || (global.YR = {});
  var UI = YR.UI || (YR.UI = {});

  var xlsx = UI.xlsx || (UI.xlsx = {});

  // Excel 的日期纪元：1900-01-01 是 1，且它把 1900 当闰年，所以起点落在 1899-12-30
  var EPOCH = Date.UTC(1899, 11, 30);
  var DAY = 86400000;

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  /**
   * CRC32。zip 目录里每个条目都要它，算错 Excel 直接说文件损坏。
   * @param {Uint8Array} bytes 数据
   * @returns {number} 无符号 32 位校验值
   */
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /**
   * 字符串转 UTF-8 字节。
   * @param {string} s 字符串
   * @returns {Uint8Array} 字节
   */
  function utf8(s) {
    return new TextEncoder().encode(s);
  }

  /**
   * XML 转义。单元格里出现 & < > 就靠它，不然文件打不开。
   * @param {*} s 任意值
   * @returns {string} 转义后的文本
   */
  function xml(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * 列号转字母：1 → A，27 → AA。
   * @param {number} n 从 1 开始的列号
   * @returns {string} 列名
   */
  function colName(n) {
    var s = '';
    var v = n;
    while (v > 0) {
      var m = (v - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      v = Math.floor((v - 1) / 26);
    }
    return s;
  }

  /**
   * Date 转 Excel 序列号（UTC 口径，不做时区换算）。
   * @param {Date} d 日期
   * @returns {number} 序列号，含小数表示时刻
   */
  function serial(d) {
    return (d.getTime() - EPOCH) / DAY;
  }

  /**
   * 造 zip。store 模式：只加头、不压缩，产出比 deflate 大但代码少一半且不依赖压缩器。
   * @param {Array<Object>} files `[{ name, text }]`
   * @returns {Uint8Array} zip 字节
   */
  function zip(files) {
    var locals = [];
    var centrals = [];
    var offset = 0;
    files.forEach(function (f) {
      var body = utf8(f.text);
      var name = utf8(f.name);
      var crc = crc32(body);
      var lh = new Uint8Array(30 + name.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);       // 置 UTF-8 位，中文文件名/内容不乱码
      dv.setUint16(8, 0, true);            // 0 = 只存储
      dv.setUint16(10, 0, true);           // 时间
      dv.setUint16(12, 0x21, true);        // 日期 1980-01-01
      dv.setUint32(14, crc, true);
      dv.setUint32(18, body.length, true);
      dv.setUint32(22, body.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      lh.set(name, 30);
      locals.push(lh, body);

      var ch = new Uint8Array(46 + name.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, body.length, true);
      cv.setUint32(24, body.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);
      centrals.push(ch);
      offset += lh.length + body.length;
    });

    var cdSize = centrals.reduce(function (n, c) {
      return n + c.length;
    }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    var total = offset + cdSize + 22;
    var out = new Uint8Array(total);
    var at = 0;
    locals.concat(centrals, [end]).forEach(function (part) {
      out.set(part, at);
      at += part.length;
    });
    return out;
  }

  /**
   * 一张表的单元格矩阵：列标题一行 + 数据行。对象行按列的 field 取值。
   * @param {Object} sh 表定义
   * @returns {{head: Array, body: Array}} 标题与数据
   */
  function matrix(sh) {
    var cols = sh.columns || [];
    var hasField = cols.some(function (c) {
      return c.field;
    });
    var head = cols.map(function (c) {
      return c.title === undefined ? c.field : c.title;
    });
    var body = (sh.rows || []).map(function (row) {
      if (Array.isArray(row)) {
        return row;
      }
      if (hasField) {
        return cols.map(function (c) {
          return c.field ? row[c.field] : '';
        });
      }
      return Object.keys(row).map(function (k) {
        return row[k];
      });
    });
    return { head: head, body: body };
  }

  /**
   * 一格 XML。数字给 n、布尔给 b、日期给序列号加样式、其余走文本。
   * @param {string} ref 单元格引用（如 B3）
   * @param {*} v 值
   * @param {string} [style] 样式号
   * @returns {string} XML 片段
   */
  function cell(ref, v, style) {
    var s = style ? ' s="' + style + '"' : '';
    if (v === null || v === undefined || v === '') {
      return '<c r="' + ref + '"' + s + '/>';
    }
    if (typeof v === 'number' && isFinite(v)) {
      return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
    }
    if (typeof v === 'boolean') {
      return '<c r="' + ref + '"' + s + ' t="b"><v>' + (v ? 1 : 0) + '</v></c>';
    }
    if (v instanceof Date) {
      return '<c r="' + ref + '"' + (style || ' s="2"') + '><v>' + serial(v) + '</v></c>';
    }
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">'
      + xml(v) + '</t></is></c>';
  }

  /**
   * 一张表 → sheetN.xml。
   * @param {Object} sh 表定义
   * @param {number} index 表序号（从 1 开始）
   * @returns {string} XML
   */
  function sheetXml(sh, index) {
    var m = matrix(sh);
    var cols = sh.columns || [];
    var count = Math.max(m.head.length, m.body.reduce(function (n, r) {
      return Math.max(n, r.length);
    }, 0));
    // 每列取前 200 行做样本估宽，别拿整张表算——十万行时这一步会拖死首屏
    var samples = [];
    for (var s = 0; s < count; s++) {
      var sample = m.head.length > s ? [m.head[s]] : [];
      for (var q = 0; q < m.body.length && q < 200; q++) {
        sample.push(m.body[q][s]);
      }
      samples.push(sample);
    }
    var out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'];

    if (sh.freeze !== false) {
      out.push('<sheetViews><sheetView workbookViewId="0">'
        + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
        + '</sheetView></sheetViews>');
    }
    if (count) {
      out.push('<cols>');
      for (var c = 0; c < count; c++) {
        var w = cols[c] && cols[c].width ? cols[c].width : autoWidth(samples[c], c);
        out.push('<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + w
          + '" customWidth="1"/>');
      }
      out.push('</cols>');
    }

    out.push('<sheetData>');
    if (m.head.length) {
      var hr = ['<row r="1">'];
      for (var h = 0; h < m.head.length; h++) {
        hr.push(cell(colName(h + 1) + '1', m.head[h], '1'));
      }
      hr.push('</row>');
      out.push(hr.join(''));
    }
    for (var r = 0; r < m.body.length; r++) {
      var one = ['<row r="' + (r + 2) + '">'];
      var row = m.body[r];
      for (var k = 0; k < row.length; k++) {
        var forced = cols[k] && cols[k].type === 'text';
        var v = row[k];
        one.push(cell(colName(k + 1) + (r + 2), forced && v !== null && v !== undefined
          ? String(v) : v, forced ? '3' : ''));
      }
      one.push('</row>');
      out.push(one.join(''));
    }
    out.push('</sheetData></worksheet>');
    return out.join('');
  }

  /**
   * 按内容估列宽：中日韩字符算两个字符宽，上下限各卡一道。
   * @param {Array} values 该列的样本值
   * @param {number} i 列下标
   * @returns {number} 列宽（字符数）
   */
  function autoWidth(values, i) {
    var max = 6;
    for (var k = 0; k < values.length; k++) {
      var v = values[k];
      if (v === null || v === undefined) {
        continue;
      }
      var s = v instanceof Date ? '2000-00-00 00:00:00' : String(v);
      var n = 0;
      for (var j = 0; j < s.length; j++) {
        n += s.charCodeAt(j) > 255 ? 2 : 1;
      }
      max = Math.max(max, n);
    }
    return Math.min(60, max + 2);
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="2">'
    + '<numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>'
    + '<numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/>'
    + '</numFmts>'
    + '<fonts count="2">'
    + '<font><sz val="11"/><name val="Calibri"/></font>'
    + '<font><b/><sz val="11"/><name val="Calibri"/></font>'
    + '</fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill>'
    + '<fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border/></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="4">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
    + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
    + '</cellXfs></styleSheet>';

  /**
   * 造一个工作簿的字节。五件套齐了 Excel 才认，缺一件就报损坏。
   * @param {Object|Array} book `{sheets: [...]}` 或直接给表数组
   * @returns {Uint8Array} xlsx 字节
   * @example
   * var bytes = YR.UI.xlsx.build({ sheets: [
   *   { name: '库存', columns: [{ title: '名称', field: 'name' }], rows: [{ name: '垫片' }] }
   * ]});
   */
  xlsx.build = function (book) {
    var sheets = Array.isArray(book) ? book : (book && book.sheets) || [];
    if (!sheets.length) {
      throw new Error('[YRUI] xlsx 至少要一张表');
    }
    var files = [];
    var types = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml"'
      + ' ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml"'
      + ' ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'];

    var wbSheets = [];
    var rels = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'];

    sheets.forEach(function (sh, i) {
      var n = i + 1;
      files.push({ name: 'xl/worksheets/sheet' + n + '.xml', text: sheetXml(sh, n) });
      types.push('<Override PartName="/xl/worksheets/sheet' + n + '.xml"'
        + ' ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
      wbSheets.push('<sheet name="' + xml(sh.name || ('Sheet' + n)) + '" sheetId="' + n
        + '" r:id="rId' + n + '"/>');
      rels.push('<Relationship Id="rId' + n + '"'
        + ' Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"'
        + ' Target="worksheets/sheet' + n + '.xml"/>');
    });

    types.push('</Types>');
    rels.push('<Relationship Id="rIdStyles"'
      + ' Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"'
      + ' Target="styles.xml"/></Relationships>');

    files.push({ name: '[Content_Types].xml', text: types.join('') });
    files.push({
      name: '_rels/.rels',
      text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1"'
        + ' Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"'
        + ' Target="xl/workbook.xml"/></Relationships>'
    });
    files.push({
      name: 'xl/workbook.xml',
      text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        + '<sheets>' + wbSheets.join('') + '</sheets></workbook>'
    });
    files.push({ name: 'xl/_rels/workbook.xml.rels', text: rels.join('') });
    files.push({ name: 'xl/styles.xml', text: STYLES });
    return zip(files);
  };

  /**
   * 造 Blob，给下载或上传用。
   * @param {Object|Array} book 工作簿
   * @returns {Blob} xlsx 类型的 Blob
   */
  xlsx.blob = function (book) {
    return new Blob([xlsx.build(book)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  };

  /**
   * 直接下载。文件名没写 .xlsx 就补上。
   * @param {string} filename 文件名
   * @param {Object|Array} book 工作簿
   * @returns {void}
   */
  xlsx.download = function (filename, book) {
    var name = String(filename || 'export');
    if (!/\.xlsx$/i.test(name)) {
      name += '.xlsx';
    }
    var url = URL.createObjectURL(xlsx.blob(book));
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // 立刻撤销会让部分浏览器来不及取，给一个宏任务就够
    global.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 0);
  };

  /**
   * 便捷造表：列 + 行直接拼成一张表定义。
   * @param {string} name 表名
   * @param {Array<Object>} columns 列 `[{ title, field, width, type }]`
   * @param {Array} rows 行数据
   * @returns {Object} 表定义
   */
  xlsx.sheet = function (name, columns, rows) {
    return { name: name, columns: columns || [], rows: rows || [] };
  };

  // ---------------------------------------------------------------------
  // 自检
  // ---------------------------------------------------------------------

  UI.selfTest.extend('xlsx: 列名进位', function () {
    var got = [colName(1), colName(26), colName(27), colName(52), colName(53)].join(',');
    if (got !== 'A,Z,AA,AZ,BA') {
      throw new Error('得到 ' + got);
    }
  });

  UI.selfTest.extend('xlsx: 产物是合法 zip 头尾', function () {
    var bytes = xlsx.build({ sheets: [xlsx.sheet('库存', [{ title: '名称' }], [['垫片']])] });
    var dv = new DataView(bytes.buffer);
    var last = bytes.length - 22;
    if (dv.getUint32(0, true) !== 0x04034b50 || dv.getUint32(last, true) !== 0x06054b50) {
      throw new Error('头尾不对');
    }
  });

  UI.selfTest.extend('xlsx: 日期走序列号、长数字保文本', function () {
    var bytes = xlsx.build({
      sheets: [xlsx.sheet('t', [{ title: 'd' }, { title: 'code', type: 'text' }], [
        [new Date(Date.UTC(2026, 11, 11)), 1234567890123]
      ])]
    });
    var text = new TextDecoder().decode(bytes);
    if (text.indexOf('<v>46367</v>') < 0) {
      throw new Error('日期序列号不对（2026-12-11 应为 46367）');
    }
    var marker = 't="inlineStr"><is><t xml:space="preserve">1234567890123';
    if (text.indexOf('1234567890123') < 0 || text.indexOf(marker) < 0) {
      throw new Error('强制文本没生效');
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);