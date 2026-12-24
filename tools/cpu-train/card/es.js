// 考え方の数字を自己対戦で鍛える: node es.js game 秒 out.json [始めのW.json]   環境変数 CPUF=cpu.js の場所
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads'),fs=require('fs');
const g=isMainThread?process.argv[2]:workerData.g,A=require('./lib.js')(g);const F=process.env.CPUF;
const C0=A.mkCpu(F),K=Object.keys(C0.W),D=A.pool().map(x=>x[1]);
if(!isMainThread){const CA=A.mkCpu(F),CB=A.mkCpu(F);const set=(C,v)=>{K.forEach((k,i)=>C.W[k]=v[i]);if(C.BN)C.BN=new WeakMap();if(C.FV)C.FV=new WeakMap();};
 parentPort.on('message',async m=>{const out=[];for(const e of m.L){set(CA,e.a);set(CB,e.b);let s=0,n=0;const pa=(G,r)=>CA.pick(G,r,1),pb=(G,r)=>CB.pick(G,r,1);for(let i=0;i<m.n;i++){const x=D[Math.random()*D.length|0],y=D[Math.random()*D.length|0],sd=Math.random()*1e9|0,f=i&1;for(const sw of [0,1]){try{const G=await A.play([x,y],sw?[pb,pa]:[pa,pb],sd,f);s+=G.winner===sw?1:G.winner===null?.5:0;n++;}catch(z){}}}out.push([s,n]);}parentPort.postMessage(out);});return;}
const [,,,sec,out,init]=process.argv;let W=K.map(k=>C0.W[k]);const B=W.slice();if(init){const o=JSON.parse(fs.readFileSync(init));W=K.map((k,i)=>o[k]??W[i]);}
const SG=B.map(w=>.2*Math.max(Math.abs(w),.15)),nrm=()=>{let u=0;for(let i=0;i<6;i++)u+=Math.random();return(u-3)*1.414;};
const NW=+process.env.WK||2,ws=Array.from({length:NW},()=>new Worker(__filename,{workerData:{g}}));const call=(w,m)=>new Promise(r=>{w.once('message',r);w.postMessage(m);});
const NP=+process.env.NP||24,NG=+process.env.NG||2,LR=+process.env.LR||.35;let m=K.map(()=>0),v=K.map(()=>0),t=0,avg=W.slice();
const test=async(a,b,n)=>{const R=await Promise.all(ws.map(w=>call(w,{L:Array.from({length:n},()=>({a,b})),n:4})));let s=0,c=0;for(const r of R)for(const [x,y] of r){s+=x;c+=y;}return [s/c,c];};
(async()=>{const T0=Date.now(),end=T0+sec*1000;let nx=T0+sec*250;while(Date.now()<end){const E=[];const R=(await Promise.all(ws.map(async w=>{const L=Array.from({length:NP},()=>{const e=K.map(nrm);return{e,a:W.map((x,i)=>x+SG[i]*e[i]),b:W.map((x,i)=>x-SG[i]*e[i])};});const r=await call(w,{L:L.map(({a,b})=>({a,b})),n:NG});return L.map((l,i)=>[l.e,r[i]]);}))).flat();
 const gr=K.map(()=>0);for(const [e,[s,n]] of R){const q=(s/n-.5);for(let i=0;i<e.length;i++)gr[i]+=q*e[i]/R.length;}t++;const lr=LR*(1-.7*(Date.now()-T0)/(sec*1000));
 for(let i=0;i<K.length;i++){m[i]=.9*m[i]+.1*gr[i];v[i]=.98*v[i]+.02*gr[i]**2;W[i]+=lr*SG[i]*(m[i]/(1-.9**t))/(Math.sqrt(v[i]/(1-.98**t))+1e-6)*.25;avg[i]+=(W[i]-avg[i])*.03;}
 if(Date.now()>nx){nx+=sec*250;const [p,c]=await test(avg,B,g==='marvel'?10:60);console.log(g,'世代',t,'はじめの値に',(100*p).toFixed(1)+'%','n='+c);}}
 const [p,c]=await test(avg,B,g==='marvel'?20:150);console.log(g,'★最後',(100*p).toFixed(1)+'% ±'+(98/Math.sqrt(c)).toFixed(1),'n='+c,'世代',t);fs.writeFileSync(out,JSON.stringify(Object.fromEntries(K.map((k,i)=>[k,+avg[i].toFixed(3)]))));process.exit();})();
