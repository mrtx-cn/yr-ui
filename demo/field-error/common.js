// 三种错误呈现方式的活样本：三页共用这一份逻辑，差别只有一句 `show`。
// 分开三页不是为了省事，是为了能一眼看完一种做法——一个页面上挂个开关切来切去，
// 看的人永远只看得到最后那一下。
(function (global) {
  'use strict';

  var UI = global.YR.UI;
  var R = UI.rules;

  var RULES = {
    cust: [R.req('请填客户名'), R.len(2, 20)],
    phone: [R.req('请填手机号'), R.phone()],
    mail: [R.mail('邮箱格式不对，例如 a@b.com')],
    uscc: [R.req('请填信用代码'), R.credit('18 位，数字加字母，不含 I O S V Z')],
    money: [
      R.req('请填金额'),
      R.money('只能填数字，最多两位小数'),
      function (v) {
        return Number(v) > 0 ? '' : '要大于 0';
      }
    ],
    money2: [R.req('请再填一次金额'), R.same('money', '两次金额不一致')],
    day: [R.req('请选签约日期')]
  };

  var LABELS = {
    cust: '客户名',
    phone: '手机号',
    mail: '邮箱',
    uscc: '信用代码',
    money: '金额',
    money2: '核对金额',
    day: '签约日期'
  };

  var BAD = {
    cust: '王',
    phone: '1380000',
    mail: 'wang@',
    uscc: '91420500MA4888',
    money: '12.345',
    money2: '12.34',
    day: '2026-12-14'
  };

  var GOOD = {
    cust: '宜昌亚荣软件开发有限公司',
    phone: '13872686288',
    mail: 'ygl@mrtx.cn',
    uscc: '91420500MA48888888',
    money: '12800.00',
    money2: '12800.00',
    day: '2026-12-14'
  };

  var EMPTY = {
    cust: '',
    phone: '',
    mail: '',
    uscc: '',
    money: '',
    money2: '',
    day: ''
  };

  /**
   * 把这一页搭起来：七个字段、一份规则、四个按钮。
   * @param {Array|string|null} show 错误呈现方式，见 form 的 show 选项
   * @returns {Object} 表单实例
   */
  function mount(show) {
    new UI.input('#c-cust', { placeholder: '宜昌亚荣' });
    new UI.input('#c-phone', { placeholder: '13800000000' });
    new UI.input('#c-mail', { placeholder: 'a@b.com（可以不填）' });
    new UI.input('#c-uscc', { placeholder: '91420500MA48888888' });
    new UI.input('#c-money', { placeholder: '12800.00' });
    new UI.input('#c-money2', { placeholder: '再填一次' });
    new UI.date('#c-day', { placeholder: '选签约日期' });

    var form = new UI.form('#box', {
      labels: LABELS,
      labelWidth: 84,
      rules: RULES,
      show: show
    });

    var say = document.getElementById('say');

    /**
     * 页面底下那行状态。
     * @param {string} msg 文案
     * @param {boolean} [bad] 是不是坏消息
     * @returns {void}
     */
    function note(msg, bad) {
      say.textContent = msg;
      say.classList.toggle('bad', !!bad);
    }

    document.getElementById('b-go').addEventListener('click', function () {
      var r = form.submit();
      if (r.ok) {
        note('全过。真实项目里这时候再发请求：form.on("submit", ...) 里发。');
        return;
      }
      note('有 ' + r.errors.length + ' 处要改，已经跳到第一个了：' + r.errors[0].label, true);
    });

    document.getElementById('b-bad').addEventListener('click', function () {
      form.setValues(BAD);
      var r = form.validate();
      note(r.ok ? '居然全过了（不该发生）' : '七个字段里错了 ' + r.errors.length + ' 个。', true);
    });

    document.getElementById('b-good').addEventListener('click', function () {
      form.setValues(GOOD);
      var r = form.validate();
      note(r.ok ? '七个字段全过，可以提交。' : '不该有错，检查规则表。', !r.ok);
    });

    document.getElementById('b-clear').addEventListener('click', function () {
      form.setValues(EMPTY);
      form.clearErrors();
      note('清空了，提示也一并收起。');
    });

    var theme = document.getElementById('b-theme');
    if (theme) {
      theme.addEventListener('click', function () {
        var dark = document.documentElement.dataset.yrTheme !== 'dark';
        document.documentElement.dataset.yrTheme = dark ? 'dark' : 'light';
        try {
          localStorage.setItem('yr-theme', dark ? 'dark' : 'light');
        } catch (e) {
          // 存不了就算了，切还是切
        }
      });
    }

    // 给截图 / 自检用：?fill=bad|good 直接摆好状态
    var q = new URLSearchParams(location.search);
    if (q.get('fill') === 'bad') {
      document.getElementById('b-bad').click();
    } else if (q.get('fill') === 'good') {
      document.getElementById('b-good').click();
    }
    return form;
  }

  global.FVDemo = { mount: mount, rules: RULES, bad: BAD, good: GOOD };
})(typeof window !== 'undefined' ? window : globalThis);
