"""Take the grain out of the frames, with the colours and the shapes as guides.  clean.py PNGDIR AOVDIR OUTDIR FPS [watch COUNT]"""
import ctypes as C, glob, os, sys, time, re
import numpy as np
from PIL import Image
import OpenEXR
D=glob.glob('/tmp/claude-0/s/720462579639/scratchpad/venv/lib/python3*/site-packages/oidn/lib.linux.x64')[0]
C.CDLL(D+'/libtbb.so.12.5',mode=C.RTLD_GLOBAL); L=C.CDLL(D+'/libOpenImageDenoise.so.1.4.3'); V=C.c_void_p; S=C.c_size_t
L.oidnNewDevice.restype=V; L.oidnNewFilter.restype=V; L.oidnNewFilter.argtypes=[V,C.c_char_p]; L.oidnNewDevice.argtypes=[C.c_int]
L.oidnCommitDevice.argtypes=[V]; L.oidnCommitFilter.argtypes=[V]; L.oidnExecuteFilter.argtypes=[V]; L.oidnReleaseFilter.argtypes=[V]
L.oidnSetSharedFilterImage.argtypes=[V,C.c_char_p,V,C.c_int,S,S,S,S,S]; L.oidnSetFilter1b.argtypes=[V,C.c_char_p,C.c_bool]
L.oidnGetDeviceError.argtypes=[V,C.POINTER(C.c_char_p)]; L.oidnSetDevice1i.argtypes=[V,C.c_char_p,C.c_int]
dev=L.oidnNewDevice(0); L.oidnCommitDevice(dev)
def run(out,**img):
    f=L.oidnNewFilter(dev,b'RT'); h,w,_=out.shape
    for k,a in list(img.items())+[('output',out)]:
        if isinstance(a,np.ndarray): L.oidnSetSharedFilterImage(f,k.encode(),a.ctypes.data,3,w,h,0,0,0)
        else: L.oidnSetFilter1b(f,k.encode(),a)
    L.oidnCommitFilter(f); L.oidnExecuteFilter(f); e=C.c_char_p()
    if L.oidnGetDeviceError(dev,C.byref(e)): sys.exit(e.value.decode())
    L.oidnReleaseFilter(f); return out
def exr(p):
    ch=OpenEXR.File(p).channels(); a=ch['RGB'].pixels if 'RGB' in ch else (ch['RGBA'].pixels[...,:3] if 'RGBA' in ch else np.stack([ch[k].pixels for k in 'RGB'],-1))
    return np.nan_to_num(np.ascontiguousarray(a,dtype=np.float32))
def clean(png,aov,out):
    c=np.ascontiguousarray(np.asarray(Image.open(png).convert('RGB'),dtype=np.float32)/255)
    al=np.clip(exr(aov+'_albedo.exr'),0,1); no=exr(aov+'_normal.exr')
    al=run(np.zeros_like(al),albedo=al); no=run(np.zeros_like(no),normal=no)
    o=run(np.zeros_like(c),color=c,albedo=al,normal=no,srgb=True,cleanAux=True)
    # a hair of noise, so that the dark table does not turn into bands
    o=o*255+np.random.default_rng(7).uniform(-.5,.5,o.shape[:2]+(1,))
    Image.fromarray(np.clip(o+.5,0,255).astype(np.uint8)).save(out,compress_level=1)
if __name__=='__main__':
    p,a,o,fps=sys.argv[1:5]; os.makedirs(o,exist_ok=True)
    for f in sorted(glob.glob(p+'/f*.png'),key=lambda x:int(re.findall(r'\d+',os.path.basename(x))[0])):
        n=int(re.findall(r'\d+',os.path.basename(f))[0]); tick=n*1000//int(fps)
        g=f'{a}/f{tick:05d}' 
        if not os.path.exists(g+'_albedo.exr'): g=f'{a}/f{tick}'
        t=time.time(); clean(f,g,f'{o}/{n:05d}.png'); print(n,round(time.time()-t,2),flush=True)
