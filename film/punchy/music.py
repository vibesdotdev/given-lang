"""The film's music and sounds, all made here: 120 beats a minute, A minor. python music.py OUT.wav"""
import numpy as np, sys
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=48000; T=75; N=T*SR; B=.5; rng=np.random.default_rng(7)
flt=lambda x,f,k='low',o=2:sosfilt(butter(o,f,k,fs=SR,output='sos'),x,axis=0)
hz=lambda m:440*2**((m-69)/12)
def buf(): return np.zeros((N+4*SR,2),np.float32)
drums,bass,pads,plk,fx,send=buf(),buf(),buf(),buf(),buf(),buf()
def put(b,t,s,g=1,pan=0,room=0):
    i=int(round(t*SR)); 
    if i<0: s=s[-i:]; i=0
    if s.ndim==1: a=(pan+1)*np.pi/4; s=s[:,None]*np.array([np.cos(a),np.sin(a)])*1.414
    n=min(len(s),len(b)-i); b[i:i+n]+=s[:n]*g
    if room: send[i:i+n]+=s[:n]*g*room
q=lambda d:np.arange(int(d*SR))/SR
def saw(f,d,det=.0):
    t=q(d); p=(t*f*(1+det)+rng.random())%1; return 2*p-1
# ---- instruments
def kick():
    t=q(.42); f=46+140*np.exp(-t/.028)+500*np.exp(-t/.004); x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.16); return np.tanh(1.7*x)+.12*flt(rng.normal(0,1,len(t)),3000,'high')*np.exp(-t/.004)
def clap():
    t=q(.35); e=sum(np.where(t>=o,np.exp(-(t-o)/.008),0) for o in (0,.011,.023))*.5+np.exp(-t/.09)*.6; s=np.stack([flt(flt(rng.normal(0,1,len(t)),900,'high'),8500) for _ in 'lr'],1); return s*e[:,None]*.5
def hat(d=.03): 
    t=q(.2); return flt(rng.normal(0,1,len(t)),7500,'high',4)*np.exp(-t/d)
def boom(d=3.5):
    t=q(d); x=np.sin(2*np.pi*np.cumsum(33+70*np.exp(-t/.09))/SR)*np.exp(-t/.9); n=np.stack([flt(rng.normal(0,1,len(t)),1800)*np.exp(-t/.35) for _ in 'lr'],1); return np.tanh(1.6*x)[:,None]+n*.5
def riser(d):
    t=q(d);u=t/d; n=rng.normal(0,1,(len(t),2)); out=np.zeros_like(n)
    for lo,c in ((400,.15),(1200,.4),(3000,.65),(7000,.9)): out+=flt(n,[lo,min(lo*2.4,20000)],'band')*np.exp(-((u-c)/.28)**2)[:,None]
    tone=sum(np.sin(2*np.pi*np.cumsum(f*2**(u*1.0))/SR) for f in (220,221.4,331))*.10; return (out+tone[:,None])*(u**2)[:,None]
def pluck(m,d=.5,br=1.):
    t=q(d); f=hz(m); x=np.sin(2*np.pi*f*t+2.6*br*np.exp(-t/.05)*np.sin(2*np.pi*f*2*t))+.35*np.sin(2*np.pi*f*2.003*t)*np.exp(-t/.08); return x*np.exp(-t/.17)*np.minimum(t/.002,1)
def supersaw(ms,d,cut,att=.02,rel=.12):
    t=q(d); L=np.zeros((len(t),2))
    for m in ms:
        for k,de in enumerate(np.linspace(-.007,.007,7)): p=(k-3)/3; s=saw(hz(m),d,de); L[:,0]+=s*(1-.6*p); L[:,1]+=s*(1+.6*p)
    L=flt(flt(L,cut,o=2),160,'high'); e=np.minimum(t/att,1)*np.minimum((d-t)/rel,1); return L*e[:,None]/len(ms)/4
def bassn(m,d,cut=520):
    t=q(d); f=hz(m); x=flt(saw(f,d)+saw(f,d,.004),cut)+1.1*np.sin(2*np.pi*f*t); return np.tanh(1.3*x)*np.minimum(t/.004,1)*np.minimum((d-t)/.03,1)
K,H,OH,C=kick(),hat(),hat(.09),clap()
# ---- the music. One chord a bar: Am F C G
CH=[([57,60,64,69],33),([57,60,65,69],29),([55,60,64,67],36),([55,59,62,67],31)]
bar=lambda t:int((t+1e-6)//2)
chord=lambda t:CH[bar(t)%4]
FULL=[(6,17),(18.5,30),(46,61.5),(64,69)]
inn=lambda t,R:any(a-1e-6<=t<b-1e-6 for a,b in R)
kicks=[]
for i in range(int(T/B)):
    t=i*B
    if inn(t,FULL): put(drums,t,K,.95); kicks.append(t)
    if inn(t,FULL) and i%2==1: put(drums,t,C,.5,0,.25)
for i in range(int(T/.125)):
    t=i*.125
    if inn(t,[(8,17),(19,30),(48,61.5),(64,69)]):
        if i%4==2: put(drums,t,OH,.26,.15)
        else: put(drums,t,H,.16*(1 if i%2==0 else .6),-.2+.4*(i%3)/2)
def fill(a,b):
    n=int((b-a)/.125)
    for i in range(n): put(drums,a+i*.125,C[:int(.1*SR)],.08+.3*(i/n)**2,0,.1)
fill(5,6);fill(17.5,18.5);fill(44,46);fill(63,64)
ROOT=lambda t:chord(t)[1]
for i in range(int(T/.25)):
    t=i*.25
    if inn(t,FULL): put(bass,t,bassn(ROOT(t)+(12 if i%8 in(3,6) else 0),.24,900 if inn(t,[(18.5,30),(46,58),(64,69)]) else 520),.42)
# chords: soft before the drop, wide and open in it
for b in range(38):
    t=b*2; ms=chord(t)[0]
    for (a,z,cut,g) in ((0,6,700,.38),(6,9,4200,.62),(9,17,2100,.5),(17,18.5,600,.45),(18.5,27.5,2600,.5),(27.5,30,6000,.62),(46,51.5,6500,.66),(51.5,61.5,2600,.48),(61.5,64,800,.5),(64,69,6500,.62)):
        s,e=max(t,a),min(t+2,z)
        if e-s>.05: put(pads,s,supersaw([m for m in ms]+[ms[0]-12],e-s+.06,cut,.02 if a else .3),g,0,.3)
# a line of sixteenths on top
PAT=[0,2,1,3,2,1,3,2]
for i in range(int(T/.125)):
    t=i*.125; ms=chord(t)[0]; m=ms[PAT[i%8]]+12
    g=0
    if t<6: g=.10+.16*t/6
    elif inn(t,[(11,17),(18.5,30)]): g=.26
    elif inn(t,[(46,69)]): g=.24
    elif t>=70 and i%2==0 and t<73.5: g=.17*(73.5-t)/3.5
    if g: put(plk,t,pluck(m+(12 if inn(t,[(18.5,30),(46,51.5),(64,69)]) and i%4==0 else 0),.45,.4+1.2*g),g,-.5+1.*(i%4)/3,.45)
# the tune, on the two big parts
for a in (18.5+1.5,46):
    for k in range(5):
        for o,m,d in ((0,76,.75),(.75,74,.25),(1,72,.5),(1.5,74,.5)):
            t=a+k*2+o; 
            if (a<40 and t<27.5) or (a>40 and t<51.4):
                nt=min(chord(t)[0]+[x+12 for x in chord(t)[0]]+[x+24 for x in chord(t)[0]],key=lambda x:abs(x-m)); x=supersaw([nt],d+.1,5200,.01,.08); put(pads,t,x,.3,0,.5)
# broken: a low note, a heart, a clock
t=q(16.2); dr=flt(saw(hz(33),16.2)+saw(hz(33),16.2,.006)+.7*saw(hz(34),16.2,.002)*np.clip((t-5)/2,0,1),260); dr*=np.clip(t/.5,0,1)*(.55+.45*np.clip((t-7)/8,0,1))*np.clip((16.05-t)/.1,0,1); put(bass,29.95,dr,.24)
for i in range(31,46):
    put(drums,i,flt(K,150),.8 if i>=34 else .55); put(drums,i+.18,flt(K,130),.4)
for i in range(int((44-34)/.25)): put(fx,34+i*.25,hat(.006),.10,.3*(-1)**i,.4)
# hits, and what leads up to them
for h,g in ((6,.8),(11,.5),(27.5,.6),(37.2,.5),(46,.85),(64,.5),(69,.8)): put(fx,h,boom(),g,0,.35)
for a,b,g in ((3,6,.34),(17,18.5,.25),(25.5,27.5,.22),(41,46,.42),(62,64,.25),(67,69,.25)): put(fx,a,riser(b-a),g,0,.15)
put(pads,69,supersaw([45,57,60,64,69,72,76],5.8,5200,.005,5.0)*np.exp(-q(5.8)/2.2)[:,None],1.0,0,.6); put(bass,69,bassn(33,3,400)*np.exp(-q(3)/1.0),.5)
# ---- what is seen is heard
def key(t,g=.3):
    d=q(.09);b=rng.uniform(.88,1.12);x=flt(rng.normal(0,1,len(d)),[900*b,5200*b],'band')*np.exp(-d/.0045)+.5*np.sin(2*np.pi*185*b*d)*np.exp(-d/.014); put(fx,t,x,g*rng.uniform(.8,1),rng.uniform(-.25,.25),.12)
def click(t,g=.5,p=0):
    d=q(.1); x=sum(A*flt(rng.normal(0,1,len(d)),[1400,7000],'band')*np.exp(-abs(d-o)/.0016)*(d>=o) for o,A in ((0,1),(.07,.5)))+.2*np.sin(2*np.pi*240*d)*np.exp(-d/.01); put(fx,t,x,g,p,.15)
def whoosh(t,g=.2):
    d=q(.36);u=d/.36; put(fx,t-.2,np.stack([flt(rng.normal(0,1,len(d)),[350,3800],'band') for _ in 'lr'],1)*(np.sin(np.pi*u)**3)[:,None],g,0,.2)
def tick(t,f,g,p=0): d=q(.12); put(fx,t,np.sin(2*np.pi*f*d)*np.exp(-d/.025),g,p,.4)
def buzz(t,g=.2,p=0): d=q(.3); put(fx,t,np.tanh(3*(saw(98,.3)+saw(103.8,.3)))*np.exp(-d/.09),g*.5,p,.3)
for i in range(0,78): 
    if i%1==0: key(.15+.03*(i+1),.2)
for i in range(20): click(6+rng.uniform(-.02,.03),.2,rng.uniform(-.8,.8)); click(37.2+rng.uniform(-.02,.03),.15,rng.uniform(-.8,.8)); buzz(37.24+i*.045,.13,-.8+1.6*(i%5)/4)
for s,a,p in (('given build',17.1,.075),('given check',34.05,.05),('given take out/src/server/db.ts',43.52,.017),('Ask for a phone number too',49.1,.055)):
    for i in range(len(s)): key(a+p*(i+1),.32)
for i in range(9): key(62+i*.066,.25)
for i in range(3): key(62.85+.12*(i+1),.4)
key(33,.6); buzz(33.02,.3)
for t in (32,48.5,51,57.5): click(t)
SCALE=[57,60,62,64,67,69,72,74,76,79,81,84,86]
RED=[int(x) for x in open('red.txt').read().split()] if len(sys.argv)>2 else []
for i in range(104):
    tick(25.5+1.9*i/104,hz(SCALE[i*12//104]+12),.085,-.6+1.2*(i%16)/15); tick(46+.7*i/104,hz(SCALE[i*12//104]+12),.06,-.6+1.2*(i%16)/15)
    if i in RED: buzz(35+i/104,.34,-.6+1.2*(i%16)/15)
    else: tick(35+i/104,700,.035)
for t in (3.6,9,14,14.125,14.25,14.375,14.5,23,40.5,44.1,51.5,54,58,61.5,64.4,64.65,64.9,66.5): whoosh(t)
# ---- together: everything steps back for the kick
duck=np.ones(N+4*SR,np.float32); d=q(.34); g=1-.72*np.exp(-d/.10)
for k in kicks: i=int(k*SR); duck[i:i+len(g)]=np.minimum(duck[i:i+len(g)],g[:len(duck)-i])
duck=duck[:,None]
L=int(2.2*SR); ir=rng.normal(0,1,(L,2))*np.exp(-np.arange(L)/(.42*SR))[:,None]; ir=flt(flt(ir,350,'high',1),6500,'low',1); ir[:int(.012*SR)]=0; ir/=np.sqrt((ir**2).sum(0))
wet=np.stack([fftconvolve(send[:,c],ir[:,c])[:len(send)] for c in(0,1)],1)
m=drums*.9+bass*duck*.95+pads*duck*.8+plk*(.5+.5*duck)*.9+wet*(.4+.6*duck)*.7+fx*.85
m=flt(m,28,'high')[:N]; m=m+.75*flt(m,2200,'high',1)
# even the loud and the soft a little, then a soft ceiling
env=np.sqrt(flt((m**2).mean(1),6,o=1).clip(1e-9)); m*=np.minimum(1,(.2/env.clip(1e-4))**.15)[:,None]
m*=.95/np.percentile(abs(m),99.9); m=np.tanh(m*1.1); f=int(1.4*SR); m[-f:]*=(np.linspace(1,0,f)**1.5)[:,None]; m*=.68/abs(m).max()
wavfile.write(sys.argv[1],SR,(m*32767).astype(np.int16))
P=np.abs(np.fft.rfft(m[18*SR:30*SR].mean(1)))**2; F=np.fft.rfftfreq(12*SR,1/SR)
print('bands',' '.join(f'{a}-{b}:{10*np.log10(P[(F>=a)&(F<b)].sum()/P.sum()):.1f}' for a,b in ((20,60),(60,120),(120,250),(250,500),(500,2000),(2000,6000),(6000,16000))))
for a,b in ((0,3),(3,6),(6,9),(9,14),(18.5,25),(27.5,30),(30,34),(37,40),(40,45.9),(46,50),(52,60),(64,69),(69,74)): x=m[int(a*SR):int(b*SR)]; print(f'{a:>5}-{b:<5} {20*np.log10(np.sqrt((x**2).mean())+1e-9):6.1f} dB')
