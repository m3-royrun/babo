// デッキ探し：型（にじ=チャンネル、まべ=色の組、ほろ=色の組）ごとに「入れると勝つカード」の点を、自己対戦で育てる
// node evo.js game 秒 [前の状態.json]
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads'),fs=require('fs');
if(!isMainThread){const {g,file,W}=workerData,A=require('./lib.js')(g),C=A.mkCpu(file,W),pk=(G,r)=>C.pick(G,r,1);
 parentPort.on('message',async L=>{const out=[];for(const x of L){try{const G=await A.play([x.a,x.b],[pk,pk],x.s,x.f);out.push(G.winner===0?1:G.winner===1?0:.5);}catch(e){out.push(null);}}parentPort.postMessage(out);});return;}
const [,,g,sec,prev]=process.argv,A=require('./lib.js')(g),N=g==='marvel'?50:50,CAP=g==='marvel'?3:4;
const cards=A.cards.filter(c=>c.k!=='C');
const arch=[];
if(g==='niji')for(const ch of A.cards.filter(c=>c.k==='C'))arch.push({n:ch.n+' '+ch.id,ch:ch.id,cs:cards.filter(c=>A.clsHit(c,ch)&&A.limOk(c,ch))});
else{const cols=g==='marvel'?'RYBGPO':'RGB';for(let i=0;i<cols.length;i++)for(let j=i;j<cols.length;j++){const S=cols[i]+(i===j?'':cols[j]);const cs=cards.filter(c=>[...c.c].every(x=>S.includes(x)));arch.push({n:S,cs});}if(g==='horo')arch.push({n:'RGB',cs:cards});}
const P=prev&&fs.existsSync(prev)?JSON.parse(fs.readFileSync(prev)):{};
for(const a of arch){a.t={};a.m={};a.r=.5;a.k=0;for(const c of a.cs){a.t[c.id]=P[a.n]?.t[c.id]??0;a.m[c.id]=N/a.cs.length*1;}a.k=P[a.n]?.k||0;a.r=P[a.n]?.r??.5;}
const SG0=+process.env.SG0||1.2;const gs=()=>{let u=0;for(let i=0;i<6;i++)u+=Math.random();return (u-3)*1.414;};
function sample(a,sg){const it=[];for(const c of a.cs){const cap=c.io?1:CAP,base=gs()*sg*.8;for(let k=0;k<cap;k++)it.push([c,a.t[c.id]+base+gs()*sg*.5]);}it.sort((x,y)=>y[1]-x[1]);const d={},nm={};let n=0;if(a.ch)d[a.ch]=1;for(const [c] of it){if(n>=N)break;const key=g==='niji'?c.id:c.n;if((nm[key]||0)>=(c.io?1:CAP))continue;nm[key]=(nm[key]||0)+1;d[c.id]=(d[c.id]||0)+1;n++;}return n===N?d:null;}
const pick=()=>{ // はじめの4割は、まだ試していない型を均等に。そのあとは勝っている型を多めに
 const f=(Date.now()-t0)/(sec*1000),mn=arch.reduce((t,a)=>t+a.k,0)/arch.length;const w=arch.map(a=>f<.4?1/(1+a.k/(mn+1))**3*Math.exp((a.r-.5)*3):Math.exp((a.r-.5)*9));let x=Math.random()*w.reduce((p,q)=>p+q,0);for(let i=0;i<w.length;i++){x-=w[i];if(x<=0)return arch[i];}return arch[0];};
const t0=Date.now(),end=t0+sec*1000;let games=0;
function upd(a,d,R,lr){const adv=R-a.r;a.k++;a.r+=(R-a.r)*(a.k<50?.05:.01);for(const c of a.cs){const n=d[c.id]||0,m=a.m[c.id];a.t[c.id]+=lr*adv*(n-m);a.m[c.id]+=(n-m)*.02;}}
function save(){const o={};for(const a of arch){let b=null;for(let i=0;i<1&&!b;i++)b=sample(a,0);o[a.n]={r:a.r,k:a.k,t:a.t,d:b};}fs.writeFileSync(process.env.OUT||'evo-'+g+'.json',JSON.stringify(o));}
setInterval(save,60000).unref();let live=0;for(let w=0;w<(+process.env.WK||2);w++){const K=new Worker(__filename,{workerData:{g,file:process.env.CPUF,W:process.env.CPUW?JSON.parse(process.env.CPUW):null}});live++;
 const next=()=>{if(Date.now()>end){K.terminate();if(!--live){save();const L=arch.slice().sort((a,b)=>b.r-a.r);console.log(g,'試合',games);for(const a of L.slice(0,24))console.log((100*a.r).toFixed(0)+'%',a.k,a.n);}return;}
  const f=(Date.now()-t0)/(sec*1000),sg=SG0-(SG0-.45)*f,lr=.09*(1-.6*f);const L=[];for(let i=0;i<(g==='marvel'?6:24);i++){const x=pick();let y=pick();if(y===x)y=pick();const a=sample(x,sg),b=sample(y,sg);if(!a||!b)continue;L.push({x,y,a,b,s:(Math.random()*1e9)|0,f:Math.random()<.5?0:1});}
  K.once('message',R=>{R.forEach((r,i)=>{if(r===null)return;games++;upd(L[i].x,L[i].a,r,lr);upd(L[i].y,L[i].b,1-r,lr);});next();});K.postMessage(L.map(({a,b,s,f})=>({a,b,s,f})));};next();}
