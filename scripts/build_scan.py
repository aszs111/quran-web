"""
يبني صور صفحات مصحف المدينة النبوية، طبعة ١٤٤١هـ (مجمع الملك فهد، الحجم العادي)، بلا إطار وبخلفية بيج فاتحة،
من مسح أرشيف الإنترنت (MushafMadinaHafsGreen1441، الملف MushafMadinaHafsGreen1441HQ_jp2.tar).

لكل صفحة من 3 إلى 604:
- نجد الحافة الداخلية للإطار الملوّن، ونقصّ داخلها.
- نحدد شبكة الأسطر الخمسة عشر (خانات متساوية) بحيث تنطبق على طبقة الكلمات الشفافة في التطبيق.
- نحوّل لون الورق إلى البيج الفاتح مع إبقاء الحبر والألوان (علامات الآيات وزخارف العناوين).
- نحفظ webp بعرض ثابت، ونكتب index.json بنسبة ارتفاع كل صفحة إلى عرضها.
الاستعمال: build_scan.py <مجلد jp2> <مجلد الإخراج>
"""
import sys, os, json, glob, re
from multiprocessing import Pool
import numpy as np
from PIL import Image

BG = np.array((251, 247, 236), float)   # بيج فاتح جدًا
OUT_W = 1080
LEAF_OFF = 2                            # الصفحة ٨ = الورقة ١٠
SLOTS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'slot_types.json')))

def groups(idx, gap=3):
    g = []
    for i in idx:
        if g and i - g[-1][-1] <= gap: g[-1].append(i)
        else: g.append([i])
    return [(x[0], x[-1]) for x in g]

def frame(a):
    H, W, _ = a.shape
    sat = (np.abs(a[..., 0] - a[..., 1]) + np.abs(a[..., 1] - a[..., 2]) + np.abs(a[..., 0] - a[..., 2])) > 60
    pr, pc = sat.mean(1), sat.mean(0)
    rg = groups(np.where(pr > 0.35)[0], int(H * .004)); cg = groups(np.where(pc > 0.35)[0], int(W * .006))
    top = [e for s, e in rg if 0.08 * H < e < 0.127 * H]
    bot = [s for s, e in rg if 0.87 * H < s < 0.92 * H]
    lef = [e for s, e in cg if e < 0.4 * W]
    rig = [s for s, e in cg if s > 0.6 * W]
    ok = bool(top and bot and lef and rig)
    return (max(lef) if lef else int(.11 * W), max(top) if top else int(.123 * H),
            min(rig) if rig else int(.89 * W), min(bot) if bot else int(.877 * H)), ok

def process(args):
    page, src, outdir = args
    tmask = np.array([ch == 't' for ch in SLOTS[page - 1]]) if len(SLOTS[page - 1]) == 15 else np.ones(15, bool)
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(float)
    (l0, t0, r0, b0), ok = frame(a)
    if not ok: print('frame fallback', page, flush=True)
    m = int((r0 - l0) * 0.008)
    x0, y0, x1, y1 = l0 + m, t0 + m, r0 - m, b0 - m
    c = a[y0:y1, x0:x1]
    ink = (c.mean(2) < 110) & ((c.max(2) - c.min(2)) < 60)
    h = c.shape[0]
    prof = np.convolve(ink.mean(1), np.ones(max(3, h // 120)) / max(3, h // 120), 'same')
    best = (-1, 0, 0)
    for pitch in np.arange(0.0640 * h, 0.0690 * h, 0.25):
        for c0 in np.arange(0.020 * h, 0.050 * h, 0.5):
            idx = (c0 + pitch * np.arange(15)).astype(int)
            if idx[-1] >= h: continue
            sc = prof[idx][tmask].sum()
            if sc > best[0]: best = (sc, pitch, c0)
    _, pitch, c0 = best
    t = max(0, c0 - pitch / 2); b = min(h, c0 + pitch * 14.5)
    box = (int(x0), int(y0 + t), int(x1), int(y0 + b))
    cr = np.asarray(im.crop(box)).astype(float)
    flat = cr.reshape(-1, 3); paper = np.median(flat[flat.mean(1) > 200], axis=0)
    o = (np.clip(cr / paper, 0, 1) * BG).clip(0, 255).astype(np.uint8)
    img = Image.fromarray(o)
    oh = round(img.height * OUT_W / img.width)
    img.resize((OUT_W, oh), Image.LANCZOS).save(os.path.join(outdir, f'{page:03d}.webp'), quality=80, method=6)
    return page, oh / OUT_W, float(pitch / h)

def main(jp2dir, outdir):
    os.makedirs(outdir, exist_ok=True)
    files = sorted(glob.glob(os.path.join(jp2dir, '**', '*.jp2'), recursive=True))
    leaf = {int(re.search(r'_(\d{4})\.jp2$', f).group(1)): f for f in files}
    jobs = [(p, leaf.get(p + LEAF_OFF), outdir) for p in range(3, 605)]
    miss = [p for p, f, _ in jobs if not f]
    if miss: print('missing pages', miss)
    with Pool(os.cpu_count()) as pool:
        res = sorted(pool.map(process, [j for j in jobs if j[1]]))
    print('pitch/h range', min(r[2] for r in res), max(r[2] for r in res))
    json.dump({'w': OUT_W, 'ratio': {str(p): round(r, 4) for p, r, _ in res}}, open(os.path.join(outdir, 'index.json'), 'w'))

if __name__ == '__main__':
    main(*sys.argv[1:3])
