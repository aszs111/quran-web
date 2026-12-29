// بوابة الجودة قبل النشر: تفشل فيمنع النشر.
// تشغيل: node scripts/ci/gate.mjs   (بعد ./scripts/build_site.sh)
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const ROOT = 'site', PORT = 8766, fails = [], warns = [];
const fail = m => fails.push(m), warn = m => warns.push(m);
const TYPES = { '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.ttf':'font/ttf',
  '.webmanifest':'application/manifest+json', '.wasm':'application/wasm' };

if (!fs.existsSync(ROOT)) { console.error('✕ لا يوجد مجلد site/ — شغّل scripts/build_site.sh أولًا'); process.exit(1); }

const srv = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
  const f = path.join(ROOT, rel);
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/html; charset=utf-8' });
    r.end(d);
  });
}).listen(PORT);

const EXTERNAL = /gc\.zgo\.at|goatcounter|everyayah\.com|tilawa\.dev/;
// GATE_CHROME: مسار متصفح جاهز للتجربة المحلية؛ وفي CI يُترك فارغًا فيُستعمل متصفح Playwright
const browser = await chromium.launch(process.env.GATE_CHROME ? { executablePath: process.env.GATE_CHROME, args: ['--no-sandbox'] } : {});
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true, locale: 'ar-SA' });
const pg = await ctx.newPage();

pg.on('pageerror', e => fail('خطأ تشغيل: ' + String(e).split('\n')[0].slice(0, 200)));
pg.on('console', m => {
  if (m.type() !== 'error') return;
  const t = m.text();
  const src = m.location()?.url || '';
  if (/Refused to|Content Security Policy/i.test(t)) { fail('خرق سياسة أمان المحتوى: ' + t.slice(0, 200)); return; }
  // تعثّر خدمة خارجية (العدّاد، التلاوات، محرّك الحفظ) لا يمنع النشر؛ وفشل الطلبات الداخلية يلتقطه requestfailed أدناه
  if (EXTERNAL.test(t) || EXTERNAL.test(src) || /Failed to load resource|ERR_(TUNNEL|NAME|INTERNET|CONNECTION|NETWORK)/i.test(t)) { warn('مورد خارجي لم يُحمَّل أثناء الفحص: ' + (src || t).slice(0, 120)); return; }
  fail('خطأ في الطرفية: ' + t.slice(0, 200));
});
pg.on('requestfailed', r => { if (!EXTERNAL.test(r.url())) fail('طلب فشل: ' + r.url().slice(0, 140)); });

const base = `http://localhost:${PORT}`;
await pg.goto(base + '/index.html', { waitUntil: 'load', timeout: 60000 });

// ١) يختفي «جارٍ تحميل المصحف» أي أن المصحف بُني فعلًا
try { await pg.waitForFunction(() => !document.querySelector('#loading'), { timeout: 45000 }); }
catch { fail('المصحف لم يُبنَ: شاشة التحميل باقية بعد ٤٥ ثانية'); }
await pg.waitForTimeout(3000);
await pg.evaluate(() => { document.querySelector('#startWrap')?.remove(); document.querySelector('#splash')?.remove(); });

// ٢) الاتجاه واللغة (الواجهة عربية RTL)
const doc = await pg.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang }));
if (doc.dir !== 'rtl') fail(`اتجاه الصفحة ${doc.dir || '(فارغ)'} بدل rtl`);
if (!/^ar/.test(doc.lang || '')) fail(`لغة الصفحة ${doc.lang || '(فارغة)'} بدل ar`);

// ٣) عناصر الشريط العلوي والأزرار التي يُفتح منها كل شيء
for (const sel of ['#hSurah', '#hPage', '#hJuz', '#hMode', '#hSet', '#hSearch', '#pages', '#scroller'])
  if (!await pg.$(sel)) fail('عنصر مفقود من الواجهة: ' + sel);

// ٤) رُسمت صفحات فعلًا، ولها ارتفاع
const drawn = await pg.evaluate(() => {
  const p = document.querySelector('#pages');
  return { pages: document.querySelectorAll('#pages .page').length, h: p ? p.getBoundingClientRect().height : 0 };
});
if (drawn.pages < 1) fail('لم تُرسم أي صفحة من المصحف');
if (drawn.h < 1000) fail('ارتفاع المصحف ' + Math.round(drawn.h) + 'px — التخطيط لم يُحسب');

// ٥) الإعدادات تُفتح، وفيها زر سياسة الخصوصية
await pg.evaluate(() => document.querySelector('#hSet').click());
await pg.waitForTimeout(1200);
if (!await pg.$('#privacyBtn')) fail('زر «سياسة الخصوصية» غير موجود في الإعدادات');
if (!await pg.$('#aboutBtn')) fail('زر «تعريف بمثاني» غير موجود في الإعدادات');
if (!await pg.$('#spotsBtn')) fail('زر «أثر التسميع» غير موجود في الإعدادات');
fs.mkdirSync('shots', { recursive: true });
await pg.screenshot({ path: 'shots/gate-settings.png' });
await pg.keyboard.press('Escape').catch(() => {});
await pg.waitForTimeout(600);

// ٦) البحث يعمل ويعطي نتائج
await pg.evaluate(() => document.querySelector('#hSearch').click());
await pg.waitForTimeout(900);
await pg.keyboard.type('الرحمن');
await pg.waitForTimeout(2500);
const hits = await pg.evaluate(() => document.querySelectorAll('#sheet .sres, #sheet .sr, #sheet [data-ayah]').length);
if (hits < 1) warn('البحث عن «الرحمن» لم يُظهر نتائج بالمحدّدات المعروفة — تأكد يدويًّا');
await pg.screenshot({ path: 'shots/gate-search.png' });

// ٧) صفحة الخصوصية موجودة وتفتح وفيها زر رجوع
const pv = await ctx.newPage();
const res = await pv.goto(base + '/privacy.html', { waitUntil: 'load', timeout: 30000 });
if (!res || res.status() !== 200) fail('صفحة privacy.html لا تُفتح');
else {
  const ok = await pv.evaluate(() => ({
    dir: document.documentElement.dir,
    back: !!document.querySelector('a[href="index.html"]'),
    len: document.body.innerText.trim().length,
  }));
  if (ok.dir !== 'rtl') fail('صفحة الخصوصية ليست rtl');
  if (!ok.back) fail('صفحة الخصوصية بلا رابط رجوع إلى المصحف');
  if (ok.len < 800) fail('صفحة الخصوصية شبه فارغة');
  await pv.screenshot({ path: 'shots/gate-privacy.png', fullPage: true });
}
await pv.close();

// ٨) زر المشاركة وبطاقته
if (!await pg.$('#menu button[data-act=share]')) fail('زر «مشاركة» مفقود من قائمة الآية');
const card = await pg.evaluate(async () => {
  try { const cv = await shareCanvas(2, 255, 'square'); return { w: cv.width, h: cv.height }; }
  catch (e) { return { err: String(e).slice(0, 120) }; }
});
if (card.err) fail('بطاقة المشاركة لا تُرسم: ' + card.err);
else if (card.w !== 1080 || card.h !== 1080) fail('مقاس البطاقة المربّعة ' + card.w + '×' + card.h + ' بدل ١٠٨٠×١٠٨٠');

// أثر التسميع: يُجرَّب على أول كلمة مرسومة فعلًا
const spot = await pg.evaluate(() => {
  try {
    const el = document.querySelector('.w[data-a],.tw[data-a]');
    if (!el) return 'لا توجد كلمات مرسومة';
    const k = el.dataset.a + ':' + el.dataset.w, S = spotsLoad();
    S.set(k, { n: 2, t: Date.now() }); spotPaint();
    const ok = el.classList.contains('mspot') && el.dataset.spot === '2';
    S.delete(k); spotPaint();
    return ok ? 'ok' : 'لم تُرسم العلامة';
  } catch (e) { return String(e).slice(0, 110); }
});
if (spot !== 'ok') fail('أثر التسميع لا يعمل: ' + spot);

// ٩) وسوم العرض العام: الوصف وبطاقة المشاركة وصورتها
const meta = await pg.evaluate(() => ({
  desc: document.querySelector('meta[name=description]')?.content || '',
  og: document.querySelector('meta[property="og:image"]')?.content || '',
  title: document.querySelector('meta[property="og:title"]')?.content || '',
}));
if (meta.desc.length < 50) fail('وسم description ناقص أو قصير');
if (!meta.title) fail('وسم og:title مفقود');
if (!/og\.png$/.test(meta.og)) fail('وسم og:image مفقود أو لا يشير إلى og.png');
const ogRes = await ctx.request.get(base + '/og.png').catch(() => null);
if (!ogRes || ogRes.status() !== 200) fail('صورة المشاركة og.png غير موجودة في الموقع المبني');
const mf = await ctx.request.get(base + '/manifest.webmanifest').catch(() => null);
if (mf && mf.status() === 200) {
  const j = await mf.json().catch(() => ({}));
  if (!j.description) fail('manifest بلا description');
  for (const s of (j.screenshots || [])) {
    const r = await ctx.request.get(base + '/' + s.src).catch(() => null);
    if (!r || r.status() !== 200) fail('لقطة مفقودة في manifest: ' + s.src);
  }
  if (!(j.screenshots || []).length) warn('manifest بلا لقطات — بطاقة التثبيت تظهر بلا صور');
} else fail('manifest.webmanifest لا يُفتح');

// ١٠) مقاس جوال صغير: لا شيء يطفح أفقيًّا
const sm = await ctx.newPage();
await sm.goto(base + '/index.html', { waitUntil: 'load', timeout: 60000 });
await sm.setViewportSize({ width: 320, height: 640 });
await sm.waitForTimeout(6000);
const over = await sm.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (over > 8) fail('طفح أفقي على شاشة ٣٢٠px بمقدار ' + over + 'px');
await sm.screenshot({ path: 'shots/gate-320.png' });
await sm.close();

await browser.close(); srv.close();

for (const w of warns) console.log('⚠ ' + w);
if (fails.length) { console.error('\n✕ بوابة الجودة رفضت النشر — ' + fails.length + ' مشكلة:');
  for (const f of fails) console.error('  • ' + f); process.exit(1); }
console.log('\n✓ بوابة الجودة: اجتاز الفحص' + (warns.length ? ` (${warns.length} تنبيه)` : ''));
process.exit(0);
