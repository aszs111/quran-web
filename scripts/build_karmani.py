#!/usr/bin/env python3
"""يبني static/data/karmani.json: مسائل «البرهان في توجيه متشابه القرآن» للكرماني (تاج القراء، ت نحو ٥٠٥هـ)
مربوطةً بالآيات التي تتكلم عنها، لعرضها في «مصحف المتشابهات» تحت «فك التشابه».

المصدر: كتاب turath.io رقم 3580 (أسرار التكرار في القرآن = البرهان، تحقيق عبد القادر أحمد عطا)،
يُجلب بسير العمل book-fetch.yml.
الربط: كل نص بين ﴿﴾ من كلمتين فأكثر يُبحث عنه في آيات سورة الباب، وفي السور التي تسميها المسألة.

الاستعمال: build_karmani.py turath_3580.json site/data/text.json static/data/karmani.json
"""
import json, re, sys
from collections import defaultdict

SRC, TEXT, OUT = sys.argv[1:4]


def norm(s):
    s = re.sub(r'[ً-ٰٟۖ-ۭـ]', '', s)
    s = re.sub('[أإآٱ]', 'ا', s)
    s = s.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
    s = re.sub(r'[^ء-ي ]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


# الآيات ومواضعها
ayahs = defaultdict(list)    # سورة -> [(آية, نص مطبّع)]
for page in json.load(open(TEXT)):
    for s, a, _j, t in page:
        k = t.rfind(' '); body = t[:k] if k > 0 else t
        ayahs[s].append((a, ' ' + norm(body) + ' '))

surah_names = {}
P = json.load(open(SRC))['pages']
text = '\n'.join(p['text'] for p in P)
parts = re.split(r'<span data-type="title"[^>]*>(.*?)</span>', text)
entries, ay = [], defaultdict(list)
order = []   # أسماء السور بالترتيب كما في الكتاب
for i in range(1, len(parts), 2):
    title = norm(parts[i])
    if not title.startswith('سوره'): continue
    order.append((title[5:].strip(), parts[i + 1]))
# أسماء السور: تُطابق أسماءنا في surahs.json (مع أسماء أخرى للسورة نفسها)
SN = json.load(open(TEXT.replace('text.json', 'surahs.json')))
strip = lambda n: re.sub(r'^ال', '', norm(n).replace(' ', ''))
name2num = {strip(n): k + 1 for k, n in enumerate(SN)}
name2num.update({'تبارك': 67, 'ن': 68, 'المنشرح': 94, 'الشرح': 94, 'نشرح': 94, 'المنافقون': 63, 'منافقون': 63, 'مومنين': 23, 'مومنون': 23, 'قتال': 47})
def num(t):
    t = strip(t)
    if t in name2num: return name2num[t]
    if 'نشرح' in t: return 94
    raise SystemExit('سورة غير معروفة: ' + t)
order = [(num(n), b) for n, b in order]
for sn, body in order:
    for m in re.split(r'(?m)^(?=[٠-٩]+ - )', body):
        m = m.strip()
        if not re.match(r'[٠-٩]+ - ', m): continue
        frags = [norm(f) for f in re.findall(r'﴿(.*?)﴾', m)]
        nm = norm(m)
        named = {sn}
        for k, n in enumerate(SN, 1):
            n = norm(n)
            if len(n) > 1 and re.search(r'(?:في|وفي|سوره) (?:ال)?' + re.escape(re.sub(r'^ال', '', n)) + r'(?: |$)', nm):
                named.add(k)
        hits = set()
        for f in frags:
            if len(f.split()) < 2: continue
            for s in named:
                for a, t in ayahs[s]:
                    if ' ' + f + ' ' in t: hits.add((s, a))
        idx = len(entries)
        entries.append(re.sub(r'^[٠-٩]+ - ', '', m).replace('\n', ' '))
        for s, a in hits: ay[f'{s}:{a}'].append(idx)

print('entries', len(entries), 'linked', sum(1 for i in range(len(entries)) if any(i in v for v in ay.values())), 'ayahs', len(ay))
json.dump({'src': 'البرهان في توجيه متشابه القرآن – تاج القراء محمود بن حمزة الكرماني (ت نحو ٥٠٥هـ)',
           'e': entries, 'ay': ay}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
