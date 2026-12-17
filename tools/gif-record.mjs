// 录 README 动图：驱动真实 Edge 逐帧截图，不做假动画。
// 用法： node gif-record.mjs <页面地址> <输出目录> [开窗图标 id]
// 产物是一串 png，交给 ffmpeg 合成 gif。
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = process.argv[2] || 'http://127.0.0.1:8901/demo/desk.html';
const OUT = process.argv[3] || 'C:\\Users\\YR\\AppData\\Local\\Temp\\yrx-gif';
const ICON = process.argv[4] || 'grid';
const W = 1360;
const H = 820;
const STEP = 80;          // 每帧 80ms ≈ 12.5fps
const FRAMES = 66;        // 约 5.3 秒
const PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const proc = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  `--window-size=${W},${H}`,
  `--user-data-dir=${OUT}\\profile`,
  URL
], { stdio: 'ignore' });

// ---- 等调试端口与页面就绪
let target = null;
for (let i = 0; i < 60; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    target = list.find((t) => t.type === 'page' && t.url.includes('desk')) || list.find((t) => t.type === 'page');
    if (target && target.webSocketDebuggerUrl) break;
  } catch (e) { /* 端口还没起来 */ }
  await sleep(250);
}
if (!target) { console.error('拿不到页面目标'); proc.kill(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });

let seq = 0;
const wait = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => {
  const i = ++seq;
  wait.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await sleep(1600);   // 等控件铺满

// ---- 找目标图标在视口中的中心点
const probe = await send('Runtime.evaluate', {
  expression: `(function(){var e=document.querySelector('.yr-icon[data-id="${ICON}"]');` +
    `if(!e)return null;var b=e.getBoundingClientRect();` +
    `return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};})()`,
  returnByValue: true
});
const pt = probe.result && probe.result.result && probe.result.result.value;
if (!pt) { console.error('页面上找不到图标 ' + ICON); ws.close(); proc.kill(); process.exit(1); }
console.log('图标中心 ' + JSON.stringify(pt));

const shot = async (n) => {
  const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(`${OUT}\\f${String(n).padStart(4, '0')}.png`, Buffer.from(s.result.data, 'base64'));
};

const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
const down = (x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
const up = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });

// ---- 时间轴：角标先连跳三下（消息在涨）→ 移过去 → 按下 → 松开，窗口从图标处张开 → 停留
// 角标必须在开窗前演：窗口一开就把图标区盖住，那时改数字谁也看不见。
const BADGE_AT = [8, 10, 12];
const BADGE_VAL = [28, 76, 128];
const POKE_AT = 18;
const PRESS_AT = 22;
for (let n = 1; n <= FRAMES; n++) {
  const bi = BADGE_AT.indexOf(n);
  if (bi >= 0) {
    // 走公开 API 改角标：演示的是"轮询回来新消息"那种真场景，不是改 DOM 摆样子
    await send('Runtime.evaluate', {
      expression: `window.__desk.icons.setBadge('grid', ${BADGE_VAL[bi]})`, returnByValue: true
    });
  }
  if (n === 14) { await move(pt.x + 60, pt.y + 40); }
  if (n === POKE_AT) { await move(pt.x, pt.y); }
  if (n === PRESS_AT) { await down(pt.x, pt.y); }
  if (n === PRESS_AT + 1) { await up(pt.x, pt.y); }
  await shot(n);
  await sleep(STEP);
}

ws.close();
proc.kill();
console.log(`完成：${FRAMES} 帧 → ${OUT}`);