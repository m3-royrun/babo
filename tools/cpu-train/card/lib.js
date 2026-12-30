// 使い方: const A=require('./lib.js')('niji'); A.mkCpu({cpuSrc?, W?}) → Cpu ; A.game(decks,cpus,seed,first) → 勝者
const fs=require('fs'),vm=require('vm');
module.exports=(g,opt={})=>{
 const R=(opt.root||process.env.SRC||__dirname+'/../../..')+'/src/',strip=s=>s.replace(/^if \(typeof module.*$/mg,'');
 const rd=f=>strip(fs.readFileSync(R+f,'utf8'));
 const src=['js/shared/01b-rand.js',g+'/js/data.js','js/card/d-engine.js',g+'/js/engine.js'].map(rd).join('\n')+`
 ;globalThis.API={Game,GameBase,GameOver,parseFx,parseCardLine,tagsOf:typeof tagsOf==='function'?tagsOf:null,limOk:typeof limOk==='function'?limOk:null,clsHit:typeof clsHit==='function'?clsHit:null};
 globalThis.mkCpu=(code)=>(0,eval)('(()=>{'+code+';return Cpu})()');`;
 const c=vm.createContext({console,Math,performance,setTimeout,cnLinks:()=>undefined,cnPut:(c,n)=>n??c});new vm.Script(src,{filename:g+'.js'}).runInContext(c);
 const A=c.API;const J=JSON.parse(fs.readFileSync(process.cwd()+'/'+g+'.json'));
 A.cards=J.cards.map(x=>Object.assign(A.parseCardLine(x.l),{tx:x.tx}));A.db=Object.fromEntries(A.cards.map(x=>[x.id,x]));
 const no=id=>id.split('_')[0];A.norm=d=>{const o={};for(const[k,v]of Object.entries(d))o[no(k)]=(o[no(k)]||0)+v;return o;};
 A.mdecks=J.decks.map(d=>({n:d.n,d:A.norm(d.cards)}));A.ctx=c;
 A.mkCpu=(file,W)=>{const s=strip(fs.readFileSync(file||R+g+'/js/cpu.js','utf8'));const C=c.mkCpu(s);if(W)Object.assign(C.W,W);return C;};
 
 A.mkLook=(C,o={})=>{const look=strip(fs.readFileSync(o.look||R+'js/card/c-look.js','utf8')),nt=o.nonet?'':strip(fs.readFileSync(o.net||R+g+'/js/net.js','utf8'));c.__C=C;return new vm.Script('((Cpu)=>{'+nt+';'+look+';Cpu.__fork=lookFork;return lookPick})(__C)').runInContext(c);};
 A.play=async(decks,pick,seed,first)=>{const cfg={decks,names:['A','B'],seed,first,v:3,mode:'cpu'};let n=0;const log=[];const G=new A.Game(cfg,A.db,{ask:async r=>{if(++n>4000)throw new Error('loop '+r.act);const a=await pick[r.p](G,r,log,cfg);log.push(a);return a;}});await G.play();G.n=n;return G;};
 // 対戦に使うデッキ：pool-ゲーム.json（[[名前, {番号:枚数}], …]）。なければ、マスタのはじめのデッキ
 A.pool=(f=process.env.POOL||process.cwd()+'/pool-'+g+'.json')=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):A.mdecks.map(x=>[x.n,x.d]);
 return A;};
