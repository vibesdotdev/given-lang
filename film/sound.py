"""Keys, clicks and a quiet tick per line of output, at the moments in events.json: {keys:[t],clicks:[t],lines:[t],bad:[t],good:[t],cut:[t],end:T}"""
import numpy as np, json, sys
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
E=json.load(open('events.json')); SR=48000; N=int(E['end']*SR); rng=np.random.default_rng(4); d=np.zeros((N+SR*3,2)); w=d.copy()
bp=lambda x,a,b:sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def put(t,s,g,pan=0,room=.2):
    i=int(t*SR); s=s/abs(s).max()*g; a=(pan+1)*np.pi/4; q=s[:,None]*np.array([np.cos(a),np.sin(a)]); d[i:i+len(s)]+=q; w[i:i+len(s)]+=q*room
def key(t,g=.3):
    n=int(.09*SR); q=np.arange(n)/SR; b=rng.uniform(.88,1.12); x=bp(rng.normal(0,1,n),900*b,5200*b)*np.exp(-q/.0045)*.8+np.sin(2*np.pi*185*b*q)*np.exp(-q/.014)*.55+bp(rng.normal(0,1,n),300,1800)*np.exp(-abs(q-.045)/.004)*.22; put(t,x,g*rng.uniform(.8,1),rng.uniform(-.2,.2),.12)
def click(t,g=.42,pan=0):
    n=int(.12*SR); q=np.arange(n)/SR; x=sum(A*bp(rng.normal(0,1,n),1400,7000)*np.exp(-abs(q-o)/.0016)*(q>=o-.0004) for o,A in ((.0008,1),(.075,.55))); x+=np.sin(2*np.pi*240*q)*np.exp(-q/.01)*.25*abs(x).max(); put(t,x,g,pan,.15)
def tone(t,f,g,dur=1.6,dec=.5,pan=0):
    n=int(dur*SR); q=np.arange(n)/SR; x=sum(A*np.sin(2*np.pi*f*m*q)*np.exp(-q/(dec*D)) for m,A,D in ((1,1,1),(2,.28,.6),(3.01,.1,.35)))*np.minimum(q/.004,1); put(t,x,g,pan,.6)
for t in E['keys']: key(t)
for t in E['clicks']: click(t)
last=-1
for t in E['lines']:
    if t-last<.028: continue
    last=t; n=int(.03*SR); q=np.arange(n)/SR; put(t,np.sin(2*np.pi*rng.uniform(1500,1900)*q)*np.exp(-q/.004),.045,rng.uniform(-.3,.3),.3)
for t in E['bad']: tone(t,146.8,.11,dec=.35); tone(t+.13,138.6,.11,dec=.6)
for t in E['good']: tone(t,440,.045,pan=-.15); tone(t+.11,659.3,.05,dec=.8,pan=.15)
for t in E['cut']:
    n=int(.22*SR); q=np.arange(n)/SR; put(t-.1,bp(rng.normal(0,1,n),250,1600)*np.sin(np.pi*q/.22)**2,.05,0,.3)
for t,f in E.get('end_notes',[]): tone(t,f,.055,4,1.5)
L=int(1.1*SR); ir=rng.normal(0,1,(L,2))*np.exp(-np.arange(L)/(.2*SR))[:,None]; ir=sosfilt(butter(1,[300,5000],'band',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0))
m=(d+np.stack([fftconvolve(w[:,c],ir[:,c])[:len(w)] for c in (0,1)],1))[:N]; m=np.tanh(m*1.3); m*=.8/abs(m).max(); f=int(.6*SR); m[-f:]*=np.linspace(1,0,f)[:,None]
wavfile.write(sys.argv[1],SR,(m*32767).astype(np.int16)); print('sound',round(E['end'],1))
