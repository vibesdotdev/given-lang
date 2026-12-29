# the real files and the real output, for the film
import json,re,os,glob
def rec(n):
    if not os.path.exists(n+'.out') or not os.path.getsize(n+'.out'): return None
    raw=open(n+'.out','rb').read(); raw=raw[raw.index(b'\n')+1:]; t=0; i=0; out=[]; cur=b''
    for l in open(n+'.time'):
        a,b=l.split()[-2:]; t+=float(a); 
        for c in raw[i:i+int(b)].split(b'\n')[:-1] if 0 else [raw[i:i+int(b)]]:
            parts=(cur+c).split(b'\n'); cur=parts[-1]
            for p in parts[:-1]: out.append([round(t,1),p.decode('utf8','replace').rstrip('\r')])
        i+=int(b)
    return out
if 1: pass
D={'shop':{f:open('shop-1/'+f).read().rstrip('\n') for f in ('main.given','bookings.given','booking-page.given','kims-day.given','built-with.given')},
   'db':open('shop-1/out/src/server/db.ts').read().rstrip('\n'),'rec':{n:rec(n) for n in ('build','check1','fix1','take1','check2','go2')}}
import subprocess
sh=lambda c:subprocess.run(c,shell=True,capture_output=True,text=True).stdout
D['diff']=[l.split('\t') for l in sh('git -C barbershop diff --numstat -- out').splitlines()]
D['rec']['go']=D['rec'].pop('go2')
D['files']=[l[4:] for l in sh('git -C barbershop ls-files -- out').splitlines()]
D['gofiles']=sorted(l[len('shop-go/out/'):] for l in sh("find shop-go/out -type f -not -path '*/node_modules/*' -not -path '*/dist/*'").splitlines())
D['diff1']=open('diff.txt').read().splitlines()
D['gofind']=open('gofind.txt').read().splitlines()
D['gospec']=open('shop-go/built-with.given').read().rstrip('\n')
open('film/data.js','w').write('const D='+json.dumps(D)+'\n')
for n,r in D['rec'].items():
    if r: print(n,len(r),r[-1])
