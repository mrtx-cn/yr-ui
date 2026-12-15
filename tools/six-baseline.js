/**
 * 六档尺寸量尺：真 Gecko（Firefox + marionette）里逐档量列数、行数、分页数与任务栏高。
 *
 * 为什么不用截图量：Playwright 那套底层就是 marionette，装它要拽上百兆浏览器；
 * 这里手写一个最小客户端（长度前缀 JSON over TCP 2828），零依赖、也跑在真 Gecko 上。
 * 为什么不用 SetWindowRect 定尺寸：无头 Firefox 的窗口有最小宽度（实测 500），
 * 375 这种根本设不进去，所以样张装在精确尺寸的 iframe 里量（媒体查询照样按框宽生效）。
 *
 * 用法：
 *   node tools\six-baseline.js            只量、打印
 *   node tools\six-baseline.js --json     输出 {"cases":[…]} 给上层脚本回填基线
 * 退出码：0 全部量到 / 1 有档没量到 / 2 起不来浏览器
 */
'use strict';

const net = require('net');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SIZES = ['375x667', '402x874', '430x932', '568x320', '667x375', '812x375'];
const PORT = 2828;
const PAGE = 'file:///' + path.join(__dirname, '..', 'dev', 'six-baseline.html').replace(/\\/g, '/');

// Firefox 在哪儿：环境变量优先（CI 与换机器的场合都靠它），否则按常见位置挑第一个存在的。
// 只写死一条路径的写法在 CI 上必栽——runner 的 Firefox 在 Program Files，本机在 D 盘。
const FF_CANDIDATES = [
  process.env.YRUI_FIREFOX,
  'D:\\Mozilla Firefox\\firefox.exe',
  'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
  'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
  '/usr/bin/firefox',
  '/usr/lib/firefox/firefox',
  '/Applications/Firefox.app/Contents/MacOS/firefox'
];

/**
 * 挑一个真存在的 Firefox。
 * @returns {string} 路径（环境变量给了就直接用，不再探）
 */
function pickFirefox() {
  const env = process.env.YRUI_FIREFOX;
  if (env) {
    // 指过去但不存在：直接报，别让它变成一句 "spawn ENOENT"
    if (!fs.existsSync(env)) { throw new Error('YRUI_FIREFOX 指的路径不存在：' + env); }
    return env;
  }
  const hit = FF_CANDIDATES.filter(Boolean).find((p) => fs.existsSync(p));
  if (!hit) {
    throw new Error('找不到 Firefox：设 YRUI_FIREFOX 指过去，或装到常见位置（已试 ' +
      FF_CANDIDATES.filter(Boolean).join('、') + '）');
  }
  return hit;
}

/**
 * 长度前缀 JSON 解码器（marionette 协议：`<长度>:<json>`）。
 * @returns {{push: Function}} 解码器
 */
function decoder() {
  let buf = Buffer.alloc(0);
  return {
    push(chunk) {
      buf = Buffer.concat([buf, chunk]);
      const out = [];
      for (;;) {
        const cut = buf.indexOf(0x3a);
        if (cut < 0) { return out; }
        const len = parseInt(buf.slice(0, cut).toString(), 10);
        if (!Number.isFinite(len) || buf.length < cut + 1 + len) { return out; }
        const body = buf.slice(cut + 1, cut + 1 + len).toString('utf8');
        buf = buf.slice(cut + 1 + len);
        out.push(JSON.parse(body));
      }
    }
  };
}

/**
 * 连上 marionette，给一个能发命令的小客户端。
 * @param {number} port 端口
 * @returns {Promise<Object>} {cmd, close}
 */
function connect(port) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    const dec = decoder();
    const waiters = new Map();
    let id = 0;
    sock.on('error', reject);
    sock.on('data', (c) => {
      for (const msg of dec.push(c)) {
        if (!Array.isArray(msg)) { continue; }
        const w = waiters.get(msg[1]);
        if (!w) { continue; }
        waiters.delete(msg[1]);
        if (msg[2]) { w.rej(new Error(JSON.stringify(msg[2]))); } else { w.res(msg[3]); }
      }
    });
    /**
     * 发一条命令。
     * @param {string} name 命令名
     * @param {Object} [params] 参数
     * @returns {Promise<*>} 结果
     */
    const cmd = (name, params) => {
      const myId = ++id;
      const body = Buffer.from(JSON.stringify([0, myId, name, params || {}]), 'utf8');
      sock.write(Buffer.concat([Buffer.from(String(body.length) + ':', 'ascii'), body]));
      return new Promise((res, rej) => waiters.set(myId, { res, rej }));
    };
    sock.on('connect', () => resolve({ cmd, close: () => sock.end() }));
  });
}

/**
 * 等端口有人听（浏览器启动要几秒，轮询比固定 sleep 稳）。
 * @param {number} port 端口
 * @param {number} ms 最多等多久
 * @returns {Promise<Object>} 客户端
 */
function waitPort(port, ms) {
  const until = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tick = () => {
      connect(port).then(resolve, () => {
        if (Date.now() > until) { reject(new Error('marionette 端口没起来：' + port)); } else { setTimeout(tick, 300); }
      });
    };
    tick();
  });
}

/**
 * 脚本里睡一下（等 iframe 回报）。
 * @param {number} ms 毫秒
 * @returns {Promise<void>} 空
 */
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * 主流程：起浏览器、逐档装框量数、收摊。
 * @returns {Promise<Array<Object>>} 每档结果
 */
async function main() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'yrui-six-'));
  const ff = spawn(pickFirefox(), ['--headless', '--no-remote', '--profile=' + prof, '--marionette',
    '--window-size=1200,900'], { stdio: 'ignore' });
  // 起不来时 spawn 走的是异步 error 事件，不接住整个进程会崩；底下 waitPort 会给一句人话
  ff.on('error', () => {});
  let cli = null;
  try {
    cli = await waitPort(PORT, 20000);
    await cli.cmd('WebDriver:NewSession', { capabilities: {} });
    await cli.cmd('WebDriver:SetTimeouts', { pageLoad: 30000, script: 10000 });
    await cli.cmd('WebDriver:Navigate', { url: PAGE });
    const out = [];
    for (const size of SIZES) {
      const [w, h] = size.split('x').map(Number);
      const token = 's' + size;
      await cli.cmd('WebDriver:Navigate', { url: PAGE + '?w=' + w + '&h=' + h + '&t=' + token });
      let got = null;
      for (let i = 0; i < 40 && !got; i++) {
        await sleep(100);
        const r = await cli.cmd('WebDriver:ExecuteScript', {
          script: 'return window.__sixGet(arguments[0]);',
          args: [token]
        });
        got = r && r.value ? r.value : null;
      }
      out.push(got ? { size, ...got } : { size, missed: true });
    }
    await cli.cmd('Marionette:Quit', { flags: ['eForceQuit'] }).catch(() => {});
    return out;
  } finally {
    if (cli) { cli.close(); }
    ff.kill();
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
