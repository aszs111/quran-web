#!/usr/bin/env python3
"""يبني static/data/tibyan.json من نص «التبيان في آداب حملة القرآن» للنووي.

المصدر: ملف الكتاب 1969 من turath.io (نسخة المكتبة الشاملة، تحقيق محمد الحجار).
يُؤخذ متن النووي وحده بلا حواشي المحقق ولا مقدمته ولا خاتمته، ثم يُشكَّل آليًّا
بنموذج CATT (pip install catt-tashkeel onnxruntime).

الاستعمال (يُشغَّل في سير العمل book-build.yml لأن التشكيل بطيء):
  build_book.py prep  turath_1969.json jobs.json      ← يستخرج المتن وقطع التشكيل
  build_book.py shard jobs.json res_K.json  (SHARD=K/N) ← يشكّل جزءًا من القطع
  build_book.py merge jobs.json tibyan.json res_*.json ← يجمع النتائج
"""
import json, re, sys

MODE, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
P = json.load(open(SRC))['pages'] if MODE == 'prep' else None

HON = {'ﷺ': 'صلى الله عليه وسلم', '﵌': 'صلى الله عليه وسلم', '﵁': 'رضي الله عنه', '﵂': 'رضي الله عنها',
       '﵃': 'رضي الله عنهم', '﵄': 'رضي الله عنهما', '﵀': 'رحمه الله', '﵏': 'رحمهم الله', '﵎': 'تبارك وتعالى',
       '﷿': 'عز وجل', '﷾': 'سبحانه وتعالى', '﵊': 'عليه الصلاة والسلام', '﵇': 'عليه السلام'}
END = re.compile(r'[.!؟:]\s*$')
TITLE = re.compile(r'<span data-type="title"[^>]*>(.*?)(?:</span>|$)')


TYPO = {'النوي': 'النووي', 'بإرساه': 'بإرساله', 'الهممن': 'الهمم', 'الحمد الله': 'الحمد لله', 'وأعلم أن': 'واعلم أن',
        'الحمد لله الكريم. المنان': 'الحمد لله الكريم المنان', 'بجيمع': 'بجميع', 'خدمتة': 'خدمة'}


def clean(s):
    for k, v in HON.items():
        s = s.replace(k, ' ' + v + ' ')
    s = re.sub(r'(رسول الله|النبي|قال) ص\s*:?', r'\1 صلى الله عليه وسلم', s)
    s = re.sub(r'\(\s*[٠-٩0-9]+\s*\)', '', s)        # أرقام الحواشي وأرقام الآيات
    s = s.replace('(قرآن كريم)', '')
    s = re.sub(r'\s*اه\s*-\s*\.?', '.', s)            # «اه -» من المحقق
    s = s.replace('[', '').replace(']', '')            # زيادات المحقق
    s = re.sub(r'\s+([.،:؛؟!])', r'\1', s)
    s = re.sub(r'\s{2,}', ' ', s).strip()
    s = s.replace('..', '.')
    for k, v in TYPO.items():
        s = s.replace(k, v)
    return s


# ---------------- التشكيل الآلي ----------------
AR = re.compile(r'[\u0621-\u064A\u0671]+')
TOK = re.compile(r'[\u0621-\u0652\u0671]+|[^\u0621-\u0652\u0671]+')

def runs(text):
    """قطع متتابعة من الكلمات العربية، كل قطعة ≤ ٢٠ كلمة، بلا علامات ترقيم."""
    out, cur = [], []
    for tok in TOK.findall(text):
        if AR.fullmatch(tok):
            cur.append(tok)
            if len(cur) >= 20: out.append(cur); cur = []
        elif tok.strip():
            if cur: out.append(cur); cur = []
    if cur: out.append(cur)
    return out

if MODE == 'prep':
    blocks = []          # [['h' | 'p', نص]]
    buf = ''
    def flush():
        global buf
        t = clean(buf)
        if t and t not in '.': blocks.append(['p', t])
        buf = ''

    for i in range(1, 220):                    # متن النووي: من البسملة إلى آخر الباب العاشر
        body = re.split(r'\n_{5,}', P[i]['text'])[0]
        lines = body.split('\n')
        if i == 1: lines = lines[1:]           # آية سورة فاطر التي صدّر بها المحقق
        for ln in lines:
            ln = ln.strip()
            if not ln: continue
            m = TITLE.search(ln)
            if m:
                flush(); blocks.append(['h', clean(m.group(1))])
                rest = TITLE.sub('', ln).strip()
                if rest: buf = rest
                continue
            if ln.startswith('الفهرس الاجمالي'): continue
            ln = re.sub(r'^[٠-٩]+\s*-\s*(?=الباب)', '', ln)   # أرقام صفحات الفهرس الإجمالي
            if ln.startswith('فصل '):             # «[فصل] ...» بداية فصل جديد
                flush(); blocks.append(['h', 'فصل']); ln = ln[4:]
            buf = (buf + ' ' + ln) if buf else ln
            if END.search(ln) and not ln.endswith('قال:') and not ln.endswith('الكريم.'): flush()
    flush()
    if blocks[-1][1].startswith('اهـ'): blocks.pop()     # «إلى هنا تم كتاب التبيان» من المحقق
    jobs = [' '.join(r) for b in blocks for r in runs(b[1])]
    json.dump({'blocks': blocks, 'jobs': jobs}, open(OUT, 'w'), ensure_ascii=False)
    print('blocks', len(blocks), 'jobs', len(jobs))

if MODE == 'shard':
    import os
    from catt_tashkeel import CATTEncoderDecoder
    k, n = map(int, os.environ['SHARD'].split('/'))
    jobs = json.load(open(SRC))['jobs']
    idx = list(range(k, len(jobs), n))
    m = CATTEncoderDecoder()
    r = m.do_tashkeel_batch([jobs[i] for i in idx], batch_size=32, verbose=False)
    json.dump({str(i): t for i, t in zip(idx, r)}, open(OUT, 'w'), ensure_ascii=False)

FIX = [(r'\bمِنْ (?=ال)', 'مِنَ '), (r'\bعَنْ (?=ال)', 'عَنِ ')]

if MODE == 'merge':
    import glob
    from catt_tashkeel.utils import strip_tashkeel
    J = json.load(open(SRC)); blocks = J['blocks']
    res = {}
    for f in sys.argv[4:]: res.update(json.load(open(f)))
    bad, k = 0, 0
    for b in blocks:
        words = []
        for r in runs(b[1]):
            out = res.get(str(k), ''); k += 1
            ow = out.split()
            if len(ow) == len(r) and all(strip_tashkeel(o) == s for o, s in zip(ow, r)): words.extend(ow)
            else: bad += 1; words.extend(r)
        wi = iter(words)
        b[1] = ''.join(next(wi) if AR.fullmatch(t) else t for t in TOK.findall(b[1]))
        for a, c in FIX: b[1] = re.sub(a, c, b[1])
    print('blocks', len(blocks), 'chars', sum(len(b[1]) for b in blocks), 'runs', k, 'unmatched', bad)
    json.dump({'title': 'التبيان في آداب حملة القرآن', 'author': 'الإمام أبو زكريا يحيى بن شرف النووي (ت ٦٧٦هـ)',
               'src': 'نص المكتبة الشاملة (تحقيق محمد الحجار، دار ابن حزم)، وتشكيله آلي قد يقع فيه خطأ.',
               'blocks': blocks}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
