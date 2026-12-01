import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = 'site';
http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; }
    const t = f.endsWith('.js') || f.endsWith('.mjs') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.json') ? 'application/json' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.woff2') ? 'font/woff2' : f.endsWith('.ttf') ? 'font/ttf' : 'text/html';
    r.writeHead(200, { 'content-type': t }); r.end(d); }); }).listen(8765);
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });
const errs = []; pg.on('pageerror', e => errs.push(String(e)));
await pg.goto('http://localhost:8765/'); await pg.evaluate("localStorage.setItem('hideTips','true')"); await pg.reload(); await pg.waitForTimeout(5000);
await pg.evaluate("document.querySelector('#startWrap')?.remove()");
fs.mkdirSync('shots', { recursive: true });
for (const [s, a, name] of [[2, 40, 'p7'], [19, 1, 'p305'], [84, 25, 'p590'], [5, 77, 'p120']]) {
  await pg.evaluate(`goToAyah(${s},${a}); setSelected([${s},${a}])`); await pg.waitForTimeout(2500);
  await pg.screenshot({ path: `shots/${name}-scan.png` });
  // تظليل كل كلمات الصفحة بالتناوب لكشف الانحراف
  await pg.evaluate(`document.querySelectorAll('.page .w').forEach((w,i)=>w.style.background=i%2?'rgba(255,0,0,.25)':'rgba(0,0,255,.25)')`);
  await pg.screenshot({ path: `shots/${name}-words.png` });
}
await pg.evaluate("store.set('scan', false); location.reload()"); await pg.waitForTimeout(5000);
await pg.evaluate("document.querySelector('#startWrap')?.remove(); goToAyah(2,40)"); await pg.waitForTimeout(2500);
await pg.screenshot({ path: 'shots/p7-font.png' });
await pg.evaluate("goToAyah(86,1)"); await pg.waitForTimeout(2500);
await pg.screenshot({ path: 'shots/p591-font.png' });
console.log('errors', JSON.stringify(errs)); await b.close(); process.exit(0);
