// デッキの仕上げ：型ごとに、育てた点から候補をたくさん作り、強い相手たちと戦わせて半分ずつにしぼる。さらに1〜4枚の入れ替えで山登り
// node final.js game 秒 evo.json 型の数 out.json   env CPUW
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads'),fs=require('fs');
if(!isMainThread){const {g,W}=workerData,A=require('./lib.js')(g),C=A.mkCpu(null,W),pk=(G,r)=>C.pick(G,r,1);
 parentPort.on('message',async L=>{const out=[];for(const x of L){try{const G=await A.play([x.a,x.b],[pk,pk],x.s,x.f);out.push(G.winner===0?1:G.winner===1?0:.5);}catch(e){out.push(null);}}parentPort.postMessage(out);});return;}
const [,,g,sec,ef,T,outf]=process.argv,A=require('./lib.js')(g),N=50,CAP=g==='marvel'?3:4,E=JSON.parse(fs.readFileSync(ef)),W=process.env.CPUW?JSON.parse(process.env.CPUW):null;
const ws=[0,1].map(()=>new Worker(__filename,{workerData:{g,W}}));let games=0;
async function run(J){const out=Array(J.length);let i=0;const B=g==='marvel'?4:12;await Promise.all(ws.map(async w=>{while(i<J.length){const a=i;i+=B;const L=J.slice(a,a+B);const r=await new Promise(q=>{w.once('message',q);w.postMessage(L);});r.forEach((v,k)=>out[a+k]=v);}}));games+=J.length;return out;}
const gs=()=>{let u=0;for(let i=0;i<6;i++)u+=Math.random();return (u-3)*1.414;};
const types=Object.entries(E).filter(x=>x[1].d).sort((a,b)=>b[1].r-a[1].r).slice(0,+T).map(([n,e])=>({n,t:e.t,d:e.d,r:e.r}));
const key=id=>g==='niji'?id:A.db[id].n;
function sample(a,sg){const it=[];for(const id in a.t){const c=A.db[id],cap=c.io?1:CAP,b=gs()*sg*.8;for(let k=0;k<cap;k++)it.push([id,a.t[id]+b+gs()*sg*.5-k*.02]);}it.sort((x,y)=>y[1]-x[1]);const d={},nm={};let n=0;for(const id in a.d)if(A.db[id].k==='C')d[id]=1;for(const [id] of it){if(n>=N)break;const q=key(id),cap=A.db[id].io?1:CAP;if((nm[q]||0)>=cap)continue;nm[q]=(nm[q]||0)+1;d[id]=(d[id]||0)+1;n++;}return d;}
function mutate(a,d0){const d={...d0},cur=Object.keys(d).filter(id=>A.db[id].k!=='C');let m=1+(Math.random()*4|0);const out=cur[Math.random()*cur.length|0];m=Math.min(m,d[out]);d[out]-=m;if(!d[out])delete d[out];
 let g2=0;while(m>0&&g2++<200){const L=Object.keys(a.t),x=L.map(id=>[id,a.t[id]+gs()*.8]).sort((p,q)=>q[1]-p[1]).slice(0,12)[Math.random()*12|0][0];if(x===out)continue;const cnt=Object.entries(d).filter(([i])=>key(i)===key(x)).reduce((t,[,n])=>t+n,0),cap=A.db[x].io?1:CAP,k=Math.min(m,cap-cnt);if(k<=0)continue;d[x]=(d[x]||0)+k;m-=k;}return m?null:d;}
// 相手：上位の型の代表（強い型ほど多く）
let foes=types.map(t=>t.d);
async function score(L,n){const J=[],M=[];const S=Array.from({length:n},(_,i)=>({o:foes[Math.min(foes.length-1,Math.random()**1.5*foes.length|0)],s:Math.random()*1e9|0,f:i&1}));L.forEach((d,i)=>S.forEach(x=>{J.push({a:d,b:x.o,s:x.s,f:x.f});M.push(i);}));const R=await run(J),t=L.map(()=>[0,0]);R.forEach((r,k)=>{if(r!=null){t[M[k]][0]+=r;t[M[k]][1]++;}});return t.map(([a,b])=>a/b);}
(async()=>{const t0=Date.now(),end=t0+sec*1000,unit=g==='marvel'?.4:1;const U=n=>Math.max(8,Math.round(n*unit/2)*2);
 for(const t of types){let L=[t.d,...Array.from({length:23},()=>sample(t,.25+Math.random()*.5))];for(const n of [40,80,160]){const s=await score(L,U(n));L=L.map((d,i)=>[d,s[i]]).sort((a,b)=>b[1]-a[1]).slice(0,Math.ceil(L.length/3)).map(x=>x[0]);}t.d=L[0];}
 const rank=async n=>{const s=await score(types.map(t=>t.d),U(n));types.forEach((t,i)=>t.v=s[i]);types.sort((a,b)=>b.v-a.v);foes=types.map(t=>t.d);};
 await rank(300);const save=()=>fs.writeFileSync(outf,JSON.stringify(types.map(t=>[t.n,t.d,t.v])));save();console.log('しぼりこみ後',games,types.map(t=>t.n.split(' ')[0]+(100*t.v).toFixed(0)).join(' '));
 let r=0,imp=0;while(Date.now()<end){r++;for(const t of types){if(Date.now()>end)break;const C=[t.d];while(C.length<9){const m=mutate(t,t.d);if(m)C.push(m);}const s=await score(C,U(100));const L=C.map((d,i)=>[d,s[i]]).slice(1).sort((a,b)=>b[1]-a[1]).slice(0,2);if(L[0][1]<=s[0])continue;const s2=await score([t.d,L[0][0],L[1][0]],U(400));const b=s2[1]>=s2[2]?1:2;if(s2[b]>s2[0]+.012){t.d=L[b-1][0];imp++;}}await rank(200);save();}
 await rank(600);save();console.log(g,'試合',games,'周',r,'入れ替え',imp);types.forEach(t=>console.log((100*t.v).toFixed(1)+'%',t.n));process.exit();})();
