// ./vfit data nd ncards nzones E H H2 epochs lr out [init]  : dense + カードの埋めこみ(場所ごとに足す) → H(relu) → H2(relu) → 1
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
#include <sys/stat.h>
#include <sys/mman.h>
#include <fcntl.h>
#ifndef SH
#define SH 9
#endif
#ifndef Z
#define Z 40
#endif
static int ND,NC,NZ,E,H,H2,I,np,EP;static long n,nt,SZ;static char*D;static float*w,*m,*s,*best,lr0;static float drop=.05,wdc=1e-3f;
typedef unsigned long u64;static inline float rf(u64*S){*S^=*S<<13;*S^=*S>>7;*S^=*S<<17;return (*S>>40)/16777216.f;}
#define OE 0
#define O1 (NC*E)
#define O2 (O1+(I+1)*H)
#define O3 (O2+(H+1)*H2)
static float fwd(char*r,float*x,float*h,float*h2,short*z,int*nz,u64*S){memcpy(x,r,ND*4);memset(x+ND,0,(I-ND)*4);short*q=(short*)(r+ND*4);int k=0;for(int i=0;i<Z&&q[i]>=0;i++){if(S&&rf(S)<drop)continue;z[k++]=q[i];int zo=q[i]>>SH,c=q[i]&((1<<SH)-1);float*e=w+c*E,*t=x+ND+zo*E;for(int j=0;j<E;j++)t[j]+=e[j];}*nz=k;
 for(int a=0;a<H;a++){float*u=w+O1+a*(I+1),y=u[I];for(int j=0;j<I;j++)y+=u[j]*x[j];h[a]=y>0?y:0;}for(int a=0;a<H2;a++){float*u=w+O2+a*(H+1),y=u[H];for(int j=0;j<H;j++)y+=u[j]*h[j];h2[a]=y>0?y:0;}float*u=w+O3,y=u[H2];for(int j=0;j<H2;j++)y+=u[j]*h2[j];return y;}
static long T;static pthread_mutex_t mu=PTHREAD_MUTEX_INITIALIZER;
static void*work(void*arg){long id=(long)arg;u64 S=88172645463325252UL*(id*2+3)+id;float*g=calloc(np,4);float x[1024],h[512],h2[128],dh[512],d2[128],dx[1024];short z[Z];int nz;long steps=(long)EP*nt/128/2;for(long b=0;b<steps;b++){memset(g,0,np*4);for(int q=0;q<128;q++){char*r=D+(long)(rf(&S)*.9999999*nt)*SZ;float y=*(float*)(r+SZ-4),o=fwd(r,x,h,h2,z,&nz,&S),d=1/(1+expf(-o))-y;
  for(int a=0;a<H2;a++){g[O3+a]+=d*h2[a];d2[a]=h2[a]>0?d*w[O3+a]:0;}g[O3+H2]+=d;memset(dh,0,H*4);for(int a=0;a<H2;a++)if(d2[a]){float*u=g+O2+a*(H+1),*v=w+O2+a*(H+1),t=d2[a];for(int j=0;j<H;j++){u[j]+=t*h[j];dh[j]+=t*v[j];}u[H]+=t;}
  memset(dx,0,I*4);for(int a=0;a<H;a++)if(h[a]>0&&dh[a]){float*u=g+O1+a*(I+1),*v=w+O1+a*(I+1),t=dh[a];for(int j=0;j<I;j++){u[j]+=t*x[j];dx[j]+=t*v[j];}u[I]+=t;}
  for(int i=0;i<nz;i++){float*e=g+(z[i]&((1<<SH)-1))*E,*t=dx+ND+(z[i]>>SH)*E;for(int j=0;j<E;j++)e[j]+=t[j];}}
  long t=__sync_add_and_fetch(&T,1);float pr=t/(float)(2*steps),lr=lr0*(pr<.03?pr/.03:.5f*(1+cosf(3.14159f*pr))+.01f);float a1=1-powf(.9f,t>2000?2000:t),a2=1-powf(.999f,t>20000?20000:t);for(int i=0;i<np;i++){float G=g[i]/128;m[i]=.9f*m[i]+.1f*G;s[i]=.999f*s[i]+.001f*G*G;w[i]-=lr*((m[i]/a1)/(sqrtf(s[i]/a2)+1e-8f)+wdc*w[i]);}
  if(id==0&&b%(steps/6+1)==steps/6){double L=0;long ok=0,c=0;long st=(n-nt)/40000+1;for(long i=nt;i<n;i+=st){char*r=D+i*SZ;float y=*(float*)(r+SZ-4),p=1/(1+expf(-fwd(r,x,h,h2,z,&nz,0)));p=fminf(fmaxf(p,1e-5),1-1e-5);L-=y*log(p)+(1-y)*log(1-p);ok+=(p>.5)==(y>.5);c++;}printf("%.0f%% 検証 %.4f 正解 %.3f\n",pr*100,L/c,ok/(double)c);fflush(stdout);}}return 0;}
int main(int c,char**v){if(getenv("DROP"))drop=atof(getenv("DROP"));if(getenv("WD"))wdc=atof(getenv("WD"));ND=atoi(v[2]);NC=atoi(v[3]);NZ=atoi(v[4]);E=atoi(v[5]);H=atoi(v[6]);H2=atoi(v[7]);EP=atoi(v[8]);lr0=atof(v[9]);I=ND+NZ*E;SZ=ND*4+Z*2+4;int fd=open(v[1],O_RDONLY);struct stat st;fstat(fd,&st);n=st.st_size/SZ;D=mmap(0,st.st_size,PROT_READ,MAP_PRIVATE,fd,0);nt=n*19/20;np=O3+H2+1;w=calloc(np,4);m=calloc(np,4);s=calloc(np,4);u64 S=12345678901UL;for(int i=0;i<O1;i++)w[i]=(rf(&S)-.5)*.3;for(int i=O1;i<O2;i++)w[i]=(rf(&S)-.5)*2*sqrtf(3.f/I)*.7;for(int i=O2;i<O3;i++)w[i]=(rf(&S)-.5)*2*sqrtf(3.f/H);for(int i=O3;i<np;i++)w[i]=(rf(&S)-.5)*.5;
 if(c>11){FILE*f=fopen(v[11],"rb");if(!f||!fread(w,4,np,f))return 1;fclose(f);}
 pthread_t t[2];for(long i=0;i<2;i++)pthread_create(t+i,0,work,(void*)i);for(int i=0;i<2;i++)pthread_join(t[i],0);
 double L=0;long k=0;float x[1024],h[512],h2[128];short z[Z];int nz;for(long i=nt;i<n;i++){char*r=D+i*SZ;float y=*(float*)(r+SZ-4),p=1/(1+expf(-fwd(r,x,h,h2,z,&nz,0)));p=fminf(fmaxf(p,1e-5),1-1e-5);L-=y*log(p)+(1-y)*log(1-p);k++;}printf("n=%ld np=%d 検証 %.4f\n",n,np,L/k);FILE*f=fopen(v[10],"wb");int hd[8]={ND,NC,NZ,E,H,H2,0,0};fwrite(w,4,np,f);fclose(f);char b[200];sprintf(b,"%s.json",v[10]);f=fopen(b,"w");fprintf(f,"[%d,%d,%d,%d,%d,%d]",ND,NC,NZ,E,H,H2);fclose(f);}
