import json,re,unicodedata,sys,glob,os
src=sys.argv[1]; out=sys.argv[2]
AC='́'; V='аеёиоуыэюяАЕЁИОУЫЭЮЯ'
def norm(s):
    s=s.replace('é','е'+AC).replace('á','а'+AC).replace('ó','о'+AC)
    return unicodedata.normalize('NFC',s).replace('е́','е'+AC)
def bare(w): return w.replace(AC,'').replace('ё','е').lower().strip()
def fix_mono(w):
    b=w.replace(AC,'')
    if sum(c in V for c in b)<=1 or 'ё' in b: return b
    return w
errs=[]
def load(files,n):
    rows=[]
    for f in files:
        for i,l in enumerate(open(f,encoding='utf8')):
            l=l.rstrip('\n')
            if not l.strip() or l.startswith('#'): continue
            p=[norm(x.strip()) for x in l.split('|')]
            if len(p)!=n: errs.append(f'{f}:{i+1} fields {len(p)}: {l[:60]}'); continue
            rows.append(p)
    return rows
W=load([f'{src}/words_base.txt']+sorted(glob.glob(f'{src}/words_new*.txt')),5)
E=load([f'{src}/etym_base.txt']+sorted(glob.glob(f'{src}/etym_new*.txt')),6)
words=[];etym=[];seen={}
MN={}
for l in open(f'{src}/mnemo.txt',encoding='utf8'):
    l=l.strip()
    if not l or l.startswith('#'): continue
    k,v=l.split('|',1); MN[k.strip().replace('ё','е')]=norm(v.strip())
for r in W:
    w=fix_mono(r[0])
    mk=bare(w)
    if mk not in MN: errs.append('no mnemo: '+mk)
    words.append(dict(w=w,m=r[1],n=r[2],ex=r[3],syn=r[4],hk=MN.pop(mk,'')))
    if '*' not in r[3]: errs.append('no *: '+w)
    if AC not in w and 'ё' not in w and sum(c in V for c in w)>1: errs.append('no stress word: '+w)
for r in E:
    w=fix_mono(r[0])
    etym.append(dict(w=w,src=r[1],orig=r[2],story=r[3],disputed=r[4]=='с',note=r[5]))
    if AC not in w.split()[0] and 'ё' not in w and sum(c in V for c in w)>1: errs.append('no stress etym: '+w)
    if r[4] not in 'фс': errs.append('status '+w)
for kind,lst in (('W',words),('E',etym)):
    s={}
    for x in lst:
        b=bare(x['w'])
        if b in s: errs.append(f'dup {kind}: {b}')
        s[b]=1
if MN: errs.append('unused mnemo: '+', '.join(MN))
print('words',len(words),'etym',len(etym),'new',len(words)-64,len(etym)-43)
print('\n'.join(errs) or 'OK')
open(out,'w',encoding='utf8').write('/* Сгенерировано из src/*.txt — правьте исходники */\nwindow.WORDS='+json.dumps(words,ensure_ascii=False)+';\nwindow.ETYM='+json.dumps(etym,ensure_ascii=False)+';\nwindow.BASE={words:64,etym:43};\n')
