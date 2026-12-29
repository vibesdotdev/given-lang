// 229 marbles: they fall into a tray, hit, roll and stop. Six are taken out and dropped in again, and all roll together at the end.
// sim OUT.bin HITS.txt     one record a 1/60 s: x y z for each ball; hits: time ball other(-1 floor, -2 rim) speed x z
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define N 229
#define R 0.30
#define TRAY 7.2
#define FPS 60
#define SUB 32
#define SECS 42
static double p[N][3], v[N][3], w[N][3], born[N];
static int st[N]; // 0 not there yet, 1 free, 2 carried by hand
static const int bad[6] = {97, 131, 29, 175, 150, 84};
#include "plan.h"
static double rnd(void){ static unsigned long s=88172645463325252ul; s^=s<<13; s^=s>>7; s^=s<<17; return (s>>11)/9007199254740992.0; }
static double last[N][N], lf[N], lr[N];
static FILE *hits;
static void hit(double t,int i,int j,double s,double *q){ if(s>0.35) fprintf(hits,"%.5f %d %d %.4f %.3f %.3f\n",t,i,j,s,q[0],q[2]); }
int main(int c,char**a){
  FILE*o=fopen(a[1],"wb"); hits=fopen(a[2],"w"); double h=1.0/(FPS*SUB), g=G; long steps=(long)SECS*FPS*SUB;
  for(int i=0;i<N;i++){ st[i]=0; born[i]= i==FIRST? T_FIRST : 1e9; }
  int k=0; for(int i=0;i<N;i++) if(i!=FIRST){ double u=(k+0.5)/(N-1); born[i]=T_POUR+POUR*pow(u,0.62); k++; }
  static double tgt[N][2]; int assigned=0;
  for(long s=0;s<steps;s++){ double t=s*h;
    for(int i=0;i<N;i++) if(st[i]==0&&t>=born[i]){ st[i]=1;
      if(i==FIRST){ p[i][0]=FX; p[i][1]=7.0; p[i][2]=FZ; v[i][0]=0.5; v[i][2]=0.2; v[i][1]=-2; }
      else { // a stream that wanders round the tray, as when somebody pours from a jar
        double an=2.3+ (t-T_POUR)*2.1, far=2.1+1.2*sin((t-T_POUR)*1.7);
        for(int tr=0;tr<60;tr++){ double b=rnd()*6.2832,d=0.75*sqrt(rnd()); p[i][0]=far*cos(an)+d*cos(b); p[i][2]=far*sin(an)+d*sin(b); p[i][1]=10.5+rnd()*1.2; int ok=1;
          for(int j=0;j<N;j++) if(j!=i&&st[j]){ double dx=p[i][0]-p[j][0],dy=p[i][1]-p[j][1],dz=p[i][2]-p[j][2]; if(dx*dx+dy*dy+dz*dz<4*R*R*1.05) ok=0; } if(ok)break; }
        v[i][0]=-1.6*sin(an)+0.5*(rnd()-.5); v[i][2]=1.6*cos(an)+0.5*(rnd()-.5); v[i][1]=-6; } }
    // the six
    for(int n=0;n<6;n++){ int i=bad[n]; double up=T_OUT+n*OUT_STEP;
      if(t>=up&&st[i]==1&&born[i]<1e8){ st[i]=2; born[i]=1e9; v[i][0]=v[i][1]=v[i][2]=0; }
      if(st[i]==2){ double back=t_back[n]; if(t<back){ double u=t-up; v[i][1]=26*u+30*u*u; p[i][1]+=v[i][1]*h; }
        else { st[i]=1; born[i]=2e9; double x=p[i][0],z=p[i][2]; p[i][1]=9.0; v[i][0]=0; v[i][2]=0; v[i][1]=-7; w[i][0]=w[i][1]=w[i][2]=0; (void)x;(void)z; } } }
    if(t>=T_ROLL&&!assigned){ assigned=1; FILE*q=fopen("roll.txt","w"); for(int i=0;i<N;i++) fprintf(q,"%.6f %.6f\n",p[i][0],p[i][2]); fclose(q);
      FILE*f=fopen("tgt.txt","r"); if(f){ for(int i=0;i<N;i++) if(fscanf(f,"%lf %lf",&tgt[i][0],&tgt[i][1])!=2) return 1; fclose(f);} else { fclose(o); return 3; } }
    for(int i=0;i<N;i++) if(st[i]==1){
      v[i][1]-=g*h; double sp=hypot(v[i][0],v[i][2]);
      if(p[i][1]<R+0.02){ double d=ROLLF*h; if(assigned) d=0; if(sp<=d){v[i][0]=v[i][2]=0;} else { v[i][0]*=1-d/sp; v[i][2]*=1-d/sp; } }
      if(assigned){ double e=t-T_ROLL, on=e<1?e*e*(3-2*e):1, K=(5+22*fmin(1,e/ROLL))*on, D=2*sqrt(5+22*fmin(1,e/ROLL))*0.95*on;
        // round the middle on the way there, like water going down
        double sw=3.2*on*exp(-e*1.5); double dx=tgt[i][0]-p[i][0],dz=tgt[i][1]-p[i][2];
        v[i][0]+=(K*dx-D*v[i][0]-sw*p[i][2])*h; v[i][2]+=(K*dz-D*v[i][2]+sw*p[i][0])*h; }
      for(int d=0;d<3;d++) p[i][d]+=v[i][d]*h;
    }
    // contacts
    double soft = assigned ? fmax(0.0,1-(t-T_ROLL)/(ROLL*0.85)) : 1; double RR=R*(0.90+0.10*soft); if(!assigned) RR=R;
    for(int i=0;i<N;i++) if(st[i]==1){
      if(p[i][1]<R){ double vn=-v[i][1]; p[i][1]=R; if(vn>0){ if(t-lf[i]>0.03) hit(t,i,-1,vn,p[i]); lf[i]=t; double e=vn>0.9?0.52:0; v[i][1]=e*vn;
            // the floor makes it roll: two sevenths of the slip is lost
            double ux=v[i][0]+w[i][2]*R, uz=v[i][2]-w[i][0]*R, u=hypot(ux,uz), J=fmin(0.28*(1+e)*vn, u*2/7.0); if(u>1e-9){ v[i][0]-=J*ux/u; v[i][2]-=J*uz/u; w[i][2]-=J*ux/u*2.5/R; w[i][0]+=J*uz/u*2.5/R; } } }
      double far=hypot(p[i][0],p[i][2]), lim=TRAY-R; if(far>lim&&p[i][1]<12){ double nx=p[i][0]/far,nz=p[i][2]/far,vn=v[i][0]*nx+v[i][2]*nz; p[i][0]=nx*lim;p[i][2]=nz*lim; if(vn>0){ if(t-lr[i]>0.03) hit(t,i,-2,vn,p[i]); lr[i]=t; v[i][0]-=1.55*vn*nx; v[i][2]-=1.55*vn*nz; } }
    }
    for(int i=0;i<N;i++) if(st[i]) for(int j=i+1;j<N;j++) if(st[j]&&!(st[i]==2||st[j]==2)){
      double dx=p[j][0]-p[i][0]; if(fabs(dx)>=2*RR) continue; double dz=p[j][2]-p[i][2]; if(fabs(dz)>=2*RR) continue; double dy=p[j][1]-p[i][1]; double q=dx*dx+dy*dy+dz*dz; if(q>=4*RR*RR||q<1e-12) continue;
      double d=sqrt(q),n[3]={dx/d,dy/d,dz/d},ov=2*RR-d, vn=0; for(int m=0;m<3;m++) vn+=(v[i][m]-v[j][m])*n[m];
      double push=ov*0.5*0.5; for(int m=0;m<3;m++){ p[i][m]-=push*n[m]; p[j][m]+=push*n[m]; }
      if(vn>0){ if(t-last[i][j]>0.03){ double m[3]={(p[i][0]+p[j][0])/2,0,(p[i][2]+p[j][2])/2}; hit(t,i,j,vn,m);} last[i][j]=t; double e=vn>0.6?0.86:0; if(assigned) e*=0.5; double J=(1+e)*vn/2; for(int m=0;m<3;m++){ v[i][m]-=J*n[m]; v[j][m]+=J*n[m]; } } }
    if(s%SUB==0) for(int i=0;i<N;i++){ float f[3]={(float)p[i][0],st[i]?(float)p[i][1]:60.f,(float)p[i][2]}; fwrite(f,4,3,o); }
  }
  fclose(o);fclose(hits); return 0; }
