#!/usr/bin/env python3
"""يبني static/data/mut.json لمصحف المتشابهات.

- «المطابق»: كل عبارة من ثلاث كلمات فأكثر تتكرر بلفظها (بعد حذف الحركات وتوحيد الهمزات)
  في موضع آخر من المصحف، داخل آية واحدة. لكل كلمة أطول عبارة مكررة تبدأ بها، وتُختار العبارات
  في الآية من أولها إلى آخرها بلا تداخل.
- «المشابه»: الآيات المتشابهة من Waqar144/Quran_Mutashabihat_Data (CC0)، وهي مبنية على عمل
  القارئ إدريس العاصم رحمه الله، ومرقّمة ترقيمًا مطلقًا يبدأ من الصفر.

الاستعمال: build_mut.py site/data/text.json mutashabiha_data.json static/data/mut.json
"""
import json, re, sys
from collections import defaultdict

TEXT, WAQAR, OUT = sys.argv[1:4]
MINN, MAXN = 3, 40
AR = re.compile(r'[ء-يٱ]')


def norm(w):
    w = re.sub(r'[^ء-يٱ]', '', w)
    w = re.sub(r'[ً-ٟ]', '', w)
    w = re.sub('[أإآٱ]', 'ا', w)
    return w.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')


ayahs = []   # (s, a, [كلمات بالرسم], [كلمات مطبّعة])
for page in json.load(open(TEXT)):
    for s, a, _j, t in page:
        k = t.rfind(' '); body = t[:k] if k > 0 else t
        ws = [x for x in body.split(' ') if AR.search(x)]
        ayahs.append((s, a, ws, [norm(x) for x in ws]))

grams = defaultdict(list)
for ai, (s, a, ws, ns) in enumerate(ayahs):
    for i in range(len(ns)):
        for n in range(MINN, min(MAXN, len(ns) - i) + 1):
            grams[' '.join(ns[i:i + n])].append((ai, i))
rep = {g for g, v in grams.items() if len(v) > 1}

phrases, pidx, spans = [], {}, {}
def phrase(ws, ns, i, n):
    g = ' '.join(ns[i:i + n])
    if g not in pidx:
        pidx[g] = len(phrases)
        occ = sorted({(ayahs[x][0], ayahs[x][1], w + 1) for x, w in grams[g]})
        phrases.append([' '.join(ws[i:i + n]), n, [list(o) for o in occ]])
    return pidx[g]

for ai, (s, a, ws, ns) in enumerate(ayahs):
    out, i = [], 0
    while i < len(ns):
        best = 0
        for n in range(MINN, min(MAXN, len(ns) - i) + 1):
            if ' '.join(ns[i:i + n]) in rep: best = n
            elif n > MINN + 2 and best == 0: break
        if best:
            pi = phrase(ws, ns, i, best)
            # عبارات أقصر داخلها أكثر تكرارًا («داخلها» في نافذة المواضع)
            cnt = lambda a, b: len(grams[' '.join(ns[a:b])])
            subs = [(a, b) for a in range(i, i + best) for b in range(a + MINN, i + best + 1)
                    if (a, b) != (i, i + best) and cnt(a, b) > cnt(i, i + best)]
            subs = [(a, b) for a, b in subs if not any((c, d) != (a, b) and c <= a and b <= d and cnt(c, d) >= cnt(a, b) for c, d in subs)]
            out.append([i + 1, i + best, pi, [[a + 1, b, phrase(ws, ns, a, b - a)] for a, b in subs]])
            i += best
        else:
            i += 1
    if out: spans[f'{s}:{a}'] = out

# الآيات المتشابهة (ترقيم مطلق من الصفر)
ref = [(s, a) for s, a, _, _ in ayahs]
sim = defaultdict(set)
def ids(x): return x if isinstance(x, list) else [x]
for juz in json.load(open(WAQAR)).values():
    for m in juz:
        grp = [ids(m['src']['ayah'])] + [ids(x['ayah']) for x in m['muts']]
        for g in grp:
            for h in grp:
                if g is h: continue
                for x in g: sim[ref[x]].update(ref[y] for y in h)
simo = {f'{s}:{a}': sorted([list(t) for t in v]) for (s, a), v in sim.items()}

print('phrases', len(phrases), 'ayahs with spans', len(spans), 'sim ayahs', len(simo))
json.dump({'ph': phrases, 'sp': spans, 'sim': simo}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
