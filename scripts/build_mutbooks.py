#!/usr/bin/env python3
"""يبني static/data/mutbooks.json: مسائل كتب أهل العلم في المتشابه اللفظي مربوطة بالآيات،
لعرضها في «مصحف المتشابهات» تحت «فك التشابه».

الكتب (من turath.io، تُجلب بسير العمل book-fetch.yml إلى الفرع probe-turath):
  9831  هداية المرتاب وغاية الحفاظ والطلاب – علم الدين السخاوي (ت ٦٤٣هـ)، منظومة للحفاظ
  3580  البرهان في توجيه متشابه القرآن – الكرماني تاج القراء (ت نحو ٥٠٥هـ)
  1403  كشف المعاني في المتشابه من المثاني – بدر الدين ابن جماعة (ت ٧٣٣هـ)
  1340  درة التنزيل وغرة التأويل – الخطيب الإسكافي (ت ٤٢٠هـ)
  1419  ملاك التأويل – ابن الزبير الغرناطي (ت ٧٠٨هـ)

الربط: كل نص قرآني مقتبس في المسألة (بين ﴿﴾ أو () أو "") من كلمتين فأكثر يُبحث عنه في آيات
سورة الباب وفي السور التي تسميها المسألة، وتُؤخذ الإحالات الصريحة («آل عمران: ١٣٦»).

الاستعمال: build_mutbooks.py <مجلد ملفات تراث> site/data/text.json static/data/mutbooks.json
"""
import json, re, sys, os
from collections import defaultdict

DIR, TEXT, OUT = sys.argv[1:4]
SN = json.load(open(TEXT.replace('text.json', 'surahs.json')))
DIG = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')


def norm(s):
    s = re.sub(r'[ً-ٰٟۖ-ۭـ]', '', s)
    s = re.sub('[أإآٱ]', 'ا', s)
    s = s.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
    s = re.sub(r'[^ء-ي ]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


ayahs = defaultdict(list)
counts = {}
for page in json.load(open(TEXT)):
    for s, a, _j, t in page:
        k = t.rfind(' '); body = t[:k] if k > 0 else t
        ayahs[s].append((a, ' ' + norm(body) + ' '))
        counts[s] = max(counts.get(s, 0), a)

strip_al = lambda n: re.sub(r'^ال', '', norm(n).replace(' ', ''))
name2num = {strip_al(n): k + 1 for k, n in enumerate(SN)}
name2num.update({'تبارك': 67, 'ن': 68, 'المنشرح': 94, 'الشرح': 94, 'نشرح': 94, 'المنافقون': 63, 'منافقون': 63,
                 'مومنين': 23, 'مومنون': 23, 'قتال': 47, 'امالقران': 1, 'ام القران': 1, 'الملائكه': 35, 'ملائكه': 35,
                 'بنياسراييل': 17, 'سبحان': 17, 'حمالسجده': 41, 'السجده': 32, 'كافرين': 109, 'الكافرين': 109,
                 'قلاعوذبربالناس': 114, 'قلاعوذبربالفلق': 113, 'المومن': 40, 'مومن': 40, 'هلاتي': 76, 'الدهر': 76,
                 'عم': 78, 'اقتربت': 54, 'تنزيل': 32, 'الزلزال': 99, 'زلزال': 99, 'قريش': 106, 'لايلاف': 106,
                 'تبت': 111, 'اللهب': 111, 'الاخلاص': 112, 'الحواميم': 0})
NAME_RE = sorted({n for n in name2num if n and len(n) > 1}, key=len, reverse=True)


def surah_of_title(t):
    t = norm(t)
    m = re.match(r'سوره (.+)', t)
    if not m: return None
    n = strip_al(m.group(1).split(' مكيه')[0].split(' مدنيه')[0])
    for k in [n] + [n[:i] for i in range(len(n), 1, -1)]:
        if k in name2num: return name2num[k] or None
    return None


def named_surahs(text):
    nm = ' ' + norm(text) + ' '
    out = set()
    for k, n in enumerate(SN, 1):
        b = re.sub(r'^ال', '', norm(n))
        if len(b) > 1 and re.search(r'(?:في|وفي|سوره|فى|وفى) (?:ال)?' + re.escape(b) + r'(?= )', nm): out.add(k)
    return out


def explicit_refs(text):
    """«آل عمران: ١٣٦» أو «سورة العنكبوت الآية: ٥٨»."""
    out = set()
    t = text.translate(DIG)
    for m in re.finditer(r'([ء-ي ]{2,25}?)(?: الآية)?\s*[:：]\s*(\d{1,3})', t):
        nm = norm(m.group(1)).replace('سوره ', '')
        n = strip_al(nm)
        s = name2num.get(n) or name2num.get(nm.replace(' ', ''))
        a = int(m.group(2))
        if s and 1 <= a <= counts.get(s, 0): out.add((s, a))
    return out


def frags(text):
    fs = re.findall(r'﴿(.*?)﴾', text) + re.findall(r'\(([^()]{4,200})\)', text) + re.findall(r'"([^"]{4,200})"', text) \
         + re.findall(r'«([^«»]{4,200})»', text)
    out = []
    for f in fs:
        f = norm(f)
        if len(f.split()) >= 2: out.append(f)
    return out


def link(text, cur):
    """الإحالات الصريحة، ثم كل اقتباس من ثلاث كلمات فأكثر لا يتكرر في أكثر من ثلاث آيات من النطاق."""
    hits = set(explicit_refs(text))
    scope = named_surahs(text) | ({cur} if cur else set())
    for f in frags(text):
        if len(f.split()) < 3: continue
        m = {(s, a) for s in scope for a, t in ayahs[s] if ' ' + f + ' ' in t}
        if 0 < len(m) <= 3: hits |= m
    return hits


def pages_text(bid):
    P = json.load(open(os.path.join(DIR, f'{bid}.json')))['pages']
    return '\n'.join(re.split(r'\n_{5,}', p['text'])[0] for p in P)   # بلا حواشي المحقق


TITLE = re.compile(r'<span data-type="title"[^>]*>(.*?)</span>')
def clean(e):
    e = re.sub(r'<[^>]+>', '', e)
    e = re.sub(r'\(\^?[٠-٩0-9]+\)|\(\^[٠-٩0-9]+', '', e)
    return re.sub(r'[ \t]+', ' ', e).replace('\n', ' ').strip()


def split_sections(t):
    """يقسم النص على عناوين السور: [(رقم السورة أو None، نص)]."""
    parts = TITLE.split(t)
    out, cur, buf = [], None, parts[0]
    for i in range(1, len(parts), 2):
        s = surah_of_title(parts[i])
        if s:
            out.append((cur, buf)); cur, buf = s, ''
        else:
            buf += '\n@@' + parts[i] + '\n'
        buf += parts[i + 1]
    out.append((cur, buf))
    return out


BOOKS = [
    ('9831', 'هداية المرتاب وغاية الحفاظ والطلاب', 'علم الدين السخاوي (ت ٦٤٣هـ)', r'(?m)^(?=[٠-٩]+ - )'),
    ('3580', 'البرهان في توجيه متشابه القرآن', 'الكرماني تاج القراء (ت نحو ٥٠٥هـ)', r'(?m)^(?=[٠-٩]+ - )'),
    ('1403', 'كشف المعاني في المتشابه من المثاني', 'بدر الدين ابن جماعة (ت ٧٣٣هـ)', r'(?m)^(?=[٠-٩]+ - مسألة)'),
    ('1340', 'درة التنزيل وغرة التأويل', 'الخطيب الإسكافي (ت ٤٢٠هـ)', r'(?m)^(?=(?:@@)?\s*(?:\[?[٠-٩]+\]?\s*)?\[?الآية )'),
    ('1419', 'ملاك التأويل', 'ابن الزبير الغرناطي (ت ٧٠٨هـ)', r'(?m)^(?=(?:@@)?\s*(?:\[?[٠-٩]+\]?\s*)?\[?الآية )'),
]
books, ent, ay = [], [], defaultdict(list)
for bi, (bid, name, author, pat) in enumerate(BOOKS):
    t = pages_text(bid)
    books.append([name, author])
    n0, nl = len(ent), 0
    for cur, body in split_sections(t):
        for e in re.split(pat, body):
            raw = e
            e = clean(re.sub(r'^@@', '', e.strip(), flags=re.M))
            if len(e) < 25 or 'فهرسة مكتبة' in e or 'ردمك' in e: continue
            hits = link(raw, cur)
            if not hits or (cur is None and bid != '9831' and not explicit_refs(raw)): continue
            # المسألة الطويلة جدًّا تُقتطع (يُعرض أولها، والكتاب كاملًا عند صاحبه)
            if len(e) > 2500: e = e[:2500].rsplit(' ', 1)[0] + ' …'
            idx = len(ent); ent.append([bi, e]); nl += 1
            for s, a in sorted(hits): ay[f'{s}:{a}'].append(idx)
    print(name, 'linked entries', nl)

print('total', len(ent), 'ayahs', len(ay))
json.dump({'b': books, 'e': ent, 'ay': ay}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))

# ---- ربط كل عبارة من mut.json بالمسائل التي تتكلم عنها هي (لا عن آياتها عمومًا) ----
# تُقبل المسألة إذا: ربطت بأحد مواضع العبارة، واشتملت على ثلاث كلمات متتالية منها (مقارنةً بهيكل الحروف
# لتجاوز فرق الرسم)، وقارنت بين موضعين فأكثر: رُبطت بسورتين من سور المواضع، أو سمّت سورة موضع آخر.
MUT = json.load(open(os.path.join(os.path.dirname(OUT), 'mut.json')))
def sk(w):
    w = re.sub(r'[ً-ٰٟۖ-ۭـ]', '', w); w = re.sub('[أإآٱ]', 'ا', w)
    w = w.replace('ة', 'ه').replace('ى', 'ي'); w = re.sub(r'[^ء-ي]', '', w)
    return re.sub('[اويءئؤ]', '', w)
# تُطلب العبارة في صدر المسألة (أول ٤٠٠ حرف)، حيث يذكر المؤلف الآيات التي يقارن بينها
ES = [' ' + ' '.join(filter(None, (sk(x) for x in re.sub(r'[^ء-ْٰٱ ]', ' ', e[1][:400]).split()))) + ' ' for e in ent]
snk = lambda s: re.sub(r'^ل', '', sk(SN[s - 1].replace('آل ', '')))
pk = {}
for pi, ph in enumerate(MUT['ph']):
    words = [w for w in (sk(w) for w in ph[0].split()) if w]; n = min(3, len(words))
    wins = {' ' + ' '.join(words[i:i + n]) + ' ' for i in range(len(words) - n + 1)}
    occ = {(s, a) for s, a, w in ph[2]}; surs = {s for s, a in occ}
    kid = {}
    for s, a in occ:
        for i in ay.get(f'{s}:{a}', []): kid.setdefault(i, set()).add(s)
    keep = []
    for i, ls in kid.items():
        if not any(x in ES[i] for x in wins): continue
        if len(surs) == 1 or len(ls) > 1 or any(snk(s) and ' ' + snk(s) in ES[i] for s in surs - ls): keep.append(i)
    if keep: pk[pi] = sorted(keep)
print('phrases with books', len(pk), 'refs', sum(map(len, pk.values())))
# نحتفظ فقط بالمسائل المستعملة
used = sorted({i for v in pk.values() for i in v}); remap = {o: k for k, o in enumerate(used)}
json.dump({'b': books, 'e': [ent[i] for i in used], 'pk': {str(p): [remap[i] for i in v] for p, v in pk.items()}},
          open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
