/**
 * 六档尺寸量尺：真 Gecko（Firefox + marionette）里逐档量列数、行数、分页数与任务栏高。
 *
 * 为什么不用截图量：截图只出图，读不出数字；marionette 底层就是 Playwright 的 Firefox
 * 引擎用的那套协议，`tools\marionette.js` 那个小客户端够用，零依赖。
 * 为什么不用 SetWindowRect 定尺寸：无头 Firefox 的窗口有最小宽度（实测 500），
 * 375 这种根本设不进去，所以样张装在精确尺寸的 iframe 里量（媒体查询照样按框宽生效）。
 *
 * 用法：
 *   node tools\six-baseline.js            只量、打印
 *   node tools\six-baseline.js --json     输出 {"cases":[…]} 给上层脚本回填基线
 * 退出码：0 全部量到 / 1 有档没量到 / 2 起不来浏览器
 */
'use strict';

const path = require('path');
const { launch, sleep } = require('./marionette');

const SIZES = ['375x667', '402x874', '430x932', '568x320', '667x375', '812x375'];
const PAGE = 'file:///' + path.join(__dirname, '..', 'dev', 'six-baseline.html').replace(/\\/g, '/');

/**
 * 主流程：起浏览器、逐档装框量数、收摊。
 * @returns {Promise<Array<Object>>} 每档结果
 */
async function main() {
  const ff = await launch();
  try {
    await ff.cmd('WebDriver:Navigate', { url: PAGE });
    const out = [];
    for (const size of SIZES) {
      const [w, h] = size.split('x').map(Number);
      const token = 's' + size;
      // 每档整页重开一次：同一页里连换 iframe 地址，第二档起收不到回报
      await ff.cmd('WebDriver:Navigate', { url: PAGE + '?w=' + w + '&h=' + h + '&t=' + token });
      let got = null;
      for (let i = 0; i < 40 && !got; i++) {
        await sleep(100);
        const r = await ff.cmd('WebDriver:ExecuteScript', {
          script: 'return window.__sixGet(arguments[0]);',
          args: [token]
        });
        got = r && r.value ? r.value : null;
      }
      out.push(got ? { size, ...got } : { size, missed: true });
    }
    return out;
  } finally {
    await ff.quit();
  }
}

main().then((rows) => {
  const bad = rows.filter((r) => r.missed || !r.vw);
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify({ cases: rows }, null, 2));
  } else {
    for (const r of rows) {
      if (r.missed) { console.log(r.size + '  没量到'); continue; }
      console.log(`${r.size.padEnd(8)} 框内 ${r.vw}x${r.vh}  列 ${r.cols}  行 ${r.rows}  页 ${r.pages}` +
        `  任务栏 ${r.taskbar}px`);
    }
  }
  process.exit(bad.length ? 1 : 0);
}).catch((e) => {
  console.error('量尺失败：' + e.message);
  process.exit(2);
});
