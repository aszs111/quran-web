// الشاشة الافتتاحية: ثانيتان ثم تختفي (نُقلت من سكربت داخلي في index.html لتعمل سياسة أمان المحتوى)
setTimeout(function () { var sp = document.getElementById('splash'); if (sp) { sp.className = 'out'; setTimeout(function () { sp.remove(); }, 500); } }, 2000);

'use strict';
/* مصحف روض — نسخة المتصفح من المصحف
   عرض متصل لصفحات مصحف المدينة بخطوط مجمع الملك فهد (QPC V1)، مع التمرير التلقائي،
   والتلاوة، وتفسير السعدي، ومعاني الكلمات، وعلامة الوقوف. */

const $ = s => document.querySelector(s);
const scroller = $('#scroller'), pagesEl = $('#pages');
const tscroller = $('#tscroller'), tpagesEl = $('#tpages');
const cur = () => BOOK.open ? $('#bkScroll') : mode === 'text' ? tscroller : scroller;
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let mode = store.get('mode', 'pages'); // pages | text
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const ARN = n => AR(Math.round(n).toLocaleString('en')).replace(/,/g, '٬');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad3 = n => String(n).padStart(3, '0');

const JUZ = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],
  [18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
const JUZ_NAMES = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر',
  'الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرون',
  'الحادي والعشرون','الثاني والعشرون','الثالث والعشرون','الرابع والعشرون','الخامس والعشرون','السادس والعشرون',
  'السابع والعشرون','الثامن والعشرون','التاسع والعشرون','الثلاثون'];
const juzOf = (s, a) => { let j = 1; JUZ.forEach(([js, ja], i) => { if (s > js || (s === js && a >= ja)) j = i + 1; }); return j; };

const RECITERS = [
  ['مشاري راشد العفاسي', 'Alafasy_128kbps'], ['عبد الرحمن السديس', 'Abdurrahmaan_As-Sudais_192kbps'],
  ['سعود الشريم', 'Saood_ash-Shuraym_128kbps'], ['ماهر المعيقلي', 'Maher_AlMuaiqly_64kbps'],
  ['ياسر الدوسري', 'Yasser_Ad-Dussary_128kbps'], ['محمد أيوب', 'Muhammad_Ayyoub_128kbps'], ['محمود خليل الحصري', 'Husary_64kbps'],
  ['محمد صديق المنشاوي (مرتل)', 'Minshawy_Murattal_128kbps'], ['عبد الباسط عبد الصمد (مرتل)', 'Abdul_Basit_Murattal_64kbps'],
  ['سعد الغامدي', 'Ghamadi_40kbps'], ['أبو بكر الشاطري', 'Abu_Bakr_Ash-Shaatree_128kbps'],
  ['هاني الرفاعي', 'Hani_Rifai_192kbps'], ['محمد الطبلاوي', 'Mohammad_al_Tablaway_128kbps'],
];

const BASE_STROKE = 0.004; // حدّة أساسية تضاف لكل الصفحات (em)

let D = null;            // البيانات
let L = null;            // مقاسات العرض
let bookmark = store.get('bookmark', null); // [s, a]
let selected = null;     // [s, a]

// ======================= التحميل =======================
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }

async function boot() {
  const [m, surahs, counts, widths, stroke] = await Promise.all([
    getJSON('data/mushaf.json'), getJSON('data/surahs.json'), getJSON('data/ayah_counts.json'),
    getJSON('data/line_widths.json'), getJSON('data/page_stroke.json'),
  ]);
  D = { pages: m.pages, surahs, counts, widths, stroke, ayahPage: new Map(), surahPage: new Array(115).fill(0) };
  setTimeout(loadTXA, 0);
  D.pages.forEach((lines, i) => lines.forEach(l => {
    if (l[0] === 'h' && !D.surahPage[l[1]]) D.surahPage[l[1]] = i + 1;
    if (l[0] === 't') l[1].forEach(w => { const k = w[0] + ':' + w[1]; if (!D.ayahPage.has(k)) D.ayahPage.set(k, i + 1); });
  }));
  D.surahPage[1] = 1;
  await loadScanIndex();
  layout();
  const pos = store.get('pos', 0);
  goToPos(pos);
  $('#loading').remove();
  onScroll();
  if (mode === 'text') {
    mode = 'pages'; await setMode('text');
    const tp = store.get('tpos', null); if (tp) goToAyah(tp[0], tp[1]);
    // نعيد حساب الشريط العلوي بعد استقرار الصفحة
    lastHeader = ''; requestAnimationFrame(() => requestAnimationFrame(updateTextHeader));
    setTimeout(() => { lastHeader = ''; updateTextHeader(); }, 2200);
  }
  // رابط «الورد» (?wird=1): يفتح مباشرة على علامة الوقوف، وإلا على أول صفحة لم تُقرأ من الورد.
  // يستعمله تطبيق «سكينة» في تنبيه الورد اليومي.
  if (!openMemLink() && !openShareLink() && !openWirdLink() && !showInstall()) showStartCards();   // رابط المشاركة، ثم تنبيه التثبيت
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ======================= المقاسات =======================
// صور صفحات مصحف المدينة النبوية (طبعة 1441هـ) بلا إطار وبخلفية بيج؛ الصفحتان 1 و2 تبقيان بالخط
let SCAN = null;
// أثناء مراجعة الحفظ تُرسم الصفحات بالخط، لأن الصورة لا يمكن إخفاء كلماتها
const useScan = p => SCAN && store.get('scan', true) && !(typeof MEM !== 'undefined' && MEM.font) && SCAN.ratio[p];
async function loadScanIndex() {
  try { SCAN = await (await fetch('scan/index.json')).json(); } catch { SCAN = null; }
}
function layout() {
  const vw = Math.min(document.documentElement.clientWidth, 760);
  const hpad = 10, avail = vw - hpad * 2;
  const lh = avail * 0.112;
  const fonts = [], tops = [], heights = [];
  const fit = p => avail / Math.max(...D.widths[p - 1], 1);
  let y = 0;
  for (let p = 1; p <= 604; p++) {
    let f = fit(p);
    if (p <= 2) f = Math.min(f, fit(3)); // صفحتا الفاتحة وأول البقرة بحجم بقية المصحف
    fonts.push(f);
    const r = useScan(p);
    const h = r ? 6 + avail * r + 8 : 6 + D.pages[p - 1].length * lh + 8;
    tops.push(y); heights.push(h); y += h;
  }
  L = { vw, hpad, avail, lh, fonts, tops, heights, total: y };
  pagesEl.style.width = vw + 'px';
  pagesEl.style.height = y + 'px';
  pagesEl.style.setProperty('--hpad', hpad + 'px');
  pagesEl.style.setProperty('--lh', lh + 'px');
  pagesEl.innerHTML = '';
  rendered.clear();
}

function pageAt(y) { // بحث ثنائي
  if (!L) return 0;   // حارس: قبل اكتمال التخطيط
  let lo = 0, hi = 603;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (L.tops[mid] <= y) lo = mid; else hi = mid - 1; }
  return lo;
}
function currentPos() {
  if (!L) return 0;   // حارس: قد تُستدعى من التمرير أو الحفظ قبل اكتمال التخطيط
  const c = scroller.scrollTop + scroller.clientHeight / 2, i = pageAt(c);
  return i + Math.min(0.999, Math.max(0, (c - L.tops[i]) / L.heights[i]));
}
function goToPos(pos) {
  if (!L || !D) return;   // حارس: قد يُستدعى قبل أن يكتمل حساب التخطيط
  const i = Math.floor(pos), f = pos - i;
  scroller.scrollTop = L.tops[i] + f * L.heights[i] - scroller.clientHeight / 2;
}
function goToPage(p) { if (!L) return; scroller.scrollTop = L.tops[p - 1]; }
function goToAyah(s, a, center = false) {
  if (mode !== 'text') { goToPage(D.ayahPage.get(s + ':' + a)); return; }
  const el = tpagesEl.querySelector(`.ta[data-a="${s}:${a}"]`) || tpagesEl.querySelector(`.tp[data-p="${TX.ayahPage.get(s + ':' + a)}"]`);
  if (el) el.scrollIntoView({ block: center ? 'center' : 'start' });
}
function goToPageAny(p) {
  if (mode !== 'text') return goToPage(p);
  const el = tpagesEl.querySelector(`.tp[data-p="${p}"]`); if (el) el.scrollIntoView({ block: 'start' });
}

// ======================= رسم الصفحات =======================
const rendered = new Map();
const fontState = new Map(); // p -> Promise

function loadPageFont(p) {
  if (!fontState.has(p)) {
    const ff = new FontFace('p' + p, `url(fonts/p${pad3(p)}.woff2) format("woff2")`, { display: 'block' });
    fontState.set(p, ff.load().then(f => { document.fonts.add(f); }).catch(() => fontState.delete(p)));
  }
  return fontState.get(p);
}

const isBm = (s, a) => bookmark && bookmark[0] === s && bookmark[1] === a;
const isSel = (s, a) => selected && selected[0] === s && selected[1] === a;

function pageHTML(p) {
  const lines = D.pages[p - 1], widths = D.widths[p - 1], max = Math.max(...widths, 1);
  let ti = 0, h = '';
  for (const l of lines) {
    if (l[0] === 'h') { h += `<div class="ln"><div class="sh">سورة ${D.surahs[l[1] - 1]}</div></div>`; continue; }
    if (l[0] === 'b') { h += `<div class="ln"><div class="bsml">${esc(l[1])}</div></div>`; continue; }
    const just = p > 2 && widths[ti++] >= max * 0.8;
    h += `<div class="ln ${just ? 'j' : 'c'}">`;
    for (const [s, a, wi, raw] of l[1]) {
      const sp = raw.lastIndexOf(' ');
      const g = sp < 0 ? raw : raw.slice(0, sp), mk = sp < 0 ? null : raw.slice(sp + 1);
      const cls = isBm(s, a) ? ' bm' : isSel(s, a) ? ' sel' : '';
      const mxw = sp < 0 && TXA.has(s + ':' + a) && wi === lastW().get(s + ':' + a) ? ' mx' : '';   // رقم آية نزل وحده في السطر
      h += `<span class="w${cls}${mxw}" data-a="${s}:${a}" data-w="${wi}">${esc(g)}</span>`;
      if (mk) h += `<span class="m${isBm(s, a) ? ' bm' : ''}${TXA.has(s + ':' + a) ? ' mx' : ''}" data-a="${s}:${a}">${esc(mk)}</span>`;
    }
    h += '</div>';
  }
  return h;
}

function renderPage(p) {
  if (!L || !D) return;   // حارس: لا تُرسم صفحة قبل اكتمال التخطيط
  if (rendered.has(p)) return;
  const el = document.createElement('div');
  el.className = 'page ' + (p % 2 ? 'odd' : 'even');   // الفردية يمنى والزوجية يسرى
  el.dataset.p = p;
  const fpx = L.fonts[p - 1];
  el.style.cssText = `top:${L.tops[p - 1]}px;height:${L.heights[p - 1]}px;font-family:p${p},bsml;font-size:${fpx}px;` +
    `--st:${((D.stroke[p - 1] + BASE_STROKE) * fpx).toFixed(3)}px;visibility:hidden`;
  el.innerHTML = pageHTML(p);
  const r = useScan(p);
  if (r) {
    // الصورة تحت طبقة الكلمات الشفافة؛ كل سطر خانة متساوية من خمس عشرة
    el.classList.add('scan');
    el.style.setProperty('--lh', (L.avail * r / 15) + 'px');
    const img = new Image(); img.className = 'scanimg'; img.decoding = 'async'; img.alt = '';
    img.style.cssText = `top:6px;left:${L.hpad}px;width:${L.avail}px;height:${L.avail * r}px`;
    img.src = `scan/${pad3(p)}.webp`;
    el.prepend(img);
  }
  pagesEl.appendChild(el);
  rendered.set(p, el);
  if (MEM.on || MEM.marks.size) memPaint(el);
  spotPaint(el);
  if (MUT.on) mutPaint(el);
  loadPageFont(p).then(() => { el.style.visibility = ''; });
}

function updateVisible() {
  const top = scroller.scrollTop, bottom = top + scroller.clientHeight;
  const a = Math.max(1, pageAt(top) + 1 - 2), b = Math.min(604, pageAt(bottom) + 1 + 2);
  for (let p = a; p <= b; p++) renderPage(p);
  for (const [p, el] of rendered) if (p < a - 2 || p > b + 2) { el.remove(); rendered.delete(p); }
  for (let p = b + 1; p <= Math.min(604, b + 4); p++) loadPageFont(p); // تحميل مسبق
}

function lineRef(p, idx) {
  const lines = D.pages[p - 1];
  for (let k = idx; k >= 0; k--) {
    const l = lines[k];
    if (l[0] === 't') { const w = l[1][l[1].length - 1]; return [w[0], w[1]]; }
    if (l[0] === 'h') return [l[1], 1];
  }
  for (let k = idx; k < lines.length; k++) {
    const l = lines[k];
    if (l[0] === 't') return [l[1][0][0], l[1][0][1]];
    if (l[0] === 'h') return [l[1], 1];
  }
  return [1, 1];
}

let lastHeader = '';
// الشريط العلوي في الشاشات الضيقة: يصغَّر خط اسم السورة والجزء حتى يظهرا كاملين، وإن لم يتسع الجزء كُتب مختصرًا «ج ٢٧»
function fitHeader() {
  for (const id of ['#hSurah', '#hJuz']) {
    const e = $(id); if (!e) continue;
    e.style.fontSize = ''; e.title = e.textContent;
    let f = parseFloat(getComputedStyle(e).fontSize);
    while (e.scrollWidth > e.clientWidth + 1 && f > 14) { f -= 1; e.style.fontSize = f + 'px'; }
    if (id === '#hJuz' && e.scrollWidth > e.clientWidth + 1) {
      const n = (e.textContent.match(/[0-9\u0660-\u0669]+/) || [''])[0];
      if (n) e.textContent = 'ج ' + n;
    }
  }
}
addEventListener('resize', () => requestAnimationFrame(fitHeader));
function updateHeader() {
  if (!L || !D) return;   // حارس: قد يُستدعى قبل أن يكتمل حساب التخطيط
  if (mode === 'text') return updateTextHeader();
  const pos = currentPos(), i = Math.floor(pos), p = i + 1;
  const [s, a] = lineRef(p, Math.floor((pos - i) * D.pages[i].length));
  const key = s + '|' + p + '|' + juzOf(s, a);
  if (key === lastHeader) return;
  lastHeader = key;
  $('#hSurah').textContent = D.surahs[s - 1];
  $('#hPage').textContent = String(p); // أرقام لاتينية
  $('#hJuz').textContent = 'الجزء ' + juzOf(s, a); // رقم لاتيني قصير لا ينقطع
  fitHeader();
}

let scrollQueued = false, saveTimer = 0;
function onScroll() {
  if (!L || !D) return;   // حارس: قد يُستدعى قبل أن يكتمل حساب التخطيط
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    updateVisible(); updateHeader();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set('pos', currentPos()), 400);
  });
}
scroller.addEventListener('scroll', onScroll, { passive: true });
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (!D) return; const pos = currentPos(); layout(); goToPos(pos); onScroll(); }, 150);
});

// ======================= وضع النص (الرسم العثماني بخط حفص من مجمع الملك فهد) =======================
const TX = { built: false, ayahPage: new Map(), juz: new Map(), size: store.get('tsize', 26) };
function tsize(v) {
  TX.size = Math.max(16, Math.min(64, v));
  tpagesEl.style.setProperty('--tsize', TX.size + 'px');
  store.set('tsize', TX.size);
}
async function buildText() {
  if (TX.built) return;
  const pages = await getJSON('data/text.json');
  const ff = new FontFace('hafs', 'url(fonts/hafs.woff2) format("woff2")', { display: 'block' });
  await ff.load(); document.fonts.add(ff);
  let h = '';
  pages.forEach((ays, pi) => {
    const p = pi + 1;
    h += `<section class="tp ${p % 2 ? 'odd' : 'even'}" data-p="${p}"><p class="tx">`;
    for (const [s, a, j, t] of ays) {
      TX.ayahPage.set(s + ':' + a, p); TX.juz.set(s + ':' + a, j);
      if (a === 1) {
        h += `</p><div class="tsh"><div class="sh">سورة ${D.surahs[s - 1]}</div></div>`;
        if (s !== 1 && s !== 9) h += `<div class="tbs">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>`;
        h += `<p class="tx">`;
      }
      const k = t.lastIndexOf('\u00a0');
      const body = k > 0 ? t.slice(0, k) : t, num = k > 0 ? t.slice(k + 1) : '';
      const cls = isBm(s, a) ? ' bm' : '';
      let wi = 0;   // كل كلمة في عنصر (لتظليلها في المطابقة)؛ علامات الوقف لا تُعدّ كلمات
      const words = body.split(' ').map(t => /[\u0621-\u064A\u0671]/.test(t) ? `<span class="tw" data-a="${s}:${a}" data-w="${++wi}">${esc(t)}</span>` : esc(t)).join(' ');
      h += `<span class="ta${cls}" data-a="${s}:${a}">${words}\u00a0<span class="tm${TXA.has(s + ':' + a) ? ' mx' : ''}" data-a="${s}:${a}">${esc(num)}</span></span> `;
    }
    h += `</p><div class="pmark"><span>${p}</span></div></section>`;
  });
  tpagesEl.innerHTML = h.replace(/<p class="tx"><\/p>/g, '');
  tsize(TX.size);
  TX.built = true;
  if (MUT.on) mutPaint(tpagesEl);
  spotPaint(tpagesEl);
}
function textAyahAtCenter() {
  const r = tscroller.getBoundingClientRect();
  for (const dy of [0, -20, 20, -40, 40, -80, 80]) {
    // elementsFromPoint يتجاوز ما فوق النص (الشاشة الافتتاحية، بطاقة التلميح)
    for (const el of document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2 + dy)) {
      const ta = el.closest && el.closest('.ta');
      if (ta) return ta;
    }
  }
  return null;
}
let lastTA = null;
function updateTextHeader() {
  const ta = textAyahAtCenter() || lastTA; if (!ta) return;
  lastTA = ta;
  const [s, a] = ref(ta); const k = s + ':' + a;
  const p = TX.ayahPage.get(k), j = TX.juz.get(k);
  const key = 't' + s + '|' + p + '|' + j; if (key === lastHeader) return; lastHeader = key;
  $('#hSurah').textContent = D.surahs[s - 1];
  $('#hPage').textContent = String(p);
  $('#hJuz').textContent = 'الجزء ' + j;
  fitHeader();
  store.set('tpos', [s, a]);
}
tscroller.addEventListener('scroll', () => { requestAnimationFrame(updateTextHeader); }, { passive: true });

async function setMode(m) {
  // نحتفظ بموضع القراءة عند التبديل
  let at;
  if (mode === 'text') { const ta = textAyahAtCenter(); at = ta ? ref(ta) : store.get('tpos', [1, 1]); }
  else { const pos = currentPos(), i = Math.floor(pos); at = lineRef(i + 1, Math.floor((pos - i) * D.pages[i].length)); }
  if (m === 'text') { $('#loading2').hidden = false; await buildText(); $('#loading2').hidden = true; }
  mode = m; store.set('mode', m);
  scroller.hidden = m === 'text'; tscroller.hidden = m !== 'text';
  $('#hMode').classList.toggle('on', m === 'text');
  lastHeader = '';
  goToAyah(at[0], at[1]);
  if (m === 'text') updateTextHeader(); else onScroll();
}
$('#hMode').onclick = () => setMode(mode === 'text' ? 'pages' : 'text');

// التكبير والتصغير بإصبعين، مع إبقاء الآية التي في الوسط مكانها
const pinch = { active: false, d0: 0, s0: 0 };
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
tscroller.addEventListener('touchstart', e => {
  if (e.touches.length === 2) { pinch.active = true; pinch.d0 = dist(e.touches); pinch.s0 = TX.size; clearTimeout(G.timer); }
}, { passive: true });
let pinchRaf = 0;
tscroller.addEventListener('touchmove', e => {
  if (!pinch.active || e.touches.length !== 2) return;
  e.preventDefault();
  const want = pinch.s0 * dist(e.touches) / pinch.d0;
  cancelAnimationFrame(pinchRaf);
  pinchRaf = requestAnimationFrame(() => zoomKeepingCenter(want));
}, { passive: false });
tscroller.addEventListener('touchend', e => { if (e.touches.length < 2) setTimeout(() => { pinch.active = false; }, 50); });
tscroller.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomKeepingCenter(TX.size * (e.deltaY < 0 ? 1.08 : 0.93)); } }, { passive: false });
function zoomKeepingCenter(v) {
  const ta = textAyahAtCenter(); const r = tscroller.getBoundingClientRect();
  const before = ta ? ta.getBoundingClientRect().top - r.top : 0;
  tsize(Math.round(v));
  if (ta) tscroller.scrollTop += (ta.getBoundingClientRect().top - r.top) - before;
}

// ======================= ملء الشاشة دون شريط العنوان =======================
// المتصفح لا يسمح بملء الشاشة إلا بعد لمسة من المستخدم، فنطلبه مع أول لمسة.
// (Safari على الآيفون لا يدعم هذا؛ الحل هناك «إضافة إلى الشاشة الرئيسية»)
// مثبت على الشاشة الرئيسية (لا ملء شاشة طلبناه نحن)
const isStandalone = () => navigator.standalone || (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !inFull());
const canFull = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const inFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function enterFull() {
  const el = document.documentElement;
  try { (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' })?.catch?.(() => {}); } catch {}
}
function exitFull() { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch {} }
// لا ملء شاشة تلقائي؛ يُطلب يدويًا فقط من زر فهرس السور

// ======================= إبقاء الشاشة مضاءة أثناء القراءة =======================
// Screen Wake Lock: يدعمه Chrome على الأندرويد وSafari على الآيفون (iOS 16.4 فما بعده)؛ يُطلب من جديد عند العودة للتطبيق
let wakeLock = null;
async function keepAwake() {
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !wakeLock) keepAwake(); });
// بعض المتصفحات لا تقبل الطلب إلا بعد لمسة من المستخدم
document.addEventListener('pointerdown', () => { if (!wakeLock) keepAwake(); }, { passive: true });
keepAwake();

// ======================= الورد: ختمة بمدة يحددها القارئ، ومتابعة القراءة، وتقارير =======================
// الصفحة تُحسب مقروءة إذا بقيت في وسط الشاشة ٢٠ ثانية أو أكثر (مجموعة في اليوم)، والوقت يُحسب إذا كان القارئ نشطًا
const WIRD_READ_SECS = 20, TICK = 5;
const W = {
  plan: store.get('wirdPlan', null),      // {start:'YYYY-MM-DD', days:N, from:p, done:0}
  log: store.get('wirdLog', {}),          // {'YYYY-MM-DD': {secs:n, pages:{p:secs}}}
  khatmas: store.get('wirdKhatmas', 0),
  lastAct: 0,
};
const today = (d = new Date()) => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const dayAdd = (iso, k) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + k); return today(d); };
const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const niceDate = iso => { const d = new Date(iso + 'T12:00:00'); return `${DAYNAMES[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; };
const DAYNAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
// عدد أحرف كل صفحة (٦٠٤) لعداد «من قرأ حرفًا من كتاب الله»
let PL = null; getJSON('data/page_letters.json').then(v => { PL = v; }).catch(() => {});
const LETTERS_STEP = 10000;
function wirdSave() { store.set('wirdPlan', W.plan); store.set('wirdLog', W.log); store.set('wirdKhatmas', W.khatmas); }
['scroll', 'pointerdown'].forEach(ev => document.addEventListener(ev, () => { W.lastAct = Date.now(); }, { passive: true, capture: true }));

function currentLayoutPage() {
  if (mode === 'text') { const ta = textAyahAtCenter(); return ta ? D.ayahPage.get(ta.dataset.a) : 0; }
  return Math.floor(currentPos()) + 1;
}
setInterval(() => {
  if (!D || document.visibilityState !== 'visible' || !sheet.hidden) return;
  const active = auto.running || Date.now() - W.lastAct < 90000;
  if (!active) return;
  const p = currentLayoutPage(); if (!p) return;
  const t = today(); const L0 = W.log[t] ||= { secs: 0, pages: {} };
  const before = L0.pages[p] || 0;
  L0.secs += TICK; L0.pages[p] = before + TICK;
  if (before < WIRD_READ_SECS && L0.pages[p] >= WIRD_READ_SECS) { checkCrown(); checkLetters(); }
  // تقليم السجل: نبقي ١٢٠ يومًا
  const keys = Object.keys(W.log).sort(); while (keys.length > 120) delete W.log[keys.shift()];
  wirdSave();
}, TICK * 1000);

// تاج يومض ثانيتين ونصفًا عند إتمام الهدف اليومي (مرة في اليوم)
function checkCrown() {
  const st = wirdStats(); if (!st || store.get('crownDay', '') === st.t || st.perDay(st.t) < st.target) return;
  store.set('crownDay', st.t);
  showCrown('أتممت ورد اليوم', `${AR(st.perDay(st.t))} صفحة`);
}
let crownBusy = 0;
function showCrown(text, num = '') {
  // إن كان تاج ظاهرًا ينتظر الثاني حتى يختفي الأول
  const wait = Math.max(0, crownBusy - Date.now()); crownBusy = Date.now() + wait + 5200;
  setTimeout(() => {
    const el = document.createElement('div'); el.id = 'crown';
    el.innerHTML = `<img src="icons/crown.png" alt="تاج الوقار"><div>${text}</div>${num ? `<div class="cnum">${num}</div>` : ''}`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }, wait);
}
// كل عشرة آلاف حرف من بداية الورد: تاج الوقار و«اللهم تقبّل»
function checkLetters() {
  const st = wirdStats(); if (!st || st.letters == null) return;
  const m = Math.floor(st.letters / LETTERS_STEP), saved = store.get('lettersMs', null);
  const last = saved && saved.start === st.P.start ? saved.m : 0;
  if (m > last) showCrown('اللهم تقبّل', `${ARN(m * LETTERS_STEP)} حرف`);
  if (!saved || saved.start !== st.P.start || m !== last) store.set('lettersMs', { start: st.P.start, m });
}

// إحصاءات الخطة
function wirdStats() {
  const P = W.plan; if (!P) return null;
  const first = new Map(); // الصفحة -> أول يوم قُرئت فيه ضمن الخطة
  for (const d of Object.keys(W.log).sort()) {
    if (d < P.start) continue;
    for (const [p, secs] of Object.entries(W.log[d].pages)) if (secs >= WIRD_READ_SECS && !first.has(+p)) first.set(+p, d);
  }
  const t = today(), dayN = dayDiff(P.start, t) + 1;
  const target = Math.ceil(604 / P.days), read = first.size;
  const perDay = d => [...first.values()].filter(x => x === d).length;
  const secsOf = d => (W.log[d] && d >= P.start) ? W.log[d].secs : 0;
  let next = 0; for (let k = 0; k < 604; k++) { const p = ((P.from - 1 + k) % 604) + 1; if (!first.has(p)) { next = p; break; } }
  const expected = Math.min(604, target * Math.min(dayN, P.days));
  let letters = null, lettersAll = null;
  if (PL) { letters = 0; for (const p of first.keys()) letters += PL[p - 1] || 0; lettersAll = PL.reduce((a, b) => a + b, 0); }
  return { P, first, t, dayN, target, read, perDay, secsOf, next, expected, end: dayAdd(P.start, P.days - 1), letters, lettersAll };
}

// لون الإنجاز اليومي: دون الثلثين أحمر، من الثلثين برتقالي، الهدف كاملًا أخضر
const wirdColor = (v, target) => v >= target ? '#2F8A6E' : v >= target * 2 / 3 ? '#E08A2E' : '#C2564C';
function barChart(days, st, title, mini = false) {
  // رسم أعمدة: الصفحات المقروءة لكل يوم، وخط متقطع للهدف اليومي
  const vals = days.map(d => st.perDay(d)), max = Math.max(st.target, ...vals, 1);
  const W0 = 340, H0 = 170, padB = 34, padT = 14, bw = Math.min(46, (W0 - 20) / days.length - 10);
  const step = (W0 - 20) / days.length, y = v => padT + (H0 - padB - padT) * (1 - v / max);
  let g = `<svg viewBox="0 0 ${W0} ${H0}" class="wchart" role="img" aria-label="${title}">`;
  days.forEach((d, i) => {
    const x = W0 - 10 - step * (i + 0.5) - bw / 2, v = vals[i];
    g += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${H0 - padB - y(v)}" rx="5" fill="${wirdColor(v, st.target)}" opacity="${d === st.t ? 1 : .85}"/>`;
    g += `<text x="${x + bw / 2}" y="${y(v) - 4}" text-anchor="middle" class="wv">${v}</text>`;
    g += `<text x="${x + bw / 2}" y="${H0 - 18}" text-anchor="middle" class="wd">${d === st.t ? 'اليوم' : DAYNAMES[new Date(d + 'T12:00:00').getDay()]}</text>`;
    g += `<text x="${x + bw / 2}" y="${H0 - 4}" text-anchor="middle" class="wm">${Math.round(st.secsOf(d) / 60)} د</text>`;
  });
  // خطّا الثلث والثلثين، ثم خط الهدف
  for (const f of [1 / 3, 2 / 3]) g += `<line x1="8" x2="${W0 - 8}" y1="${y(st.target * f)}" y2="${y(st.target * f)}" stroke="#C9B48A" stroke-width="1" stroke-dasharray="2 4"/>`;
  g += `<line x1="8" x2="${W0 - 8}" y1="${y(st.target)}" y2="${y(st.target)}" stroke="#B08A3E" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  g += `<text x="34" y="${y(st.target) - 5}" text-anchor="middle" class="wt">الهدف ${st.target}</text></svg>`;
  return g;
}

function showWird(tab = 'day') {
  sheet.style.height = '88vh';
  if (!W.plan) return wirdSetup();
  const st = wirdStats();
  if (st.read >= 604) {
    openSheet(`<div class="title" style="text-align:center">ختمت القرآن الكريم</div>
      <div class="body" style="flex:none;text-align:center;margin:14px 0">تقبّل الله منك. أتممت ختمتك في ${AR(st.dayN)} يومًا.</div>
      <div class="row" style="justify-content:center"><button class="tb fill" id="wNew">ختمة جديدة</button></div>`);
    if (!W.plan.done) { W.plan.done = 1; W.khatmas++; wirdSave(); }
    $('#wNew').onclick = () => { W.plan = null; wirdSave(); showWird(); };
    return;
  }
  const pct = Math.round(st.read / 604 * 100), diff = st.read - st.expected;
  const todayRead = st.perDay(st.t), remainToday = Math.max(0, st.target - todayRead);
  const toP = Math.min(604, st.next + remainToday - 1);
  const ranges = { day: 7, three: 3, week: 7 };
  const days = Array.from({ length: ranges[tab] }, (_, i) => dayAdd(st.t, -i)).filter(d => d >= st.P.start);
  const sum = days.reduce((a, d) => a + st.perDay(d), 0), mins = Math.round(days.reduce((a, d) => a + st.secsOf(d), 0) / 60);
  const avg = days.length ? sum / days.length : 0;
  const finish = avg > 0 ? dayAdd(st.t, Math.ceil((604 - st.read) / avg)) : null;
  let report = '';
  if (tab === 'day') report = `<div class="wrow"><b>اليوم:</b> ${AR(todayRead)} من ${AR(st.target)} صفحة · ${AR(Math.round(st.secsOf(st.t) / 60))} دقيقة</div>`;
  else report = `<div class="wrow"><b>${tab === 'three' ? 'آخر ٣ أيام' : 'آخر أسبوع'}:</b> ${AR(sum)} صفحة من ${AR(st.target * days.length)} · ${AR(mins)} دقيقة · المعدل ${AR(Math.round(avg * 10) / 10)} صفحة يوميًّا</div>
    ${finish ? `<div class="wrow">بهذا المعدل تختم ${niceDate(finish)}${finish <= st.end ? ' <span class="ok">✓ في موعدك</span>' : ' <span class="late">— بعد موعدك (' + niceDate(st.end) + ')</span>'}</div>` : ''}`;
  openSheet(`
    <div class="small">الورد · ختمة في ${AR(st.P.days)} ${st.P.days <= 10 ? 'أيام' : 'يومًا'} · اليوم ${AR(Math.min(st.dayN, st.P.days))} من ${AR(st.P.days)}</div>
    <div class="wbar"><div style="width:${pct}%"></div></div>
    <div class="wrow"><b>${AR(st.read)}</b> صفحة من ٦٠٤ (${AR(pct)}٪) · ${diff >= 0 ? `<span class="ok">متقدم ${AR(diff)} صفحة</span>` : `<span class="late">متأخر ${AR(-diff)} صفحة</span>`}</div>
    <button class="bmrow" id="wGo">وردك اليوم: ${remainToday ? `من صفحة ${st.next} إلى ${toP}` : 'أتممته، بارك الله فيك'} ← ابدأ القراءة</button>
    <div class="wtabs">
      <button data-t="day" class="${tab === 'day' ? 'on' : ''}">يومي</button>
      <button data-t="three" class="${tab === 'three' ? 'on' : ''}">٣ أيام</button>
      <button data-t="week" class="${tab === 'week' ? 'on' : ''}">أسبوعي</button>
    </div>
    ${report}
    ${barChart(days, st, 'الصفحات المقروءة')}
    <div class="small" style="text-align:center">الأخضر: الهدف كاملًا · البرتقالي: ثلثاه · الأحمر: دون ذلك · الخط المتقطع: الهدف اليومي</div>
    <div class="row"><button class="tbtn" id="wEdit">تعديل الورد</button><button class="tbtn" id="wBack">رجوع</button><button class="tbtn" id="wEnd">إنهاء الورد</button></div>
    <div class="whadith">«من قرأ حرفًا من كتاب الله فله به حسنة، والحسنة بعشر أمثالها؛ لا أقول: (ألم) حرف، ولكن: ألف حرف، ولام حرف، وميم حرف»</div>
    ${st.letters != null ? `<div class="wletters"><div class="wlnum"><b>${ARN(st.letters)}</b> / ${ARN(st.lettersAll)} حرف</div>
      <div class="wbar wlbar"><div style="width:${(st.letters / st.lettersAll * 100).toFixed(2)}%"></div></div>
      <div class="small">من بداية الورد · كل ${ARN(10000)} حرف يظهر تاج الوقار</div></div>` : ''}`);
  sheet.classList.add('wsheet');
  sheet.querySelector('.wtabs').onclick = e => { const b = e.target.closest('button'); if (b) showWird(b.dataset.t); };
  $('#wGo').onclick = () => { closeAll(); const [s, a] = lineRef(st.next, 0); goToAyah(s, a); };
  $('#wEdit').onclick = () => wirdSetup(true);
  $('#wBack').onclick = () => closeAll();
  $('#wEnd').onclick = () => { if (confirm('إنهاء الورد الحالي؟ يبقى سجل قراءتك محفوظًا.')) { W.plan = null; wirdSave(); showWird(); } };
}

function wirdSetup(edit = false) {
  sheet.style.height = '';
  const cur = currentLayoutPage() || 1;
  openSheet(`<div class="title">${edit ? 'تعديل الورد' : 'الورد: ختمة جديدة'}</div>
    <div class="small" style="margin:6px 0">متى تريد أن تختم القرآن؟</div>
    <div class="wopts">
      <button data-d="3">كل ٣ أيام<small>٢٠٢ صفحة يوميًّا</small></button>
      <button data-d="7">كل أسبوع<small>٨٧ صفحة يوميًّا</small></button>
      <button data-d="30">كل شهر<small>٢١ صفحة يوميًّا</small></button>
      <button data-d="0">مدة أخرى<small><input id="wDays" class="inp" inputmode="numeric" placeholder="عدد الأيام" style="margin-top:4px;font-size:20px;padding:4px"></small></button>
    </div>
    <div class="small" style="margin:10px 0 4px">من أين تبدأ؟</div>
    <label class="chk"><input type="radio" name="wfrom" value="1" ${edit ? '' : 'checked'}>من أول المصحف</label>
    <label class="chk"><input type="radio" name="wfrom" value="${cur}">من موضعي الحالي (صفحة ${cur})</label>
    ${edit ? `<label class="chk"><input type="radio" name="wfrom" value="keep" checked>أبقِ التقدم الحالي وغيّر المدة فقط</label>` : ''}`);
  sheet.querySelector('.wopts').onclick = e => {
    const b = e.target.closest('button'); if (!b || e.target.id === 'wDays') return;
    let d = +b.dataset.d; if (!d) d = parseInt(($('#wDays').value || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)), 10);
    if (!(d >= 1 && d <= 3650)) { toast('اكتب عدد الأيام'); $('#wDays').focus(); return; }
    const from = sheet.querySelector('input[name=wfrom]:checked').value;
    if (from === 'keep' && W.plan) W.plan.days = d;
    else W.plan = { start: today(), days: d, from: +from, done: 0 };
    wirdSave(); showWird();
  };
  const wd = $('#wDays'); wd.onclick = e => e.stopPropagation();
  wd.onkeydown = e => { if (e.key === 'Enter') wd.closest('button').click(); };
}

// ======================= التمرير التلقائي =======================
const auto = { shown: false, running: false, speed: store.get('speed', 4), acc: 0, last: 0 };
const autoEl = $('#auto');
function paintAuto() {
  autoEl.hidden = !auto.shown;
  $('#speed').textContent = AR(auto.speed);
  $('#playIcon').setAttribute('d', auto.running ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5l11 7-11 7z');
}
function tick(t) {
  if (!auto.running) return;
  if (auto.last) {
    auto.acc += auto.speed * 6 * (t - auto.last) / 1000;
    const step = Math.floor(auto.acc);
    const sc = cur();
    if (step >= 1) { sc.scrollTop += step; auto.acc -= step; }
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1) { auto.running = false; paintAuto(); return; }
  }
  auto.last = t;
  requestAnimationFrame(tick);
}
function setRunning(r) { if (r && (SIM.on || MEM.on)) return; auto.running = r; auto.last = 0; auto.acc = 0; paintAuto(); if (r) requestAnimationFrame(tick); }
autoEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.act;
  clearTimeout(hideTimer);
  if (!auto.running) hideTimer = setTimeout(() => { if (!auto.running) { auto.shown = false; paintAuto(); } }, 4000);
  if (act === 'faster') auto.speed = Math.min(20, auto.speed + 1);
  if (act === 'slower') auto.speed = Math.max(1, auto.speed - 1);
  if (act === 'toggle') return setRunning(!auto.running);
  if (act === 'stop') { clearTimeout(hideTimer); auto.shown = false; return setRunning(false); }
  store.set('speed', auto.speed); paintAuto();
});
paintAuto();

// ======================= اللمس: نقرة، نقرتان، ضغط مطوّل =======================
const G = { timer: 0, x: 0, y: 0, el: null, long: false, lastTapT: 0, lastTapEl: null, tapTimer: 0, tx: 0, ty: 0 };
const HIT = '.m, .tm, .w, .ta';
const DBL_MS = 450;   // مهلة النقرة الثانية لمعنى الكلمة
function hitEl(t) { return t.closest('.m, .tm') || t.closest('.w, .ta'); }
// أقرب كلمة إلى موضع النقر إن لم يقع الإصبع على كلمة بعينها (طبقة الكلمات فوق الصور لا تطابقها تمامًا)
function nearWord(x, y, max = 28) {
  const pg = document.elementFromPoint(x, y)?.closest('.page'); if (!pg) return null;
  let best = null, bd = max;
  for (const w of pg.querySelectorAll('.w, .tw')) {
    const r = w.getBoundingClientRect(); if (r.bottom < y - max || r.top > y + max) continue;
    const d = Math.max(r.left - x, 0, x - r.right) + Math.max(r.top - y, 0, y - r.bottom);
    if (d < bd) { bd = d; best = w; }
  }
  return best && (best.classList.contains('tw') ? best.closest('.ta') : best);
}
for (const host of [pagesEl, tpagesEl]) {
  host.addEventListener('contextmenu', e => e.preventDefault());
  host.addEventListener('pointerdown', e => {
    if (performance.now() - tipClosedAt < 50) { G.moved = true; return; } // هذه اللمسة أغلقت التلميح
    G.moved = false;
    G.el = hitEl(e.target); G.x = e.clientX; G.y = e.clientY; G.long = false;
    clearTimeout(G.timer);
    if (G.el) G.timer = setTimeout(() => { G.long = true; onLongPress(G.el); }, 480);
  });
  host.addEventListener('pointermove', e => {
    if (Math.hypot(e.clientX - G.x, e.clientY - G.y) > 16) { clearTimeout(G.timer); G.el = null; G.moved = true; }
  });
  host.addEventListener('pointercancel', () => { clearTimeout(G.timer); G.el = null; G.moved = true; });
  host.addEventListener('pointerup', e => {
    clearTimeout(G.timer);
    if (G.long || G.moved || pinch.active) { G.moved = false; return; }
    const el = hitEl(e.target) || nearWord(e.clientX, e.clientY);
    const now = performance.now();
    if (MUT.on) { const m = e.target.closest('.mu'); if (m) { clearTimeout(G.tapTimer); showMut(m); return; } }
    const isWord = el && (el.classList.contains('w') || el.classList.contains('ta'));
    // النقرة الثانية تُقبل على الكلمة نفسها أو المجاورة لها من الآية نفسها (الإصبع لا يصيب الموضع نفسه دائمًا)
    const p = G.lastTapEl;
    const near = p && (Math.hypot(e.clientX - G.tx, e.clientY - G.ty) < 40 ||
      (isWord && (p === el || (p.dataset.a === el.dataset.a && p.dataset.w && el.dataset.w && Math.abs(p.dataset.w - el.dataset.w) <= 1))));
    if (now - (G.dblAt || 0) < 800) { clearTimeout(G.tapTimer); G.lastTapEl = null; return; }   // فتحه كاشف اللمس للتو
    if (near && now - G.lastTapT < DBL_MS) {
      clearTimeout(G.tapTimer); G.lastTapEl = null; G.dblAt = now; onDoubleTap(p, e.clientX, e.clientY); return;
    }
    G.lastTapEl = isWord ? el : null; G.lastTapT = now; G.tx = e.clientX; G.ty = e.clientY;
    clearTimeout(G.tapTimer);
    G.tapTimer = setTimeout(onSingleTap, el ? DBL_MS : 0);
  });
  // كاشف ثالث بأحداث اللمس الخام (touchstart/touchend) وموضع الإصبع، لا يعتمد على أحداث المؤشر ولا على العنصر الذي التقطها
  const T = { x: 0, y: 0, t: 0, moved: false, n: 0, lastT: -1e9, lastX: 0, lastY: 0, lastEl: null };
  host.addEventListener('touchstart', e => {
    T.n = e.touches.length; if (T.n !== 1) return;
    T.x = e.touches[0].clientX; T.y = e.touches[0].clientY; T.t = performance.now(); T.moved = false;
  }, { passive: true });
  host.addEventListener('touchmove', e => {
    if (e.touches.length !== 1 || Math.hypot(e.touches[0].clientX - T.x, e.touches[0].clientY - T.y) > 18) T.moved = true;
  }, { passive: true });
  host.addEventListener('touchend', e => {
    if (T.n !== 1 || e.touches.length || T.moved || MUT.on || !sheet.hidden) return;
    const now = performance.now(); if (now - T.t > 500) return;
    if (now - T.lastT < DBL_MS + 50 && Math.hypot(T.x - T.lastX, T.y - T.lastY) < 45 && T.lastEl) {
      const el = T.lastEl; T.lastT = -1e9; T.lastEl = null;
      if (now - (G.dblAt || 0) < 800) return;
      clearTimeout(G.tapTimer); G.lastTapEl = null; G.dblAt = now;
      if (auto.running) setRunning(false);
      onDoubleTap(el, T.x, T.y);
      return;
    }
    const hit = document.elementFromPoint(T.x, T.y), el = (hit && hitEl(hit)) || nearWord(T.x, T.y);
    T.lastT = now; T.lastX = T.x; T.lastY = T.y;
    T.lastEl = el && (el.classList.contains('w') || el.classList.contains('ta')) ? el : null;
  }, { passive: true });
  // احتياط للمس بالإصبع: نعتمد أيضًا على النقر المزدوج كما يعرفه المتصفح نفسه (dblclick)، فهو مضبوط لأصابع كل جهاز
  host.addEventListener('dblclick', e => {
    const now = performance.now();
    if (now - (G.dblAt || 0) < 800 || !sheet.hidden || MUT.on) return;
    const el = hitEl(e.target);
    if (!el || !(el.classList.contains('w') || el.classList.contains('ta'))) return;
    clearTimeout(G.tapTimer); G.lastTapEl = null; G.dblAt = now;
    if (auto.running) setRunning(false);   // إن كانت النقرة الأولى قد شغّلت التمرير
    onDoubleTap(el, e.clientX, e.clientY);
  });
}

// النقر على الصفحة يشغّل التمرير التلقائي ويوقفه؛ تبقى الأزرار ظاهرة قليلًا بعد الإيقاف لضبط السرعة
let hideTimer = 0;
function onSingleTap() {
  if (!$('#lightBar').hidden) { lightHide(); return; }
  if (selected) { setSelected(null); closeAll(); return; }
  clearTimeout(hideTimer);
  auto.shown = true;
  setRunning(!auto.running);
  if (!auto.running) hideTimer = setTimeout(() => { if (!auto.running) { auto.shown = false; paintAuto(); } }, 4000);
}
function ref(el) { return el.dataset.a.split(':').map(Number); }
function onLongPress(el) {
  if (navigator.vibrate) navigator.vibrate(15);
  const [s, a] = ref(el);
  if (el.classList.contains('m') || el.classList.contains('tm')) return toggleBookmark(s, a, el);
  if (auto.running) setRunning(false);   // الضغط المطوّل لفتح القائمة يوقف التمرير التلقائي فلا تبتعد الآية
  setSelected([s, a]);
  $('#menuTitle').textContent = `${D.surahs[s - 1]} – الآية ${AR(a)}`;
  $('#menu').hidden = false; $('#veil').hidden = false;
}
function onDoubleTap(el, x, y) {
  const [s, a] = ref(el);
  if (el.classList.contains('w')) return showWord(s, a, +el.dataset.w, el.textContent);
  // وضع النص: الكلمات عناصر .tw داخل الآية؛ نأخذ أقربها إلى موضع النقر
  const tws = el.querySelectorAll('.tw');
  if (tws.length) {
    let best = null, bd = 1e9;
    for (const t of tws) for (const r of t.getClientRects()) {
      const d = Math.max(r.left - x, 0, x - r.right) + Math.max(r.top - y, 0, y - r.bottom);
      if (d < bd) { bd = d; best = t; }
    }
    if (best && bd < 40) showWordText(s, a, +best.dataset.w, best.textContent);
    return;
  }
  const tn = el.firstChild; if (!tn || tn.nodeType !== 3) return;
  const t = tn.textContent, rg = document.createRange();
  let word = '', wi = 0, n = 0;
  for (const m of t.matchAll(/\S+/g)) {
    n++;
    rg.setStart(tn, m.index); rg.setEnd(tn, m.index + m[0].length);
    for (const r of rg.getClientRects()) {
      if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 4 && y <= r.bottom + 4) { word = m[0]; wi = n; break; }
    }
    if (word) break;
  }
  if (!word) return;
  showWordText(s, a, wi, word);
}

function forAyah(s, a, fn) { document.querySelectorAll(`[data-a="${s}:${a}"]`).forEach(fn); }
function setSelected(r) {
  if (selected) forAyah(...selected, e => e.classList.remove('sel'));
  selected = r;
  if (r && !isBm(...r)) forAyah(...r, e => { if (e.classList.contains('w') || e.classList.contains('ta')) e.classList.add('sel'); });
}
function toggleBookmark(s, a, el) {
  const same = isBm(s, a);
  if (bookmark) forAyah(...bookmark, e => e.classList.remove('bm'));
  bookmark = same ? null : [s, a];
  store.set('bookmark', bookmark);
  if (bookmark) forAyah(s, a, e => { e.classList.remove('sel'); e.classList.add('bm'); });
  toast(bookmark ? `وُضعت علامة الوقوف عند ${D.surahs[s - 1]} ${AR(a)}` : 'أُزيلت علامة الوقوف');
  if (bookmark && el) showExitPop(el); else hideExitPop();
}
// زر «خروج» صغير فوق الآية بعد وضع علامة الوقوف
let exitTimer = 0;
function showExitPop(el, below = false) {
  hideExitPop();
  const b = document.createElement('button');
  b.id = 'exitPop'; b.textContent = 'خروج';
  exitEl = el; exitBelow = below;
  b.onclick = e => { e.stopPropagation(); hideExitPop(); exitApp(); };
  document.body.appendChild(b); placeExitPop();
  exitTimer = setTimeout(hideExitPop, 5000);
}
function hideExitPop() { clearTimeout(exitTimer); $('#exitPop')?.remove(); }
document.addEventListener('pointerdown', e => { if (e.target.id !== 'exitPop' && e.target.id !== 'hPage') hideExitPop(); }, true);
// أثناء التمرير (التلقائي أو باليد) يتبع الزر رقم الآية بدل أن يختفي
let exitEl = null, exitBelow = false;
function placeExitPop() {
  const b = $('#exitPop'); if (!b || !exitEl || !exitEl.isConnected) return;
  const r = exitEl.getBoundingClientRect();
  b.style.left = Math.max(8, Math.min(innerWidth - 88, r.left + r.width / 2 - 40)) + 'px';
  b.style.top = (exitBelow ? r.bottom + 8 : Math.max(8, r.top - 50)) + 'px';
}
scroller.addEventListener('scroll', placeExitPop, { passive: true });
tscroller.addEventListener('scroll', placeExitPop, { passive: true });
function exitApp() {
  // المتصفح يسمح بإغلاق النافذة إذا كان التطبيق مثبتًا أو فُتح في نافذة مستقلة
  if (inFull()) exitFull();
  window.close();
  setTimeout(() => { if (!document.hidden) toast('أغلق الصفحة من المتصفح؛ لا يسمح المتصفح للموقع بإغلاق نفسه'); }, 400);
}

let toastTimer = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 2200); }

// ======================= النوافذ =======================
const sheet = $('#sheet');
let sheetOpenedAt = 0;   // النقرة التي فتحت النافذة يتبعها حدث click يقع على الستار؛ لا نغلق به
function openSheet(html, center = false) {
  $('#menu').hidden = true;
  sheet.className = center ? 'center' : '';
  // علامة ✕ في كل نافذة للعودة إلى المصحف
  sheet.innerHTML = (center ? '' : '<div class="grip"></div>') + '<button class="xclose" aria-label="إغلاق">✕</button>' + html;
  sheet.hidden = false; $('#veil').hidden = false; sheetOpenedAt = performance.now();
}
function closeAll() {
  tafAuto.stop();
  try { if (!MEM.on && MEM.marks.size) memClear(); } catch (_) {}   // إغلاق نتيجة المراجعة يزيل علاماتها
  $('#menu').hidden = true; sheet.hidden = true; $('#veil').hidden = true;
  stopAudio(); setSelected(null);
}
$('#veil').addEventListener('click', () => { if (performance.now() - sheetOpenedAt > 500) closeAll(); });
sheet.addEventListener('click', e => { if (e.target.closest('.xclose')) { e.stopPropagation(); closeAll(); } }, true);
$('#menu').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !selected) return;
  if (b.dataset.act === 'tafsir') showTafsir(...selected);
  if (b.dataset.act === 'recite') showAudio(...selected, true);
  if (b.dataset.act === 'copy') showCopy(...selected);
  if (b.dataset.act === 'share') showShare(...selected);
  if (b.dataset.act === 'wird') { setSelected(null); showWird(); }
  if (b.dataset.act === 'memo') showMemStart(...selected);
  if (b.dataset.act === 'mut') { const r = selected; closeAll(); mutEnter(r); }
  if (b.dataset.act === 'tadabbur') { const p = D.ayahPage.get(selected.join(':')); setSelected(null); showTadabbur(p); }
});
const ayahTitle = (s, a) => `سورة ${D.surahs[s - 1]} – الآية ${AR(a)}`;

// ---------- التفسير ----------
const cache = {};
async function json(path) { return cache[path] ??= getJSON(path); }

async function showTafsir(s, a) {
  setSelected([s, a]);
  const arr = await json(`data/saadi/${s}.json`);
  let at = a; while (at > 1 && arr[at - 1] == null) at--;
  const raw = arr[at - 1] || '';
  const body = esc(raw).replace(/\{\s*(.+?)\s*\}/g, '<span class="q">﴿$1﴾</span>').replace(/\n/g, '<br>');
  const prev = a > 1 ? [s, a - 1] : s > 1 ? [s - 1, D.counts[s - 2]] : null;
  const next = a < D.counts[s - 1] ? [s, a + 1] : s < 114 ? [s + 1, 1] : null;
  openSheet(`
    <div class="small">تيسير الكريم الرحمن – السعدي</div>
    <div class="title">${ayahTitle(s, a)}</div>
    ${at !== a ? `<div class="note">فُسِّرت هذه الآية مع الآية ${AR(at)}</div>` : ''}
    <div class="hr"></div>
    <div class="body" id="tBody">${body}</div>
    <div class="row" style="align-items:center">
      <button class="tbtn" id="tPrev" ${prev ? '' : 'disabled'}>الآية السابقة</button>
      <div class="tauto">
        <button data-t="faster" aria-label="أسرع"><svg viewBox="0 0 24 24"><path d="M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z"/></svg></button>
        <button data-t="toggle" aria-label="تمرير تلقائي"><svg viewBox="0 0 24 24"><path id="tIcon" d="M8 5l11 7-11 7z"/></svg></button>
        <span id="tSpeed"></span>
        <button data-t="slower" aria-label="أبطأ"><svg viewBox="0 0 24 24"><path d="M4 10.5h16v3H4z"/></svg></button>
      </div>
      <button class="tbtn" id="tNext" ${next ? '' : 'disabled'}>الآية التالية</button>
    </div>`);
  sheet.style.height = '85vh';
  // التمرير التلقائي في التفسير: نقرة على النص تشغّله وتوقفه
  const tb = $('#tBody'), TA = tafAuto;
  TA.stop(); TA.el = tb; TA.paint();
  tb.onclick = () => TA.set(!TA.running);
  sheet.querySelector('.tauto').onclick = e => {
    const t = e.target.closest('button')?.dataset.t; if (!t) return;
    if (t === 'toggle') return TA.set(!TA.running);
    TA.speed = Math.max(1, Math.min(20, TA.speed + (t === 'faster' ? 1 : -1)));
    store.set('tafSpeed', TA.speed); TA.paint();
  };
  if (prev) $('#tPrev').onclick = () => showTafsir(...prev);
  if (next) $('#tNext').onclick = () => showTafsir(...next);
}

const tafAuto = {
  el: null, running: false, speed: store.get('tafSpeed', 3), acc: 0, last: 0,
  paint() {
    const i = $('#tIcon'); if (i) i.setAttribute('d', this.running ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5l11 7-11 7z');
    const sp = $('#tSpeed'); if (sp) sp.textContent = AR(this.speed);
  },
  set(r) { this.running = r; this.last = 0; this.acc = 0; this.paint(); if (r) requestAnimationFrame(t => this.tick(t)); },
  stop() { this.running = false; this.paint(); },
  tick(t) {
    if (!this.running || !this.el || !this.el.isConnected || sheet.hidden) { this.running = false; return; }
    if (this.last) {
      this.acc += this.speed * 6 * (t - this.last) / 1000;
      const step = Math.floor(this.acc);
      if (step >= 1) { this.el.scrollTop += step; this.acc -= step; }
      if (this.el.scrollTop + this.el.clientHeight >= this.el.scrollHeight - 1) { this.stop(); return; }
    }
    this.last = t;
    requestAnimationFrame(tt => this.tick(tt));
  },
};

// ---------- معنى الكلمة ----------
async function showWord(s, a, wi, glyphText) {
  const list = await json(`data/gharib/${s}.json`);
  const e = list.find(x => x.a === a && x.w.includes(wi));
  let word = e ? e.p : '';
  if (!word) { // النص الإملائي للكلمة من بيانات المصحف
    const p = D.ayahPage.get(s + ':' + a);
    for (let k = p - 1; k <= p && !word; k++) for (const l of D.pages[k] || []) if (l[0] === 't')
      for (const w of l[1]) if (w[0] === s && w[1] === a && w[2] === wi) word = w[4];
  }
  sheet.style.height = '';
  openSheet(`
    <div class="word">﴿${esc(word)}﴾</div>
    <div class="body" style="flex:none;margin:8px 0;${e ? '' : 'color:var(--muted)'}">${e ? esc(e.m) : 'لم يذكر كتاب «السراج في بيان غريب القرآن» معنًى لهذه الكلمة.'}</div>
    <div class="small">${ayahTitle(s, a)} · السراج في بيان غريب القرآن</div>`, true);
}

async function showWordText(s, a, wi, word) {
  const list = await json(`data/gharib/${s}.json`);
  const k = skel(normAr(word));
  const e = list.find(x => x.a === a && normAr(x.p).split(' ').some(p => skel(p) === k && k)) ||
            list.find(x => x.a === a && x.w.includes(wi));
  sheet.style.height = '';
  openSheet(`
    <div class="word">﴿${esc(e ? e.p : word)}﴾</div>
    <div class="body" style="flex:none;margin:8px 0;${e ? '' : 'color:var(--muted)'}">${e ? esc(e.m) : 'لم يذكر كتاب «السراج في بيان غريب القرآن» معنًى لهذه الكلمة.'}</div>
    <div class="small">${ayahTitle(s, a)} · السراج في بيان غريب القرآن</div>`, true);
}

// ---------- النسخ ----------
// نص الآية بالرسم العثماني (بيانات المجمع)، قابل للتحديد، مع زر لنسخ الآية كاملة بعزوها
const AYAH_TEXT = new Map();
async function ayahText(s, a) {
  if (!AYAH_TEXT.size) {
    const pages = await json('data/text.json');
    for (const ays of pages) for (const [ss, aa, , t] of ays) {
      const k = t.lastIndexOf('\u00a0'); AYAH_TEXT.set(ss + ':' + aa, k > 0 ? t.slice(0, k) : t);
    }
  }
  if (!document.fonts.check('20px hafs')) {
    try { const ff = new FontFace('hafs', 'url(fonts/hafs.woff2) format("woff2")'); await ff.load(); document.fonts.add(ff); } catch {}
  }
  return AYAH_TEXT.get(s + ':' + a) || '';
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  toast('نُسخ');
}
async function showCopy(s, a) {
  setSelected([s, a]);
  const t = await ayahText(s, a);
  const cite = `[${D.surahs[s - 1]}: ${AR(a)}]`;
  sheet.style.height = '';
  openSheet(`
    <div class="small">نسخ</div>
    <div class="title">${ayahTitle(s, a)}</div>
    <div class="small" style="margin:4px 0">حدّد بإصبعك الجزء الذي تريده ثم انسخه، أو انسخ الآية كاملة.</div>
    <div class="copytext" id="cpText">﴿${esc(t)}﴾</div>
    <div class="row" style="justify-content:center;gap:10px">
      <button class="tb fill" id="cpAll">نسخ الآية كاملة</button>
      <button class="tb out" id="cpSel">نسخ المحدد</button>
    </div>`);
  $('#cpAll').onclick = () => copyText(`﴿${t}﴾ ${cite}`);
  $('#cpSel').onclick = () => {
    const sel = String(getSelection() || '').trim();
    if (sel) copyText(sel); else toast('حدّد جزءًا من الآية أولًا');
  };
}

// ---------- التلاوة ----------
const player = $('#player');
player.volume = store.get('volume', 1);
const A = { s: 0, a: 0, start: null, loaded: false, rec: store.get('reciter', 0), rate: store.get('rate', 1), cont: store.get('continuous', false), rep: store.get('repeat', 1), cnt: 1 };
const REPEATS = [1, 2, 3, 5, 7, 10, 0]; // 0 = بلا حد
function audioUrl(s, a) { return `https://everyayah.com/data/${RECITERS[A.rec][1]}/${pad3(s)}${pad3(a)}.mp3`; }
function stopAudio() { player.pause(); player.removeAttribute('src'); player.load(); A.loaded = false; }
function playAyah() {
  $('#aErr') && ($('#aErr').textContent = '');
  A.cnt = 1;
  player.src = audioUrl(A.s, A.a); player.playbackRate = A.rate; player.defaultPlaybackRate = A.rate;
  A.loaded = true; player.play().catch(() => {});
  setSelected([A.s, A.a]);
  const t = $('#aTitle'); if (t) t.textContent = ayahTitle(A.s, A.a);
}
player.addEventListener('play', paintAudio);
player.addEventListener('pause', paintAudio);
player.addEventListener('ended', () => {
  if (A.rep === 0 || A.cnt < A.rep) { A.cnt++; player.currentTime = 0; player.play().catch(() => {}); return; }
  if (SIM.on) { const t = nextOf(A.s, A.a); if (t) simAyah(...t); else { A.loaded = false; paintSim(); } return; }
  if (A.cont && A.a < D.counts[A.s - 1]) { A.a++; playAyah(); } else { A.loaded = false; paintAudio(); }
});
player.addEventListener('error', () => {
  if (!A.loaded) return;
  A.loaded = false; const e = $('#aErr'); if (e) e.textContent = 'تعذّر تشغيل التلاوة، تأكد من اتصال الإنترنت.'; paintAudio();
});
function paintAudio() {
  const i = $('#aIcon'); if (!i) return;
  i.setAttribute('d', !player.paused ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5l11 7-11 7z');
}
// القارئ الافتراضي: إن اختاره القارئ، يبدأ التشغيل بصوته مباشرة عند طلب التلاوة من القائمة
const defRec = () => { const d = store.get('defaultReciter', -1); return d >= 0 && d < RECITERS.length ? d : -1; };
function showAudio(s, a, fromMenu = false) {
  Object.assign(A, { s, a, start: [s, a] });
  const def = defRec();
  if (fromMenu && def >= 0) { A.rec = def; store.set('reciter', def); }
  sheet.style.height = '';
  openSheet(`
    <div class="small">التلاوة</div>
    <div class="title" id="aTitle">${ayahTitle(s, a)}</div>
    <div class="small" style="margin-top:6px;color:var(--ink)">القارئ</div>
    <div class="reciters">${RECITERS.map((r, i) => `<button class="rec${i === A.rec ? ' on' : ''}" data-i="${i}"><span class="dot"></span>${r[0]}<span class="def${i === def ? ' on' : ''}" data-d="${i}">${i === def ? '★ افتراضي' : '☆ افتراضي'}</span></button>`).join('')}</div>
    <div class="ctrls">
      <button class="cbtn" id="aStop" aria-label="إيقاف"><svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg></button>
      <button class="cbtn main" id="aPlay" aria-label="تشغيل"><svg viewBox="0 0 24 24"><path id="aIcon" d="M8 5l11 7-11 7z"/></svg></button>
      <button class="simbtn" id="aSim">مطابقة</button>
    </div>
    <div class="small" id="aSimNote"></div>
    <div class="err" id="aErr"></div>
    <label class="vol" style="margin-top:8px">مستوى الصوت 🔈<input type="range" id="aVol" min="0" max="1" step="0.05" value="${store.get('volume', 1)}">🔊</label>
    <div style="font-size:21px;margin-top:8px">سرعة القراءة: <span id="aRate"></span></div>
    <input type="range" id="aRange" min="0.5" max="2" step="0.25" value="${A.rate}">
    <label class="chk"><input type="checkbox" id="aCont" ${A.cont ? 'checked' : ''}>متابعة الآيات التالية تلقائيًا</label>
    <div class="repRow"><span>تكرار الآية:</span>${REPEATS.map(n => `<button class="rep${n === A.rep ? ' on' : ''}" data-n="${n}">${n === 0 ? '∞' : n === 1 ? 'بلا' : AR(n)}</button>`).join('')}</div>`);
  const rateLbl = () => $('#aRate').textContent = '×' + AR(String(A.rate).replace('.', '٫'));
  rateLbl();
  sheet.querySelector('.reciters').onclick = e => {
    const d = e.target.closest('.def');
    if (d) { // تفعيل القارئ الافتراضي أو إلغاؤه
      const i = +d.dataset.d, was = defRec() === i;
      store.set('defaultReciter', was ? -1 : i);
      sheet.querySelectorAll('.def').forEach(x => { const on = !was && +x.dataset.d === i; x.classList.toggle('on', on); x.textContent = (on ? '★' : '☆') + ' افتراضي'; });
      if (was) return;
    }
    const b = e.target.closest('.rec'); if (!b) return;
    A.rec = +b.dataset.i; store.set('reciter', A.rec);
    sheet.querySelectorAll('.rec').forEach(x => x.classList.toggle('on', x === b));
    if (A.loaded) playAyah();
  };
  $('#aPlay').onclick = () => { if (!A.loaded) playAyah(); else if (player.paused) player.play(); else player.pause(); };
  $('#aStop').onclick = () => { stopAudio(); [A.s, A.a] = A.start; $('#aTitle').textContent = ayahTitle(A.s, A.a); paintAudio(); };
  $('#aRange').oninput = e => { A.rate = +e.target.value; player.playbackRate = A.rate; rateLbl(); store.set('rate', A.rate); };
  sheet.querySelector('.repRow').onclick = e => {
    const b = e.target.closest('.rep'); if (!b) return;
    A.rep = +b.dataset.n; store.set('repeat', A.rep);
    sheet.querySelectorAll('.rep').forEach(x => x.classList.toggle('on', x === b));
  };
  $('#aCont').onchange = e => { A.cont = e.target.checked; store.set('continuous', A.cont); };
  $('#aVol').oninput = e => { player.volume = +e.target.value; store.set('volume', player.volume); };
  const simNote = () => {
    const ok = TIMED.has(RECITERS[A.rec][1]);
    $('#aSim').disabled = !ok;
    $('#aSimNote').textContent = ok ? '' : 'المطابقة متاحة لهذه الأصوات: ' + RECITERS.filter(r => TIMED.has(r[1])).map(r => r[0]).join('، ');
  };
  simNote();
  sheet.querySelector('.reciters').addEventListener('click', simNote);
  $('#aSim').onclick = () => startSim(A.s, A.a);
  if (fromMenu && def >= 0) playAyah();
}

// ---------- المطابقة: تظليل الكلمة التي يتلوها القارئ ----------
// توقيت الكلمات من مشروع quran-align (CC BY 4.0) لبعض أصوات everyayah
const TIMED = new Set(['Alafasy_128kbps', 'Abdurrahmaan_As-Sudais_192kbps', 'Saood_ash-Shuraym_128kbps', 'Husary_64kbps',
  'Minshawy_Murattal_128kbps', 'Abdul_Basit_Murattal_64kbps', 'Abu_Bakr_Ash-Shaatree_128kbps', 'Hani_Rifai_192kbps', 'Mohammad_al_Tablaway_128kbps']);
const SIM = { on: false, T: null, seg: [], k: -1, el: [], seekTo: null };
const nextOf = (s, a) => a < D.counts[s - 1] ? [s, a + 1] : s < 114 ? [s + 1, 1] : null;
const prevOf = (s, a) => a > 1 ? [s, a - 1] : s > 1 ? [s - 1, D.counts[s - 2]] : null;
async function startSim(s, a) {
  const f = RECITERS[A.rec][1]; if (!TIMED.has(f)) return;
  SIM.T = null; SIM.on = true;
  // نغلق النافذة دون إيقاف الصوت، ونوقف التمرير التلقائي
  $('#menu').hidden = true; sheet.hidden = true; $('#veil').hidden = true; setSelected(null);
  if (auto.running) setRunning(false);
  let bar = $('#simBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'simBar';
    // من اليمين: كلمة سابقة، آية سابقة، إيقاف مؤقت، آية تالية، كلمة تالية
    // أعلى: «رجوع» إلى نافذة التلاوة يمينًا و✕ يسارًا؛ ثم مستوى الصوت؛ ثم أزرار التنقل في الأسفل
    bar.innerHTML = `<div class="simTop"><button data-s="back" class="sback">→ رجوع</button><button data-s="x" class="sx" aria-label="إنهاء المطابقة">✕</button></div>
      <label class="vol">🔈<input type="range" id="simVol" min="0" max="1" step="0.05" value="${store.get('volume', 1)}">🔊</label>
      <div class="simBtns"><button data-s="pw" aria-label="الكلمة السابقة">›</button><button data-s="pa" aria-label="الآية السابقة">»</button>
      <button data-s="pp" class="main" aria-label="إيقاف"><svg viewBox="0 0 24 24"><path id="simIcon" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>
      <button data-s="na" aria-label="الآية التالية">«</button><button data-s="nw" aria-label="الكلمة التالية">‹</button></div>`;
    document.body.appendChild(bar);
    bar.onclick = e => { const b = e.target.closest('button'); if (b) simCmd(b.dataset.s); };
    $('#simVol').oninput = e => { player.volume = +e.target.value; store.set('volume', player.volume); };
  }
  bar.hidden = false; document.body.classList.add('simming');
  goToAyah(s, a, true);
  try { SIM.T = await json(`data/timing/${f}.json`); } catch { toast('تعذّر تحميل توقيت الكلمات'); }
  simAyah(s, a);
  requestAnimationFrame(simTick);
}
function simAyah(s, a, at = null) {
  A.s = s; A.a = a; SIM.seg = (SIM.T && SIM.T[s + ':' + a]) || []; SIM.k = -1; SIM.seekTo = at;
  playAyah(); setSelected(null);
}
function simCmd(c) {
  const segs = SIM.seg, n = segs.length / 4, k = SIM.k;
  if (c === 'x') return endSim();
  if (c === 'back') { const [s, a] = [A.s, A.a]; endSim(); return showAudio(s, a); }   // لتبديل القارئ أو السرعة
  if (c === 'pp') { if (!A.loaded) simAyah(A.s, A.a); else if (player.paused) player.play(); else player.pause(); return paintSim(); }
  if (c === 'na' || c === 'pa') { const t = c === 'na' ? nextOf(A.s, A.a) : prevOf(A.s, A.a); if (t) simAyah(...t); return; }
  if (c === 'nw') {
    if (k + 1 < n) { player.currentTime = segs[(k + 1) * 4 + 2] / 1000; if (player.paused) player.play(); }
    else { const t = nextOf(A.s, A.a); if (t) simAyah(...t); }
  }
  if (c === 'pw') {
    if (k > 0) { player.currentTime = segs[(k - 1) * 4 + 2] / 1000; if (player.paused) player.play(); }
    else { const t = prevOf(A.s, A.a); if (t) simAyah(t[0], t[1], 'last'); }
  }
}
player.addEventListener('loadedmetadata', () => {
  if (!SIM.on || SIM.seekTo == null) return;
  const n = SIM.seg.length / 4;
  if (SIM.seekTo === 'last' && n) player.currentTime = SIM.seg[(n - 1) * 4 + 2] / 1000;
  SIM.seekTo = null;
});
function endSim() {
  SIM.on = false; stopAudio(); simMark([]);
  const bar = $('#simBar'); if (bar) bar.hidden = true;
  document.body.classList.remove('simming');
}
function paintSim() { const i = $('#simIcon'); if (i) i.setAttribute('d', !player.paused ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5l11 7-11 7z'); }
player.addEventListener('play', paintSim); player.addEventListener('pause', paintSim);
function simMark(els) { SIM.el.forEach(e => e.classList.remove('cw')); SIM.el = els; els.forEach(e => e.classList.add('cw')); }
function simTick() {
  if (!SIM.on) return;
  const t = player.currentTime * 1000, segs = SIM.seg;
  let k = -1;
  for (let i = 0; i < segs.length; i += 4) if (segs[i + 2] <= t + 30) k = i / 4; else break;
  if (k !== SIM.k && k >= 0) {
    SIM.k = k;
    const w0 = segs[k * 4], w1 = segs[k * 4 + 1], key = A.s + ':' + A.a, els = [];
    for (let w = w0 + 1; w <= w1; w++) document.querySelectorAll(mode === 'text' ? `.tw[data-a="${key}"][data-w="${w}"]` : `.w[data-a="${key}"][data-w="${w}"]`).forEach(e => els.push(e));
    simMark(els);
    simFollow(els[0]);
  }
  requestAnimationFrame(simTick);
}
// إبقاء الكلمة المظللة ظاهرة فوق شريط الأزرار
function simFollow(el) {
  if (!el) { if (mode !== 'text') goToAyah(A.s, A.a, true); else document.querySelector(`.tw[data-a="${A.s}:${A.a}"]`)?.scrollIntoView({ block: 'center' }); return; }
  const r0 = el.getBoundingClientRect(); if (!r0.height) return;
  const sc = mode === 'text' ? tscroller : scroller, r = el.getBoundingClientRect();
  const top = $('header')?.getBoundingClientRect().bottom || 60, bottom = innerHeight - 190;
  // في وضع النص نقفز مباشرة (الأقسام غير المرسومة تغيّر أطوالها فيضطرب التمرير الناعم)
  if (r.top < top + 20 || r.bottom > bottom) sc.scrollBy({ top: r.top - (top + (bottom - top) * 0.35), behavior: mode === 'text' ? 'auto' : 'smooth' });
}

// ---------- تنبيه التثبيت: للمستعمل في المتصفح، في أول الفتح ----------
// الاستخدام الأمثل أن يُثبَّت الموقع على الشاشة الرئيسية أو سطح المكتب؛ نشرح الطريقة بحسب الجهاز،
// ونعرض «ثبّت الآن» إن أتاح المتصفح طلب التثبيت (beforeinstallprompt في كروم وإيدج وأندرويد).
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; const b = $('#instNow'); if (b) b.hidden = false; });
addEventListener('appinstalled', () => { store.set('installDone', true); $('#instOv')?.remove(); });
function installSteps() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return ['افتح الموقع في متصفح سفاري.', 'اضغط زر المشاركة ⬆️ في شريط المتصفح.', 'اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».'];
  if (/SamsungBrowser/.test(ua)) return ['اضغط زر القائمة ☰ أسفل المتصفح.', 'اختر «إضافة صفحة إلى» ثم «الشاشة الرئيسية».'];
  if (/Android/.test(ua)) return ['اضغط زر القائمة ⋮ أعلى المتصفح.', 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 'اضغط «تثبيت» أو «إضافة».'];
  return ['اضغط أيقونة التثبيت في آخر شريط العنوان، أو افتح قائمة المتصفح ⋮.', 'اختر «تثبيت مصحف روض» أو «تثبيت هذا الموقع كتطبيق».', 'يظهر «مصحف روض» بعدها على سطح المكتب وفي قائمة البرامج.'];
}
function showInstall(force) {
  if (isStandalone() || (!force && (store.get('installDone', false) || store.get('installNever', false)))) return false;
  const ov = document.createElement('div'); ov.id = 'instOv';
  ov.innerHTML = `<div class="instCard"><button class="xclose" id="instX" aria-label="إغلاق">✕</button>
    <div class="inst-ic">📲</div>
    <div class="inst-t">تنبيه مهم: ثبّت «مصحف روض» على جهازك</div>
    <div class="inst-p">الاستخدام الأمثل أن تضع «مصحف روض» على الشاشة الرئيسية أو سطح المكتب، فيُفتح كالتطبيق بملء الشاشة دون شريط المتصفح، ويعمل دون إنترنت فيما قرأته.</div>
    <div class="inst-h">طريقة التثبيت من إعدادات المتصفح:</div>
    <ol class="inst-steps">${installSteps().map(t => `<li>${t}</li>`).join('')}</ol>
    <button class="tb fill" id="instNow"${installEvt ? '' : ' hidden'}>ثبّت الآن</button>
    <div class="inst-row"><button class="tb out" id="instLater">لاحقًا</button><button class="tb out" id="instDone">ثبّتُّه، لا تذكّرني</button></div></div>`;
  document.body.appendChild(ov);
  const close = () => { ov.remove(); if (!force) showStartCards(); };
  $('#instX').onclick = close; $('#instLater').onclick = close;
  $('#instDone').onclick = () => { store.set('installNever', true); close(); };
  $('#instNow').onclick = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    const r = await installEvt.userChoice.catch(() => null); installEvt = null;
    if (r && r.outcome === 'accepted') { store.set('installDone', true); close(); }
  };
  return true;
}

// ---------- رابط إكمال الورد (?wird=1) ----------
// ---------- رابط مراجعة الحفظ (?mem=سورة:آية): يفتح المراجعة مباشرة على الآية ----------
// يستعمله تطبيق أندرويد: يفتح هذا الرابط في WebView فيصل القارئ إلى المراجعة بضغطة واحدة.
function openMemLink() {
  const q = new URLSearchParams(location.search);
  const v = q.get('mem');
  if (!v) return false;
  const [s, a] = v.split(':').map(Number);
  if (!(s > 0 && a > 0)) return false;
  history.replaceState(null, '', location.pathname);
  try {
    goToAyah(s, a, true);
    setTimeout(() => { setSelected([s, a]); showMemStart(s, a); }, 700);
  } catch (_) { return false; }
  return true;
}

function openWirdLink() {
  const q = new URLSearchParams(location.search);
  if (!q.has('wird')) return false;
  history.replaceState(null, '', location.pathname); // حتى لا يتكرر عند إعادة التحميل
  if (bookmark) {
    goToAyah(...bookmark, true);
    toast(`علامة الوقوف: ${D.surahs[bookmark[0] - 1]} ${AR(bookmark[1])}`);
    return true;
  }
  const st = wirdStats();
  if (st && st.next) {
    goToPos(st.next - 1);
    toast(`متابعة الورد من صفحة ${AR(st.next)}`);
  }
  return true; // لا علامة ولا خطة: يبقى على آخر موضع قراءة
}

// ---------- بطاقتا الفتح: علامة الوقوف، ومتابعة الورد ----------
function showStartCards() {
  const el = document.createElement('div'); el.id = 'startWrap';
  if (bookmark) {
    const [s, a] = bookmark;
    el.insertAdjacentHTML('beforeend', `<div class="scard" id="bmCard"><div class="bm-head">◆ علامة الوقوف</div>
      <div class="bm-line">سورة ${D.surahs[s - 1]}</div>
      <div class="bm-info"><span>الآية ${AR(a)}</span><span>صفحة ${D.ayahPage.get(s + ':' + a)}</span></div>
      <button class="tb fill" id="bmGo">انتقل إليها</button></div>`);
  }
  const st = wirdStats();
  if (st && st.read < 604) {
    const days = Array.from({ length: 7 }, (_, i) => dayAdd(st.t, -i)).filter(d => d >= st.P.start);
    const todayRead = st.perDay(st.t);
    el.insertAdjacentHTML('beforeend', `<button class="scard" id="wCard"><div class="bm-head">الورد اليومي</div>
      <div class="bm-info"><span>اليوم ${AR(todayRead)} من ${AR(st.target)} صفحة</span></div>
      ${barChart(days, st, 'متابعة الورد', true)}</button>`);
  }
  el.insertAdjacentHTML('beforeend', `<button class="scard" id="tdCard"><div class="bm-head">تدبرات</div>
    <div class="td-feat" id="tdFeat">…</div><div class="td-more">صفحة <span id="tdPage"></span> · اضغط لقراءة كل تدبرات الصفحة</div></button>`);
  el.insertAdjacentHTML('afterbegin', '<button class="xclose" id="startX" aria-label="إغلاق">✕</button>');
  document.body.appendChild(el);
  $('#startX').onclick = closeStartCards;
  const tp = currentLayoutPage() || 1;
  $('#tdPage').textContent = tp;
  tadabbur().then(T => { const f = $('#tdFeat'); if (f) f.textContent = T.pages[tp - 1].f; }).catch(() => {});
  $('#tdCard').onclick = () => showTadabbur(tp);
  if ($('#bmGo')) $('#bmGo').onclick = () => { closeStartCards(); goToAyah(...bookmark, true); };
  if ($('#wCard')) $('#wCard').onclick = () => showWird(); // تبقى البطاقتان بعد الرجوع من الورد
}
function closeStartCards() {
  const el = $('#startWrap'); if (!el) return;
  el.remove(); tipClosedAt = performance.now();
  if (!store.get('hideTips', false)) setTimeout(showTips, 300);
}
// النقر خارج البطاقتين يخفيهما (لا أثناء فتح صفحة الورد)
document.addEventListener('pointerdown', e => {
  const el = $('#startWrap');
  if (el && sheet.hidden && !el.contains(e.target)) closeStartCards();
}, true);

// ---------- تدبرات الصفحة (من فوائد «المختصر في تفسير القرآن الكريم») ----------
const tadabbur = () => json('data/tadabbur.json');
// «تدبر خاص»: تدبرات صاحب التطبيق من تغريداته، كل تدبر عند صفحة آيته
let TX_ = null;
async function tadabburX() { return TX_ ||= json('data/tadabbur_x.json').catch(() => ({ items: [] })); }
// الآيات التي لها «تدبر خاص» يُغمَّق رقمها قليلًا
const TXA = new Set();
let LW_ = null;   // آخر رقم كلمة لكل آية في التخطيط؛ إذا جاء وحده بلا مسافة فهو رقم الآية نزل إلى سطر جديد
function lastW() {
  if (LW_) return LW_; LW_ = new Map();
  for (const pg of D.pages) for (const l of pg) if (l[0] === 't') for (const [s, a, wi] of l[1]) { const k = s + ':' + a; if (!(LW_.get(k) >= wi)) LW_.set(k, wi); }
  return LW_;
}
function loadTXA() { tadabburX().then(X => {
  X.items.forEach(([s, a]) => TXA.add(s + ':' + a));
  document.querySelectorAll('.m, .tm').forEach(e => { if (TXA.has(e.dataset.a)) e.classList.add('mx'); });
  const lw = lastW();
  document.querySelectorAll('.page .w').forEach(e => {
    const k = e.dataset.a; if (TXA.has(k) && +e.dataset.w === lw.get(k) && !/ /.test(e.textContent) && !e.parentElement.querySelector(`.m[data-a="${k}"]`)) e.classList.add('mx');
  });
}); }
const tdQ = t => esc(t).replace(/﴿([^﴾]*)﴾/g, '<span class="tdq">﴿$1﴾</span>').replace(/\n/g, '<br>');
async function showTadabbur(p) {
  if (!p) return;
  const T = await tadabbur(), pg = T.pages[p - 1];
  const X = await tadabburX(), mine = X.items.filter(([s, a]) => D.ayahPage.get(s + ':' + a) === p);
  const tl = D.pages[p - 1].find(l => l[0] === 't'), sName = D.surahs[(tl ? tl[1][0][0] : 1) - 1];
  sheet.style.height = '';
  openSheet(`<div class="small">تدبرات الصفحة</div>
    <div class="title">صفحة ${p} – سورة ${sName}</div><div class="hr"></div>
    ${pg.r.length ? `<div class="tdm-h">من «المختصر في تفسير القرآن الكريم»</div>
    <div class="body td-list">${pg.r.map(t => `<p>${esc(t)}</p>`).join('')}</div>
    <div class="td-src">المصدر: ${esc(T.src)}</div>` : ''}
    ${mine.length ? `<div class="tdx"><div class="tdx-h">تدبر خاص <small>(${AR(mine.length)})</small></div>
      <div class="tdx-note">تأملات خاصة، وليست من «المختصر في تفسير القرآن الكريم».</div>${mine.map(([s, a, d, t]) =>
      `<div class="tdx-i"><div class="tdx-ref">سورة ${D.surahs[s - 1]}، الآية ${AR(a)}${d ? ` <span class="tdx-y">(${AR(d.slice(0, 4))})</span>` : ''}</div><p>${tdQ(t)}</p></div>`).join('')}
</div>` : ''}
    <div class="row"><button class="tbtn" id="tdPrev" ${p > 1 ? '' : 'disabled'}>الصفحة السابقة</button>
      <button class="tbtn" id="tdGo">اذهب إلى الصفحة</button>
      <button class="tbtn" id="tdNext" ${p < 604 ? '' : 'disabled'}>الصفحة التالية</button></div>`);
  $('#tdPrev').onclick = () => showTadabbur(p - 1);
  $('#tdNext').onclick = () => showTadabbur(p + 1);
  $('#tdGo').onclick = () => { closeAll(); closeStartCards(); goToPageAny(p); };
}
// السحب أفقيًّا بإصبع واحدة: نحو اليسار يفتح كتاب «التبيان»، ونحو اليمين يفتح تدبرات الصفحة.
// وفي الكتاب: السحب في أي اتجاه يعيد إلى المصحف.
function onSwipe(el, fn) {
  let sx = 0, sy = 0, st = 0, multi = false;
  el.addEventListener('touchstart', e => { multi = e.touches.length > 1; if (multi) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); }, { passive: true });
  el.addEventListener('touchend', e => {
    if (multi || e.touches.length || !sheet.hidden) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - st < 700 && Math.abs(dx) > 90 && Math.abs(dx) > 2.5 * Math.abs(dy)) fn(dx);
  }, { passive: true });
}
[scroller, tscroller].forEach(el => onSwipe(el, dx => dx < 0 ? openBook() : showTadabbur(currentLayoutPage())));
// سحب إصبع واحدة نحو اليسار على أي نافذة (التدبرات، والتفسير، والمتشابهات…) يغلقها ويعيد إلى المصحف
(() => {
  let sx = 0, sy = 0, st = 0, skip = true;
  sheet.addEventListener('touchstart', e => {
    skip = e.touches.length > 1 || !!e.target.closest('input, select, textarea');
    if (skip) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
  }, { passive: true });
  sheet.addEventListener('touchend', e => {
    if (skip || e.touches.length || sheet.hidden) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - st < 700 && dx < -90 && -dx > 2.5 * Math.abs(dy)) closeAll();
  }, { passive: true });
})();

// ======================= مصحف المتشابهات =======================
// تُلوَّن العبارات المكررة (ثلاث كلمات فأكثر) بلون واحد، وخواتيم الآيات (متشابه الفواصل) بلون آخر.
// النقر على عبارة ملوّنة يفتح مواضعها، مع «اقتراح فك التشابه».
const MUT = { on: false, data: null, words: null, scope: store.get('mutScope', 'all'), pos: store.get('mutPos', 'all') === 'end' ? 'end' : 'all', surah: 0 };
const MUT_POS = { end: 'خواتيم الآيات' };
const mrat = n => n === 2 ? 'مرتين' : n <= 10 ? `${AR(n)} مرات` : `${AR(n)} مرة`;
function mutKind(sp, n) { return sp[1] === n ? 'end' : 'mid'; }
async function mutLoad() {
  MUT.data ||= await json('data/mut.json');
  MUT.books ||= await json('data/mutbooks.json').catch(() => null);
  if (!MUT.words) {
    MUT.words = new Map();
    for (const pg of await json('data/text.json')) for (const [s, a, , t] of pg) {
      const k = t.lastIndexOf(' '), body = k > 0 ? t.slice(0, k) : t;
      MUT.words.set(s + ':' + a, body.split(' ').filter(w => /[ء-يٱ]/.test(w)));
    }
  }
}
function mutVisible(s, sp, n) {
  if (MUT.scope === 'surah' && s !== MUT.surah) return false;
  return MUT.pos !== 'end' || mutKind(sp, n) === 'end';
}
function mutPaint(root) {
  if (!MUT.data) return;
  root.querySelectorAll('.w, .tw').forEach(el => {
    const k = el.dataset.a, w = +el.dataset.w, spans = MUT.data.sp[k];
    el.classList.remove('mu', 'mu-end', 'mu-mid', 'mu-a', 'mu-z');
    if (!spans) return;
    const n = MUT.words.get(k)?.length || 0, s = +k.split(':')[0];
    const i = spans.findIndex(sp => w >= sp[0] && w <= sp[1]);
    if (i < 0 || !mutVisible(s, spans[i], n)) return;
    const sp = spans[i];
    el.classList.add('mu', 'mu-' + mutKind(sp, n));
    if (w === sp[0]) el.classList.add('mu-a'); if (w === sp[1]) el.classList.add('mu-z');
    el.dataset.mi = i;
  });
}
function mutClear() { document.querySelectorAll('.mu').forEach(el => el.classList.remove('mu', 'mu-end', 'mu-mid', 'mu-a', 'mu-z')); }
function mutRepaint() { mutClear(); for (const el of rendered.values()) mutPaint(el); if (TX.built) mutPaint(tpagesEl); }
async function mutEnter(r) {
  if (MEM.on) return;
  try { await mutLoad(); } catch (_) { toast('تعذّر تحميل بيانات المتشابهات'); return; }
  setRunning(false);
  MUT.on = true; MUT.surah = r ? r[0] : 1;
  document.body.classList.add('mut'); $('#mutBar').hidden = false; mutBarText();
  mutRepaint();
  toast('انقر على أي عبارة ملوّنة لترى مواضعها');
}
$('#mutBack').onclick = () => { if (MUT.back) showMutAt(...MUT.back); };
function mutExit() { $('#mutBack').hidden = true; MUT.on = false; document.body.classList.remove('mut'); $('#mutBar').hidden = true; mutClear(); }
function mutBarText() {
  $('#mutScope').textContent = (MUT.scope === 'surah' ? 'سورة ' + D.surahs[MUT.surah - 1] : 'المصحف كله') +
    (MUT.pos === 'all' ? '' : ' · ' + MUT_POS[MUT.pos]);
}
function showMutSettings() {
  const opt = (name, v, t) => `<button class="mchip${MUT[name] === v ? ' on' : ''}" data-${name}="${v}">${t}</button>`;
  openSheet(`<div class="title">إعدادات مصحف المتشابهات</div><div class="hr"></div>
    <div class="mlabel">النطاق</div><div class="mchips">${opt('scope', 'all', 'المصحف كله')}${opt('scope', 'surah', 'سورة ' + D.surahs[MUT.surah - 1])}</div>
    <div class="mlabel">ما يُلوَّن</div><div class="mchips">${opt('pos', 'all', 'كل المتشابهات')}${opt('pos', 'end', 'خواتيم الآيات فقط')}</div>
    <div class="mlabel">الألوان</div>
    <div class="mlegend"><span><i class="mu-mid"></i>عبارة متشابهة</span><span><i class="mu-end"></i>خاتمة آية متشابهة</span></div>
    <div class="note">العبارة الملوّنة ثلاث كلمات فأكثر تكررت بلفظها في موضع آخر من المصحف.</div>`);
  sheet.querySelectorAll('[data-scope],[data-pos]').forEach(b => b.onclick = () => {
    if (b.dataset.scope) { MUT.scope = b.dataset.scope; store.set('mutScope', MUT.scope); }
    if (b.dataset.pos) { MUT.pos = b.dataset.pos; store.set('mutPos', MUT.pos); }
    mutBarText(); mutRepaint(); showMutSettings();
  });
}
// نص الآية مع إبراز كلمات العبارة [i..j]
function mutAyahHTML(s, a, i, j, cut) {
  const ws = MUT.words.get(s + ':' + a) || [];
  let from = 0, to = ws.length;
  if (cut && ws.length > 14) { from = Math.max(0, i - 5); to = Math.min(ws.length, j + 5); }
  return (from > 0 ? '… ' : '') + ws.slice(from, to).map((w, k) => {
    const n = from + k + 1; return n >= i && n <= j ? `<b>${esc(w)}</b>` : esc(w);
  }).join(' ') + (to < ws.length ? ' …' : ` <span class="mnum">﴿${AR(a)}﴾</span>`);
}
// فك التشابه: الكلمة قبل العبارة وكلمتان بعدها في كل موضع، ويُبرز ما ينفرد به الموضع
const mnorm = w => w.replace(/[^ء-يٱ]/g, '').replace(/[ً-ٟ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
function mutHint(ph, pi) {
  const n = ph[1], rows = ph[2].map(([s, a, w]) => {
    const ws = MUT.words.get(s + ':' + a) || [];
    return { s, a, before: ws[w - 2] || '', after: ws.slice(w - 1 + n, w + 1 + n) };
  });
  const cnt = f => { const m = new Map(); rows.forEach(r => { const k = f(r); m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const cb = cnt(r => mnorm(r.before)), ca = cnt(r => mnorm(r.after[0] || ''));
  const mark = (w, c) => !w ? '<span class="mnone">— لا شيء —</span>' : c === 1 ? `<b class="muniq">${esc(w)}</b>` : esc(w);
  const lines = rows.map(r => {
    const ub = cb.get(mnorm(r.before)) === 1, ua = ca.get(mnorm(r.after[0] || '')) === 1;
    const q = t => `«<span class="mq">${esc(t)}</span>»`;
    const say = ua ? `بعدها ${q(r.after.join(' '))}` : ub ? `قبلها ${q(r.before)}` : (r.after.length ? `بعدها ${q(r.after.join(' '))}` : 'وهي آخر الآية');
    return `<div class="mhrow"><div class="mhsur">${D.surahs[r.s - 1]} ${AR(r.a)}</div>
      <div class="mhtxt">${mark(r.before, cb.get(mnorm(r.before)))} <span class="mhph">${esc(ph[0])}</span> ${r.after.length ? mark(r.after[0], ca.get(mnorm(r.after[0]))) + (r.after[1] ? ' ' + esc(r.after[1]) : '') : '<span class="mnone">(آخر الآية)</span>'}</div>
      <div class="mhsay">في ${D.surahs[r.s - 1]}: ${say}</div></div>`;
  }).join('');
  // من كتب أهل العلم في المتشابه: مسائلهم في هذه المواضع، كل كتاب في قسم يُفتح ويُطوى
  const K = MUT.books, kid = (K && K.pk[pi]) || [];   // المسائل التي تتكلم عن هذه العبارة نفسها
  const kar = kid.length ? `<div class="mlabel" style="margin-top:10px">من كتب أهل العلم في المتشابه</div>` + K.b.map(([name, author], bi) => {
    const es = kid.filter(i => K.e[i][0] === bi); if (!es.length) return '';
    return `<details class="mkar"><summary>«${esc(name)}» – ${esc(author)} <small>(${AR(es.length)})</small></summary>${
      es.map(i => `<p>${esc(K.e[i][1]).replace(/﴿(.*?)﴾/g, '<span class="mq">﴿$1﴾</span>')}</p>`).join('')}</details>`;
  }).join('') : '';
  return `<div class="mhint"><div class="mlabel">مقترح فك التشابه</div>${lines}<div class="note">ترتيب المواضع على ترتيب المصحف، والكلمة المبرزة هي ما ينفرد به الموضع عن غيره. هذا المقترح محسوب آليًّا من النص.</div>${kar}</div>`;
}
// نص للمشاركة: العبارة ومواضعها وما يفرّق بينها
function mutShareText(ph) {
  const n = ph[1], rows = ph[2].map(([s, a, w]) => {
    const ws = MUT.words.get(s + ':' + a) || [];
    return `• ${D.surahs[s - 1]} ${AR(a)}: ${ws[w - 2] ? ws[w - 2] + ' ' : ''}[${ph[0]}]${ws[w - 1 + n] ? ' ' + ws.slice(w - 1 + n, w + 1 + n).join(' ') + ' …' : ' (آخر الآية)'}`;
  });
  return `من المتشابهات في القرآن الكريم:\n﴿${ph[0]}﴾\nتتكرر ${mrat(ph[2].length)}:\n${rows.join('\n')}\n\nفك التشابه: انتبه إلى الكلمة التي قبل العبارة والتي بعدها في كل موضع.\n\nمن تطبيق «مصحف روض»: ${location.origin + location.pathname}`;
}
async function mutShare(ph) {
  const text = mutShareText(ph);
  try { if (navigator.share) { await navigator.share({ title: 'المتشابهات', text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('نُسخ النص، فألصقه حيث شئت'); } catch (_) { toast('تعذّرت المشاركة'); }
}
function showMut(el, pick, tab) { const [s, a] = ref(el); showMutAt(s, a, +el.dataset.mi, pick, tab); }
function showMutAt(s, a, i, pick, tab) {
  $('#mutBack').hidden = true;
  const sp = MUT.data.sp[s + ':' + a][i];
  const pi = pick ?? sp[2], ph = MUT.data.ph[pi], sim = MUT.data.sim[s + ':' + a] || [];
  tab ||= 'exact';
  const groups = [[sp[2], 'العبارة كاملة'], ...sp[3].map(x => [x[2], ''])];
  const occ = ph[2].map(([os, oa, ow]) => {
    const cur = os === s && oa === a;
    return `<div class="mocc${cur ? ' cur' : ''}"><div class="mhead"><span class="msur">سورة ${D.surahs[os - 1]}</span><span class="mano">الآية ${AR(oa)}</span>${cur ? '<span class="mcur">الموضع الحالي</span>' : ''}</div>
      <div class="mtxt">${mutAyahHTML(os, oa, ow, ow + ph[1] - 1, true)}</div>
      ${cur ? '' : `<button class="mgo" data-go="${os}:${oa}">اذهب إليها ←</button>`}</div>`;
  }).join('');
  const simH = sim.map(([os, oa]) => `<div class="mocc"><div class="mhead"><span class="msur">سورة ${D.surahs[os - 1]}</span><span class="mano">الآية ${AR(oa)}</span></div>
      <div class="mtxt">${mutAyahHTML(os, oa, 0, -1, false)}</div><button class="mgo" data-go="${os}:${oa}">اذهب إليها ←</button></div>`).join('');
  sheet.style.height = '';
  openSheet(`<div class="small">مصحف المتشابهات</div>
    <div class="mphrase">${esc(ph[0])}</div>
    <div class="mcount">تتكرر في المصحف كله ${mrat(ph[2].length)} <button class="mshare" id="mutShare">مشاركة ↗</button></div>
    ${groups.length > 1 ? `<div class="mlabel">عبارات داخلها أكثر تكرارًا</div><div class="mchips">${groups.map(([g, t]) =>
      `<button class="mchip${g === pi ? ' on' : ''}" data-ph="${g}">${esc(t || MUT.data.ph[g][0])} <small>${AR(MUT.data.ph[g][2].length)}</small></button>`).join('')}</div>` : ''}
    <div class="mtabs"><button data-tab="exact" class="${tab === 'exact' ? 'on' : ''}">المطابق ${AR(ph[2].length)}</button>
      <button data-tab="sim" class="${tab === 'sim' ? 'on' : ''}" ${sim.length ? '' : 'disabled'}>آيات مشابهة ${AR(sim.length)}</button>
      <button data-tab="hint" class="${tab === 'hint' ? 'on' : ''}">فك التشابه</button></div>
    <div class="mlist">${tab === 'exact' ? occ : tab === 'sim' ? simH + '<div class="note">الآيات المشابهة من قاعدة بيانات المتشابهات المفتوحة المبنية على عمل القارئ إدريس العاصم رحمه الله.</div>' : mutHint(ph, pi)}</div>`);
  $('#mutShare').onclick = () => mutShare(ph);
  sheet.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => showMutAt(s, a, i, +b.dataset.ph, tab));
  sheet.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showMutAt(s, a, i, pi, b.dataset.tab));
  sheet.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
    const [gs, ga] = b.dataset.go.split(':').map(Number);
    closeAll(); closeStartCards?.();
    if (MUT.scope === 'surah' && gs !== MUT.surah) { MUT.surah = gs; mutBarText(); mutRepaint(); }
    goToAyah(gs, ga, true);
    // زر يعيد إلى قائمة المواضع نفسها
    MUT.back = [s, a, i, pi, tab]; $('#mutBack').hidden = false;
    setTimeout(() => forAyah(gs, ga, e => { e.classList.add('mflash'); setTimeout(() => e.classList.remove('mflash'), 2200); }), 450);
  });
}
$('#mutX').onclick = mutExit;
$('#mutSet').onclick = showMutSettings;

// ======================= كتاب «التبيان في آداب حملة القرآن» للنووي =======================
// نص متصل مشكول، مضبوط السطور بالكشيدة (التطويل) لا بتوسيع المسافات.
const BOOK = { open: false, data: null, width: 0, fs: 0 };
const bkScroll = $('#bkScroll'), bkText = $('#bkText');
// الحروف التي تتصل بما بعدها، فيجوز مدّ الوصل بعدها
const JOIN = new Set('بتثجحخسشصضطظعغفقكلمنهيئىـ');
const MARK = /[ؐ-ًؚ-ٰٟۖ-ۭ]/;
const BASE = /[ء-يٱ]/;
// مواضع المد في الكلمة: بعد حرف متصل وحركاته، وقبله حرف آخر بعده. الأولى آخر وصلة في الكلمة.
function kashidaSlots(w) {
  const slots = [];
  for (let i = 0; i < w.length; i++) {
    if (!JOIN.has(w[i])) continue;
    let j = i + 1; while (j < w.length && MARK.test(w[j])) j++;
    if (j >= w.length || !BASE.test(w[j])) continue;
    if (w[i] === 'ل' && 'اأإآٱ'.includes(w[j])) continue;   // لا تُفك «لا»
    slots.push(j);
  }
  return slots.reverse();
}
function layoutBook() {
  const d = BOOK.data; if (!d) return;
  const cs = getComputedStyle(bkText);
  const W = bkText.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  const fs = parseFloat(cs.fontSize);
  if (W === BOOK.width && fs === BOOK.fs && bkText.childElementCount) return;
  const keep = bookPos();
  BOOK.width = W; BOOK.fs = fs;
  const ctx = (BOOK.ctx ||= document.createElement('canvas').getContext('2d'));
  ctx.font = `400 ${fs}px Markazi`;
  const cache = new Map(), mw = t => { let v = cache.get(t); if (v === undefined) { v = ctx.measureText(t).width; cache.set(t, v); } return v; };
  const sp = mw(' '), tw = mw('ـ');
  const out = [`<div class="bh" style="font-size:1.35em">${esc(d.title)}</div><div class="bmeta">${esc(d.author)}<br>${esc(d.src)}</div>`];
  d.blocks.forEach(([type, text], bi) => {
    if (type === 'h') { out.push(`<div class="bh" data-b="${bi}">${esc(text)}</div>`); return; }
    const words = text.split(' ').filter(Boolean), lines = [];
    let line = [], width = 0;
    for (const w of words) {
      const ww = mw(w);
      if (line.length && width + sp + ww > W) { lines.push([line, width]); line = []; width = 0; }
      width += (line.length ? sp : 0) + ww; line.push(w);
    }
    if (line.length) lines.push([line, width]);
    const html = lines.map(([ws, wd], li) => {
      if (li === lines.length - 1) return `<span class="bl last">${esc(ws.join(' '))}</span>`;
      let k = Math.floor((W - wd) / tw);
      const slots = ws.map(kashidaSlots), add = ws.map(() => 0);
      // يوزَّع المد على الكلمات بالتناوب: وصلة واحدة لكل كلمة، ثم أكثر عند الحاجة
      const order = ws.map((_, i) => i).filter(i => slots[i].length);
      for (let round = 0; k > 0 && order.length; round++) {
        let any = false;
        for (const i of order) { if (k <= 0) break; if (round < 12) { add[i]++; k--; any = true; } }
        if (!any) break;
      }
      const res = ws.map((w, i) => {
        if (!add[i]) return w;
        // ثلثا المد في آخر وصلة، وثلثه في التي قبلها
        const sl = slots[i], per = sl.map(() => 0), two = sl.length > 1 ? Math.floor(add[i] / 3) : 0;
        per[0] = add[i] - two; if (two) per[1] = two;
        let r = w;
        sl.map((pos, si) => [pos, per[si]]).sort((a, b) => b[0] - a[0]).forEach(([pos, n]) => { if (n) r = r.slice(0, pos) + 'ـ'.repeat(n) + r.slice(pos); });
        return r;
      });
      return `<span class="bl">${esc(res.join(' '))}</span>`;
    }).join('');
    out.push(`<p class="bp" data-b="${bi}">${html}</p>`);
  });
  bkText.innerHTML = out.join('');
  bookGo(keep);
}
// موضع القراءة: رقم الفقرة ونسبة ما قُرئ منها
function bookPos() {
  const top = bkScroll.getBoundingClientRect().top + 4;
  for (const el of bkText.querySelectorAll('[data-b]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > top) return { b: +el.dataset.b, f: Math.max(0, (top - r.top) / (r.height || 1)) };
  }
  return store.get('bookPos', { b: 0, f: 0 });
}
function bookGo(p) {
  if (!p) return;
  const el = bkText.querySelector(`[data-b="${p.b}"]`);
  if (!el) { bkScroll.scrollTop = 0; return; }
  bkScroll.scrollTop += el.getBoundingClientRect().top - bkScroll.getBoundingClientRect().top + p.f * el.offsetHeight - 4;
}
function bookPct() {
  const m = bkScroll.scrollHeight - bkScroll.clientHeight;
  $('#bkPct').textContent = AR(Math.round(m > 0 ? 100 * bkScroll.scrollTop / m : 0)) + '٪';
}
let bkSaveT = 0;
bkScroll.addEventListener('scroll', () => {
  bookPct();
  clearTimeout(bkSaveT); bkSaveT = setTimeout(() => { if (BOOK.open) store.set('bookPos', bookPos()); }, 400);
}, { passive: true });
async function openBook() {
  if (BOOK.open || SIM.on || MEM.on) return;
  setRunning(false); auto.shown = false; paintAuto();
  try { BOOK.data ||= await json('data/tibyan.json'); } catch (_) { toast('تعذّر تحميل الكتاب، تحقق من الاتصال'); return; }
  BOOK.open = true; $('#book').hidden = false;
  try { await document.fonts.load('24px Markazi', 'بِسْمِ'); } catch (_) {}
  BOOK.width = 0; layoutBook();
  bookGo(store.get('bookPos', { b: 0, f: 0 })); bookPct();
}
function closeBook() {
  if (!BOOK.open) return;
  store.set('bookPos', bookPos());
  setRunning(false); auto.shown = false; paintAuto();
  BOOK.open = false; $('#book').hidden = true;
}
$('#bkX').onclick = closeBook;
onSwipe(bkScroll, closeBook);
// النقر على الكتاب يشغّل التمرير التلقائي ويوقفه، كالمصحف
{
  let x = 0, y = 0, moved = false;
  bkScroll.addEventListener('pointerdown', e => { x = e.clientX; y = e.clientY; moved = false; });
  bkScroll.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) moved = true; });
  bkScroll.addEventListener('pointerup', () => { if (!moved && !window.getSelection().toString()) onSingleTap(); });
}
addEventListener('resize', () => { if (BOOK.open) { clearTimeout(BOOK.rt); BOOK.rt = setTimeout(layoutBook, 200); } });

// ---------- التلميحات: بطاقة واحدة لكل تلميح ----------
let tipClosedAt = 0;
function closeTip(never) {
  const el = $('#tip'); if (!el) return;
  if (never) store.set('hideTips', true);
  store.set('tipIdx', (tipIdx + 1) % TIPS.length); // في المرة القادمة يبدأ بالتلميح التالي
  el.remove(); tipClosedAt = performance.now();
}
// النقر في أي مكان خارج بطاقة التلميح يغلقها (ولا يشغّل التمرير)
document.addEventListener('pointerdown', e => {
  const el = $('#tip'); if (el && !el.contains(e.target)) closeTip(false);
}, true);
const TIPS = [
  'انقر على الصفحة لتشغيل التمرير التلقائي، وانقر مرة أخرى لإيقافه. وزرّا + و − الأحمران لضبط سرعته.',
  'اضغط ضغطة مطوّلة على أي آية لتظهر قائمة فيها: التلاوة بأصوات عدد من القراء، وتفسير السعدي.',
  'زر «نص» أعلى الشاشة يعرض القرآن نصًّا بخط المصحف يلتف مع الشاشة، وتكبّره وتصغّره بإصبعين.',
  'الإعدادات: زر الترس ⚙ بجانب العدسة أعلى الشاشة يجمع الإعدادات كلها: عرض التلميحات، والتعريف بمصحف روض، وصور المصحف أو الخط، ومقاس النظر، ومؤشر جودة الحفظ، وملء الشاشة.',
  'انقر نقرتين على أي كلمة ليظهر معناها من كتاب «السراج في بيان غريب القرآن» للخضيري.',
  'في نافذة التلاوة اضغط «☆ افتراضي» أمام اسم القارئ، فإذا طلبت التلاوة من القائمة بدأ التشغيل بصوته مباشرة.',
'مراجعة الحفظ: اضغط مطوّلًا على آية واختر «مراجعة الحفظ»، فتُخفى الكلمات وتتلو من حفظك، ويكشف التطبيق الكلمة المبدّلة والمتروكة والزائدة، ثم يعطيك تقييمًا. وزر «أعد الآية» يعيد الآية التي أنت فيها، و«من البداية» يعيد المقطع كله. وتجد «مؤشر جودة الحفظ» في الإعدادات (⚙ أعلى الشاشة).',
    'اضغط زر الميكروفون أعلى الشاشة وقل: «سورة النور» للانتقال إلى السورة، أو «ابحث الصبر» للبحث في الكلمات، أو «صفحة ١٠٠»، أو «الجزء ٣». والضغطة المطولة عليه تشغّل الاستماع الدائم: قل «مصحف روض» ثم الأمر، مثل «مصحف روض سورة آل عمران».',
  'اضغط ضغطة مطوّلة على رقم الآية لتضع علامة الوقوف، فتتلوّن الآية وتعرف أين انتهيت. والضغطة نفسها تزيلها.',
  'انقر اسم السورة أعلى الشاشة لفهرس السور، وفيه الانتقال إلى علامة الوقوف، ورقم الصفحة للانتقال إلى صفحة، والجزء لقائمة الأجزاء.',
  'الورد: اضغط ضغطة مطوّلة على أي آية واختر «الورد»، فتحدد مدة ختمتك، ويتابع التطبيق قراءتك ويعطيك تقارير يومية وكل ٣ أيام وأسبوعية.',
  'اضغط رمز العدسة أعلى الشاشة للبحث في القرآن بكلمة أو عبارة، أو برقم صفحة أو جزء مثل «صفحة ٢٥٥» أو «الجزء ١٠»، ثم اختر النتيجة لتنتقل إليها.',
  'اضغط ضغطة مطوّلة على أي آية واختر «نسخ» لتحدد ما تريد نسخه منها، أو انسخ الآية كاملة مع اسم السورة ورقم الآية.',
  'في التلاوة اختر «تكرار الآية» ليعيدها القارئ مرتين أو أكثر أو بلا حد. ومع «متابعة الآيات التالية» تتكرر كل آية ثم ينتقل إلى ما بعدها.',
  'عند كل فتح تظهر بطاقة علامة الوقوف، و«انتقل إليها» يأخذك إليها. وتحتها بطاقة الورد اليومي، اضغطها لتفتح متابعة الورد. والنقر خارج البطاقتين يخفيهما.',
  'في رسم الورد: الأحمر دون ثلثي هدفك اليومي، والبرتقالي ثلثاه، والأخضر الهدف كاملًا. وإذا أتممت ورد اليوم ظهر لك تاج يومض.',
  'في أسفل صفحة الورد عدّاد للأحرف التي قرأتها من بداية الورد، وكل عشرة آلاف حرف يظهر تاج الوقار ومعه «اللهم تقبّل».',
  'تبقى الشاشة مضاءة ما دمت تقرأ في المصحف.',
  'المطابقة: في التلاوة اختر القارئ والسرعة ثم اضغط «مطابقة»، فتُظلَّل كل كلمة وقت تلاوتها. وفي أسفل الصفحة أزرار: كلمة سابقة وآية سابقة وإيقاف وآية تالية وكلمة تالية، و✕ لإنهائها.',
  'صفحات المصحف صور من مصحف المدينة النبوية (طبعة ١٤٤١هـ) بلا إطار وبخلفية بيج فاتحة. ومن الإعدادات (⚙) يمكنك التبديل بين «صور مصحف المدينة ١٤٤١» و«الخط».',
  'مقاس النظر: من الإعدادات (⚙) اختر «👓 مقاس النظر» ورقم نظارتك (١ إلى ٣)، فيُعرض المصحف نصًّا بخط أكبر وأثقل يريح عينك.',
  'للخروج السريع من أي شاشة: اضغط ضغطة مطوّلة على رقم الصفحة في الأعلى ثم «خروج»، أو اسحب بإصبعين على الصفحة يمينًا أو يسارًا (إذا كان التطبيق مثبتًا على الشاشة الرئيسية).',
  'في كل نافذة علامة ✕ في أعلاها تغلقها وتعيدك إلى المصحف.',
  'بعد وضع علامة الوقوف يظهر فوق الآية زر «خروج» صغير لبضع ثوانٍ، اضغطه لتغلق التطبيق (إذا كان مثبتًا على الشاشة الرئيسية).',
  'تدبرات: اسحب إصبعك على الصفحة نحو اليمين لتظهر تدبرات الصفحة التي تقرؤها، أو اختر «تدبرات» من الضغطة المطوّلة على الآية. وتظهر لك بطاقة تدبرات عند كل فتح.',
  'مصحف المتشابهات: اضغط مطوّلًا على آية واختر «مصحف المتشابهات»، فتُلوَّن العبارات المكررة في القرآن، وخواتيم الآيات المتشابهة بلون آخر. انقر على عبارة ملوّنة لترى مواضعها وتذهب إليها، ثم زر «رجوع إلى المواضع» يعيدك إلى القائمة، وجرّب «فك التشابه» ففيه مقترح يبيّن ما يفرّق بين المواضع، ثم كلام أهل العلم في المتشابه: السخاوي والكرماني وابن جماعة والإسكافي وابن الزبير، وزر «مشاركة» يرسلها لغيرك. وزر ⚙ في شريطه يختار النطاق، أو خواتيم الآيات وحدها، و✕ يعيدك إلى المصحف.',
  'لإغلاق أي نافذة قراءة (التدبرات، والتفسير، وفك التشابه…) والعودة إلى المصحف: اسحب إصبعك عليها نحو اليسار.',
  'تعريف بمصحف روض: من الإعدادات (⚙) اضغط «ℹ️ تعريف بمصحف روض» لتقرأ شرحًا لشاشات التطبيق ووظائفه وطريقة استعماله.',
  'تدبر خاص: في نافذة التدبرات قسم «تدبر خاص» فيه تدبرات صاحب التطبيق من تغريداته، كل تدبر عند صفحة آيته. والآية التي لها تدبر خاص يكون رقمها أغمق قليلًا.',
  'كتاب «التبيان في آداب حملة القرآن» للنووي: اسحب إصبعك على صفحة المصحف نحو اليسار ليُفتح الكتاب مشكولًا متصلًا، وانقر عليه لتشغيل التمرير التلقائي حتى آخره. ويحفظ التطبيق موضع قراءتك، والسحب أو ✕ يعيدك إلى المصحف.',
  'التثبيت: الاستخدام الأمثل أن تثبّت «مصحف روض» على الشاشة الرئيسية أو سطح المكتب من قائمة المتصفح («إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق»)، فيُفتح كالتطبيق ويعمل بلا إنترنت فيما قرأته. وطريقة ذلك لجهازك في الإعدادات (⚙): «📲 تثبيت مصحف روض».',
  'إضاءة الصفحة: انقر على اللمبة الصفراء بجانب رقم الصفحة في الشريط العلوي، فيظهر شريط عرضي تضبط به إضاءة صفحات المصحف، و✕ يغلقه. ويُحفظ اختيارك.',
  'ألوان صفحات المصحف: من الإعدادات (⚙) اضغط «🎨 ألوان صفحات المصحف»، فتختار ألوانًا جاهزة للخلفية والخط، أو تختار بنفسك لون الخلفية ولون الخط من «مخصص» أو من دائرة الألوان ودرجاتها. وتتلوّن بها الصفحات بالخط ووضع النص وصور المصحف.',
  'الخصوصية: «مصحف روض» لا يطلب حسابًا ولا يحفظ عنك شيئًا عنده؛ ورْدك وعلامتك وسجل حفظك في جهازك وحده. وتفصيل ذلك في ⚙ الإعدادات ← «سياسة الخصوصية»، وفيه ما يخرج من جهازك ومتى: التلاوات، ومراجعة الحفظ، والأوامر الصوتية، وعدّاد الزيارات.',
  'مشاركة الآية: اضغط مطوّلًا على الآية ثم «مشاركة»، فتخرج بطاقة بألوان المصحف فيها الآية وعزوها واسم الموقع. واختر «مربّعة» للواتساب والمجموعات، أو «قصة» لحالة الواتساب وسناب شات. ومعها زر لنسخ النص مع رابط يفتح على الآية نفسها.',
  'أثر التسميع: كلّما أخطأتَ في كلمة أثناء مراجعة الحفظ بقيت عليها علامة صفراء كأنك علّمتها بقلم، فتعرف مواضع ضعفك حين تقرأ. وكلّما سمّعتها صحيحة خفّ لونها حتى يزول. وتتحكم فيه من ⚙ الإعدادات ← «أثر التسميع».',
];
let tipIdx = store.get('tipIdx', 0) % TIPS.length;
function showTips() {
  let el = $('#tip');
  if (!el) {
    el = document.createElement('div'); el.id = 'tip';
    el.innerHTML = `<div class="tip-head">
        <svg class="bulb" viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2zM9 20h6v1a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"/></svg>
        <b>تلميح</b><span class="badge">جديد</span><span class="count"></span>
        <button class="xclose" data-t="ok" aria-label="إغلاق">✕</button></div>
      <div class="tip-text"></div>
      <div class="tip-btns">
        <button class="tb out" data-t="never">لا تظهر التلميحات</button>
        <span style="flex:1"></span>
        <button class="tb out" data-t="next">التالي</button>
        <button class="tb fill" data-t="ok">فهمت</button>
      </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const t = e.target.closest('button')?.dataset.t; if (!t) return;
      if (t === 'next') { tipIdx = (tipIdx + 1) % TIPS.length; paint(); return; }
      closeTip(t === 'never');
    });
  }
  const paint = () => {
    el.querySelector('.count').textContent = `تلميح ${AR(tipIdx + 1)} من ${AR(TIPS.length)}`;
    el.querySelector('.tip-text').textContent = TIPS[tipIdx];
  };
  paint();
}

// ---------- البحث في القرآن ----------
// يطابق ما يكتبه المستخدم بالإملاء الحديث على الرسم العثماني: تُحذف الحركات وتوحَّد الهمزات،
// ثم يُقارن «هيكل» الكلمة دون حروف المد (ا و ي) حتى تُوجد «الصلاة» في «الصلوة» و«الكتاب» في «الكتب».
const normAr = t => t.replace(/ (?=[\u0670\u0640])/g, '')
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640\u2060]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه').replace(/ء/g, '')
  .replace(/[^\u0621-\u064A ]/g, '').replace(/\s+/g, ' ').trim();
const skel = t => t.replace(/[اوي]/g, '');
let SI = null; // فهرس البحث
function searchIndex() {
  if (SI) return SI;
  const m = new Map();
  D.pages.forEach((lines, pi) => lines.forEach(l => {
    if (l[0] !== 't') return;
    for (const w of l[1]) {
      const k = w[0] + ':' + w[1];
      if (!m.has(k)) m.set(k, { s: w[0], a: w[1], p: pi + 1, words: [] });
      m.get(k).words.push(w[4]);
    }
  }));
  SI = [...m.values()].map(x => {
    const n = x.words.map(normAr), k = n.map(skel);
    return { ...x, n, k, nj: ' ' + n.join(' ') + ' ', kj: ' ' + k.join(' ') + ' ' };
  });
  return SI;
}
function runSearch(q) {
  const qn = normAr(q); if (qn.replace(/ /g, '').length < 2) return { list: [], qn };
  const qk = skel(qn).trim();
  const exact = [], loose = [];
  for (const x of searchIndex()) {
    if (x.nj.includes(qn)) exact.push(x);
    else if (qk && x.kj.includes(qk)) loose.push(x);
  }
  return { list: exact.concat(loose), qn, qk };
}
// البحث عن صفحة أو جزء: «460» أو «صفحة 460» أو «الجزء 5» أو «الجزء الخامس»
function specialResults(q) {
  const t = q.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
  const num = (t.match(/\d+/) || [])[0], n = num ? +num : 0;
  const wantPage = /صفح|^ص\s*\d/.test(t), wantJuz = /جز/.test(t);
  const out = [];
  const pageItem = p => {
    const [s, a] = lineRef(p, 0);
    return { kind: 'page', n: p, title: `صفحة ${p}`, sub: `سورة ${D.surahs[s - 1]}، تبدأ بالآية ${AR(a)}` };
  };
  const juzItem = j => ({ kind: 'juz', n: j, title: `الجزء ${JUZ_NAMES[j - 1]}`, sub: `يبدأ بسورة ${D.surahs[JUZ[j - 1][0] - 1]}، الآية ${AR(JUZ[j - 1][1])}` });
  if (n) {
    if (!wantJuz && n >= 1 && n <= 604) out.push(pageItem(n));
    if (!wantPage && n >= 1 && n <= 30) out.push(juzItem(n));
  } else if (wantJuz) {
    // اسم الجزء بالحروف
    const qn = normAr(t).replace(/^(ال)?جز[ءي]?\s*/, '');
    if (qn) JUZ_NAMES.forEach((nm, i) => { if (normAr(nm).startsWith(qn) || normAr(nm) === qn) out.push(juzItem(i + 1)); });
  }
  return out;
}
function highlightWords(x, qn, qk) {
  const toks = qn.split(' ').filter(Boolean), kt = toks.map(skel);
  return x.words.map((w, i) => {
    const hit = toks.some((t, j) => x.n[i].includes(t) || (kt[j] && x.k[i].includes(kt[j])));
    const shown = w.replace(/[\u06D6-\u06DC\u06DE-\u06ED]/g, ''); // علامات الوقف لا يعرضها خط المركزي
    return hit ? `<mark>${esc(shown)}</mark>` : esc(shown);
  }).join(' ');
}
$('#hSearch').onclick = () => {
  sheet.style.height = '88vh';
  openSheet(`<div class="title">البحث في القرآن</div>
    <div class="sbox"><input class="inp" id="sq" type="search" placeholder="اكتب كلمة أو عبارة" autocomplete="off"></div>
    <div class="scount" id="scount"></div>
    <div class="list" id="slist"></div>`);
  const inp = $('#sq'); let t = 0;
  inp.value = store.get('lastSearch', '');
  const go = () => {
    const special = specialResults(inp.value);
    const { list, qn, qk } = runSearch(inp.value);
    store.set('lastSearch', inp.value);
    $('#scount').textContent = qn.length < 2 && !special.length ? '' : list.length ? `${AR(list.length)} نتيجة` : (special.length ? '' : 'لا نتائج');
    $('#slist').innerHTML = special.map(x => `<button class="sres special" data-kind="${x.kind}" data-n="${x.n}"><div class="sref">${x.title}</div><div class="stext">${x.sub}</div></button>`).join('') +
      list.slice(0, 300).map(x =>
      `<button class="sres" data-s="${x.s}" data-a="${x.a}" data-p="${x.p}"><div class="sref">سورة ${D.surahs[x.s - 1]}، الآية ${AR(x.a)} – صفحة ${AR(x.p)}</div><div class="stext">${highlightWords(x, qn, qk)}</div></button>`).join('') +
      (list.length > 300 ? `<div class="scount" style="text-align:center;padding:10px">تُعرض أول ٣٠٠ نتيجة؛ زد كلمات البحث لتضييقها</div>` : '');
  };
  inp.oninput = () => { clearTimeout(t); t = setTimeout(go, 200); };
  if (inp.value) go();
  $('#slist').onclick = e => {
    const b = e.target.closest('.sres'); if (!b) return;
    if (b.dataset.kind === 'page') { closeAll(); goToPageAny(+b.dataset.n); return; }
    if (b.dataset.kind === 'juz') { closeAll(); goToAyah(...JUZ[+b.dataset.n - 1]); return; }
    const s = +b.dataset.s, a = +b.dataset.a, p = +b.dataset.p;
    closeAll(); goToAyah(s, a, true);
    setTimeout(() => { setSelected([s, a]); const el = cur().querySelector(`[data-a="${s}:${a}"]`); if (el) el.scrollIntoView({ block: 'center' }); }, 120);
  };
  setTimeout(() => inp.focus(), 50);
};

// ======================= مراجعة الحفظ =======================
// محرك Tilawa (مفتوح المصدر: الشيفرة MIT، والنموذج CC BY 4.0) يستمع للتلاوة على الجهاز نفسه،
// ويتتبّع الكلمة، وينبّه على الكلمة المبدّلة والمتروكة والزائدة والمقطع المتخطّى. الصوت لا يغادر الجهاز.
const MEM = { on: false, s: 0, from: 0, to: 0, keys: [], idx: new Map(), text: new Map(), upto: -1, marks: new Map(),
  errs: new Map(), gaps: [], peek: false, tilawa: null, session: null, mic: null, done: false };
const MEM_CLS = { wrong_word: 'mwrong', omitted_word: 'momit', added_word: 'madd', skipped_passage: 'mskip' };
const MEM_NAME = { wrong_word: 'كلمة مبدّلة', omitted_word: 'كلمة متروكة', added_word: 'زيادة', skipped_passage: 'مقطع متخطّى' };
const MEM_W = { wrong_word: 1, omitted_word: 1, added_word: 0.5, skipped_passage: 3 };
// العدد مع المعدود: ١ خطأ، ٢ خطآن، ٣–١٠ أخطاء، وما فوقها خطأ
const arCount = (n, one, two, few) => n === 1 ? `${one} واحد` : n === 2 ? two : n <= 10 ? `${AR(n)} ${few}` : `${AR(n)} ${one}`;
let wordsByAyah = null;
function ayahWords(s, a) {
  if (!wordsByAyah) {
    wordsByAyah = new Map();
    for (const pg of D.pages) for (const l of pg) if (l[0] === 't') for (const w of l[1]) {
      const k = w[0] + ':' + w[1]; if (!wordsByAyah.has(k)) wordsByAyah.set(k, []);
      const arr = wordsByAyah.get(k); if (!arr.some(x => x[0] === w[2])) arr.push([w[2], w[4] || '']);
    }
    for (const arr of wordsByAyah.values()) arr.sort((x, y) => x[0] - y[0]);
  }
  return wordsByAyah.get(s + ':' + a) || [];
}
const memKey = (s, a, w) => `${s}:${a}:${w}`;
function memEls(root, s, a) { return root.querySelectorAll(`${mode === 'text' ? '.tw' : '.w'}[data-a="${s}:${a}"]`); }
// يطبّق الإخفاء والعلامات على الكلمات المرسومة (الصفحات تُرسم وتُحذف مع التمرير)
function memPaint(root = document) {
  if (!MEM.on && !MEM.marks.size) return;
  for (let a = MEM.from; a <= MEM.to; a++) for (const el of memEls(root, MEM.s, a)) {
    const k = memKey(MEM.s, a, +el.dataset.w), i = MEM.idx.get(k);
    el.classList.toggle('mhide', MEM.on && !MEM.peek && i != null && i > MEM.upto && !MEM.marks.has(k));
    el.classList.toggle('mpeek', MEM.on && MEM.peek && i != null && i > MEM.upto);
    for (const c of Object.values(MEM_CLS)) el.classList.toggle(c, MEM.marks.get(k) === c);
  }
}
function memFont(on) {
  if (!!MEM.font === on || !SCAN || !store.get('scan', true) || mode === 'text') { if (!on) MEM.font = false; return; }
  MEM.font = on; const pos = currentPos(); layout(); goToPos(pos); onScroll();
}
function memClear() {
  memFont(false);
  document.querySelectorAll('.mhide,.mpeek,.mwrong,.momit,.madd,.mskip').forEach(el => el.classList.remove('mhide', 'mpeek', 'mwrong', 'momit', 'madd', 'mskip'));
  MEM.marks.clear();
  spotPaint();   // أثر التسميع يبقى بعد زوال علامات الجلسة
}
function memEl(k) {
  const [s, a, w] = k.split(':');
  return document.querySelector(`${mode === 'text' ? '.tw' : '.w'}[data-a="${s}:${a}"][data-w="${w}"]`);
}

// نافذة البدء: اختيار مقدار المراجعة
function showMemStart(s, a) {
  setSelected(null);
  const p = D.ayahPage.get(s + ':' + a);
  let pageEnd = a; while (pageEnd < D.counts[s - 1] && D.ayahPage.get(s + ':' + (pageEnd + 1)) === p) pageEnd++;
  const surahEnd = D.counts[s - 1];
  sheet.style.height = '';
  openSheet(`<div class="small">مراجعة الحفظ</div>
    <div class="title">سورة ${D.surahs[s - 1]}، من الآية ${AR(a)}</div>
    <div class="small" style="margin:6px 0 10px">تُخفى الكلمات، فاتلُ من حفظك، وتظهر كل كلمة بعد أن تقرأها. الخطأ يظهر بالأحمر، والكلمة المتروكة بالبرتقالي. يعمل المحرك على جهازك ولا يُرسل صوتك إلى أي مكان.</div>
    <button class="bmrow" data-to="${pageEnd}">📄 إلى آخر الصفحة (${pageEnd === a ? 'آية واحدة' : pageEnd - a === 1 ? 'آيتان' : AR(pageEnd - a + 1) + (pageEnd - a + 1 > 10 ? ' آية' : ' آيات')})</button>
    ${surahEnd > pageEnd ? `<button class="bmrow" data-to="${Math.min(surahEnd, a + 19)}">📖 ${surahEnd - a + 1 > 20 ? 'عشرون آية' : 'إلى آخر السورة'} (حتى الآية ${AR(Math.min(surahEnd, a + 19))})</button>` : ''}
    ${surahEnd > a + 19 ? `<button class="bmrow" data-to="${surahEnd}">📚 إلى آخر السورة (حتى الآية ${AR(surahEnd)})</button>` : ''}
    <button class="bmrow" id="memStats" style="background:#F4EFE3;color:#6B4E16">📈 مؤشر جودة الحفظ</button>
    <div class="small" style="margin-top:8px">أول مرة يُنزَّل نموذج التعرّف (نحو ٢٥ إلى ٦٨ ميغابايت) ثم يعمل دون اتصال. لا يفحص التجويد والنطق بعد.</div>`);
  sheet.querySelectorAll('[data-to]').forEach(b => b.onclick = () => {
    const prepared = MEM_LIB?.prepareMicrophone?.();   // يُفتح الميكروفون داخل النقرة نفسها (يشترطه سفاري)
    startMem(s, a, +b.dataset.to, prepared);
  });
  $('#memStats').onclick = showMemStats;
  if (!MEM_LIB) loadMemLib();   // تحميل المحرك مسبقًا أثناء الاختيار
}
let MEM_LIB = null, memLibP = null;
function loadMemLib() { return memLibP ??= import('./vendor/tilawa.mjs').then(m => (MEM_LIB = m)); }

async function startMem(s, from, to, prepared) {
  closeAll(); if (auto.running) setRunning(false);
  memClear(); memFont(true);
  Object.assign(MEM, { on: true, s, from, to, keys: [], upto: -1, errs: new Map(), gaps: [], peek: false, done: false, session: null, mic: null });
  MEM.idx = new Map(); MEM.text = new Map();
  for (let a = from; a <= to; a++) for (const [w, t] of ayahWords(s, a)) { const k = memKey(s, a, w); MEM.idx.set(k, MEM.keys.length); MEM.keys.push(k); MEM.text.set(k, t); }
  goToAyah(s, from, true);
  memBar(); memStatus('يجهّز محرك المراجعة…');
  document.body.classList.add('memming');
  setTimeout(() => memPaint(), 60);
  try {
    await loadMemLib();
    if (!MEM.tilawa) MEM.tilawa = await MEM_LIB.createTilawa({
      onProgress: p => { if (MEM.on) memStatus(p.fromCache ? 'يجهّز محرك المراجعة…' : `تنزيل نموذج المراجعة (مرة واحدة): ${AR(Math.round(p.fraction * 100))}٪`); }
    });
    if (!MEM.on) { prepared?.release?.(); return; }
    await memListen(from, prepared);
  } catch (e) {
    prepared?.release?.();
    const why = e?.reason === 'denied' ? 'اسمح للمتصفح باستعمال الميكروفون، ثم أعد المحاولة.'
      : e?.reason === 'insecure-context' ? 'الميكروفون يحتاج اتصالًا آمنًا.'
      : e?.reason === 'unavailable' ? 'لم أجد ميكروفونًا في هذا الجهاز.'
      : 'تعذّر تشغيل محرك المراجعة. تأكد من الاتصال بالإنترنت لأول مرة، ثم أعد المحاولة.';
    memStatus(why); console.error(e);
  }
}
// جلسة استماع من آية معيّنة إلى آخر المقطع
async function memListen(fromAyah, prepared) {
  const session = MEM.tilawa.startMemorization({ surah: MEM.s, fromAyah, toAyah: MEM.to }, { confirm: { after: 'next-word' } });
  MEM.session = session;
  MEM.unsub = session.subscribe(memEvent);
  MEM.mic = await MEM.tilawa.listen(session, prepared ? { prepared } : {});
  memStatus(fromAyah === MEM.from ? 'ابدأ التلاوة من حفظك…' : `أعد تلاوة الآية ${AR(fromAyah)}…`);
}
// «أعد الآية»: تُخفى الآية الحالية وما بعدها وتُمحى أخطاؤها، وتبدأ جلسة جديدة منها. «من البداية»: المقطع كله.
async function memRestart(whole) {
  if (!MEM.on || !MEM.tilawa) return;
  const prepared = MEM_LIB?.prepareMicrophone?.();   // داخل النقرة نفسها
  const curKey = MEM.keys[Math.max(0, MEM.upto)], ayah = whole ? MEM.from : +curKey.split(':')[1];
  const cut = MEM.idx.get(memKey(MEM.s, ayah, ayahWords(MEM.s, ayah)[0]?.[0] ?? 1)) ?? 0;
  try { MEM.unsub?.(); } catch (_) {}
  const m = MEM.mic, old = MEM.session; MEM.mic = null; MEM.session = null;
  try { if (m) await m.stop(); } catch (_) {}
  try { old?.dispose(); } catch (_) {}
  for (const [id, e] of MEM.errs) if ((MEM.idx.get(memKey(e.location.surah, e.location.ayah, e.location.word)) ?? 0) >= cut) MEM.errs.delete(id);
  for (const k of [...MEM.marks.keys()]) if ((MEM.idx.get(k) ?? 0) >= cut) MEM.marks.delete(k);
  MEM.gaps = MEM.gaps.filter(([a]) => a < cut);
  MEM.upto = cut - 1;
  memPaint(); memCount(); simFollow(memEl(MEM.keys[cut]));
  try { await memListen(ayah, prepared); } catch (e) { prepared?.release?.(); memStatus('تعذّر تشغيل الميكروفون، أعد المحاولة.'); }
}
function memEvent(e) {
  if (!MEM.on) return;
  if (e.type === 'position' && e.observed?.[0] && (e.state === 'locked' || e.state === 'acquiring')) {
    const w = e.observed[0].word, i = MEM.idx.get(memKey(w.surah, w.ayah, w.word));
    // قفزة فوق كلمات: تُحفظ لتُعلَّم كلها إن أكّد المحرك أنها مقطع متخطّى
    if (i != null && i > MEM.upto) { if (i > MEM.upto + 1) MEM.gaps.push([MEM.upto + 1, i - 1]); MEM.upto = i; memPaint(); simFollow(memEl(MEM.keys[i])); }
  }
  if (e.type === 'checker') {
    const k = memKey(e.location.surah, e.location.ayah, e.location.word);
    if (e.state === 'confirmed') memConfirm(e, k);
    else if (e.state === 'resolved' || e.state === 'uncertain') {
      if (MEM.errs.delete(e.id) && ![...MEM.errs.values()].some(x => memKey(x.location.surah, x.location.ayah, x.location.word) === k)) MEM.marks.delete(k);
    }
    memPaint();
  }
  memCount();
}
function memSkipRange(k) {
  const i = MEM.idx.get(k); if (i == null) return [i, i];
  const g = MEM.gaps.find(([a, b]) => a <= i && i <= b) || MEM.gaps.find(([a]) => a === i + 1);
  return g ? [Math.min(g[0], i), g[1]] : [i, i];
}
function memConfirm(e, k) {
  if (e.errorClass === 'skipped_passage') {
    const [a, b] = memSkipRange(k); e.span = a == null ? 1 : b - a + 1;
    if (a != null) for (let j = a; j <= b; j++) MEM.marks.set(MEM.keys[j], 'mskip');
  } else MEM.marks.set(k, MEM_CLS[e.errorClass] || 'mwrong');
  MEM.errs.set(e.id, e);
}
function memBar() {
  let bar = $('#memBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'memBar';
    bar.innerHTML = `<div class="simTop"><span class="mtitle">مراجعة الحفظ</span><button data-m="x" class="sx" aria-label="إلغاء المراجعة">✕</button></div>
      <div class="mstat" id="memStatus"></div><div class="mcount" id="memCount"></div>
      <div class="mbtns"><button data-m="ayah" class="tbtn">↻ أعد الآية</button><button data-m="restart" class="tbtn">⟲ من البداية</button></div>
      <div class="mbtns"><button data-m="peek" class="tbtn">👁 إظهار الكلمات</button><button data-m="end" class="tbtn mainb">إنهاء وعرض النتيجة</button></div>`;
    document.body.appendChild(bar);
    bar.onclick = e => { const b = e.target.closest('button'); if (b) memCmd(b.dataset.m); };
  }
  bar.hidden = false; memCount();
}
const memStatus = t => { const el = $('#memStatus'); if (el) el.textContent = t; };
function memCount() {
  const el = $('#memCount'); if (!el) return;
  const n = MEM.upto + 1, er = MEM.errs.size;
  el.textContent = `${AR(n)} من ${AR(MEM.keys.length)} كلمة · ${er ? arCount(er, 'خطأ', 'خطآن', 'أخطاء') : 'لا أخطاء'}`;
  if (n) memStatus('أستمع…');
}
async function memCmd(c) {
  if (c === 'ayah' || c === 'restart') return memRestart(c === 'restart');
  if (c === 'peek') { MEM.peek = !MEM.peek; $('#memBar [data-m="peek"]').textContent = MEM.peek ? '🙈 إخفاء الكلمات' : '👁 إظهار الكلمات'; memPaint(); return; }
  if (c === 'x') { await memStop(); memClear(); return; }
  if (c === 'end') {
    memStatus('يراجع آخر ما قرأت…');
    await memStop(true);
    memReport();
  }
}
async function memStop(keep) {
  const m = MEM.mic, s = MEM.session; MEM.mic = null;
  if (!keep) try { MEM.unsub?.(); } catch (_) {}
  try { if (m) await m.stop(); else if (s) await s.end(); } catch (_) {}
  // أحداث النهاية قد تؤكد أخطاء مفتوحة
  if (keep && s) for (const e of s.mistakes()) if (!MEM.errs.has(e.id)) memConfirm(e, memKey(e.location.surah, e.location.ayah, e.location.word));
  try { s?.dispose(); } catch (_) {}
  MEM.session = null; MEM.on = false;
  $('#memBar') && ($('#memBar').hidden = true); document.body.classList.remove('memming');
  memPaint();
  if (!keep) { MEM.errs.clear(); }
}

// التقييم: نسبة الكلمات السليمة مما قرأ، مع وزن لكل نوع خطأ
function memScore(words, errs) {
  // المقطع المتخطّى يُحسب بعدد كلماته
  const w = errs.reduce((t, e) => t + (e.errorClass === 'skipped_passage' ? (e.span || 3) : (MEM_W[e.errorClass] ?? 1)), 0);
  return words ? Math.max(0, Math.round(100 * (1 - w / words))) : 0;
}
const memGrade = s => s >= 95 ? ['ممتاز', '#2F8A6E'] : s >= 85 ? ['جيد جدًا', '#5C9A3A'] : s >= 70 ? ['جيد', '#E08A2E'] : ['يحتاج مراجعة', '#C2564C'];
function memReport() {
  const errs = [...MEM.errs.values()].sort((x, y) => (MEM.idx.get(memKey(x.location.surah, x.location.ayah, x.location.word)) ?? 0) - (MEM.idx.get(memKey(y.location.surah, y.location.ayah, y.location.word)) ?? 0));
  const words = MEM.upto + 1;
  if (words < 3) { memClear(); toast('لم يُسمع ما يكفي للتقييم'); return; }
  spotCommit(errs);   // تثبيت أثر التسميع: يشتدّ عند الخطأ ويخفّ عند الإصابة
  const score = memScore(words, errs), [g, col] = memGrade(score);
  const by = {}; for (const e of errs) by[e.errorClass] = (by[e.errorClass] || 0) + 1;
  const log = store.get('memLog', []);
  log.push({ d: new Date().toISOString(), s: MEM.s, from: MEM.from, to: MEM.to, words, total: MEM.keys.length, score, by,
    errs: errs.map(e => [e.errorClass, e.location.ayah, e.location.word]) });
  store.set('memLog', log.slice(-400));
  const s = MEM.s;
  sheet.style.height = '';
  openSheet(`<div class="small">نتيجة مراجعة الحفظ</div>
    <div class="title">سورة ${D.surahs[s - 1]}: الآيات ${AR(MEM.from)}–${AR(MEM.to)}</div>
    <div class="mscore" style="--c:${col}"><b>${AR(score)}٪</b><span>${g}</span></div>
    <div class="small" style="text-align:center">${AR(words)} من ${AR(MEM.keys.length)} كلمة · ${errs.length ? Object.entries(by).map(([k, n]) => `${MEM_NAME[k]}: ${AR(n)}`).join(' · ') : 'بلا أخطاء، بارك الله فيك'}</div>
    ${errs.length ? `<div class="list" style="margin-top:8px">${errs.map(e => {
      const k = memKey(e.location.surah, e.location.ayah, e.location.word);
      return `<button class="item" data-k="${k}"><span class="mdot ${MEM_CLS[e.errorClass]}"></span>«${esc(MEM.text.get(k) || '')}» — ${MEM_NAME[e.errorClass]}${e.errorClass === 'skipped_passage' && e.span > 1 ? ` (${AR(e.span)} كلمة)` : ''}<span class="p">الآية ${AR(e.location.ayah)}</span></button>`;
    }).join('')}</div>` : ''}
    <div class="row" style="margin-top:10px"><button class="tbtn" id="memAgain">إعادة المراجعة</button><button class="tbtn" id="memStats2">📈 مؤشر جودة الحفظ</button></div>
    <div class="small" style="margin-top:8px;opacity:.7">محرك المراجعة: Tilawa (مفتوح المصدر، tilawa.dev)</div>`);
  const range = [MEM.s, MEM.from, MEM.to];
  sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const [ss, a] = b.dataset.k.split(':').map(Number); sheet.hidden = true; $('#veil').hidden = true;
    goToAyah(ss, a, true); setTimeout(() => simFollow(memEl(b.dataset.k)), 150);
  });
  $('#memAgain').onclick = () => { memClear(); showMemStart(range[0], range[1]); };
  $('#memStats2').onclick = () => { memClear(); showMemStats(); };
  sheet.addEventListener('click', e => { if (e.target.closest('.xclose')) memClear(); }, { once: true, capture: true });
}

// مؤشر جودة الحفظ: آخر تقييم لكل سورة، ومنحنى آخر المراجعات، ومواضع الخطأ المتكررة
function showMemStats() {
  const log = store.get('memLog', []);
  sheet.style.height = '';
  if (!log.length) { openSheet(`<div class="title">مؤشر جودة الحفظ</div><div class="small" style="margin-top:8px">لا توجد مراجعات بعد. اضغط مطوّلًا على آية واختر «مراجعة الحفظ».</div>`); return; }
  const bySurah = new Map();
  for (const r of log) { if (!bySurah.has(r.s)) bySurah.set(r.s, []); bySurah.get(r.s).push(r); }
  // جودة السورة: متوسط آخر ثلاث مراجعات، والأحدث أثقل وزنًا
  const q = rs => { const t = rs.slice(-3); let a = 0, w = 0; t.forEach((r, i) => { a += r.score * (i + 1); w += i + 1; }); return Math.round(a / w); };
  let tot = 0, tw = 0; const rows = [];
  for (const [s, rs] of [...bySurah].sort((x, y) => x[0] - y[0])) {
    const v = q(rs), words = rs[rs.length - 1].words; tot += v * words; tw += words;
    const prev = rs.length > 1 ? rs[rs.length - 2].score : null, last = rs[rs.length - 1].score;
    rows.push({ s, v, n: rs.length, trend: prev == null ? '' : last > prev ? '↑' : last < prev ? '↓' : '=' });
  }
  const all = Math.round(tot / tw), [g, col] = memGrade(all);
  const last = log.slice(-14);
  const W0 = 320, H0 = 110, bw = W0 / Math.max(last.length, 7);
  let chart = `<svg viewBox="0 0 ${W0} ${H0}" class="wchart" role="img" aria-label="آخر المراجعات">`;
  [70, 85].forEach(t => chart += `<line x1="0" x2="${W0}" y1="${H0 - 16 - (H0 - 26) * t / 100}" y2="${H0 - 16 - (H0 - 26) * t / 100}" stroke="#bbb" stroke-dasharray="3 3"/>`);
  last.forEach((r, i) => {
    const h = (H0 - 26) * r.score / 100, x = W0 - (i + 1) * bw;
    chart += `<rect x="${x + 3}" y="${H0 - 16 - h}" width="${bw - 6}" height="${h}" rx="3" fill="${memGrade(r.score)[1]}"/>`;
    chart += `<text x="${x + bw / 2}" y="${H0 - 3}" text-anchor="middle" class="wd">${AR(r.score)}</text>`;
  });
  chart += '</svg>';
  // أكثر الكلمات خطأً
  const weak = new Map();
  for (const r of log) for (const [, a, w] of r.errs || []) { const k = memKey(r.s, a, w); weak.set(k, (weak.get(k) || 0) + 1); }
  const top = [...weak].filter(x => x[1] > 1).sort((x, y) => y[1] - x[1]).slice(0, 8);
  openSheet(`<div class="small">مؤشر جودة الحفظ</div>
    <div class="mscore" style="--c:${col}"><b>${AR(all)}٪</b><span>${g}</span></div>
    <div class="small" style="text-align:center">${log.length === 1 ? 'مراجعة واحدة' : log.length === 2 ? 'مراجعتان' : AR(log.length) + (log.length <= 10 ? ' مراجعات' : ' مراجعة')} في ${bySurah.size === 1 ? 'سورة واحدة' : bySurah.size === 2 ? 'سورتين' : AR(bySurah.size) + (bySurah.size <= 10 ? ' سور' : ' سورة')}</div>
    <div class="small" style="margin-top:8px;color:var(--ink)">آخر المراجعات (الأحدث يمينًا)</div>${chart}
    <div class="list">${rows.map(r => `<button class="item" data-s="${r.s}"><span class="mbar"><i style="width:${r.v}%;background:${memGrade(r.v)[1]}"></i></span>سورة ${D.surahs[r.s - 1]}<span class="p">${AR(r.v)}٪ ${r.trend} · ${r.n === 1 ? 'مراجعة' : r.n === 2 ? 'مراجعتان' : AR(r.n) + (r.n <= 10 ? ' مراجعات' : ' مراجعة')}</span></button>`).join('')}</div>
    ${top.length ? `<div class="small" style="margin-top:8px;color:var(--ink)">مواضع يتكرر فيها الخطأ</div><div class="list">${top.map(([k, n]) => {
      const [s, a, w] = k.split(':').map(Number), t = (ayahWords(s, a).find(x => x[0] === w) || [0, ''])[1];
      return `<button class="item" data-go="${s}:${a}">«${esc(t)}»<span class="p">${D.surahs[s - 1]} ${AR(a)} · ${n === 2 ? 'مرتان' : AR(n) + (n <= 10 ? ' مرات' : ' مرة')}</span></button>`;
    }).join('')}</div>` : ''}`);
  sheet.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s = +b.dataset.s; closeAll(); goToAyah(s, 1); });
  sheet.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const [s, a] = b.dataset.go.split(':').map(Number); closeAll(); goToAyah(s, a, true); });
}

// ---------- الأوامر الصوتية ----------
// يقول القارئ «مصحف روض» ثم اسم السورة أو «صفحة ١٠٠» أو «الجزء ٣» أو كلمات من القرآن.
// نقرة على زر الميكروفون: استماع لأمر واحد. ضغطة مطولة: استماع دائم ينتظر كلمة «مصحف روض».
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const VNUM = { 'واحد': 1, 'احد': 1, 'اثنين': 2, 'اثنان': 2, 'ثلاث': 3, 'ثلاثه': 3, 'اربع': 4, 'اربعه': 4, 'خمس': 5, 'خمسه': 5, 'ست': 6, 'سته': 6,
  'سبع': 7, 'سبعه': 7, 'ثمان': 8, 'ثماني': 8, 'ثمانيه': 8, 'تسع': 9, 'تسعه': 9, 'عشر': 10, 'عشره': 10, 'عشرين': 20, 'ثلاثين': 30, 'اربعين': 40,
  'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'ثمانين': 80, 'تسعين': 90, 'ميه': 100, 'مائه': 100, 'ماه': 100, 'مئه': 100, 'ميتين': 200, 'مئتين': 200, 'مائتين': 200,
  'الاول': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7, 'الثامن': 8, 'التاسع': 9, 'العاشر': 10 };
function voiceNumber(t) {
  const d = t.replace(/[٠-٩]/g, x => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)).match(/\d+/);
  if (d) return +d[0];
  let n = 0, any = false;
  for (let w of normAr(t).split(' ')) {
    w = w.replace(/^و/, '');
    const h = w.match(/^(ثلاث|اربع|خمس|ست|سبع|ثمان|تسع)(ميه|مائه|مئه)$/);
    if (h) { n += VNUM[h[1]] * 100; any = true; continue; }
    if (w === 'عشر' && n && n < 10) { n += 10; any = true; continue; }
    if (VNUM[w] != null) { n += VNUM[w]; any = true; }
  }
  return any ? n : 0;
}
const vnorm = t => normAr(t).replace(/^(سوره|سورة)\s+/, '').split(' ').map(w => w.replace(/^ال(?=..)/, '')).join('');
function voiceSurah(t, exact = false) {
  const q = vnorm(t); if (q.length < 2) return 0;
  let best = 0, bestD = 99;
  D.surahs.forEach((nm, i) => {
    const k = vnorm(nm); const d = k === q ? 0 : lev(k, q);
    if (d < bestD) { bestD = d; best = i + 1; }
  });
  return bestD <= (exact ? 0 : Math.max(1, Math.floor(vnorm(D.surahs[best - 1]).length / 4))) ? best : 0;
}
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
// ينفّذ الأمر، ويرجع true إن فهمه
function voiceCommand(raw, needWake) {
  let t = raw.trim();
  const w = t.match(/(^|\s)(ال)?مصحف روض\s*/);
  if (needWake && !w) return false;
  if (w) t = t.slice(w.index + w[0].length).trim();
  if (!t) return false;
  const n = normAr(t);
  if (/^(ال)?(صفح|ص\b)/.test(n)) {
    const p = voiceNumber(t.replace(/^\S+/, ''));
    if (p >= 1 && p <= 604) { closeAll(); goToPageAny(p); toast(`صفحة ${AR(p)}`); return true; }
  }
  if (/^(ال)?جز/.test(n)) {
    const j = voiceNumber(t.replace(/^\S+/, ''));
    if (j >= 1 && j <= 30) { closeAll(); goToAyah(...JUZ[j - 1]); toast(`الجزء ${JUZ_NAMES[j - 1]}`); return true; }
  }
  // «ابحث …» أو «كلمة …»: بحث في كلمات القرآن
  const f = t.match(/^(ابحث|إبحث|بحث|البحث|كلمه|كلمة|كلمات)\s+(عن\s+)?/);
  if (f) return voiceFind(t.slice(f[0].length));
  // «سورة …»: انتقال إلى السورة وحدها
  if (/^سور[ةه]\s/.test(t)) {
    const s = voiceSurah(t);
    if (s) { closeAll(); goToAyah(s, 1); toast(`سورة ${D.surahs[s - 1]}`); } else toast(`لم أجد سورة باسم: ${t.replace(/^سور[ةه]\s+/, '')}`);
    return true;
  }
  // الاسم وحده: سورة إن طابق اسمها تمامًا، وإلا بحث في الكلمات
  const s = voiceSurah(t, true);
  if (s) { closeAll(); goToAyah(s, 1); toast(`سورة ${D.surahs[s - 1]}`); return true; }
  return voiceFind(t);
}
function voiceFind(q) {
  q = q.trim(); if (!q) return false;
  store.set('lastSearch', q); closeAll(); $('#hSearch').click(); toast(`بحث في الكلمات: ${q}`);
  return true;
}
const VOICE = { rec: null, always: false, busy: false };
function voiceStart(always) {
  if (!SR) return;
  voiceStop();
  const r = new SR(); VOICE.rec = r; VOICE.always = always;
  r.lang = 'ar-SA'; r.interimResults = false; r.continuous = always; r.maxAlternatives = 3;
  r.onresult = e => {
    const res = e.results[e.results.length - 1]; if (!res.isFinal) return;
    const alts = [...res].map(x => x.transcript);
    if (!always) voiceStop();
    if (!alts.some(a => voiceCommand(a, always)) && !always) toast(`لم أفهم: ${alts[0]}`);
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { VOICE.always = false; toast('اسمح للمتصفح باستعمال الميكروفون'); }
  };
  r.onend = () => {
    if (VOICE.always && VOICE.rec === r) { setTimeout(() => { if (VOICE.always && VOICE.rec === r) try { r.start(); } catch (_) {} }, 300); return; }
    if (VOICE.rec === r) voiceStop();
  };
  try { r.start(); } catch (_) {}
  $('#hMic').classList.add(always ? 'always' : 'on');
  toast(always ? 'الاستماع الدائم: قل «مصحف روض» ثم «سورة …» أو «ابحث …» أو «صفحة …»' : 'تكلّم: «سورة …» أو «ابحث …» أو «صفحة …» أو «الجزء …»');
}
function voiceStop() {
  const r = VOICE.rec; VOICE.rec = null; VOICE.always = false;
  if (r) try { r.abort(); } catch (_) {}
  $('#hMic').classList.remove('on', 'always');
}
if (SR) {
  const mic = $('#hMic'); mic.hidden = false; let lt = 0, longDone = false;
  mic.addEventListener('pointerdown', () => { longDone = false; lt = setTimeout(() => { longDone = true; VOICE.always ? (voiceStop(), toast('أُوقف الاستماع الدائم')) : voiceStart(true); }, 600); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => mic.addEventListener(ev, () => clearTimeout(lt)));
  mic.addEventListener('click', () => { if (longDone) return; VOICE.rec ? voiceStop() : voiceStart(false); });
  mic.addEventListener('contextmenu', e => e.preventDefault());
}

// ---------- مقاس النظر: تهيئة القراءة لمن يحتاج نظارة قراءة ----------
// لا تصحح الشاشة النظر، لكن الخط الأكبر والأثقل يريح العين ويسمح بإبعاد الجوال.
// يكبر خط وضع النص ربعًا لكل درجة، ويثقل الحرف بحسب الدرجة.
const VISION = [0, 1, 1.5, 2, 2.5, 2.75, 3], TBASE = 26;
const visionLabel = v => v ? AR(String(v).replace('.', '٫')) : 'بلا';
function applyVision(v, resize) {
  document.documentElement.style.setProperty('--vstroke', (v * 0.011).toFixed(4) + 'em');
  if (resize) tsize(Math.round(TBASE * (1 + 0.25 * v)));
}
applyVision(store.get('vision', 0), false);
function showVision() {
  const cur = store.get('vision', 0);
  sheet.style.height = '';
  openSheet(`<div class="title">مقاس النظر</div>
    <div class="small">اختر مقاس نظارة القراءة، فيُعرض المصحف نصًّا بخط أكبر وأثقل يريح عينك. لا يغني عن النظارة، لكنه يجعل القراءة أريح بدونها، ويمكنك إبعاد الجوال قليلًا.</div>
    <div class="vgrid">${VISION.map(v => `<button class="tbtn ${v === cur ? 'on' : ''}" data-v="${v}">${visionLabel(v)}</button>`).join('')}</div>`);
  sheet.querySelector('.vgrid').onclick = async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const v = +b.dataset.v; store.set('vision', v); closeAll();
    applyVision(v, true);
    if (v && mode !== 'text') await setMode('text');
    toast(v ? `مقاس النظر ${visionLabel(v)}: خط أكبر وأثقل` : 'أُعيد الخط إلى حجمه المعتاد');
  };
}

// السحب بإصبعين يمينًا أو يسارًا على صفحة المصحف يخرج من التطبيق
[scroller, tscroller].forEach(el => {
  let two = null, last = null;
  const avg = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  el.addEventListener('touchstart', e => { if (e.touches.length === 2) { two = avg(e.touches); last = two; } else if (e.touches.length > 2) two = null; }, { passive: true });
  el.addEventListener('touchmove', e => { if (two && e.touches.length === 2) last = avg(e.touches); }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!two || e.touches.length) return;
    const dx = last.x - two.x, dy = last.y - two.y; two = null;
    if (sheet.hidden && Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy)) exitApp();
  }, { passive: true });
});

// ضغطة مطوّلة على رقم الصفحة في الأعلى: زر «خروج» تحته
// (بأحداث اللمس مباشرة؛ لأن المتصفح في الجوال يلغي أحداث المؤشر عند الضغط المطوّل)
{
  const hp = $('#hPage'); let t = 0, fired = false;
  const start = () => { fired = false; clearTimeout(t); t = setTimeout(() => { fired = true; showExitPop(hp, true); }, 550); };
  const stop = () => clearTimeout(t);
  hp.addEventListener('touchstart', start, { passive: true });
  hp.addEventListener('touchend', e => { stop(); if (fired) e.preventDefault(); });
  hp.addEventListener('touchmove', stop, { passive: true });
  hp.addEventListener('touchcancel', stop);
  hp.addEventListener('mousedown', start); hp.addEventListener('mouseup', stop); hp.addEventListener('mouseleave', stop);
  hp.addEventListener('contextmenu', e => e.preventDefault());
  hp.addEventListener('click', e => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
}

// ---------- تعريف بمصحف روض (النص نفسه في أندرويد: ABOUT في Sheets.kt) ----------
const ABOUT = [
 [
  "ما «مصحف روض»؟",
  [
   "«مصحف روض» مصحف لقراءة القرآن الكريم بتمرير عمودي متصل، تنساب فيه الصفحات بعضها تحت بعض كما تُقرأ صفحة طويلة واحدة، بلا تقليب ولا انقطاع. ومعه أدوات تعين على التلاوة والتدبر والحفظ والمراجعة، كلها في متناول اليد دون أن تزاحم المصحف.",
   "وله نسختان متكافئتان: تطبيق لأندرويد، وموقع يعمل في المتصفح، فيهما الميزات نفسها.",
   "https://aszs111.github.io/quran-web/",
   "ومن يستعمل الموقع فالأمثل أن يثبّته على الشاشة الرئيسية أو سطح المكتب من قائمة المتصفح («إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق»)، فيُفتح كالتطبيق بملء الشاشة ويعمل دون إنترنت فيما قرأه. وتظهر طريقة ذلك في أول الفتح، وفي الإعدادات (⚙)."
  ]
 ],
 [
  "الشاشة الرئيسية: المصحف",
  [
   "صفحات مصحف المدينة النبوية (٦٠٤ صفحة) متتابعة، ولكل صفحة ظل خفيف على جهة الكعب كما في المصحف الورقي: الصفحة الفردية يمنى وظلها على يسارها، والزوجية يسرى وظلها على يمينها.",
   "وتُعرض الصفحات بأحد شكلين: صور مصحف المدينة طبعة ١٤٤١هـ، أو الخط المرسوم بخطوط مجمع الملك فهد. وتحت الصور طبقة كلمات شفافة، فتعمل الميزات كلها فوق الصورة كما تعمل على الخط.",
   "وفي أعلى الشاشة شريط فيه اسم السورة ورقم الصفحة والجزء: انقر اسم السورة لفهرس السور، ورقم الصفحة للانتقال إلى صفحة، والجزء لقائمة الأجزاء. وفيه زر «نص» للتبديل إلى وضع النص.",
   "وفي الشريط نفسه زر العدسة للبحث في القرآن بكلمة أو عبارة أو برقم صفحة أو جزء، وزر الترس ⚙ للإعدادات، وزر الميكروفون للأوامر الصوتية، كأن تقول: «سورة النور» أو «ابحث الصبر» أو «صفحة ١٠٠» أو «الجزء ٣».",
   "وعند كل فتح تظهر في وسط الشاشة بطاقات البداية: علامة الوقوف لتعود إلى حيث انتهيت، والورد برسم بياني صغير، وتدبر الصفحة. وتبقى الشاشة مضاءة ما دمت تقرأ."
  ]
 ],
 [
  "وضع «نص»",
  [
   "يُعرض القرآن فيه نصًّا متصلًا بخط حفص يلتف مع عرض الشاشة، فيناسب الشاشات الصغيرة ومن يريد خطًّا أكبر. يُكبَّر ويُصغَّر بإصبعين، ويبقى موضع القراءة في مكانه."
  ]
 ],
 [
  "طريقة العمل: اللمسات والإيماءات",
  [
   "نقرة على الصفحة: تشغّل التمرير التلقائي أو توقفه، وزرّا + و − يضبطان سرعته. والضغط المطوّل على آية لفتح قائمتها يوقفه أيضًا.",
   "نقرتان متتاليتان على كلمة: معناها من «السراج في بيان غريب القرآن» للخضيري.",
   "ضغط مطوّل على آية: قائمة الآية.",
   "اللمبة الصفراء بجانب رقم الصفحة: شريط عرضي لضبط إضاءة صفحات المصحف.",
   "ألوان صفحات المصحف (من الإعدادات): ألوان جاهزة للخلفية والخط، أو اختيار لون الخلفية ولون الخط في «مخصص» أو من دائرة الألوان ودرجاتها. وتشمل الصفحات بالخط ووضع النص وصور المصحف، وتبقى النوافذ بألوانها.",
   "ضغط مطوّل على رقم الآية: يجعلها علامة وقوف، ويظهر فوقها زر «خروج» خمس ثوانٍ.",
   "سحب إصبع واحدة نحو اليمين: تدبرات الصفحة. ونحو اليسار: كتاب «التبيان في آداب حملة القرآن».",
   "سحب إصبع واحدة نحو اليسار على أي نافذة: يغلقها ويعيدك إلى المصحف، وفي كل نافذة زر ✕ أيضًا.",
   "الخروج السريع: سحب أفقي بإصبعين، أو ضغط مطوّل على رقم الصفحة، أو الضغط على زر الرجوع مرتين في أندرويد."
  ]
 ],
 [
  "قائمة الآية",
  [
   "التلاوة: بأصوات عدد من القراء، مع اختيار السرعة وتكرار الآية. ومع التلاوة «مطابقة» تظلّل الكلمة المقروءة بالبرتقالي الفاتح، ويظهر في أسفل الشاشة شريط للتنقل كلمة كلمة وآية آية.",
   "التفسير: «تيسير الكريم الرحمن» للسعدي، مع التنقل إلى الآية السابقة والتالية والتمرير التلقائي في النص.",
   "النسخ، والورد، والتدبرات، ومصحف المتشابهات، ومراجعة الحفظ (في نسخة الويب)."
  ]
 ],
 [
  "الورد وتاج الوقار",
  [
   "تختار مدة الختمة، فيقسم «مصحف روض» القرآن على أيامها. وتُحسب الصفحة مقروءة إذا بقيت في وسط الشاشة عشرين ثانية.",
   "وترى تقدمك في رسم بياني ليومك ولثلاثة أيام وللأسبوع: أحمر دون ثلثي الورد، وبرتقالي من الثلثين، وأخضر عند تمامه. وفي أسفله حديث «من قرأ حرفًا من كتاب الله…» وعدد الأحرف التي قرأتها من مجموع ٣٢٣٬٦٧١ حرفًا.",
   "وعند إتمام ورد اليوم، وعند كل عشرة آلاف حرف، يومض «تاج الوقار» خمس ثوانٍ مع عدد ما أنجزت."
  ]
 ],
 [
  "التدبرات و«تدبر خاص»",
  [
   "لكل صفحة تدبرات من «المختصر في تفسير القرآن الكريم» (مركز تفسير للدراسات القرآنية)، تُفتح بالسحب نحو اليمين أو من قائمة الآية.",
   "وتحتها قسم «تدبر خاص» بلون ذهبي: تأملات صاحب التطبيق من تغريداته، وليست من المختصر. والآية التي لها تدبر خاص يكون رقمها أغمق قليلًا."
  ]
 ],
 [
  "كتاب «التبيان في آداب حملة القرآن»",
  [
   "كتاب الإمام النووي مشكولًا، يُفتح بالسحب نحو اليسار، ويُقرأ قراءة متصلة بسطور مضبوطة بالكشيدة. النقر يشغّل التمرير التلقائي، ويُحفظ موضع قراءتك."
  ]
 ],
 [
  "مصحف المتشابهات",
  [
   "يلوّن العبارات المتكررة في القرآن (ثلاث كلمات فأكثر) بلون، وخواتيم الآيات المتشابهة بلون آخر. وبالنقر على عبارة ملوّنة تظهر مواضعها كلها مع زر للذهاب إلى كل موضع والرجوع إلى القائمة، والآيات المشابهة، و«فك التشابه»: مقترح بما يميّز كل موضع، ثم مسائل كتب المتشابه: «هداية المرتاب» للسخاوي، و«البرهان» للكرماني، و«كشف المعاني» لابن جماعة، و«درة التنزيل» للإسكافي، و«ملاك التأويل» لابن الزبير. ويمكن مشاركة ذلك كله."
  ]
 ],
 [
  "مراجعة الحفظ (في نسخة الويب)",
  [
   "تُخفى الكلمات وتتلو من حفظك، فيكشف «مصحف روض» الكلمة المبدّلة والمتروكة والزائدة والمقطع المتخطّى، ثم يعطيك تقييمًا. يعمل التعرّف على جهازك ولا يُرسل صوتك إلى أي مكان. ويحفظ «مؤشر جودة الحفظ» نتائج مراجعاتك."
  ]
 ],
 [
  "الإعدادات وفهرس السور",
  [
   "زر الترس ⚙ بجانب العدسة يجمع الإعدادات كلها: عرض التلميحات، وهذا التعريف، والتبديل بين الصور والخط، و«مقاس النظر» الذي يكبّر الخط ويثقّله لضعاف البصر، و«مؤشر جودة الحفظ»، وملء الشاشة في الويب. أما فهرس السور، من اسم السورة أعلى الشاشة، ففيه السور والانتقال إلى علامة الوقوف."
  ]
 ],
 [
  "بياناتك",
  [
   "علامة الوقوف والورد والإعدادات محفوظة على جهازك وحده، فلا حساب ولا خادم. وتحتاج التلاوة إلى الإنترنت، وتُنزَّل صور الصفحات مرة واحدة."
  ]
 ],
 [
  "المصادر",
  [
   "مصحف المدينة النبوية وخطوطه من مجمع الملك فهد لطباعة المصحف الشريف. تفسير السعدي. «السراج في بيان غريب القرآن» للخضيري. «المختصر في تفسير القرآن الكريم» لمركز تفسير. «التبيان» للنووي. كتب المتشابه المذكورة أعلاه. والتلاوات من موقع everyayah.com، وتوقيت كلماتها من مشروع quran-align."
  ]
 ],
 [
  "أثر التسميع",
  [
   "في مراجعة الحفظ: كل كلمة تخطئ فيها تبقى عليها علامة صفراء بعد انتهاء المراجعة، كأنك علّمتها بقلم في مصحفك. فإذا قرأت بعد أيام رأيت مواضع ضعفك أمامك دون أن تبحث عنها.",
   "والعلامة تشتدّ كلما تكرّر الخطأ في الكلمة نفسها، وتخفّ كلما سمّعتها صحيحة، حتى تزول تمامًا. فهي أثرٌ يمحوه إتقانك.",
   "وتُظهرها أو تُخفيها أو تمحوها كلها من ⚙ الإعدادات ← «أثر التسميع»."
  ]
 ],
 [
  "المشاركة",
  [
   "من قائمة الآية (بالضغط المطوّل) زر «مشاركة»: تخرج بطاقة صورة بألوان المصحف، فيها الآية بالرسم العثماني وعزوها إلى سورتها، واسم الموقع وعلامته ورابطه. وفيها مقاسان: مربّعة للواتساب والمجموعات، وقصة طويلة لحالة الواتساب وسناب شات.",
   "ومعها زر ينسخ نص الآية وعزوها ورابطًا يفتح الموقع على الآية نفسها، فمن ضغط الرابط وجدها أمامه."
  ]
 ],
 [
  "الخصوصية",
  [
   "«مصحف روض» ليس فيه حساب ولا تسجيل دخول، وليس له خادم يحفظ عنك شيئًا. فموضع قراءتك وورْدك وعلامة وقوفك وسجل مراجعة حفظك كلها في جهازك وحده، لا تُرسل إلى أحد — ولا نسخة احتياطية لها عندنا، فإن مسحت بيانات المتصفح ضاعت.",
   "وما يخرج من جهازك أربعة لا خامس لها: التلاوات تُجلب من everyayah.com حين تشغّلها، وملفات محرّك مراجعة الحفظ تُنزَّل مرة واحدة من tilawa.dev (وصوتك نفسه لا يُرفع، بل يُقارَن داخل جهازك)، والأوامر الصوتية تستعمل خدمة التعرّف على الكلام في متصفحك وبعض المتصفحات ترسل الصوت إلى خوادمها، وعدّاد زيارات بلا كوكيز ولا تتبّع.",
   "والتفصيل كله في ⚙ الإعدادات ← «سياسة الخصوصية»."
  ]
 ],
 [
  "للمراسلة والاقتراحات",
  [
   "muslm111@gmail.com"
  ]
 ]
];
function showAbout() {
  sheet.style.height = '85vh';
  openSheet(`<div class="title">تعريف بمصحف روض</div><div class="hr"></div>
    <div class="about">${ABOUT.map(([t, ps]) => `<h3>${esc(t)}</h3>${ps.map(p => /^\S+@\S+$/.test(p) ? `<p><a href="mailto:${p}" dir="ltr">${p}</a></p>` : /^https?:\/\/\S+$/.test(p) ? `<p><a href="${p}" target="_blank" rel="noopener" dir="ltr">${p}</a></p>` : `<p>${esc(p)}</p>`).join('')}`).join('')}</div>`);
}

// ---------- الإعدادات (زر ⚙ بجانب العدسة): كل الإعدادات في نافذة واحدة ----------
function showSettings() {
  sheet.style.height = '';
  openSheet(`<div class="title">الإعدادات</div>
    <button class="bmrow" id="showTipsBtn" style="background:#FBF6EC;color:#7A2430">💡 عرض التلميحات</button>
    <button class="bmrow" id="aboutBtn" style="background:#EAF3EF;color:var(--accent)">ℹ️ تعريف بمصحف روض</button>
    <button class="bmrow" id="spotsBtn" style="background:#FBF2D9;color:#8a6a1e">🖍 أثر التسميع</button>
    <button class="bmrow" id="privacyBtn" style="background:#EEF2F8;color:#2F4F7A">🔒 سياسة الخصوصية</button>
    ${SCAN ? `<button class="bmrow" id="scanBtn" style="background:#F4EFE3;color:#6B4E16">🖼 صفحات المصحف: ${store.get('scan', true) ? 'صور مصحف المدينة ١٤٤١' : 'الخط'}</button>` : ''}
    <button class="bmrow" id="memStatsBtn" style="background:#F4EFE3;color:#6B4E16">📈 مؤشر جودة الحفظ</button>
    <button class="bmrow" id="visionBtn" style="background:#EEF2F8;color:#2F4F7A">👓 مقاس النظر: ${visionLabel(store.get('vision', 0))}</button>
    <button class="bmrow" id="colorsBtn" style="background:#F3EEF8;color:#4A2F6B">🎨 ألوان صفحات المصحف</button>
    ${canFull() && !isStandalone() ? `<button class="bmrow" id="fullBtn" style="background:#EAF3EF;color:var(--accent)">⛶ ${inFull() ? 'الخروج من ملء الشاشة' : 'ملء الشاشة دون شريط العنوان'}</button>` : ''}
    ${!isStandalone() ? `<button class="bmrow" id="instBtn" style="background:#FBF6EC;color:#6B4E16">📲 تثبيت «مصحف روض» على الشاشة الرئيسية</button>` : ''}`);
  if ($('#fullBtn')) $('#fullBtn').onclick = () => {
    const on = !inFull(); closeAll(); if (on) enterFull(); else exitFull();
  };
  $('#showTipsBtn').onclick = () => { store.set('hideTips', false); closeAll(); showTips(); };
  $('#aboutBtn').onclick = showAbout;
  $('#spotsBtn').onclick = showSpots;
  $('#privacyBtn').onclick = () => { closeAll(); if (!window.open('privacy.html', '_blank', 'noopener')) location.href = 'privacy.html'; };
  $('#visionBtn').onclick = showVision;
  $('#colorsBtn').onclick = showColors;
  $('#memStatsBtn').onclick = showMemStats;
  if ($('#scanBtn')) $('#scanBtn').onclick = () => {
    const on = !store.get('scan', true); store.set('scan', on); closeAll();
    const pos = currentPos(); layout(); goToPos(pos); onScroll();
    toast(on ? 'تُعرض صور مصحف المدينة (طبعة ١٤٤١)' : 'تُعرض الصفحات بالخط');
  };
}
$('#hSet').onclick = showSettings;
// إضاءة الصفحة: اللمبة بجانب رقم الصفحة تفتح شريطًا عرضيًا يخفّف إضاءة صفحات المصحف (٣٠٪ – ١٠٠٪) ويُحفظ الاختيار
// ---------- ألوان صفحات المصحف (الإعدادات ⚙): ألوان جاهزة، أو اختيار لون الخلفية ولون الخط ----------
// تشمل الصفحات بالخط، ووضع النص، وصور المصحف (تُحوَّل إلى لونين بالمرشّح #pgTone). النوافذ والشريط العلوي لا تتغير.
const PAGE_DEF = { bg: '#FBF7EC', ink: '#000000' };
const PAGE_THEMES = [['#FBF7EC', '#000000'], ['#FFFFFF', '#000000'], ['#F4ECD8', '#3B2A1A'], ['#EAF4EA', '#0F2E1F'],
  ['#EAF2FA', '#10243A'], ['#ECECEC', '#111111'], ['#1A1A1A', '#E8E2D0'], ['#0F1B2B', '#E6EEF5']];
const BG_PAL = ['#FBF7EC', '#FFFFFF', '#FFF8E7', '#F4ECD8', '#EFE6D2', '#EAF4EA', '#DCEFE3', '#EAF2FA', '#DDEBF7',
  '#F3EAF6', '#FCEEEE', '#ECECEC', '#D9D9D9', '#2B2B2B', '#1A1A1A', '#0F1B2B', '#13261D', '#2A1E14'];
const INK_PAL = ['#000000', '#1B1B1B', '#3B2A1A', '#5A3A1E', '#0F2E1F', '#1F5C4A', '#10243A', '#1E3A6E', '#4A1E5A',
  '#7A2430', '#444444', '#6B6B6B', '#FFFFFF', '#E8E2D0', '#E6EEF5', '#F5E6B8', '#CFE8D6', '#F2C9C9'];
function applyPageTheme(t = store.get('pageTheme', PAGE_DEF)) {
  const r = document.documentElement.style;
  r.setProperty('--pbg', t.bg); r.setProperty('--pink', t.ink);
  document.body.classList.toggle('ptone', !(t.bg.toUpperCase() === PAGE_DEF.bg && t.ink.toUpperCase() === PAGE_DEF.ink));
  let svg = document.getElementById('pgToneSvg');
  if (!svg) {
    document.body.insertAdjacentHTML('beforeend', '<svg id="pgToneSvg" width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="pgTone" color-interpolation-filters="sRGB"><feColorMatrix type="matrix"/></filter></svg>');
    svg = document.getElementById('pgToneSvg');
  }
  // كل نقطة: لون الخط + (الخلفية − الخط) × إضاءتها، فالأسود يصير لون الخط، وورق الصورة يصير لون الخلفية
  const c = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255), bg = c(t.bg), ink = c(t.ink), a = 1 / 0.95, b = -0.05 / 0.95;
  const rows = [0, 1, 2].map(i => { const k = bg[i] - ink[i]; return [k * a * .299, k * a * .587, k * a * .114, 0, ink[i] + k * b].map(v => +v.toFixed(4)).join(' '); });
  svg.querySelector('feColorMatrix').setAttribute('values', rows.join(' ') + ' 0 0 0 1 0');
}
applyPageTheme();
function hsv2rgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}
const rgb2hex = c => '#' + c.map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
function hex2hsv(h) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let hu = 0;
  if (d) hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hu * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function showColors() {
  sheet.style.height = '';
  openSheet(`<div class="title">ألوان صفحات المصحف</div>
    <div class="pchd">ألوان جاهزة</div>
    <div class="pcgrid">${PAGE_THEMES.map(([b, i], n) => `<button class="pcsw" data-t="${n}" style="background:${b};color:${i}" translate="no">بِسۡمِ ٱللَّهِ</button>`).join('')}</div>
    <div class="pchd">مخصص</div>
    <div class="pcprev" id="pcPrev" translate="no">ٱلۡحَمۡدُ لِلَّهِ رَبِّ ٱلۡعَٰلَمِينَ</div>
    <div class="pclbl">لون الخلفية</div>
    <div class="pcpal">${BG_PAL.map(c => `<button class="pcdot" data-bg="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
    <div class="pclbl">لون الخط</div>
    <div class="pcpal">${INK_PAL.map(c => `<button class="pcdot" data-ink="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
    <div class="pchd">دائرة الألوان</div>
    <div class="pcseg"><button data-w="bg" class="on">لون الخلفية</button><button data-w="ink">لون الخط</button></div>
    <canvas id="pcWheel" width="240" height="240"></canvas>
    <div class="pclbl">الدرجة</div>
    <input type="range" id="pcVal" min="0" max="100" class="pcval">`);
  const mark = () => {
    const t = store.get('pageTheme', PAGE_DEF), eq = (x, y) => x.toUpperCase() === y.toUpperCase();
    $('#pcPrev').style.cssText = `background:${t.bg};color:${t.ink}`;
    sheet.querySelectorAll('.pcsw').forEach(e => { const [b, i] = PAGE_THEMES[+e.dataset.t]; e.classList.toggle('on', eq(b, t.bg) && eq(i, t.ink)); });
    sheet.querySelectorAll('[data-bg]').forEach(e => e.classList.toggle('on', eq(e.dataset.bg, t.bg)));
    sheet.querySelectorAll('[data-ink]').forEach(e => e.classList.toggle('on', eq(e.dataset.ink, t.ink)));
  };
  const set = t => { store.set('pageTheme', t); applyPageTheme(t); mark(); };
  sheet.querySelectorAll('.pcsw').forEach(e => e.onclick = () => { const [bg, ink] = PAGE_THEMES[+e.dataset.t]; set({ bg, ink }); });
  sheet.querySelectorAll('[data-bg]').forEach(e => e.onclick = () => set({ ...store.get('pageTheme', PAGE_DEF), bg: e.dataset.bg }));
  sheet.querySelectorAll('[data-ink]').forEach(e => e.onclick = () => set({ ...store.get('pageTheme', PAGE_DEF), ink: e.dataset.ink }));
  // دائرة الألوان: الزاوية لون، والبعد عن المركز تشبّعه، وشريط «الدرجة» فاتح أو داكن. تضبط الخلفية أو الخط بحسب الزر المختار
  const cv = $('#pcWheel'), cx = cv.getContext('2d'), N = cv.width, Rr = N / 2 - 6, val = $('#pcVal');
  let tgt = 'bg', hsv = hex2hsv(store.get('pageTheme', PAGE_DEF).bg);
  const draw = () => {
    const img = cx.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - N / 2, dy = y - N / 2, r = Math.hypot(dx, dy) / Rr, i = (y * N + x) * 4;
      if (r > 1) { d[i + 3] = 0; continue; }
      const [R0, G0, B0] = hsv2rgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, r, hsv[2]);
      d[i] = R0; d[i + 1] = G0; d[i + 2] = B0; d[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    const a = hsv[0] * Math.PI / 180, px = N / 2 + Math.cos(a) * hsv[1] * Rr, py = N / 2 + Math.sin(a) * hsv[1] * Rr;
    cx.lineWidth = 3; cx.strokeStyle = hsv[2] > .5 ? '#000' : '#fff'; cx.beginPath(); cx.arc(px, py, 8, 0, 7); cx.stroke();
    val.value = Math.round(hsv[2] * 100);
  };
  const apply = () => { const c = rgb2hex(hsv2rgb(...hsv)); set({ ...store.get('pageTheme', PAGE_DEF), [tgt]: c }); draw(); };
  const pick = ev => {
    const b = cv.getBoundingClientRect(), s = N / b.width;
    const dx = (ev.clientX - b.left) * s - N / 2, dy = (ev.clientY - b.top) * s - N / 2;
    hsv = [(Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(dx, dy) / Rr), hsv[2]]; apply();
  };
  let down = false;
  cv.onpointerdown = ev => { down = true; cv.setPointerCapture(ev.pointerId); pick(ev); };
  cv.onpointermove = ev => { if (down) pick(ev); };
  cv.onpointerup = cv.onpointercancel = () => { down = false; };
  val.oninput = () => { hsv[2] = val.value / 100; apply(); };
  sheet.querySelectorAll('[data-w]').forEach(e => e.onclick = () => {
    tgt = e.dataset.w; sheet.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x === e));
    hsv = hex2hsv(store.get('pageTheme', PAGE_DEF)[tgt]); draw();
  });
  draw();
  mark();
}

function applyLight(v) {
  const f = v >= 100 ? '' : `brightness(${v / 100})`;
  for (const el of [$('#scroller'), $('#tscroller')]) el.style.filter = f;
  $('#lightVal').textContent = AR(v) + '٪';
}
applyLight(store.get('light', 100)); $('#lightIn').value = store.get('light', 100);
// يختفي الشريط بعد ٣ ثوانٍ من آخر تعديل، أو بالنقر على الصفحة، أو بـ ✕
let lightT = 0;
const lightHide = () => { clearTimeout(lightT); $('#lightBar').hidden = true; };
const lightLater = () => { clearTimeout(lightT); lightT = setTimeout(lightHide, 3000); };
$('#hLight').onclick = ev => { ev.stopPropagation(); if ($('#lightBar').hidden) { $('#lightBar').hidden = false; lightLater(); } else lightHide(); };
$('#lightIn').oninput = ev => { const v = +ev.target.value; applyLight(v); store.set('light', v); lightLater(); };
$('#lightIn').addEventListener('pointerdown', () => clearTimeout(lightT));
$('#lightIn').addEventListener('pointerup', lightLater);
$('#lightBar .lx').onclick = lightHide;
document.addEventListener('click', e => { if (e.target.closest('#instBtn')) { closeAll(); showInstall(true); } });

// ---------- الفهارس ----------
$('#hSurah').onclick = () => {
  sheet.style.height = '85vh';
  openSheet(`<div class="title">فهرس السور</div>
    ${bookmark ? `<button class="bmrow" id="goBm">◆ علامة الوقوف: ${ayahTitle(...bookmark)}</button>` : ''}
    <div class="list">${D.surahs.map((n, i) => `<button class="item" data-s="${i + 1}" data-p="${D.surahPage[i + 1]}"><span class="n">${AR(i + 1)}</span>سورة ${n}<span class="p">ص ${AR(D.surahPage[i + 1])}</span></button>`).join('')}</div>`);
  if (bookmark) $('#goBm').onclick = () => { closeAll(); goToAyah(...bookmark, true); };
  sheet.querySelector('.list').onclick = e => { const b = e.target.closest('.item'); if (b) { closeAll(); goToAyah(+b.dataset.s, 1); } };
};
$('#hJuz').onclick = () => {
  sheet.style.height = '85vh';
  const pages = JUZ.map(([s, a]) => D.ayahPage.get(s + ':' + a));
  openSheet(`<div class="title">الأجزاء</div>
    <div class="list">${pages.map((p, i) => `<button class="item" data-j="${i}" data-p="${p}">الجزء ${JUZ_NAMES[i]}<span class="p">ص ${AR(p)}</span></button>`).join('')}</div>`);
  sheet.querySelector('.list').onclick = e => { const b = e.target.closest('.item'); if (b) { closeAll(); goToAyah(...JUZ[+b.dataset.j]); } };
};
$('#hPage').onclick = () => {
  sheet.style.height = '';
  openSheet(`<div class="title" style="text-align:center">الانتقال إلى صفحة</div>
    <input class="inp" id="pgIn" inputmode="numeric" placeholder="١ – ٦٠٤" style="margin:12px 0">
    <div class="row"><button class="tbtn" id="pgGo">انتقال</button><button class="tbtn" id="pgNo">إلغاء</button></div>`, true);
  const go = () => {
    const n = parseInt($('#pgIn').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), 10);
    if (n >= 1 && n <= 604) { closeAll(); goToPageAny(n); }
  };
  $('#pgGo').onclick = go; $('#pgNo').onclick = closeAll;
  $('#pgIn').onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#pgIn').focus();
};

boot().catch(e => { $('#loading').textContent = 'تعذّر تحميل بيانات المصحف: ' + e.message; });

// ======================= حركة النوافذ والشريط =======================
// مبنية على مبادئ واجهات أبل: التتبّع واحدٌ لواحد مع الإصبع، ومقاطعة الحركة في أي لحظة،
// وإسقاط السرعة لتحديد مكان الاستقرار بدل القفز إلى أقرب حدّ.
(function () {
  const sh = document.getElementById('sheet'), vl = document.getElementById('veil'), top = document.getElementById('top');
  if (!sh) return;
  const noMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ١. حافّة الشريط العلوي تظهر حين يمرّ تحته محتوى فقط
  const markEdge = () => {
    const s = document.querySelector(mode === 'text' ? '#tscroller' : '#scroller');
    if (top && s) top.classList.toggle('scrolled', s.scrollTop > 4);
  };
  for (const id of ['#scroller', '#tscroller']) {
    const s = document.querySelector(id);
    if (s) s.addEventListener('scroll', markEdge, { passive: true });
  }

  // ٢. ظهور النافذة: يُضاف الصنف عند كل فتح، ويُزال بعد انتهاء الحركة
  new MutationObserver(() => {
    if (sh.hidden) { sh.classList.remove('sheet-in', 'dragging'); sh.style.transform = ''; sh.dataset.shown = ''; return; }
    if (sh.dataset.shown === '1') return;
    sh.dataset.shown = '1';
    sh.classList.add('sheet-in');
    setTimeout(() => sh.classList.remove('sheet-in'), 500);
  }).observe(sh, { attributes: true, attributeFilter: ['hidden'] });

  // ٣. السحب للإغلاق: من المقبض أو من أعلى النافذة، فلا يزاحم تمرير محتواها
  const DISMISS_RATIO = 0.28, DISMISS_V = 520;       // نسبة الارتفاع، أو سرعة الإفلات بالبكسل/ثانية
  const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);   // دالة إسقاط السرعة التي تستعملها أبل
  const rubber = (over, dim, c = .55) => (over * dim * c) / (dim + c * Math.abs(over));
  let drag = null;

  sh.addEventListener('pointerdown', e => {
    if (noMotion() || sh.classList.contains('center')) return;
    const r = sh.getBoundingClientRect();
    const onGrip = e.target.closest && e.target.closest('.grip');
    const nearTop = e.clientY - r.top < 56;
    if (!onGrip && !(nearTop && sh.scrollTop <= 0)) return;
    if (e.target.closest && e.target.closest('button, input, a')) return;
    drag = { id: e.pointerId, y0: e.clientY, h: r.height, dy: 0, hist: [[performance.now(), e.clientY]] };
    sh.setPointerCapture(e.pointerId);
    sh.classList.add('dragging');
  });

  sh.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    let dy = e.clientY - drag.y0;
    if (dy < 0) dy = -rubber(-dy, drag.h);          // مقاومة متدرّجة لأعلى بدل التوقّف الجاف
    drag.dy = dy;
    sh.style.transform = `translateY(${dy}px)`;      // تتبّع واحدٌ لواحد طوال السحب
    drag.hist.push([performance.now(), e.clientY]);
    if (drag.hist.length > 6) drag.hist.shift();
  });

  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    sh.classList.remove('dragging');
    const h = drag.hist, a = h[0], b = h[h.length - 1];
    const dt = Math.max(1, b[0] - a[0]);
    const v = (b[1] - a[1]) / dt * 1000;             // بكسل في الثانية
    const landing = drag.dy + project(v);            // إلى أين يذهب لا أين أُفلت
    const go = landing > drag.h * DISMISS_RATIO || v > DISMISS_V;
    drag = null;
    if (go) {
      sh.style.transition = `transform 260ms var(--ease-sheet)`;
      sh.style.transform = `translateY(100%)`;
      setTimeout(() => { sh.style.transition = ''; sh.style.transform = ''; try { closeAll(); } catch (_) { sh.hidden = true; if (vl) vl.hidden = true; } }, 240);
    } else {
      sh.style.transition = `transform 320ms var(--ease-sheet)`;
      sh.style.transform = '';
      setTimeout(() => { sh.style.transition = ''; }, 340);
    }
  };
  sh.addEventListener('pointerup', endDrag);
  sh.addEventListener('pointercancel', endDrag);
})();

// ======================= المشاركة: بطاقة الآية وروابطها =======================
// بطاقة صورة بألوان المصحف فيها الآية وعزوها وهوية الموقع، بمقاسين:
// مربّعة ١٠٨٠×١٣٥٠ للواتساب والمجموعات، وقصة ١٠٨٠×١٩٢٠ لحالة الواتساب وسناب شات.
// النص القرآني يُرسم كما هو من بيانات المجمع، ولا يُعاد تشكيله ولا تُحذف منه علامة.
const SITE_NAME = 'مصحف روض';
const SITE_URL = location.origin + location.pathname.replace(/[^/]*$/, '');
const SHARE_SIZES = {
  square: { w: 1080, h: 1080, label: 'مربّعة', hint: 'واتساب وتويتر' },
  tall:   { w: 1080, h: 1350, label: 'طولية', hint: 'المجموعات وانستغرام' },
  story:  { w: 1080, h: 1920, label: 'قصة',   hint: 'حالة الواتساب وسناب شات' },
};
let shareKind = 'square';

// رابط يفتح الموقع على الآية نفسها
const ayahLink = (s, a) => `${SITE_URL}?s=${s}&a=${a}`;
const pageLink = p => `${SITE_URL}?p=${p}`;

function openShareLink() {
  const q = new URLSearchParams(location.search);
  const s = +q.get('s'), a = +q.get('a'), p = +q.get('p');
  if (!(s > 0 && a > 0) && !(p > 0)) return false;
  history.replaceState(null, '', location.pathname);
  try {
    if (s > 0 && a > 0) { goToAyah(s, a, true); setTimeout(() => setSelected([s, a]), 400); }
    else goToPageAny(Math.min(604, p));
  } catch (_) { return false; }
  return true;
}

// يلفّ النص على أسطر لا يتجاوز عرضها المتاح
function wrapLines(ctx, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

async function shareCanvas(s, a, kind) {
  const { w, h } = SHARE_SIZES[kind];
  const text = await ayahText(s, a);
  await document.fonts.ready;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.direction = 'rtl'; g.textAlign = 'center';

  // الورقة وإطارها
  g.fillStyle = '#FBF7EC'; g.fillRect(0, 0, w, h);
  const grd = g.createRadialGradient(w * .12, h * .06, 0, w * .12, h * .06, w * .9);
  grd.addColorStop(0, 'rgba(31,92,74,.08)'); grd.addColorStop(1, 'rgba(31,92,74,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  const m = Math.round(w * .046), rr = 44;
  g.strokeStyle = 'rgba(176,138,62,.45)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(m, m, w - m * 2, h - m * 2, rr); g.stroke();

  // الهوية في الأعلى
  const top = kind === 'story' ? h * .16 : kind === 'tall' ? h * .13 : h * .155;
  try {
    const ic = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'icons/icon-192.png'; });
    const is = Math.round(w * .115), ix = w / 2 - is / 2, iy = top - is - 26;
    g.save(); g.beginPath(); g.roundRect(ix, iy, is, is, is * .24); g.clip();
    g.drawImage(ic, ix, iy, is, is); g.restore();
  } catch (_) {}
  g.fillStyle = '#1F5C4A'; g.font = `700 ${Math.round(w * .052)}px Markazi, serif`;
  g.fillText(SITE_NAME, w / 2, top + Math.round(w * .016));

  // الآية: يصغر الخط حتى يتسع في الإطار
  const boxW = w - m * 2 - Math.round(w * .13);
  const boxTop = top + Math.round(h * (kind === 'square' ? .045 : .06));
  const boxBot = h - (kind === 'story' ? h * .20 : kind === 'tall' ? h * .17 : h * .21);
  let fs = Math.round(w * .085), lines = [];
  for (; fs > Math.round(w * .022); fs -= 2) {
    g.font = `${fs}px hafs, serif`;
    lines = wrapLines(g, text, boxW);
    if (lines.length * fs * 1.82 <= boxBot - boxTop) break;
  }
  const lh = fs * 1.82, startY = boxTop + (boxBot - boxTop - lines.length * lh) / 2 + fs;
  g.fillStyle = '#131a17';
  lines.forEach((ln, i) => g.fillText(ln, w / 2, startY + i * lh));

  // زخرفة بين النص والعزو
  const ruleY = boxBot + Math.round(h * .012);
  g.strokeStyle = '#B08A3E'; g.lineWidth = 4; g.beginPath();
  g.moveTo(w / 2 - 54, ruleY); g.lineTo(w / 2 + 54, ruleY); g.stroke();

  // العزو والرابط
  g.fillStyle = '#B08A3E'; g.font = `600 ${Math.round(w * .042)}px Markazi, serif`;
  g.fillText(`سورة ${D.surahs[s - 1]} — الآية ${AR(a)}`, w / 2, ruleY + Math.round(h * .045));  // شرطة لا نقطة: النقطة تُقرأ صفرًا بجوار الأرقام العربية
  g.fillStyle = '#66727A'; g.font = `${Math.round(w * .030)}px Markazi, serif`;
  g.fillText(SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), w / 2, h - m - Math.round(h * .028));
  return cv;
}

function canvasBlob(cv) { return new Promise(r => cv.toBlob(r, 'image/png', .95)); }

async function doShare(s, a, how) {
  const btns = [...document.querySelectorAll('#shSend, #shSave')];
  btns.forEach(b => b && (b.disabled = true));
  try {
    const cv = await shareCanvas(s, a, shareKind);
    const blob = await canvasBlob(cv);
    const name = `${SITE_NAME}-${s}-${a}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    const payload = { files: [file], title: ayahTitle(s, a), text: `${ayahTitle(s, a)}\n${ayahLink(s, a)}` };
    if (how === 'send' && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share(payload);
    } else {
      const url = URL.createObjectURL(blob);
      const el = document.createElement('a'); el.href = url; el.download = name; el.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      // بعض المتصفحات تمنع التنزيل ولا تخبر الصفحة، فلا نقول «حُفظت» لما لا نعلمه
      toast('إن لم يبدأ التنزيل، فاضغط مطوّلًا على البطاقة واحفظ الصورة');
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    toast('تعذّرت المشاركة، فجرّب «حفظ الصورة»');
  } finally { btns.forEach(b => b && (b.disabled = false)); }
}

async function shareRefresh(s, a) {
  const box = $('#shPrev'); if (!box) return;
  const cv = await shareCanvas(s, a, shareKind);
  // صورة لا لوحة رسم: الضغط المطوّل على الصورة يحفظها في كل المتصفحات، ولا يفعل ذلك مع canvas
  const im = new Image();
  im.src = cv.toDataURL('image/png');
  im.alt = 'بطاقة ' + ayahTitle(s, a);
  im.className = 'shimg';
  box.innerHTML = '';
  box.appendChild(im);
}

async function showShare(s, a) {
  setSelected([s, a]);
  const t = await ayahText(s, a);
  sheet.style.height = '';
  openSheet(`
    <div class="small">مشاركة</div>
    <div class="title">${ayahTitle(s, a)}</div>
    <div class="shsizes">
      ${Object.entries(SHARE_SIZES).map(([k, v]) => `<button class="shsize${k === shareKind ? ' on' : ''}" data-k="${k}">${v.label}<small>${v.hint}</small></button>`).join('')}
    </div>
    <div id="shPrev" class="shprev"><div class="small" style="text-align:center;padding:30px">تُجهَّز البطاقة…</div></div>
    <div class="small shhint">واضغط مطوّلًا على البطاقة لحفظها في صورك</div>
    <div class="row" style="justify-content:center;gap:10px;flex-wrap:wrap">
      <button class="tb fill" id="shSend">مشاركة البطاقة</button>
      <button class="tb out" id="shSave">حفظ الصورة</button>
      <button class="tb out" id="shCopy">نسخ النص والرابط</button>
    </div>`);
  shareRefresh(s, a);
  sheet.querySelectorAll('.shsize').forEach(b => b.onclick = () => {
    shareKind = b.dataset.k;
    sheet.querySelectorAll('.shsize').forEach(x => x.classList.toggle('on', x.dataset.k === shareKind));
    shareRefresh(s, a);
  });
  $('#shSend').onclick = () => doShare(s, a, 'send');
  $('#shSave').onclick = () => doShare(s, a, 'save');
  $('#shCopy').onclick = () => copyText(`﴿${t}﴾ [سورة ${D.surahs[s - 1]}: ${AR(a)}]\n${ayahLink(s, a)}`);
}

// ======================= أثر التسميع =======================
// علامة صفراء تبقى على الكلمة التي أخطأ فيها القارئ أثناء مراجعة الحفظ،
// كأنه علّمها بقلم في مصحفه. تشتدّ بتكرار الخطأ، وتخفّ بالإصابة حتى تزول.
const SPOT_MAX = 1500;        // حدّ أعلى للمواضع المحفوظة، تُسقَط أقدمها عند تجاوزه
let SPOTS = null;

function spotsLoad() {
  if (!SPOTS) { const o = store.get('memSpots', {}); SPOTS = new Map(Object.entries(o && typeof o === 'object' ? o : {})); }
  return SPOTS;
}
function spotsSave() { try { store.set('memSpots', Object.fromEntries(spotsLoad())); } catch (_) {} }
const spotsOn = () => store.get('spots', true);

function spotPaint(root = document) {
  const S = spotsLoad(), on = spotsOn();
  for (const el of root.querySelectorAll('.w[data-a],.tw[data-a]')) {
    const v = on ? S.get(el.dataset.a + ':' + el.dataset.w) : null;
    el.classList.toggle('mspot', !!v);
    if (v) el.dataset.spot = Math.min(3, v.n || 1); else delete el.dataset.spot;
  }
}

// تُستدعى عند نهاية الجلسة: ما أُخطئ فيه يشتدّ، وما سُمِّع صحيحًا يخفّ
function spotCommit(errs) {
  const S = spotsLoad(), bad = new Set();
  for (const e of errs) {
    const k = memKey(e.location.surah, e.location.ayah, e.location.word);
    if (e.errorClass === 'skipped_passage') {
      const [a, b] = memSkipRange(k);
      if (a != null) { for (let j = a; j <= b; j++) if (MEM.keys[j]) bad.add(MEM.keys[j]); } else bad.add(k);
    } else bad.add(k);
  }
  for (let i = 0; i <= MEM.upto; i++) {
    const k = MEM.keys[i]; if (!k) continue;
    if (bad.has(k)) { const v = S.get(k) || { n: 0 }; v.n = Math.min(9, (v.n || 0) + 1); v.t = Date.now(); S.set(k, v); }
    else if (S.has(k)) { const v = S.get(k); v.n = (v.n || 1) - 1; if (v.n <= 0) S.delete(k); else { v.t = Date.now(); S.set(k, v); } }
  }
  if (S.size > SPOT_MAX) for (const [k] of [...S.entries()].sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).slice(0, S.size - SPOT_MAX)) S.delete(k);
  spotsSave(); spotPaint();
}

function spotStats() {
  const S = spotsLoad(), su = new Map();
  for (const [k, v] of S) { const s = +k.split(':')[0]; su.set(s, (su.get(s) || 0) + 1); }
  return { n: S.size, surahs: [...su.entries()].sort((a, b) => b[1] - a[1]) };
}

function showSpots() {
  const st = spotStats(), on = spotsOn();

  sheet.style.height = '';
  openSheet(`
    <div class="small">أثر التسميع</div>
    <div class="title">${st.n ? `${arCount(st.n, 'موضع', 'موضعان', 'مواضع')}` : 'لا مواضع بعد'}</div>
    <div class="small" style="line-height:1.8">
      كل كلمة تخطئ فيها أثناء مراجعة الحفظ تبقى عليها علامة صفراء، كأنك علّمتها بقلم في مصحفك.
      تشتدّ كلما تكرّر الخطأ فيها، وتخفّ كلما سمّعتها صحيحة، حتى تزول.
    </div>
    ${st.n ? `<div class="list" style="margin-top:8px">${st.surahs.slice(0, 12).map(([s, n]) =>
      `<button class="item" data-s="${s}">سورة ${D.surahs[s - 1]}<span class="p">${arCount(n, 'موضع', 'موضعان', 'مواضع')}</span></button>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">
      <button class="tbtn ${on ? 'mainb' : ''}" id="spToggle">${on ? '👁 الأثر ظاهر' : '👁‍🗨 الأثر مخفي'}</button>
      ${st.n ? '<button class="tbtn" id="spClear">مسح الأثر كله</button>' : ''}
    </div>`);
  $('#spToggle').onclick = () => { store.set('spots', !spotsOn()); spotPaint(); showSpots(); };
  const c = $('#spClear');
  if (c) c.onclick = () => {
    if (c.dataset.sure !== '1') { c.dataset.sure = '1'; c.textContent = 'تأكيد المسح؟'; c.classList.add('mainb'); return; }
    spotsLoad().clear(); spotsSave(); spotPaint(); toast('مُحي أثر التسميع'); showSpots();
  };
  sheet.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
    const s = +b.dataset.s, S = spotsLoad();
    const first = [...S.keys()].filter(k => +k.split(':')[0] === s).sort((x, y) => (+x.split(':')[1]) - (+y.split(':')[1]))[0];
    if (!first) return;
    const [, a] = first.split(':').map(Number);
    closeAll(); goToAyah(s, a, true);
  });
}
