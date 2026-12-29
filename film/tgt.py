import numpy as np
from scipy.optimize import linear_sum_assignment as lsa
P=0.606
def disc(n,c):
    out=[]
    for k,m in enumerate([3,9,15+n-76,21,28]):
        r=(0.57735+k)*P; q=np.arange(m)/m*2*np.pi+k*0.9
        out.append(np.stack([r*np.cos(q),r*np.sin(q)],1))
    q=np.concatenate(out); d=np.hypot(*(q[:,None]-q[None]).T)+9*np.eye(n); print(n,len(q),'nearest',d.min().round(3)); return q+c
C=4.0;c=[(0,-C),(-C*.8660254,C*.5),(C*.8660254,C*.5)]
T=np.concatenate([disc(77,c[0]),disc(76,c[1]),disc(76,c[2])]);A=np.loadtxt('roll.txt')
D=((A[:,None]-T[None])**2).sum(-1);i,j=lsa(D);np.savetxt('tgt.txt',T[j])
