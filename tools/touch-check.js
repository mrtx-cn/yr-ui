/**
 * 触屏反馈自检：在真 Gecko 里把"这台设备是触屏"造出来，再验按压态是否齐。
 *
 * 怎么造触屏：Firefox 的首选项 `ui.primaryPointerCapabilities` / `ui.allPointerCapabilities`
 * 是一只位标志——`1` 粗指针（coarse）、`2` 精指针（fine）、`4` 有悬停（hover）。
 * 鼠标是 6（fine+hover），手机是 **1**（只有 coarse）。置 0 会得到 pointer:none，
 * 那是"没有指针"，媒体查询照样不匹配 (pointer: coarse)——这坑踩过一次。
 * 这条比 Chrome 那侧靠 `--touch-events` 稳，也不用手改任何代码——验的就是线上那套 CSS。
 *
 * 用法：node tools\touch-check.js [--json] [--shot <png>] [--shot-page <html>]
 *   --shot        顺手在触屏环境里截一张样张（默认 dev\mobile-six.html），给文档配图用
 *   --shot-page   换一张要截的页
 * 退出码：0 全过 / 1 有项不过 / 2 跑不起来
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { launch } = require('./marionette');

const ROOT = path.join(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'dev', 'touch-test.html').replace(/\\/g, '/');

/**
 * 取一个命令行选项的值。
 * @param {string} name 选项名
 * @returns {string} 值（没有就是空串）
 */
function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
}

/**
 * 主流程。
 * @returns {Promise<Object>} {ok,total,fail,items}
 */
async function main() {
  const ff = await launch({
    prefs: { 'ui.primaryPointerCapabilities': 1, 'ui.allPointerCapabilities': 1 }
  });
  try {
    await ff.cmd('WebDriver:Navigate', { url: PAGE });
    const r = await ff.cmd('WebDriver:ExecuteScript', {
      script: 'return window.__touch ? window.__touch() : null;',
      args: []
    });
    const got = r && r.value ? r.value : null;
    if (!got) { throw new Error('页面没回报结果：开出来的是不是 dev\\touch-test.html？'); }
    const shot = arg('--shot');
    if (shot) {
      // 截图走同一个会话：换页后截，才是"触屏档下的样子"，另起一个进程就丢了触屏模拟
      const src = arg('--shot-page') || path.join(ROOT, 'dev', 'mobile-six.html');
      await ff.cmd('WebDriver:Navigate', { url: 'file:///' + src.replace(/\\/g, '/') });
      const png = await ff.cmd('WebDriver:TakeScreenshot', { full: false });
      fs.writeFileSync(path.resolve(shot), Buffer.from(png.value, 'base64'));
    }
    return got;
  } finally {
    await ff.quit();
  }
}

main().then((r) => {
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(r, null, 2));
  } else {
    r.items.forEach((x) => {
      console.log((x.pass ? '✓ ' : '✗ ') + x.name + (x.pass || !x.info ? '' : '  —— ' + x.info));
    });
    console.log('触屏自检：' + r.total + ' 项，失败 ' + r.fail + ' 项。');
  }
  process.exit(r.ok ? 0 : 1);
}).catch((e) => {
  console.error('触屏自检跑不起来：' + e.message);
  process.exit(2);
});
