/*!
 * yrui · packer/minify
 * 组包的批量压缩器：一次 node 进程压完整批，而不是每份文件起一个进程。
 *
 * 为什么要有它：pack.ps1 原来对 50 份产物各调一次 terser / esbuild 的 CLI，
 * 每次都要重新起 node、重新加载压缩器，整轮组包 55 s，其中绝大部分是加载开销。
 * terser 与 esbuild 都是普通 Node 库，同一进程里逐份压即可，实测 55 s → 数秒。
 *
 * 输出与 CLI 逐字节相同（terser 5.51.4 / esbuild 0.28.2 各拿一份文件对过 sha256）：
 * CLI 就是把同一套选项转给 API，所以这里照着 pack.config.json 的 terserOptions /
 * esbuildOptions 传，命令行参数只留给降级路径用。
 *
 * 用法：
 *   node minify.js <terserDir> <esbuildDir> <tasks.json> <result.json>
 *   tasks.json = { terserOptions:{}, esbuildOptions:{}, items:[{src,dst,kind:'js'|'css'}] }
 * 退出码：0 全部成功 / 1 有单项失败（结果里写清哪几份） / 2 载入压缩器失败（该退回 CLI）
 */
'use strict';

const fs = require('fs');

const argv = process.argv.slice(2);
const terserDir = argv[0];
const esbuildDir = argv[1];
const tasksPath = argv[2];
const resultPath = argv[3];

if (!tasksPath || !resultPath) {
  console.error('用法: node minify.js <terserDir> <esbuildDir> <tasks.json> <result.json>');
  process.exit(2);
}

let terser = null;
let esbuild = null;
try {
  terser = require(terserDir);
} catch (e) {
  console.error('terser 载入失败：' + e.message + '\n  → 组包会退回逐份 CLI');
  process.exit(2);
}
try {
  esbuild = require(esbuildDir);
} catch (e) {
  console.error('esbuild 载入失败：' + e.message + '\n  → 组包会退回逐份 CLI');
  process.exit(2);
}

const job = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
const items = Array.isArray(job.items) ? job.items : [];

// JSON 里没法写正则：comments 允许写字符串，这里转成正则（CLI 的 --comments /^!/ 就是这个意思）
const tOpt = JSON.parse(JSON.stringify(job.terserOptions || {}));
if (tOpt.format && typeof tOpt.format.comments === 'string') {
  tOpt.format.comments = new RegExp(tOpt.format.comments);
}
if (!tOpt.format) { tOpt.format = {}; }
if (typeof tOpt.format.comments === 'string') { tOpt.format.comments = new RegExp(tOpt.format.comments); }
const eOpt = Object.assign({ loader: 'css' }, job.esbuildOptions || {});

(async () => {
  const results = [];
  for (const t of items) {
    try {
      const code = fs.readFileSync(t.src, 'utf8');
      let out;
      if (t.kind === 'css') {
        out = esbuild.transformSync(code, eOpt).code;
      } else {
        const r = await terser.minify(code, tOpt);
        if (r.error) { throw r.error; }
        out = r.code;
      }
      fs.writeFileSync(t.dst, out, 'utf8');
      results.push({ file: t.dst, ok: true });
    } catch (e) {
      results.push({ file: t.dst, ok: false, error: String((e && e.message) || e) });
    }
  }

  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(resultPath, JSON.stringify({
    schema: 1, total: results.length, ok: results.length - failed.length,
    failed: failed.length, items: results
  }, null, 2), 'utf8');

  if (failed.length) {
    failed.forEach((f) => console.error('  [失败] ' + f.file + '：' + f.error));
    process.exit(1);
  }
})();
