"""The sound of the marbles, from every hit in hits.txt.  sound.py OUT.wav"""
import numpy as np, sys
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
SR=48000; T=42.0; N=int(SR*T); rng=np.random.default_rng(5)
dry=np.zeros((N+SR*3,2)); wet=np.zeros((N+SR*3,2))
def put(t,s,g,pan=0.,room=.25):
    i=int(t*SR); 
    if i<0 or i>=N: return
    a=(np.clip(pan,-1,1)+1)*np.pi/4; q=s[:,None]*np.array([np.cos(a),np.sin(a)])*g; dry[i:i+len(s)]+=q; wet[i:i+len(s)]+=q*room
def modes(f,d,a,n):
    t=np.arange(n)/SR; x=sum(A*np.sin(2*np.pi*F*t+rng.uniform(0,6.28))*np.exp(-t/D) for F,D,A in zip(f,d,a)); r=int(.0004*SR); x[:r]*=np.linspace(0,1,r); return x
click=[]  # two marbles: hard, high and short, and no two the same
for k in range(28):
    b=rng.uniform(3300,5200); x=modes(b*np.array([1,1.53,2.07,2.71]),[.020,.013,.008,.005],[1,.7,.45,.3],int(.09*SR)); m=int(.0012*SR); x[:m]+=rng.normal(0,.5,m)*np.linspace(1,0,m); click.append(x/abs(x).max())
floor=[]  # on the cloth: a dull knock with a little glass in it
for k in range(16):
    b=rng.uniform(150,215); x=modes([b,b*1.7,b*2.9,rng.uniform(2400,3300)],[.050,.032,.018,.010],[1,.55,.25,.16],int(.22*SR)); floor.append(x/abs(x).max())
rim=[]    # on the brass: it rings
for k in range(12):
    b=rng.uniform(1150,1290); x=modes(b*np.array([1,1.59,2.42,3.31,4.7]),[.34,.24,.16,.10,.05],[.7,1,.6,.4,.3],int(.9*SR)); rim.append(x/abs(x).max())
H=np.loadtxt('hits.txt'); 
for t,i,j,s,x,z in H:
    pan=x/9; g=min(s/9,1.6)**1.25
    if j==-1: put(t,floor[int(i)%16],g*.95,pan)
    elif j==-2: put(t,rim[int(i)%12],g*.30,pan,.5)
    else: put(t,click[int(i*7+j)%28],g*.30,pan)
def key(t,g):
    n=int(.05*SR); q=np.arange(n)/SR; x=rng.normal(0,1,n)*np.exp(-q/.0035)+.8*np.sin(2*np.pi*rng.uniform(170,230)*q)*np.exp(-q/.012); x=sosfilt(butter(2,[120,6500],'band',fs=SR,output='sos'),x); put(t,x/abs(x).max(),g,rng.uniform(-.15,.15),.15)
import words
for t in words.typed(): key(t,.42)
def bell(t,f,g,pan=0,d=1.0):
    n=int(2.6*SR); q=np.arange(n)/SR; x=sum(A*np.sin(2*np.pi*f*m*q)*np.exp(-q/(d*D)) for m,A,D in ((1,1,.7),(2.0,.35,.4),(3.01,.16,.22),(5.4,.07,.08))); r=int(.002*SR); x[:r]*=np.linspace(0,1,r); put(t,x,g,pan,.7)
# each one that is tried: a small high note, up as the wave goes to the right. A wrong one is low.
A=np.fromfile('out.bin','<f4').reshape(-1,229,3); P=A[int(19*60)]; bad=[97,131,29,175,150,84]; pent=[587.33,659.26,739.99,880,987.77]
for i in range(229):
    x,_,z=P[i]; t=18.6+(x+.25*z+8.6)*.105+.17
    if i in bad: bell(t,110,.34,x/9,.55); bell(t,116.5,.26,x/9,.5)
    else: u=(x+7.2)/14.4; k=int(np.clip(u*10+rng.integers(-1,2),0,9)); bell(t,pent[k%5]*2**(k//5),.022,x/9,.35)
# one wrong one, close: a low hum, and nothing else
n=int(5.4*SR); q=np.arange(n)/SR; e=np.sin(np.pi*np.clip(q/5.4,0,1))**1.2; hum=(np.sin(2*np.pi*55*q)+.5*np.sin(2*np.pi*58.3*q)+.25*np.sin(2*np.pi*110*q))*e; put(21.4,hum,.22,0,.2)
# out they go
for k in range(6):
    n=int(.42*SR); q=np.arange(n)/SR; x=sosfilt(butter(2,[500,3800],'band',fs=SR,output='sos'),rng.normal(0,1,n))*np.sin(np.pi*q/.42)**2*(q/.42); put(26.0+.16*k,x/abs(x).max(),.20,0,.5)
# back, each a step higher
land=[]
for b in bad:
    y=A[:,b,1]; z=[k for k in range(int(27*60),int(33.9*60)) if y[k]<1.2 and y[k-1]>=y[k] and y[k+1]>=y[k] and y[k-6]>2]; land.append(z[0]/60 if z else None)
print('landed',land)
for t,f in zip(land,[293.66,369.99,440,493.88,587.33,739.99]):
    if t: bell(t,f,.30,0,1.1); bell(t,f*2,.10,0,.8)
# and together
def pad(t,fs,g,up,dur):
    n=int(dur*SR); q=np.arange(n)/SR; env=np.minimum(q/up,1)**1.5*np.minimum((dur-q)/2.6,1).clip(0); 
    for k,f in enumerate(fs):
        x=sum(np.sin(2*np.pi*f*(1+c)*q+rng.uniform(0,6))/(m**1.8)*0+np.sin(2*np.pi*f*m*(1+c)*q+rng.uniform(0,6))/m**2 for m in (1,2,3) for c in (-.0016,.0013)); put(t,x*env,g/len(fs),(-1)**k*.35,.6)
pad(34.3,[73.42,146.83,220,293.66,369.99,440],.62,2.7,7.7)
bell(37.2,587.33,.26,-.2,1.5);bell(37.2,293.66,.32,.1,1.6);bell(37.2,146.83,.34,0,1.6)
L=int(1.9*SR); ir=rng.normal(0,1,(L,2))*np.exp(-np.arange(L)/(.42*SR))[:,None]; ir=sosfilt(butter(1,[250,5200],'band',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0))
mix=dry+np.stack([fftconvolve(wet[:,c],ir[:,c])[:len(wet)] for c in (0,1)],1); mix=mix[:N]
# loud and soft closer together, slowly enough that nothing pumps
w=int(.35*SR); e=np.sqrt(fftconvolve((mix**2).sum(1),np.hanning(w)/np.hanning(w).sum(),'same').clip(1e-12)); mix*=np.clip((.12/np.maximum(e,.004))**.42,.3,2.4)[:,None]
f=int(.9*SR); mix[-f:]*=np.linspace(1,0,f)[:,None]**1.5
mix=np.tanh(mix*1.15/np.percentile(abs(mix),99.95)*.8); mix*=.84/abs(mix).max()
wavfile.write(sys.argv[1],SR,(mix*32767).astype(np.int16))
r=[round(20*np.log10(np.sqrt((mix[int(s*SR):int((s+1)*SR)]**2).mean())+1e-6)) for s in range(42)]; print(r)
