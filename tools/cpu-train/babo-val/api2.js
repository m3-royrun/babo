;window.API=(()=>{
 const slim=()=>{try{playFx=()=>{}}catch(e){};try{lostFlash=async()=>{}}catch(e){};try{handSoon=()=>{}}catch(e){};renderGame=()=>{};toast=()=>{};openDlg=()=>{};showCards=async()=>{};};
 const A={init(cards){DB=cards;view='game';slim();},get G(){return G},set G(x){G=x},get CPU_W(){return CPU_W},errs:ERRLOG,
  ev:s=>eval(s),
  set rec(f){NET_REC=f},set eps(e){NET_EPS=e},
  match(d1,d2,W1,W2,seed,opt={}){return new Promise((res,rej)=>{
   Math.random=rng(seed);startGame(d1,d2,'cvc');G.fast=true;G.p[0].cpuW=W1;G.p[1].cpuW=W2;const g=G;
   let last=-1,idle=0;const t0=Date.now();
   const look=()=>{if(SIM)return setImmediate0(look);if(G.over)return res({w:G.p[0].taken>G.p[1].taken?0:1,g:G,t:[G.p[0].taken,G.p[1].taken]});
    if(opt.see)opt.see(G);
    if(G.log.length!==last){last=G.log.length;idle=0}else if(++idle>200000||Date.now()-t0>600000)return res({w:-1,g:G,err:'stall'});setImmediate0(look)};setImmediate0(look);
  })}};
 let hook=null;const bt=beginTurn;beginTurn=s=>{bt(s);if(hook&&!SIM)hook(G)};A.hook=f=>{hook=f};
 A.feat=w=>[valFeat(w),valZones(w)];return A;})();
