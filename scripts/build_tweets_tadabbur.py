import json,re
from collections import defaultdict,Counter
H=re.compile(r'[ً-ٰٟۖ-ۭ]')
def sk(w):
    w=w.replace('ی','ي').replace('ک','ك').replace('ۀ','ه')
    w=H.sub('',w).replace('ـ',''); w=re.sub('[أإآٱ]','ا',w)
    w=w.replace('ة','ه').replace('ى','ي'); w=re.sub(r'[^ء-ي]','',w)
    return re.sub('[اويءئؤ]','',w)
Q=json.load(open('/home/claude/quran-web/site/data/text.json'))
AY={}; idx=defaultdict(set)
for page in Q:
    for s,a,_j,t in page:
        k=t.rfind(' '); ws=[w for w in (t[:k] if k>0 else t).split() if re.search(r'[ء-يٱ]',w)]
        AY[(s,a)]=ws; sks=[sk(w) for w in ws]
        for i in range(len(sks)-2): idx[' '.join(sks[i:i+3])].add((s,a))
def find(seg):
    """أطول تطابق للمقطع في آية: يعيد (s,a,i,j) بكلمات الآية."""
    q=[x for x in (sk(w) for w in seg.split()) if x]
    if len(q)<2: return None
    cand=Counter()
    for i in range(len(q)-2):
        for r in idx.get(' '.join(q[i:i+3]),()): cand[r]+=1
    if not cand and len(q)<=3:
        pass
    best=None
    for r,_ in cand.most_common(8):
        a=[sk(w) for w in AY[r]]
        for i in range(len(a)):
            for j in range(len(q)):
                n=0
                while i+n<len(a) and j+n<len(q) and a[i+n]==q[j+n]: n+=1
                if n>=3 and (best is None or n>best[0]): best=(n,r,i,j)
    return best
tw=json.load(open('tw.json')); seen=set(); out=[]
for x in tw:
    t=x['t']
    if '#تدبر' not in t and not re.search(r'#يوسفيات|#كليات_القرآن|#نور_الكهف',t): continue
    t=re.sub(r'https?://\S+','',t); t=re.sub(r'(^|\s)@\w+','',t)
    t=re.sub(r'#\S+','',t).strip()
    key=sk(t)[:120]
    if key in seen or len(t)<15: continue
    refs=[]
    def rep(m):
        seg=m.group(2); b=find(seg)
        if not b: return m.group(1)+H.sub('',seg)+m.group(3)
        n,r,i,j=b; qn=len([w for w in seg.split() if sk(w)])
        refs.append((n,r))
        if n>=qn-1:   # المقطع كله آية: يُكتب بالرسم العثماني
            return '﴿'+' '.join(AY[r][i-j if i>=j else 0:i-j+qn if i>=j else qn])+'﴾'
        return m.group(1)+H.sub('',seg)+m.group(3)
    body=re.sub(r'(["“”«(\[])([^"“”«»()\[\]]{6,400})(["“”»)\]])',rep,t)
    if not refs:
        b=find(t)
        if b: refs.append((b[0],b[1]))
    if not refs: continue
    n,(s,a)=max(refs)
    # نص المؤلف بلا حركات (فيه حركات مزاحة من ملف الأرشيف)، والآيات بين ﴿﴾ برسمها
    parts=re.split(r'(﴿[^﴾]*﴾)',body)
    body=''.join(p if p.startswith('﴿') else H.sub('',p) for p in parts)
    body=re.sub(r'[ \t]+',' ',body); body=re.sub(r'\n{2,}','\n',body).strip()
    # أسطر طويلة قطعها عرض صفحة الأرشيف تُوصل بما بعدها
    ls=body.split('\n'); body=ls[0]
    for l in ls[1:]: last=body.split('\n')[-1]; body+=(' ' if len(last)>95 and not last.rstrip().endswith('﴾') else '\n')+l
    body=re.sub(r'^[:\s.،]+','',body).replace('ی','ي').replace('ک','ك')
    rest=re.sub(r'﴿[^﴾]*﴾|"[^"]*"','',body)
    if len(re.findall(r'[\u0621-\u064A]',rest))<15: continue   # آية بلا تدبر
    seen.add(key); out.append([s,a,x['d'],body])
out.sort(key=lambda r:(r[0],r[1]))
# حذف المكرر والمتشابه ٩٠٪ فأكثر داخل الآية الواحدة (scripts/tdx_dedupe.py)
import sys as _s, os as _o; _s.path.insert(0,_o.path.dirname(_o.path.abspath(__file__)))
from tdx_dedupe import keep_indices
out=[out[i] for i in keep_indices(out)]
print(len(out))
json.dump({'src':'تغريدات عادل بن صالح السليم على منصة إكس (@alsalimasz)','items':out},open('tadx.json','w'),ensure_ascii=False,separators=(',',':'))
import random;random.seed(5)
for r in random.sample(out,8): print('■',r[:3],'\n',r[3][:300])
