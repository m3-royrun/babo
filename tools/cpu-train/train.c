// ./train 出力 エポック 学習率 [-i 初期ネット] ファイル...
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <omp.h>
#include <sys/stat.h>
#define NZ 25
#define NE 16
#define NA 8
#define NC 24
#define ND 80
#define NI (NZ*NC+ND)
#define H1 64
#define H2 24
#define B 512
typedef unsigned char u8;typedef unsigned short u16;typedef unsigned int u32;
static const float ZS[NZ]={0.3,1,0.6,1,1,1,0.12,0.25,0.12,0.08,1,0.6,1,1,1,0.12,0.25,0.12,0.08,1,1,1,0.7,1,1};
int NCARD;float*AT;int ND_;typedef struct{int n;u16 id[60];float c[60];}Deck;Deck dk[64];int ndk;
typedef struct{float E[600][NE],W1[NI][H1],b1[H1],W2[H2][H1],b2[H2],W3[H2],b3[1];}Net;
#define NP (sizeof(Net)/4)
static Net P,M,V,*Gd;
static float sg(float x){return 1/(1+expf(-x));}
static float rnd(){return (rand()/(float)RAND_MAX)*2-1;}
static float fwd(const u8*r,float*x,float*h1,float*h2){ // x: NI
  const u8*zc=r+8;const float*d=(const float*)(r+36);const u16*c=(const u16*)(d+ND);memset(x,0,NZ*NC*4);
  for(int z=0;z<NZ;z++){float*v=x+z*NC,s=ZS[z];if(z==9||z==18){Deck*D=&dk[r[z==9?6:7]];for(int k=0;k<D->n;k++){int i=D->id[k];float w=D->c[k]*s;for(int j=0;j<NE;j++)v[j]+=w*P.E[i][j];for(int j=0;j<NA;j++)v[NE+j]+=w*AT[i*NA+j];}continue;}
   for(int k=0;k<zc[z];k++){int i=*c++;for(int j=0;j<NE;j++)v[j]+=s*P.E[i][j];for(int j=0;j<NA;j++)v[NE+j]+=s*AT[i*NA+j];}}
  memcpy(x+NZ*NC,d,ND*4);memcpy(h1,P.b1,H1*4);for(int i=0;i<NI;i++){float a=x[i];if(a!=0){float*w=P.W1[i];for(int k=0;k<H1;k++)h1[k]+=a*w[k];}}
  for(int k=0;k<H1;k++)if(h1[k]<0)h1[k]=0;float y=P.b3[0];
  for(int m=0;m<H2;m++){float a=P.b2[m];for(int k=0;k<H1;k++)a+=h1[k]*P.W2[m][k];h2[m]=a>0?a:0;y+=h2[m]*P.W3[m];}return y;}
static void bwd(const u8*r,Net*g,float*x,float*h1,float*h2,float e){
  float d1[H1]={0};g->b3[0]+=e;for(int m=0;m<H2;m++)if(h2[m]>0){g->W3[m]+=e*h2[m];float a=e*P.W3[m];g->b2[m]+=a;for(int k=0;k<H1;k++){g->W2[m][k]+=a*h1[k];d1[k]+=a*P.W2[m][k];}}
  for(int k=0;k<H1;k++){if(h1[k]<=0)d1[k]=0;g->b1[k]+=d1[k];}
  for(int i=0;i<NI;i++){float a=x[i];if(a!=0){float*w=g->W1[i];for(int k=0;k<H1;k++)w[k]+=a*d1[k];}}
  const u8*zc=r+8;const float*d=(const float*)(r+36);const u16*c=(const u16*)(d+ND);
  for(int z=0;z<NZ;z++){int n=(z==9||z==18)?1:zc[z];if(!n)continue;float dv[NE];for(int j=0;j<NE;j++){float a=0;float*w=P.W1[z*NC+j];for(int k=0;k<H1;k++)a+=w[k]*d1[k];dv[j]=a*ZS[z];}
   if(z==9||z==18){Deck*D=&dk[r[z==9?6:7]];for(int k=0;k<D->n;k++){int i=D->id[k];for(int j=0;j<NE;j++)g->E[i][j]+=dv[j]*D->c[k];}}else for(int k=0;k<n;k++){int i=*c++;for(int j=0;j<NE;j++)g->E[i][j]+=dv[j];}}}
int main(int ac,char**av){char*out=av[1];float EP=atof(av[2]),LR=atof(av[3]);float mix=getenv("MIX")?atof(getenv("MIX")):0.5;int a0=4;char*init=0;if(!strcmp(av[4],"-i")){init=av[5];a0=6;}
  FILE*f=fopen("meta.bin","rb");int h[2];fread(h,4,2,f);NCARD=h[0];ndk=h[1];AT=malloc(NCARD*NA*4);fread(AT,4,NCARD*NA,f);for(int i=0;i<ndk;i++){fread(&dk[i].n,4,1,f);for(int k=0;k<dk[i].n;k++){float t[2];fread(t,4,2,f);dk[i].id[k]=t[0];dk[i].c[k]=t[1];}}fclose(f);
  size_t cap=6000000,n=0;u8**R=malloc(cap*sizeof(u8*));for(int q=a0;q<ac;q++){struct stat st;if(stat(av[q],&st))continue;u8*buf=malloc(st.st_size);f=fopen(av[q],"rb");fread(buf,1,st.st_size,f);fclose(f);size_t o=0;while(o+4<=st.st_size&&n<cap){u32 l=*(u32*)(buf+o);if(o+l>st.st_size)break;R[n++]=buf+o;o+=l;}}
  // 最後の2%を検証に（試合ごとにまとまっているので、後ろをまとめて使う）
  srand(1);size_t nv=n/50,nt=n-nv;printf("%zu手 検証%zu\n",nt,nv);
  if(init){f=fopen(init,"rb");float t[2];fread(t,4,2,f);fread(P.E,4,NCARD*NE,f);fread(P.W1,4,(size_t)NI*H1+H1+H2*H1+H2+H2+1,f);fclose(f);}
  else{for(int i=0;i<600;i++)for(int j=0;j<NE;j++)P.E[i][j]=rnd()*.3;for(int i=0;i<NI;i++)for(int k=0;k<H1;k++)P.W1[i][k]=rnd()*.1;for(int m=0;m<H2;m++){for(int k=0;k<H1;k++)P.W2[m][k]=rnd()*.2;P.W3[m]=rnd()*.2;}}
  int T=omp_get_max_threads();Gd=calloc(T,sizeof(Net));u8**S=malloc(nt*sizeof(u8*));memcpy(S,R,nt*sizeof(u8*));long st=0,tot=(long)(EP*nt/B);double lo=0,l2=0;long c=0;double t0=omp_get_wtime();
  while(st<tot){ if(st%(nt/B)==0)for(size_t i=nt-1;i>0;i--){size_t j=(((size_t)rand()<<31)|rand())%(i+1);u8*t=S[i];S[i]=S[j];S[j]=t;}
   size_t b0=(st%(nt/B))*B;double L=0;
   #pragma omp parallel reduction(+:L)
   {int id=omp_get_thread_num();Net*g=&Gd[id];memset(g,0,sizeof(Net));float x[NI],h1[H1],h2[H2];
    #pragma omp for schedule(static)
    for(int i=0;i<B;i++){const u8*r=S[b0+i];float y=sg(fwd(r,x,h1,h2)),t=mix*r[4]+(1-mix)*r[5]/255.f;L+=(y-t)*(y-t);bwd(r,g,x,h1,h2,(y-t)/B);}
   }
   st++;float lr=LR*(1-(float)st/tot)+LR*.02;float c1=1-powf(.9,st),c2=1-powf(.999,st);float*p=(float*)&P,*m=(float*)&M,*v=(float*)&V;
   #pragma omp parallel for
   for(size_t i=0;i<NP;i++){float g=0;for(int t=0;t<T;t++)g+=((float*)&Gd[t])[i];g+=1e-6f*p[i];m[i]=.9f*m[i]+.1f*g;v[i]=.999f*v[i]+.001f*g*g;p[i]-=lr*(m[i]/c1)/(sqrtf(v[i]/c2)+1e-6f);}
   lo+=L/B;c++;if(st%(tot/6+1)==0||st==tot){double e=0,e0=0,av=0;
    for(size_t i=nt;i<n;i++)av+=mix*R[i][4]+(1-mix)*R[i][5]/255.f;av/=nv;
    #pragma omp parallel for reduction(+:e,e0)
    for(size_t i=nt;i<n;i++){float x[NI],h1[H1],h2[H2];float y=sg(fwd(R[i],x,h1,h2)),t=mix*R[i][4]+(1-mix)*R[i][5]/255.f;e+=(y-t)*(y-t);e0+=(av-t)*(av-t);}
    printf("%ld/%ld 学習%.5f 検証%.5f (R2 %.4f) %.0fs\n",st,tot,lo/c,e/nv,1-e/e0,omp_get_wtime()-t0);fflush(stdout);lo=c=0;}}
  f=fopen(out,"wb");float t[2]={H1,H2};fwrite(t,4,2,f);fwrite(P.E,4,NCARD*NE,f);fwrite(P.W1,4,(size_t)NI*H1+H1+H2*H1+H2+H2+1,f);fclose(f);}
