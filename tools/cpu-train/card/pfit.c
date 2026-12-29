// ./pfit data H epochs lr out tau : 候補の点（1層）を、先読みのよさの softmax に合わせる。ReLU
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
static unsigned long S=88172645463325252ULL;static inline float rf(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>40)/16777216.f;}
int main(int c,char**v){FILE*f=fopen(v[1],"rb");fseek(f,0,2);long z=ftell(f)/4;rewind(f);float*D=malloc(z*4);if(!fread(D,4,z,f))return 1;fclose(f);int H=atoi(v[2]),E=atoi(v[3]);float lr0=atof(v[4]),tau=atof(v[6]);long*P=malloc(z/2*8),n=0;int I=(int)D[1];for(long i=0;i<z;){P[n++]=i;i+=2+(long)D[i]*((long)D[i+1]+1);}
 long nt=n*9/10;int np=H*(I+1)+H;float*w=calloc(np,4),*g=calloc(np,4),*m=calloc(np,4),*s=calloc(np,4),*best=calloc(np,4);for(int i=0;i<np;i++)w[i]=(rf()-.5)*.4;float h[64][128],zz[64],y[64];double bl=9;long t=0;
 #define FWD int K=(int)d[0];float*X=d+2,*Q=X+K*I;float mx=-9,mz=-1e9;for(int k=0;k<K;k++)mx=fmaxf(mx,Q[k]);float sy=0;for(int k=0;k<K;k++)sy+=y[k]=expf((Q[k]-mx)/tau);for(int k=0;k<K;k++)y[k]/=sy;for(int k=0;k<K;k++){float*x=X+k*I,q=0;for(int a=0;a<H;a++){float*u=w+a*(I+1),r=u[I];for(int j=0;j<I;j++)r+=u[j]*x[j];h[k][a]=r>0?r:0;q+=w[H*(I+1)+a]*h[k][a];}zz[k]=q;mz=fmaxf(mz,q);}float sz=0;for(int k=0;k<K;k++)sz+=expf(zz[k]-mz);
 for(int e=0;e<=E;e++){double L=0,R=0,R0=0;long ok=0;for(long i=nt;i<n;i++){float*d=D+P[i];FWD int b=0;for(int k=0;k<K;k++){float p=expf(zz[k]-mz)/sz;L-=y[k]*log(p+1e-9);if(zz[k]>zz[b])b=k;}ok+=Q[b]==mx;R+=mx-Q[b];R0+=mx-Q[0];}
  L/=n-nt;R/=n-nt;R0/=n-nt;if(R<bl){bl=R;memcpy(best,w,np*4);}if(e%5==0||e==E)printf("ep%d L %.4f 一致 %.3f 損 %.4f（前の考え方 %.4f）\n",e,L,ok/(double)(n-nt),R,R0);if(e==E)break;float lr=lr0*powf(.05f,e/(float)E);
  for(long b=0;b<nt/16;b++){memset(g,0,np*4);for(int q=0;q<16;q++){float*d=D+P[(long)(rf()*nt)];FWD for(int k=0;k<K;k++){float dz=expf(zz[k]-mz)/sz-y[k];float*x=X+k*I;for(int a=0;a<H;a++){g[H*(I+1)+a]+=dz*h[k][a];if(h[k][a]>0){float dd=dz*w[H*(I+1)+a];float*u=g+a*(I+1);for(int j=0;j<I;j++)u[j]+=dd*x[j];u[I]+=dd;}}}}
   t++;float a1=1-powf(.9f,t),a2=1-powf(.999f,t);for(int i=0;i<np;i++){float G=g[i]/16+1e-5f*w[i];m[i]=.9f*m[i]+.1f*G;s[i]=.999f*s[i]+.001f*G*G;w[i]-=lr*(m[i]/a1)/(sqrtf(s[i]/a2)+1e-8f);}}}
 f=fopen(v[5],"w");fprintf(f,"{\"h\":%d,\"w\":[",H);for(int i=0;i<np;i++)fprintf(f,"%s%.4g",i?",":"",best[i]);fprintf(f,"]}");fclose(f);printf("n=%ld I=%d 損 %.4f\n",n,I,bl);}
