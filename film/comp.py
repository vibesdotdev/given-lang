"""Words over the picture, and the sound under it.  comp.py CLEANDIR WxH OUT.mp4 [frame ...] : with frames, only those, as pictures"""
import sys, subprocess, os, numpy as np
from PIL import Image, ImageDraw, ImageFont
from words import *
D,size,out=sys.argv[1:4]; W,H=map(int,size.split('x')); K=H/1080; FD='/tmp/claude-0/s/720462579639/scratchpad/film/fonts/'
font={}
def F(n,s): return font.setdefault((n,s),ImageFont.truetype(FD+n+'.ttf',max(8,round(s*K))))
def smooth(u): u=min(1,max(0,u)); return u*u*(3-2*u)
def line(im,text,x,y,f,ink,a):
    if a<=.004: return
    sh=Image.new('L',im.size,0); ImageDraw.Draw(sh).text((x,y),text,font=f,fill=round(255*a),anchor='ls'); im.paste(Image.new('RGB',im.size,ink),(0,0),sh)
keys=typed()
def frame(n):
    t=n/30; im=Image.open(f'{D}/{n:05d}.png').convert('RGB')
    if im.size!=(W,H): im=im.resize((W,H),Image.LANCZOS)
    a=1-smooth((t-5.1)/.5)
    if t<5.7:
        f=F('serif',74); w=max(f.getlength(l) for l in FIRST); x=(W-w)/2; k=sum(1 for q in keys if q<=t); used=0
        for j,l in enumerate(FIRST):
            s=l[:max(0,k-used)]; y=H*(.20+.088*j); line(im,s,x,y,f,INK,a)
            here= (0<=k-used<len(l)) or (j==len(FIRST)-1 and k-used>=len(l))
            if here and (t<keys[-1]+.2 or int(t*2)%2==0): line(im,'|',x+f.getlength(s)+2*K,y-4*K,f,TEAL,a)
            used+=len(l)
    for text,t0,t1,y,s,fn,ink in LINES:
        if t0<=t<t1:
            f=F(fn,s); u=(t-t0)/.7; rise=(1-min(1,u))**3*14*K; line(im,text,W*LEFT[text] if text in LEFT else (W-f.getlength(text))/2,H*y+f.size*.33+rise,f,ink,smooth((t-t0)/.45)*(1-smooth((t-t1+.4)/.4)))
    if t>41.3: im=Image.blend(im,Image.new('RGB',im.size,(0,0,0)),smooth((t-41.3)/.7))
    return im
if len(sys.argv)>4:
    for n in map(int,sys.argv[4:]): frame(n).save(f'{out}_{n:05d}.png')
    sys.exit()
N=1260; env=dict(os.environ,LD_LIBRARY_PATH='/tmp/claude-0/s/720462579639/scratchpad/ff8/lib')
p=subprocess.Popen(['/tmp/claude-0/s/720462579639/scratchpad/ff8/bin/ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',size,'-r','30','-i','-','-i','mix.wav','-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-shortest',out],stdin=subprocess.PIPE,env=env)
for n in range(N): p.stdin.write(frame(n).tobytes())
p.stdin.close(); sys.exit(p.wait())
