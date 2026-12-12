"""حذف المكرر من «تدبر خاص» (طلب صاحب التطبيق، ديسمبر ٢٠٢٦).

القاعدة: داخل الآية الواحدة يُحذف التدبر المكرر، وكذلك ما شابه غيره بنسبة ٩٠٪ فأكثر،
ويبقى من كل مجموعة متشابهة تدبر واحد (الأطول، فإن تساويا فالأحدث).
ولا يُحذف تدبر لأن مثله عند آية أخرى.
المقارنة على التعليق وحده: يُستبعد نص الآية المقتبس بين ﴿﴾ والتشكيل والروابط والوسوم وعلامات الترقيم.

الاستعمال:
  python3 scripts/tdx_dedupe.py static/data/tadabbur_x.json [مجلد ترجمات tdx_*.txt]
يكتب الملف بعد الحذف، ويعيد ترقيم ملفات الترجمة (سطر «رقم|نص») إن أُعطي مجلدها.
"""
import json, re, sys, difflib, collections, os, glob

SIM = 0.9


def norm(t):
    t = re.sub(r'﴿[^﴾]*﴾', ' ', t)
    t = re.sub(r'[ً-ٰٟۖ-ۭـ]', '', t)
    t = re.sub(r'[إأآٱ]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه')
    t = re.sub(r'https?://\S+|#\S+|@\S+', ' ', t)
    t = re.sub(r'[^\w\s]', ' ', t)
    return ' '.join(t.split())


def keep_indices(items):
    """أرقام العناصر الباقية بترتيبها الأصلي."""
    by = collections.defaultdict(list)
    for i, it in enumerate(items):
        by[(it[0], it[1])].append(i)
    drop = set()
    for ids in by.values():
        if len(ids) < 2:
            continue
        parent = {i: i for i in ids}
        def root(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]; i = parent[i]
            return i
        nt = {i: norm(items[i][3]) for i in ids}
        for x in range(len(ids)):
            for y in range(x + 1, len(ids)):
                a, b = ids[x], ids[y]
                if nt[a] == nt[b] or difflib.SequenceMatcher(None, nt[a], nt[b], autojunk=False).ratio() >= SIM:
                    parent[root(a)] = root(b)
        groups = collections.defaultdict(list)
        for i in ids:
            groups[root(i)].append(i)
        for g in groups.values():
            if len(g) > 1:
                best = max(g, key=lambda i: (len(nt[i]), items[i][2]))
                drop.update(i for i in g if i != best)
    return [i for i in range(len(items)) if i not in drop]


def main(path, trdir=None):
    d = json.load(open(path, encoding='utf-8'))
    items = d['items']
    keep = keep_indices(items)
    newno = {old: new for new, old in enumerate(keep)}
    d['items'] = [items[i] for i in keep]
    json.dump(d, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{path}: {len(items)} → {len(keep)} (حُذف {len(items) - len(keep)})')
    if trdir:
        for f in sorted(glob.glob(os.path.join(trdir, 'tdx_*.txt'))):
            out, n = [], 0
            for line in open(f, encoding='utf-8').read().split('\n'):
                if not line.strip():
                    continue
                k, _, txt = line.partition('|')
                k = int(k)
                if k in newno:
                    out.append(f'{newno[k]}|{txt}'); n += 1
            open(f, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
            print(f'  {os.path.basename(f)}: {n} سطرًا')
    return keep


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
