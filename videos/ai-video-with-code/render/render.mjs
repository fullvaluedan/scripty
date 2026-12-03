// Renders each style page to a 720x1280 MP4 by stepping time frame by frame.
// Usage:
//   node render/render.mjs 01-stickman-3d [02-...]          full MP4 render
//   node render/render.mjs 01-stickman-3d --stills 1,10,20  PNG stills only
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });

const args = process.argv.slice(2);
const stillsArg = args.includes('--stills') ? args[args.indexOf('--stills') + 1] : null;
const fpsArg = args.includes('--fps') ? Number(args[args.indexOf('--fps') + 1]) : null;
const styles = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--'));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

for (const style of styles) {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/styles/${style}/index.html?render`);
  try { await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  catch { console.error(style, 'FAILED to load', errors.join('\n')); await page.close(); continue; }
  const el = await page.$('#out');
  const DURATION = await page.evaluate(() => window.DURATION);
  const FPS = fpsArg || (await page.evaluate(() => window.FPS));

  if (stillsArg) {
    for (const s of stillsArg.split(',').map(Number)) {
      await page.evaluate((t) => window.seek(t), s);
      await el.screenshot({ path: path.join(OUT, `${style}_t${String(s).padStart(5, '0')}.png`) });
    }
    if (errors.length) console.error(style, 'errors:', errors.slice(0, 5).join('\n'));
    console.log(style, 'stills done');
    await page.close(); continue;
  }

  const file = path.join(OUT, `${style}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-preset', 'medium', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '64k', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(DURATION * FPS);
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    const buf = await el.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`${style} ${i}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  const code = await new Promise((r) => ff.on('close', r));
  console.log(style, code === 0 ? `RENDERED ${file}` : `FFMPEG FAILED ${code}`, errors.length ? `(${errors.length} page errors)` : '');
  if (errors.length) console.error(errors.slice(0, 5).join('\n'));
  await page.close();
}
await browser.close();
server.close();
