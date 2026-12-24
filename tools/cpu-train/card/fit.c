// ./fit data.bin nin hidden epochs out.txt : 小さなネットワーク（nin→H→1）。H=0 なら足し算だけ
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
static float rf(){return rand()/(float)RAND_MAX;}
int main(int c,char**v){int I=atoi(v[2]),H=atoi(v[3]),E=atoi(v[4]);FILE*f=fopen(v[1],"rb");fseek(f,0,2);long sz=ftell(f);rewind(f);int R=I+1;long n=sz/4/R;float*D=malloc(sz);if(!fread(D,4,(size_t)n*R,f))return 1;fclose(f);long nt=n*9/10;nt-=nt%64;
 int np=H?H*(I+1)+H+1:I+1;float*w=calloc(np,4),*g=calloc(np,4),*m=calloc(np,4),*s=calloc(np,4),*best=calloc(np,4);if(H)for(int i=0;i<np;i++)w[i]=(rf()-.5)*.3;double bl=9;long t=0;float h[256];
 for(int e=0;e<=E;e++){double L=0;long k=0;int ok=0;for(long i=nt;i<n;i++){float*x=D+i*R,z=0;if(H){float*o=w+H*(I+1);z=o[H];for(int a=0;a<H;a++){float*u=w+a*(I+1),y=u[I];for(int j=0;j<I;j++)y+=u[j]*x[j];z+=o[a]*tanhf(y);}}else{z=w[I];for(int j=0;j<I;j++)z+=w[j]*x[j];}float p=1/(1+expf(-z)),y=x[I];p=fminf(fmaxf(p,1e-5),1-1e-5);L-=y>.5?log(p):log(1-p);ok+=(p>.5)==(y>.5);k++;}
  L/=k;if(L<bl){bl=L;memcpy(best,w,np*4);}if(e%4==0||e==E)printf("ep%d 検証 %.4f 正解率 %.3f\n",e,L,ok/(double)k);if(e==E)break;float lr=.003f*powf(.1f,e/(float)E);
  for(long b=0;b<nt/64;b++){memset(g,0,np*4);for(int q=0;q<64;q++){float*x=D+(long)(rf()*.999999*nt)*R,z;if(H){float*o=w+H*(I+1);z=o[H];for(int a=0;a<H;a++){float*u=w+a*(I+1),y=u[I];for(int j=0;j<I;j++)y+=u[j]*x[j];h[a]=tanhf(y);z+=o[a]*h[a];}float d=1/(1+expf(-z))-x[I];float*go=g+H*(I+1);for(int a=0;a<H;a++){go[a]+=d*h[a];float dd=d*o[a]*(1-h[a]*h[a]);float*u=g+a*(I+1);for(int j=0;j<I;j++)u[j]+=dd*x[j];u[I]+=dd;}go[H]+=d;}else{z=w[I];for(int j=0;j<I;j++)z+=w[j]*x[j];float d=1/(1+expf(-z))-x[I];for(int j=0;j<I;j++)g[j]+=d*x[j];g[I]+=d;}}
   t++;float a1=1-powf(.9f,t),a2=1-powf(.999f,t);for(int i=0;i<np;i++){float G=g[i]/64+1e-5f*w[i];m[i]=.9f*m[i]+.1f*G;s[i]=.999f*s[i]+.001f*G*G;w[i]-=lr*(m[i]/a1)/(sqrtf(s[i]/a2)+1e-8f);}}}
 f=fopen(v[5],"w");for(int i=0;i<np;i++)fprintf(f,"%s%.3g",i?",":"",best[i]);fclose(f);printf("n=%ld best %.4f\n",n,bl);}
