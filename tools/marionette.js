/**
 * 最小 marionette 客户端（真 Gecko 的自动化底座），几个量具共用。
 *
 * Playwright 的 Firefox 引擎底层就是这套协议，装它要拽上百兆浏览器；我们只要
 * "开会话 / 导航 / 执行脚本"三件事，手写一个够用，也跑在真 Gecko 上。
 *
 * 协议要点（踩过才知道）：报文是 `<字节长度>:<json>`；响应是
 * `[1, msgid, error, result]`——**结果在第 4 个元素**，按第 3 个取会一直拿到 null。
 */
'use strict';

const net = require('net');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.YRUI_MARIONETTE_PORT || 2828);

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
 * @returns {string} 路径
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
 * 长度前缀 JSON 解码器。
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
 * 连一次端口，给个能发命令的客户端。
 * @param {number} [port] 端口
 * @returns {Promise<Object>} {cmd, close}
 */
function connect(port) {
  const usePort = port || PORT;
  return new Promise((resolve, reject) => {
    const sock = net.connect(usePort, '127.0.0.1');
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
 * 睡一下。
 * @param {number} ms 毫秒
 * @returns {Promise<void>} 空
 */
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * 起一个无头 Firefox 并开好会话。
 * @param {{prefs?: Object, windowSize?: string}} [opts] 首选项与窗口尺寸
 * @returns {Promise<Object>} {cmd, quit, exe}
 */
async function launch(opts) {
  const o = opts || {};
  const exe = pickFirefox();
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'yrui-ff-'));
  // 首选项得在**启动前**落到 profile 的 user.js 里：会话建立时再塞 moz:firefoxOptions.prefs
  // 是 geckodriver 的活儿，marionette 自己不理，会静默不生效（触屏模拟验了半天假的）。
  if (o.prefs) {
    const lines = Object.keys(o.prefs).map((k) => 'user_pref(' + JSON.stringify(k) + ', ' +
      JSON.stringify(o.prefs[k]) + ');');
    fs.writeFileSync(path.join(prof, 'user.js'), lines.join('\n') + '\n', 'utf8');
  }
  const ff = spawn(exe, ['--headless', '--no-remote', '--profile=' + prof, '--marionette',
    '--window-size=' + (o.windowSize || '1200,900')], { stdio: 'ignore' });
  // 起不来时 spawn 走异步 error 事件，不接住整个进程会崩
  ff.on('error', () => {});
  const cli = await waitPort(PORT, 20000);
  await cli.cmd('WebDriver:NewSession', { capabilities: {} });
  await cli.cmd('WebDriver:SetTimeouts', { pageLoad: 30000, script: 10000 });
  return {
    cmd: cli.cmd,
    exe,
    quit: async () => {
      await cli.cmd('Marionette:Quit', { flags: ['eForceQuit'] }).catch(() => {});
      cli.close();
      ff.kill();
    }
  };
}

module.exports = { decoder, connect, waitPort, sleep, pickFirefox, launch, PORT };
