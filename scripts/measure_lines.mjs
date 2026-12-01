// يقيس عرض كل سطر نصي (بوحدة em) بخط صفحته، فينتج line_widths.json لطبعة المصحف الحالية.
// الاستعمال: node scripts/measure_lines.mjs <مجلد site> <ملف الإخراج>
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const [root, out] = process.argv.slice(2);
const srv = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': f.endsWith('.json') ? 'application/json' : f.endsWith('.woff2') ? 'font/woff2' : 'text/html' }); r.end(d); } });
}).listen(8899);
fs.writeFileSync(path.join(root, 'measure.html'), '<!doctype html><meta charset=utf-8><body dir=rtl></body>');
const b = await chromium.launch(); const pg = await b.newPage();
await pg.goto('http://localhost:8899/measure.html');
const widths = await pg.evaluate(async () => {
  const m = await (await fetch('data/mushaf.json')).json();
  const res = [];
  for (let p = 1; p <= 604; p++) {
    const ff = new FontFace('p' + p, `url(fonts/p${String(p).padStart(3, '0')}.woff2)`); await ff.load(); document.fonts.add(ff);
    const row = [];
    for (const l of m.pages[p - 1]) {
      if (l[0] !== 't') continue;
      const d = document.createElement('div');
      d.style.cssText = `font-family:p${p};font-size:100px;white-space:nowrap;display:inline-block;position:absolute`;
      for (const w of l[1]) { const s = document.createElement('span'); s.textContent = w[3].replace(' ', ''); d.appendChild(s); }
      document.body.appendChild(d); row.push(Math.round(d.getBoundingClientRect().width / 100 * 1000) / 1000); d.remove();
    }
    res.push(row);
  }
  return res;
});
fs.writeFileSync(out, JSON.stringify(widths));
console.log('pages', widths.length, 'p3', JSON.stringify(widths[2]));
await b.close(); srv.close();
