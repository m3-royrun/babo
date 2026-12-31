/* 六刻の魔宴 — game.js（ゲーム本体。対戦は端末の中だけで進む。送るのは、だれが・いつ・どのモードで遊んだかと勝ち負けだけ）
 * ログインと公開スイッチは共用の 00-auth.js。確かめ終わると startApp() が呼ばれる（中の名前は外に出ない）
 * 保存は全部この端末の localStorage（キーの頭は babo:環境:rokkoku:）：
 *   edits:v1 図鑑で変えた数値／custom:v1 自作カード／wip:v1 「調整中」タグ／supply:v1 サプライ記録／history:v1 対戦履歴／speed 演出速度
 *   プログラムの中と引っ越しファイルでは、前の版と同じ rokkoku:○○ の名前で呼ぶ */
function startApp(){
/* ---------- 端末への保存と、値の確かめ ---------- */
const lsKey=k=>CFG.ns+k.replace(/^rokkoku:/,'');
const store={
  // 前の版（キーが rokkoku:○○ のまま）の記録があれば、それを読む
  get(key,def){try{return JSON.parse(localStorage.getItem(lsKey(key))??localStorage.getItem(key))??def}catch(_){return def}},
  set(key,val){try{localStorage.setItem(lsKey(key),JSON.stringify(val));return true}catch(_){return false}}
};
const isInt=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const isStr=(v,max)=>typeof v==='string'&&v.length<=max;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// esc() やタグの入ったHTMLを、ふつうの文字に戻す（画面に出す時はもう一度 esc() する）
const plain=h=>String(h).replace(/<[^>]+>/g,'').replace(/&(amp|lt|gt|quot|#39);/g,(_,e)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[e]));

/* =====================================================
   1. カードデータ
   ===================================================== */
/* カード裏面の紋章（裏向きのカードに使う） */
const BACK='<circle cx="50" cy="50" r="30"/><polygon points="50,22 66,72 22,40 78,40 34,72"/>';

/* y=読み（名前の並び替え用） c=C(コスト) mp=MP(マジックポイント) p=P(プライオリティ, nullは即) t1=［ターン1］
   at=表向きでプレイできる刻（vの名前） keep=廃棄できない end=リフレッシュフェイズで表向きの時の行き先（trash 廃棄／give 相手の捨札）
   tx/tag の {名前} は v の数値（図鑑で変えられる）。{+名前} は符号つき、{a~b} は範囲（1か2／1〜3） */
const CARDS={
XX:{y:'まおうのはんれい',n:'魔王の半霊',c:5,mp:0,p:0,v:{n:2,lo:1,hi:3},tx:'このターン、【魔王の半霊】を<b>{n}枚</b>アクションした場合、自分はゲームに勝利する。このカードが廃棄される時、代わりに【半霊の山札】へ戻る。<b>P</b>が{lo~hi}のカードの効果を受けない。'},
ZZ:{y:'くすぶるはい',n:'燻る灰',c:1,mp:1,p:1,v:{},tx:'―― 燃え尽きた魔術の残り火。'},
BB:{y:'しゅうえんのぎしき',n:'終焉の儀式',c:4,mp:1,p:4,at:['slot'],v:{slot:6,upto:5,get:1,mp:4},tag:'［{slot}刻にプレイ可能］',tx:'{upto}刻までの自分のカードの<b>P</b>合計が相手より大きい場合、{upto}刻までの全てのカードを裏向きにし、【半霊の山札】から【魔王の半霊】{get}枚を獲得し、このカードの<b>MP</b>を{+mp}する。'},
DD:{y:'こくぬすみのえいしょう',n:'刻盗みの詠唱',c:3,mp:1,p:null,t1:1,v:{max:4},tag:'［{max}刻までにプレイ可能］［ターン1］',tx:'次の刻も自分がプレイする。'},
EE:{y:'にじゅうえいしょうのまもん',n:'二重詠唱の魔紋',c:3,mp:1,p:3,v:{max:3,slot:4,lo:1,hi:2,times:2,mul:2,lim:7},tag:'［{max}刻までにプレイ可能］',tx:'<b>{slot}刻</b>のカードのアクション時、それの<b>P</b>が{lo~hi}の場合、効果を{times}回発動し、<b>MP</b>を{mul}倍にする。（この効果でカードの<b>MP</b>は{lim}以上にならない。）'},
FF:{y:'しこんのじゃがん',n:'覗魂の邪眼',c:2,mp:1,p:2,v:{a:1,b:1},tx:'相手の手札{a}枚を表を見ずに選んで公開し、廃棄してもよい。その後、自分の手札{b}枚を廃棄する。（廃棄できるカードがない場合、手札を公開する。）'},
GG:{y:'ぎゃくりゅうのじゅいん',n:'逆流の呪印',c:3,mp:1,p:2,v:{add:2},tx:'相手の<b>MP</b>合計が自分の<b>MP</b>合計より大きい場合、このカードの<b>MP</b>を{+add}する。'},
HH:{y:'ほしよみのすいしょう',n:'星詠みの水晶',c:3,mp:1,p:2,v:{n:2},tx:'自分の山札上から{n}枚を公開して、好きなだけ廃棄する。残りのカードを手札に加える。'},
II:{y:'かげぬすみのつめ',n:'影盗みの爪',c:3,mp:1,p:2,v:{n:1,lo:1,hi:4,m:1},tx:'相手の山札上から{n}枚を公開して、それの<b>P</b>が{lo~hi}の場合、獲得してもよい。獲得しなかった場合、相手の捨札に置く。自分の手札{m}枚を廃棄してもよい。'},
JJ:{y:'きんしょのぺーじ',n:'禁書の頁',c:3,mp:2,p:1,v:{draw:1,slot:1,cap:8},tx:'このターンのリフレッシュフェイズで、自分が引く山札の枚数を{+draw}する。次のターンの刻を{slot}増やす。（最大{cap}刻。）'},
KK:{y:'はいかぶせのじゅそ',n:'灰被せの呪詛',c:3,mp:1,p:2,v:{n:1},tx:'【灰の山札】から【燻る灰】{n}枚を相手の山札の上に置く。'},
MM:{y:'あくまのほどこし',n:'悪魔の施し',c:2,mp:2,p:2,v:{n:1},tx:'このターンのリフレッシュフェイズで、相手が引く山札の枚数を{+n}する。'},
OO:{y:'はかあらしのささやき',n:'墓荒らしの囁き',c:3,mp:2,p:1,v:{n:1},tx:'自分の捨札のカード{n}枚を選び、自分の山札の上に置くか、手札に加える。'},
LL:{y:'かせのけいやく',n:'枷の契約',c:2,mp:3,p:1,v:{c:5},tx:'自分はこのターン中、<b>C</b>が{c}以上のカードを獲得できない。'},
NN:{y:'やみのとばり',n:'闇の帳',c:4,mp:2,p:null,end:'trash',v:{},tx:'直前にプレイされたカードか、直後にプレイされるカードを裏向きにする。このターンのリフレッシュフェイズでこのカードが表向きの場合、このカードを廃棄する。'},
CC:{y:'ちぬられたつるぎ',n:'血塗られた剣',c:4,mp:1,p:4,at:['s1','s2'],v:{s1:5,s2:7},tag:'［{s1},{s2}刻にプレイ可能］',tx:'祭壇にある表向きのカード1枚まで選ぶ。それを廃棄してもよい。廃棄した場合、このターンのリフレッシュフェイズでこのカードが表向きの場合、このカードを廃棄する。'},
PP:{y:'どんよくのらくいん',n:'貪欲の烙印',c:2,mp:1,p:1,keep:1,v:{n:1},tx:'自分の手札{n}枚を廃棄する。（手札を廃棄できない場合、このカードの<b>MP</b>は0になる。）このカードは廃棄できない。'},
QQ:{y:'きせいするふちゅう',n:'寄生する腐虫',c:2,mp:1,p:1,end:'give',v:{h:3,n:1},tx:'相手の手札が{h}枚以上ある場合、相手は自分自身の手札の【燻る灰】以外のカード{n}枚を選び、廃棄する。（廃棄できるカードがない場合、相手は手札を公開する。）このターンのリフレッシュフェイズでこのカードが表向きの場合、このカードを相手の捨札に置く。'}
};
/* 図鑑で変えられる数値の名前と範囲 */
const LB={XX:{n:'勝利に必要な枚数',lo:'効果を受けないP（下）',hi:'効果を受けないP（上）'},BB:{slot:'プレイできる刻',upto:'数える刻（〜まで）',get:'獲得する半霊の枚数',mp:'MPの増減'},DD:{max:'プレイできる刻（〜まで）'},EE:{max:'プレイできる刻（〜まで）',slot:'対象の刻',lo:'対象のP（下）',hi:'対象のP（上）',times:'発動する回数',mul:'MPの倍率',lim:'MPがこの数以上にならない'},FF:{a:'相手の手札を公開する枚数',b:'自分の手札を廃棄する枚数'},GG:{add:'MPの増減'},HH:{n:'公開する枚数'},II:{n:'公開する枚数',lo:'獲得できるP（下）',hi:'獲得できるP（上）',m:'廃棄してよい手札の枚数'},JJ:{draw:'引く枚数の増減',slot:'増える刻',cap:'刻の上限'},KK:{n:'置く枚数'},MM:{n:'相手が引く枚数の増減'},OO:{n:'選ぶ枚数'},LL:{c:'獲得できなくなるC（以上）'},CC:{s1:'プレイできる刻（1つ目）',s2:'プレイできる刻（2つ目）'},PP:{n:'廃棄する手札の枚数'},QQ:{h:'相手の手札の枚数（以上）',n:'廃棄する枚数'}};
const SIGNED=new Set(),SLOTP=new Set(['BB.slot','BB.upto','DD.max','EE.max','EE.slot','JJ.cap','CC.s1','CC.s2']);
for(const[k,d]of Object.entries(CARDS))for(const m of d.tx.matchAll(/\{\+(\w+)\}/g))SIGNED.add(k+'.'+m[1]);
const RANGE=(k,t)=>SIGNED.has(k+'.'+t)?[-9,9]:SLOTP.has(k+'.'+t)?[1,8]:[0,9];
const V=(k,t)=>CARDS[k].v[t];
/* テキスト中の C / MP / P、＋X・−X・X倍、〇〇フェイズ を目立たせる */
const hl=t=>t.replace(/<b>(MP|P|C)<\/b>/g,(_,k)=>`<span class="kw ${k==='MP'?'m':k==='P'?'p':'c'}">${k}</span>`)
  .replace(/([+＋\-−])(\d+)/g,(_,g,n)=>/[+＋]/.test(g)?`<span class="nv up">+${n}</span>`:`<span class="nv dn">−${n}</span>`)
  .replace(/(\d+)倍/g,'<span class="nv up">$1倍</span>')
  .replace(/(メイン|アクション|アクワイア|リフレッシュ)フェイズ/g,'<b class="ph">$1フェイズ</b>');
const fmt=(t,d)=>t.replace(/\{(\+?)(\w+)(?:~(\w+))?\}/g,(_,sg,a,b)=>{const x=d.v[a];
  if(b){const y=d.v[b];return y===x?`${x}`:y===x+1?`${x}か${y}`:`${x}〜${y}`}
  return sg?(x>=0?'+'+x:'−'+(-x)):`${x}`});
const txOf=d=>hl(fmt(d.tx,d)),tagOf=d=>d.tag?fmt(d.tag,d):'';
/* 数値の変更（図鑑）：この端末に保存し、対戦にもそのまま使う */
const EDIT_KEY='rokkoku:edits:v1';
const BASE={};for(const[k,d]of Object.entries(CARDS))BASE[k]={c:d.c,mp:d.mp,p:d.p,v:{...d.v}};
{
  const e=store.get(EDIT_KEY,{}),pick=(v,lo,hi,df)=>isInt(v,lo,hi)?v:df;
  for(const[k,b]of Object.entries(BASE)){const d=CARDS[k],x=e[k]||{};
    d.c=pick(x.c,0,9,b.c);d.mp=pick(x.mp,0,9,b.mp);d.p=b.p===null?null:pick(x.p,0,9,b.p);
    for(const t in b.v)d.v[t]=pick(x.v&&x.v[t],...RANGE(k,t),b.v[t])}
}
function saveEdits(){
  const e={};
  for(const[k,b]of Object.entries(BASE)){const d=CARDS[k],x={},v={};
    for(const f of['c','mp','p'])if(d[f]!==b[f])x[f]=d[f];
    for(const t in b.v)if(d.v[t]!==b.v[t])v[t]=d.v[t];
    if(Object.keys(v).length)x.v=v;if(Object.keys(x).length)e[k]=x}
  store.set(EDIT_KEY,e);
}
function resetCard(k){const{v,...b}=BASE[k];Object.assign(CARDS[k],b,{v:{...v}})}
const edited=k=>{const d=CARDS[k],b=BASE[k];if(!b)return false;return d.c!==b.c||d.mp!==b.mp||d.p!==b.p||Object.keys(b.v).some(t=>d.v[t]!==b.v[t])};
const ART=k=>CARDS[k]&&CARDS[k].custom?CARDS[k].img:`img/${k}.jpg`;
/* カードの額縁（黒鉄の二重枠・四隅の飾り・上に蒼い宝石） */
{
  const corner=`<g fill="none" stroke-linecap="round"><path d="M24 150V24H150" stroke="#0a090c" stroke-width="10"/><path d="M24 150V24H150" stroke="#a49c8d" stroke-width="4"/><path d="M40 120V40H120" stroke="#6d675d" stroke-width="2.5"/><path d="M40 70Q40 40 70 40M54 92Q50 56 92 54" stroke="#8d8679" stroke-width="3"/><path d="M60 60L78 50L70 70Z" fill="#8d8679"/><path d="M14 14L34 24L24 34Z" fill="#c9c1b1" stroke="#0a090c" stroke-width="2"/><circle cx="40" cy="40" r="7" fill="#2f5fa8" stroke="#cfc7b7" stroke-width="2.5"/></g>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 630 880">
<rect x="7" y="7" width="616" height="866" rx="26" fill="none" stroke="#0a090c" stroke-width="12"/>
<rect x="9" y="9" width="612" height="862" rx="24" fill="none" stroke="#7a7368" stroke-width="5"/>
<rect x="24" y="24" width="582" height="832" rx="8" fill="none" stroke="#a49c8d" stroke-width="3"/>
<rect x="31" y="31" width="568" height="818" rx="5" fill="none" stroke="#3a363d" stroke-width="2"/>
${corner}<g transform="translate(630 0) scale(-1 1)">${corner}</g><g transform="translate(0 880) scale(1 -1)">${corner}</g><g transform="translate(630 880) scale(-1 -1)">${corner}</g>
<g><path d="M250 24Q290 24 315 46Q340 24 380 24" fill="none" stroke="#a49c8d" stroke-width="4"/><path d="M315 4L343 30L315 66L287 30Z" fill="#cfc7b7" stroke="#0a090c" stroke-width="4"/><path d="M315 14L333 31L315 54L297 31Z" fill="#2f6fd0"/><path d="M315 14L333 31L315 31Z" fill="#9cc7ff"/><path d="M297 31L315 54L315 31Z" fill="#163a78"/></g>
<g fill="#cfc7b7" stroke="#0a090c" stroke-width="3"><path d="M4 440L22 424L22 456Z"/><path d="M626 440L608 424L608 456Z"/><path d="M315 876L300 862L330 862Z"/></g>
</svg>`;
  document.documentElement.style.setProperty('--frame',`url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  // 【魔王の半霊】だけは金の額縁・紅い宝石（黒鉄の色を金に、蒼を紅に置きかえる）
  const XXC={'#a49c8d':'#d9b25a','#7a7368':'#8a6420','#6d675d':'#8c1424','#8d8679':'#c99a3e','#c9c1b1':'#ffe7a3','#cfc7b7':'#f3d58a','#3a363d':'#5a0c18','#2f5fa8':'#b0122f','#2f6fd0':'#c0182f','#9cc7ff':'#ff8a9a','#163a78':'#5a0612'};
  const svgXX=svg.replace(/#[0-9a-f]{6}/g,c=>XXC[c]||c);
  document.documentElement.style.setProperty('--frame-xx',`url("data:image/svg+xml,${encodeURIComponent(svgXX)}")`);
}
const SUPPLY_KEYS=Object.keys(BASE).filter(k=>k!=='XX'&&k!=='ZZ');
const BUILTIN=SUPPLY_KEYS.length;   // はじめから入っているサプライの種類（自作カードを除く）
const KINDS=10;                     // 1回の対戦で使うサプライの種類
// おすすめサプライ（C順）。サプライ選択の初期値とルールに使う
const DEFAULT_SUPPLY=['BB','NN','II','JJ','DD','EE','HH','MM','LL','FF'];

/* ---------- 自作カードの効果の読み取り（処理できるかのチェック）----------
   テキストを1文ずつ下の表と照らし合わせ、全ての文が読めたカードだけ対戦で効果を処理する。
   1文でも読めないカードは、C・MP・P だけを使う（一部だけ動いて混乱しないように）。
   新しい書き方に対応する時は、表に1行足して CE_HELP にも例を足す */
const sideOf=(w,i)=>w==='相手'?1-i:i;
const signed=(g,n)=>g==='-'?-n:+n;
const CE_COND=[
  [/^(自分|相手)のMP合計が(?!\1)(?:自分|相手)(?:のMP合計)?より(?:大きい|多い|高い)場合、?/,m=>i=>{const w=sideOf(m[1],i);return altarMp(w)>altarMp(1-w)}],
  [/^(自分|相手)の手札が(\d{1,2})枚(以上|以下)(?:ある|の)?場合、?/,m=>i=>{const n=G.P[sideOf(m[1],i)].hand.length;return m[3]==='以上'?n>=+m[2]:n<=+m[2]}]
];
const CE_EFF=[
  [/^このカードのMPを([+-])(\d{1,2})する$/,m=>(i,c)=>{c.add+=signed(m[1],m[2])}],
  [/^(?:(自分|相手)は)?(?:(?:自分の)?山札(?:の?上)?から)?(?:カードを)?(\d{1,2})枚(?:カードを)?引く$/,m=>i=>{const p=G.P[sideOf(m[1],i)];draw(p,+m[2]);log(`${p.name} は${m[2]}枚引いた`)}],
  [/^(?:このターンのリフレッシュフェイズで、?)?(自分|相手)が引く(?:山札の)?枚数を([+-])(\d{1,2})する$/,m=>i=>addBonus(sideOf(m[1],i),signed(m[2],m[3]))],
  [/^(自分の|相手は自分(?:自身)?の)手札(\d{1,2})枚を(?:選び、?|選んで、?)?廃棄(する|してもよい)$/,m=>async(i,c)=>{
    for(let r=0;r<+m[2];r++)if(!await discardHand(m[1]==='自分の'?i:1-i,c.k,{opt:m[3]!=='する'}))return}],
  [/^(?:【(?:灰|半霊)の山札】から)?【(燻る灰|魔王の半霊)】([1-9]\d?)枚を(?:獲得する|(自分|相手)の(山札の?上|捨札)に置く)$/,m=>i=>{
    const w=sideOf(m[3],i),pile=m[1]==='燻る灰'?G.zz:G.xx,cards=pile.splice(-m[2]).reverse(),top=m[4]&&m[4]!=='捨札';
    G.P[w][top?'deck':'disc'].push(...cards);
    if(m[3])log(`${G.P[w].name} の${top?'山札の上':'捨札'}に【${m[1]}】${cards.length}枚`);else logGet(i,cards)}],
  [/^次のターンの刻を(\d{1,2})増やす$/,m=>()=>addSlots(+m[1])],
  [/^自分はこのターン中、?Cが(\d)以上のカードを獲得できない$/,m=>i=>lockCost(i,+m[1])]
];
// カードそのものの性質（条件をつけられない）
const CE_TRAIT=[
  [/^このカードは廃棄できない$/,()=>({keep:1})],
  [/^このターンのリフレッシュフェイズで、?このカードが表向きの場合、?このカードを(廃棄する|相手の捨札に置く)$/,m=>({end:m[1]==='廃棄する'?'trash':'give'})]
];
const CE_TAG=[
  [/^(\d(?:[,、・]\d)*)刻にプレイ可能$/,m=>{const ns=m[1].split(/[,、・]/);return{at:ns.map((_,j)=>'s'+j),v:Object.fromEntries(ns.map((n,j)=>['s'+j,+n]))}}],
  [/^(\d)刻までにプレイ可能$/,m=>({v:{max:+m[1]}})],
  [/^ターン1$/,()=>({t1:1})]
];
const CE_HELP=['このカードのMPを+2する。','自分は1枚引く。','相手が引く枚数を+1する。','自分の手札1枚を廃棄する。（してもよい）','相手は自分の手札1枚を選び、廃棄する。','【燻る灰】1枚を相手の山札の上に置く。','【魔王の半霊】1枚を獲得する。','次のターンの刻を1増やす。','自分はこのターン中、Cが5以上のカードを獲得できない。','このカードは廃棄できない。','このターンのリフレッシュフェイズでこのカードが表向きの場合、このカードを廃棄する。（相手の捨札に置く）','条件：「相手のMP合計が自分より大きい場合、」「相手の手札が3枚以上ある場合、」を文の頭につけられる','条件の欄：［5,7刻にプレイ可能］［3刻までにプレイ可能］［ターン1］'];
const ruleHit=(rules,t)=>{for(const[re,make]of rules){const m=t.match(re);if(m)return{m,out:make(m)}}return null};
// 戻り値：ok=全部読めた list=[{s:文,ok}] def=カードに足す性質（ok の時だけ中身がある）
function readEffect(tx,tag){
  const norm=t=>String(t||'').normalize('NFKC').replace(/[−‐–](?=\d)/g,'-').replace(/捨て札/g,'捨札').replace(/[^\S\n]/g,'');
  const def={v:{},ops:[]},list=[];
  const add=(s,ok)=>list.push({s,ok:!!ok});
  for(const s of norm(tag).split(/[\[\]\n]/).filter(Boolean)){
    const h=ruleHit(CE_TAG,s);add(`［${s}］`,h);
    if(h){const{v,...rest}=h.out;Object.assign(def,rest);Object.assign(def.v,v)}
  }
  for(const s of norm(tx).split(/[。\n]/).filter(Boolean)){
    if(/^[―—─]{2}/.test(s)){add(s,true);continue}   // 「――」で始まる文は雰囲気の文章
    const tr=ruleHit(CE_TRAIT,s);if(tr){add(s,true);Object.assign(def,tr.out);continue}
    const cond=ruleHit(CE_COND,s),h=ruleHit(CE_EFF,cond?s.slice(cond.m[0].length):s);
    add(s,h);
    if(h)def.ops.push(cond?async(i,c)=>{if(cond.out(i))await h.out(i,c)}:h.out);
  }
  const ok=list.every(x=>x.ok);
  return{ok,list,def:ok?def:{v:{}}};
}

/* ---------- 自作カード（図鑑の「カードを追加」）----------
   名前・テキストは入力された文字なので、esc() してから画面に出す。読み込む時も形と長さを確かめる */
const CUST_KEY='rokkoku:custom:v1',CUST_MAX=30;
const okCust=x=>!!x&&typeof x==='object'&&/^U[a-z0-9]{1,14}$/.test(x.id)&&isStr(x.n,12)&&x.n.trim()!==''
  &&isStr(x.tx,160)&&isStr(x.tag??'',30)&&isInt(x.c,0,9)&&isInt(x.mp,0,9)&&(x.p===null||isInt(x.p,0,9))
  &&(!x.img||(isStr(x.img,299999)&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.img)));
const safeTx=t=>esc(t).replace(/[{}]/g,m=>m==='{'?'｛':'｝').replace(/\n/g,'<br>');
function custDef(x){
  const e=readEffect(x.tx,x.tag);
  return{y:x.n,n:esc(x.n),c:x.c,mp:x.mp,p:x.p,tag:x.tag?safeTx(x.tag):'',tx:safeTx(x.tx),img:x.img||'',custom:1,works:e.ok,...e.def};
}
function custApply(x){CARDS[x.id]=custDef(x);if(!SUPPLY_KEYS.includes(x.id))SUPPLY_KEYS.push(x.id)}
function custSave(){const ok=store.set(CUST_KEY,CUST);if(!ok)toast('保存できる量をこえた。画像つきのカードを減らしてね');return ok}
const listOf=(key,ok,max)=>{const a=store.get(key,[]);return(Array.isArray(a)?a:[]).filter(ok).slice(0,max)};
let CUST=listOf(CUST_KEY,okCust,CUST_MAX);
CUST.forEach(custApply);
/* ---------- 「調整中」タグ（図鑑でつける。サプライ選択の絞り込みにも使う） ---------- */
const WIP_KEY='rokkoku:wip:v1';
const WIP=new Set(listOf(WIP_KEY,k=>!!CARDS[k],99));
function toggleWip(k,on=!WIP.has(k)){WIP[on?'add':'delete'](k);store.set(WIP_KEY,[...WIP])}
const wipTag=k=>WIP.has(k)?'<span class="wip">調整中</span>':'';
// 画像を 640×400 に切り抜いて JPEG にする（保存の量を小さくするため）
async function toArt(file){
  const url=URL.createObjectURL(file);
  try{
    const im=new Image();im.src=url;await im.decode();
    const W=640,H=400,cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const r=Math.max(W/im.naturalWidth,H/im.naturalHeight),w=im.naturalWidth*r,h=im.naturalHeight*r;
    cv.getContext('2d').drawImage(im,(W-w)/2,(H-h)/2,w,h);
    return cv.toDataURL('image/jpeg',.82);
  }finally{URL.revokeObjectURL(url)}
}
const START_ASH=7,HAND=5,AREA=5;   // 初期デッキ・手札・サプライに並べる枚数（どれも固定）
const COPIES=5;   // サプライに入れる枚数（どのカードも同じ）
const SLOTS=6;    // ふつうのターンの刻の数（【禁書の頁】で次のターンだけ増える）
const MP_WINS=[0,8,9,10,11,12],MP_WIN=9;   // MP勝利の目標（0はなし）と、はじめの値
const D=k=>CARDS[k];
// カードの色はCで決まる（C1 灰／C2 翠／C3 蒼／C4 紫／C5 紅）
const CCOL={1:'#8a7d72',2:'#3f9070',3:'#4a78c4',4:'#8e52c8',5:'#c0304f'};
const colOf=d=>CCOL[Math.min(5,Math.max(1,d.c))];

/* =====================================================
   2. カード描画（C / MP / P を必ず表記）
   ===================================================== */
const pShort=d=>d.p===null?'即':d.p;
const gem=d=>`<span class="gem"><small>C</small>${d.c}</span>`;
// Pの丸の濃さ（p0〜p5）：大きいほど濃い赤、P0は薄い赤。即とP5以上は一番濃い
const pLv=d=>d.p===null?5:Math.min(Math.max(d.p|0,0),5);
const foot=(d,mp=d.mp)=>`<div class="ft"><span class="m"><small>MP</small>${mp}</span><span class="p p${pLv(d)}"><small>P</small>${pShort(d)}</span></div>`;

// 読む用カードの文章が枠に収まるまで文字を少しずつ小さくする
function fitText(root=document){
  for(const t of root.querySelectorAll('.cm.rd .t,.card .tx')){
    t.style.fontSize='';
    if(!t.clientHeight)continue;
    let f=parseFloat(getComputedStyle(t).fontSize);
    for(let n=0;n<20&&t.scrollHeight>t.clientHeight+1;n++){f*=.94;t.style.fontSize=f+'px'}
  }
}
// 明朝フォントの読み込みで文字幅が変わるので、読み終えたらもう一度合わせる
document.fonts?.ready.then(()=>fitText());
function cardFull(k){
  const d=D(k);
  return `<div class="cw" data-zk="${k}"><div class="card${k==='XX'?' xx':''}" style="--c:${colOf(d)}">
  ${gem(d)}<div class="art">${ART(k)?`<img src="${ART(k)}" alt="" loading="lazy" draggable="false">`:''}</div>
  <div class="plate"><span class="nm gold">${d.n}</span></div>
  <div class="tag">${tagOf(d)}</div>
  <div class="tx">${txOf(d)}</div>
  ${foot(d)}</div></div>`;
}
// rd=読む用（準備・選択画面）。文章の長さで文字サイズを変えて全文を収める
const txLen=d=>fmt(d.tx,d).replace(/<[^>]+>/g,'').length+tagOf(d).length;
// o.slot=祭壇に置かれたカード（×2とMPの変化を表示）
function cardMid(k,rd,o={}){
  const d=D(k),L=txLen(d),lv=!rd?'':L>90?'l3':L>55?'l2':L>30?'l1':'';
  const cls=['cm',k==='XX'&&'xx',rd&&'rd',rd&&(L>80||o.slot)&&'long',o.slot&&'sl'].filter(Boolean).join(' ');
  return `<div class="cw" data-zk="${k}"><div class="${cls}" style="--c:${colOf(d)};--art:${ART(k)?`url('${ART(k)}')`:'none'}">${o.x>1?`<i class="x2">×${o.x}</i>`:''}
  <div class="h">${gem(d)}<span class="nn gold${d.n.length>=7?' ln':''}">${d.n}</span></div>
  <div class="ic"></div>${d.tag&&!o.slot?`<div class="tg">${tagOf(d)}</div>`:''}<div class="t ${lv}">${txOf(d)}</div>
  ${foot(d,o.mp??d.mp)}</div></div>`;
}
// 祭壇の裏向きカード。peek=自分のカードなら何を伏せたかを小さく表示
function cardBack(peek){
  return `<div class="cw"${peek?` data-zk="${peek}"`:''}><div class="mc back"><svg viewBox="0 0 100 100" class="ico">${BACK}</svg>${peek?`<span class="own">${D(peek).n}</span>`:''}</div></div>`;
}
/* =====================================================
   3. 共通ユーティリティ
   ===================================================== */
const $=s=>document.querySelector(s);
let GEN=0;   // ゲームを捨てたら古い非同期処理を止めるための世代番号
// 演出速度（1.0〜2.0倍）。準備画面とメニューのバーで選ぶ（この端末に控える）
let SPX=Math.min(2,Math.max(1,+store.get('rokkoku:speed',1)||1));
const spdBar=()=>`<label class="spd"><span>演出速度<output>${SPX.toFixed(1)}倍</output></span><input type="range" data-spd min="1" max="2" step="0.1" value="${SPX}"></label>`;
document.addEventListener('input',e=>{if(!e.target.matches('[data-spd]'))return;SPX=+e.target.value;e.target.closest('.spd').querySelector('output').textContent=SPX.toFixed(1)+'倍';store.set('rokkoku:speed',SPX);RFX.speed(SPX)});
RFX.speed(SPX);
const sleep=ms=>{const g=GEN;return new Promise((r,j)=>setTimeout(()=>GEN===g?r():j('stale'),ms/SPX))};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
let UID=0;const mk=k=>({uid:++UID,k});
const isNum=c=>typeof D(c.k).p==='number';
// 半霊は、Pが1〜3のカード（src）の効果を受けない
const immune=(c,src)=>c.k==='XX'&&D(src).p!==null&&D(src).p>=V('XX','lo')&&D(src).p<=V('XX','hi');
// 廃棄できるか（src＝廃棄しようとしているカード）
const canTrash=(c,src)=>!D(c.k).keep&&!immune(c,src);
const nm=c=>`【${D(c.k).n}】`;
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),1600)}

// 名前は入力された文字：HTMLに使う記号を外し、16文字までにする
const cleanName=v=>String(v??'').replace(/[<>&"'`\\]/g,'').replace(/\s+/g,' ').trim().slice(0,16);
const NAMES={cpu:['あなた','CPU'],hot:['プレイヤー1','プレイヤー2'],solo:['光の魔導士','影の魔導士']};
const S={view:'play',viewer:0,sel:null,
  cfg:{mode:'cpu',lv:store.get('rokkoku:cpulv','s')==='n'?'n':'s',names:[...NAMES.cpu],types:[...DEFAULT_SUPPLY],mpWin:MP_WIN}};
let G=null;

/* =====================================================
   4. モーダル・視点切替
   ===================================================== */
// spec: {title,msg,cards:[{k,val,cost,dis,note,cls,flow,head}],max,min,limit,big,peek,buttons:[{label,v,pri,need,dis}]}
// cls：追加のクラス（doom＝廃棄候補）。flow：カードの上の小さな見出し。head：このカードの前に入れる行の見出し（行を改める）
// peek：「盤面を見る」ボタンを出す（対戦中の選択画面）
function modal(spec){
  return new Promise(res=>{
    const m=$('#modal'),sel=new Set(),cards=spec.cards||[];
    const sum=()=>[...sel].reduce((s,i)=>s+(cards[i].cost||0),0);
    const draw=()=>{
      const n=sel.size;
      const gs=spec.cols?` style="grid-template-columns:repeat(${spec.cols},minmax(0,1fr))"`:'';
      const body=spec.big?`<div class="big">${cardFull(cards[0].k)}</div>`
        :cards.length?`<div class="cgrid"${gs}>${cards.map((c,i)=>`${c.head?`<div class="ghead">${c.head}</div>`:''}<div data-i="${i}" class="${sel.has(i)?'sel':c.dis?'dis':''} ${c.cls||''}">${c.flow?`<span class="flow">${c.flow}</span>`:''}${cardMid(c.k,1)}${c.note?`<div class="note">${c.note}</div>`:''}</div>`).join('')}</div>`:'';
      const pk=spec.peek&&G&&$('#game')?'<button class="peekb" data-peek="1">盤面を見る</button>':'';
      m.innerHTML=`<div class="mbox"><div class="mhead"><h2>${spec.title||''}</h2>${pk}</div>${spec.msg?`<div class="msg">${spec.msg}</div>`:''}${body}
      ${spec.limit!=null?`<div class="total">選んだカードのC合計 <b>${sum()}</b> / MP <b>${spec.limit}</b></div>`:''}
      <div class="mbtns">${(spec.buttons||[{label:'閉じる'}]).map((b,i)=>{const bad=b.need&&(n<(spec.min||0)||n>(spec.max??99));return `<button data-b="${i}" class="${b.pri?'pri':''}" ${bad||b.dis?'disabled':''}>${b.label}</button>`}).join('')}</div></div>`;
    };
    m.onclick=e=>{
      if(e.target.closest('[data-peek]'))return peekBoard(m);
      const cd=e.target.closest('[data-i]');
      if(cd&&spec.max){
        const i=+cd.dataset.i,c=cards[i];if(c.dis)return;
        if(sel.has(i))sel.delete(i);
        else{
          if(spec.max===1)sel.clear();
          if(sel.size>=spec.max||(spec.limit!=null&&sum()+(c.cost||0)>spec.limit))return toast('MPが足りない');
          sel.add(i);
        }
        draw();return fitText(m);
      }
      const b=e.target.closest('[data-b]');
      if(b&&!b.disabled){m.classList.remove('on');m.onclick=null;res({v:(spec.buttons||[{}])[+b.dataset.b].v,sel:[...sel].map(i=>cards[i].val??i)})}
    };
    draw();m.classList.add('on');fitText(m);m.querySelector('.mbox').scrollTop=0;
  });
}
// 選択画面をいったん隠して盤面を見せる。「選択に戻る」で元の画面へ（その間、盤面はさわれない）
function peekBoard(m){
  const sc=m.querySelector('.mbox')?.scrollTop||0;
  m.classList.remove('on');
  const b=document.createElement('div');b.id='peek';
  b.innerHTML='<button class="pri">選択に戻る</button>';
  b.onclick=e=>{if(!e.target.closest('button'))return;b.remove();m.classList.add('on');const x=m.querySelector('.mbox');if(x)x.scrollTop=sc};
  document.body.appendChild(b);
}
// 2人対戦では、操作する人が変わる時に「端末を渡して」画面を挟む
function ensureViewer(i){
  if(!G||G.cfg.mode==='cpu'||S.viewer===i)return Promise.resolve();
  if(G.cfg.mode==='solo'){S.viewer=i;S.sel=null;render();return Promise.resolve()}
  return new Promise(res=>{
    const c=$('#cover');
    c.innerHTML=`<div class="mbox"><h2>${G.P[i].name} の番</h2><div class="msg">端末を ${G.P[i].name} に渡す。相手は画面を見ない。</div><div class="mbtns"><button class="pri" id="cv">見る</button></div></div>`;
    c.classList.add('on');
    $('#cv').onclick=()=>{c.classList.remove('on');S.viewer=i;S.sel=null;render();res()};
  });
}
const confirmBox=async(title,msg,yes)=>(await modal({title,msg,buttons:[{label:yes,v:1,pri:1},{label:'やめる'}]})).v===1;
async function ask(i,spec){await ensureViewer(i);return modal({peek:1,...spec})}

/* =====================================================
   5. ゲーム状態
   ===================================================== */
// xx=このターンにアクションした半霊の数 bonus=次に引く枚数の増減 lockC=枷の契約で獲得できなくなるC used=［ターン1］のカードを使ったか
const mkPlayer=(name,cpu)=>({name,cpu,deck:[],hand:[],disc:[],xx:0,bonus:0,lockC:null,used:{}});
function log(s,h){G.log.push({s,h})}
// 獲得のログ：だれが・何を（C）・どこから。相手が獲得したときは画面にも短く出す
const gname=c=>`<b class="gc">【${D(c.k).n}】<small>C${D(c.k).c}</small></b>`;
function logGet(i,cards,how='獲得'){
  const p=G.P[i];
  if(!cards.length){log(`<span class="gw">${p.name}</span>：獲得なし`,'g');return}
  log(`<span class="gw">${p.name}</span> が${how}${cards.length>1?`（${cards.length}枚）`:''}：${cards.map(gname).join('')}`,'g');
  if(G.cfg.mode==='cpu'&&p.cpu)toast(`${p.name} が${how}：${cards.map(c=>`【${D(c.k).n}】`).join('')}`);
}

function newGame(old){   // old … 「最初から」の時の、いまの対戦の設定
  const cfg=structuredClone(old||S.cfg);
  UID=0;GEN++;S.hist=[];fxClear();RFX.clear();if(!BGM.on&&store.get(BGM_KEY,0)===1)toggleBgm();
  G={id:Date.now(),cfg,P:[mkPlayer(cleanName(cfg.names[0])||'P1',false),mkPlayer(cleanName(cfg.names[1])||'P2',cfg.mode==='cpu')],
    first:Math.random()<.5?0:1,turn:1,phase:'main',
    sup:[],area:[],xx:[],zz:[],trash:[],
    lastTurn:null,slots:[],limit:SLOTS,next:SLOTS,n:0,cur:-1,nn:false,last:null,mp:[null,null],acting:null,await:null,log:[],win:null};
  for(const k of cfg.types)for(let i=0;i<COPIES;i++)G.sup.push(mk(k));
  shuffle(G.sup);
  for(let i=0;i<10;i++){G.xx.push(mk('XX'));G.zz.push(mk('ZZ'))}
  S.viewer=cfg.mode==='cpu'?0:G.first;S.sel=null;
  S.view='play';
  SoloLog.start({cpu:'cpu',hot:'duo',solo:'hot'}[cfg.mode]); // 管理者用ホームの「ログ」（hot は「自分 vs 自分」の意味でそろえる）
  log(`ゲーム開始！先攻は ${G.P[G.first].name}`,1);
  render();
  run().catch(e=>{if(e!=='stale')console.error(e)});
}
function refill(){while(G.area.length<AREA&&G.sup.length)G.area.push(G.sup.pop())}
function ensureDeck(p){if(!p.deck.length&&p.disc.length){p.deck=shuffle(p.disc);p.disc=[];log(`${p.name} の山札が尽き、捨札を混ぜて山札にした`)}return p.deck.length>0}
function draw(p,n){for(let i=0;i<n;i++){if(!ensureDeck(p))break;p.hand.push(p.deck.pop())}}
function trash(c){if(c.k==='XX'){G.xx.push(c);log(`${nm(c)} は【半霊の山札】へ戻った`)}else G.trash.push(c)}
// 用語「デッキ」：山札・捨札・手札と、祭壇にある自分のカード
const deckOf=i=>{const p=G.P[i];return[...p.deck,...p.disc,...p.hand,...G.slots.filter(c=>c.owner===i)]};
const slotAt=n=>G.slots.find(c=>c.slot===n);   // 祭壇のカードは途中で廃棄されることがあるので、並び順ではなく刻で探す
// 祭壇にプレイする時に毎回リセットする状態：fd=裏向き add=MPの加算 mul=MPの倍率 dbl=二重詠唱で発動する回数（2枚なら重なる） acted=アクション済み end=リフレッシュフェイズでの行き先
function fresh(c){return Object.assign(c,{fd:false,add:0,mul:1,dbl:false,acted:false,end:null})}
// カードに書くMP：印刷のMP＋加算（倍率はかけない。倍率はカードの「×N」で見せる）
const baseMp=c=>Math.max(0,D(c.k).mp+c.add);
// 今のMP：裏向きは0。（印刷のMP＋加算）×倍率
// 二重詠唱で倍になったMPは lim 以上にならない（倍にする前からそれ以上なら、そのまま）
function mpOf(c){if(c.fd)return 0;const b=baseMp(c);return c.mul>1?Math.min(b*c.mul,Math.max(V('EE','lim')-1,b)):b*c.mul}
const altarMp=i=>G.slots.filter(c=>c.owner===i).reduce((s,c)=>s+mpOf(c),0);
function canUp(p,k,n){const d=D(k);return!(d.at&&!d.at.some(t=>d.v[t]===n))&&!(d.v.max!=null&&n>d.v.max)&&!(d.t1&&p.used[k])}
const pSum=i=>G.slots.filter(c=>c.owner===i&&c.slot<=V('BB','upto')&&!c.fd&&isNum(c)).reduce((s,c)=>s+D(c.k).p,0);

/* =====================================================
   6. 準備：初期デッキ【燻る灰】7枚
   ===================================================== */
function prepare(){
  for(const p of G.P){p.deck=Array.from({length:START_ASH},()=>mk('ZZ'));draw(p,HAND)}
  refill();
}

/* =====================================================
   7. ターン進行
   ===================================================== */
// resume=true：「1手戻る」で復元した状態から、メインフェイズの途中を再開する
async function run(resume){
  if(!resume)prepare();
  while(!G.win){
    if(!resume){
      for(const p of G.P){p.xx=0;p.used={};p.lockC=null}
      Object.assign(G,{slots:[],mp:[null,null],nn:false,last:null,n:1,cur:G.first,passed:[false,false]});
      S.sel=null;
      log(`― ターン${G.turn}（先攻：${G.P[G.first].name}）${G.turn===G.lastTurn?'　最終ターン':''} ―`,1);
      G.phase='main';G.banner=true;render();RFX.turn(boxOf('#game .mat'),G.turn===G.lastTurn);
      await sleep(1300);G.banner=false;
    }
    resume=false;
    await mainPhase();
    G.phase='action';render();
    await actionPhase();
    if(G.win)break;
    G.phase='acquire';render();
    await acquirePhase();
    G.phase='refresh';
    refresh();
    if(G.turn===G.lastTurn){judgeLast();break}
    if(!G.lastTurn&&!G.sup.length){
      G.lastTurn=G.turn+1;
      log('サプライの山札が尽きた。次のターンが最終ターン',1);
      toast('サプライの山札が尽きた。次が最終ターン');
    }
    G.first=1-G.first;G.turn++;
  }
  saveHist();
  SoloLog.end(G.win==='draw'?'draw':G.cfg.mode==='cpu'?(G.win===1?'win':'lose'):{1:'p1',2:'p2'}[G.win]??null);
  render();RFX.win(boxOf('#game .mat'),typeof G.win!=='number');
  await sleep(300);
  const r=await modal({peek:1,title:'決着',msg:`<div class="win">${winText()}</div>${G.why}`,buttons:[{label:'再び魔宴へ',v:'re',pri:1},...(undoable()?[{label:'↶ 1手戻る',v:'undo'}]:[]),{label:'閉じる'}]});
  if(r.v==='re')newGame();
  if(r.v==='undo')undo();
}

// 決着：win は 1・2（勝った人）／draw 引き分け／lose 両者敗北
function finish(win,why){G.win=win;G.why=why;log(why,1)}
const winText=()=>({draw:'引き分け',lose:'両者敗北'}[G.win]||`${G.P[G.win-1].name} の勝利`);

/* ---------- カードごとの演出（絵と音は fx.js。ここは場所を渡すだけで、終わりを待たない） ---------- */
const boxOf=q=>{const e=typeof q==='string'?$(q):q;if(!e||S.view!=='play')return null;const b=e.getBoundingClientRect();return b.width?{x:b.left,y:b.top,w:b.width,h:b.height}:null};
const midOf=e=>{const b=e&&boxOf(e);return b&&{x:b.x+b.w/2,y:b.y+b.h/2}};
const slotPos=c=>midOf(document.querySelectorAll('#game .mat .row')[c.owner===S.viewer?1:0]?.querySelector(`[data-s="${c.slot}"]`));
// 効果が通るかどうか（通らない時は、演出も小さくする）
const FXHIT={BB:i=>pSum(i)>pSum(1-i),GG:i=>altarMp(1-i)>altarMp(i),QQ:i=>G.P[1-i].hand.length>=V('QQ','h'),
  EE(){const t=slotAt(V('EE','slot')),pp=t?D(t.k).p:null;return!!t&&!t.fd&&pp!==null&&pp>=V('EE','lo')&&pp<=V('EE','hi')}};
function fxCard(c){
  const d=D(c.k),i=c.owner,o=slotPos(c),mat=boxOf('#game .mat'),bar=[midOf($('#game .opbar')),midOf($('#game .hand'))],me=i===S.viewer?1:0;
  const t=c.k==='EE'&&slotAt(V('EE','slot'));
  RFX.cast(c.k,{o:mat&&bar[0]&&bar[1]?o:null,mat,me:bar[me],foe:bar[1-me],up:!me,slots:G.slots.filter(x=>x.slot<=V('BB','upto')).map(slotPos).filter(Boolean),tgt:t?slotPos(t):null,
    hit:FXHIT[c.k]?FXHIT[c.k](i):true,col:colOf(d),name:d.n,art:ART(c.k)||''});
}

/* ---------- 魔王の半霊の演出 ---------- */
const FXC=`<svg viewBox="0 0 200 200" class="fxc"><circle cx="100" cy="100" r="96"/><circle cx="100" cy="100" r="88" stroke-dasharray="3 5"/><circle cx="100" cy="100" r="60"/><polygon points="100,14 150,169 18,73 182,73 50,169"/>${Array.from({length:12},(_,k)=>`<path d="M100 2V12" transform="rotate(${k*30} 100 100)"/>`).join('')}</svg>`;
function fxClear(){const f=$('#fx');f.className='';f.innerHTML='';document.body.classList.remove('quake')}
function fxShow(cls,html){const f=$('#fx');f.className='';void f.offsetWidth;f.className='on '+cls;f.innerHTML=html;fxRate(f)}
const fxRate=e=>e.getAnimations?.({subtree:e.id==='fx'}).forEach(a=>{a.playbackRate=SPX});
// 効果音（BGMをつけている時だけ鳴らす）
function sfx(kind){
  const c=BGM.on&&BGM.ctx;if(!c)return;const t=c.currentTime;
  const tone=(f0,f1,d,type,v,dt=0)=>{const s=c.createOscillator(),g=c.createGain();s.type=type;s.frequency.setValueAtTime(f0,t+dt);s.frequency.exponentialRampToValueAtTime(f1,t+dt+d);g.gain.setValueAtTime(0,t+dt);g.gain.linearRampToValueAtTime(v,t+dt+.02);g.gain.exponentialRampToValueAtTime(.0001,t+dt+d);s.connect(g);g.connect(BGM.out);s.start(t+dt);s.stop(t+dt+d+.05)};
  const noise=(d,v,dt=0,fq=800)=>{const b=c.createBuffer(1,c.sampleRate*d|0,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length)**2;const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();f.type='lowpass';f.frequency.value=fq;g.gain.value=v;s.buffer=b;s.connect(f);f.connect(g);g.connect(BGM.out);s.start(t+dt)};
  if(kind==='sum'){tone(220,55,1.4,'sawtooth',.12);tone(110,30,1.6,'sine',.5);noise(1,.4)}
  if(kind==='awk'){tone(90,28,1.8,'sine',.8);noise(1.5,.7,0,500);for(const m of[62,65,69])tone(hz(m),hz(m)*.97,1.7,'sawtooth',.05)}
  if(kind==='fin'){for(const dt of[0,.25,.85,2.1]){tone(80,24,2,'sine',.9,dt);noise(1.8,.8,dt,400)}for(const m of[38,50,53,57,62,65,69])tone(hz(m),hz(m)*1.001,3.4,'sawtooth',.045,2.1)}
}
// 表向きでプレイした時：魔法陣が回り、半霊が呼ばれる
async function fxSummon(i){
  fxShow('sum',`<div class="fl"></div>${FXC}<div class="fxt"><small>${G.P[i].name} が呼び寄せた</small>魔王の半霊</div>`);
  sfx('sum');await sleep(1600);fxClear();
}
// アクションした時：衝撃波と揺れ
async function fxAwake(i,n){
  fxShow('awk',`<div class="fl"></div><div class="ring"></div><div class="ring r2"></div><div class="fxt"><small>${G.P[i].name}</small>半霊、目覚める<em>${n} / ${V('XX','n')}</em></div>`);
  document.body.classList.add('quake');fxRate(document.body);sfx('awk');await sleep(1800);fxClear();
}
// 2枚目：魔王復活で決着
async function fxFinale(i){
  const em=Array.from({length:34},()=>`<span class="em" style="left:${Math.random()*100}%;--dx:${((Math.random()-.5)*30).toFixed(1)}vw;animation-duration:${(2+Math.random()*2.5).toFixed(2)}s;animation-delay:${(.6+Math.random()*2.6).toFixed(2)}s"></span>`).join('');
  fxShow('fin',`<div class="bk"></div><div class="xa"></div><div class="lt"></div>${FXC}${em}<div class="eyes"><i></i><i></i></div><div class="fxt"><small>二つの半霊が重なり――</small>魔王、復活<em>${G.P[i].name} の勝利</em></div>`);
  sfx('fin');navigator.vibrate?.([80,60,80,200,300]);
  await sleep(5600);fxClear();
}

/* ---------- 1. メインフェイズ ---------- */
// 進行状況（G.n 今の刻／G.cur 置く人／G.passed）は G に持ち、「1手戻る」で復元できるようにする
async function mainPhase(){
  const pass=i=>{if(!G.passed[i]){G.passed[i]=true;log(`${G.P[i].name}：手札0枚のためパス`)}};
  for(;G.n<=G.limit;G.n++){
    let cur=G.cur;
    if(!G.P[cur].hand.length){pass(cur);cur=G.cur=1-cur;if(!G.P[cur].hand.length){pass(cur);break}}
    const p=G.P[cur],n=G.n;
    render();
    if(!p.cpu&&canUndo())pushHist();
    const {card,fd}=p.cpu?await cpuPlay(cur,n):await humanPlay(cur,n);
    drop(p.hand,card);
    fresh(card);card.fd=fd||!canUp(p,card.k,n);card.slot=n;card.owner=cur;
    G.slots.push(card);S.sel=null;
    const prev=G.last;
    log(`${p.name}：${n}刻に ${card.fd?'裏向きのカード':nm(card)}`);
    if(G.nn){G.nn=false;if(!card.fd){card.fd=true;log(`【闇の帳】により ${nm(card)} は裏向きに`)}}
    render();RFX.put(slotPos(card),colOf(D(card.k)),card.fd,Math.min(5,Math.max(1,D(card.k).c)));
    if(!card.fd&&(card.k==='XX'||!isNum(card)))fxCard(card);   // 「即」のカードは、置いた時に効果が出る
    if(!card.fd&&card.k==='XX')await fxSummon(cur);
    let again=false;
    if(!card.fd){
      if(D(card.k).t1)p.used[card.k]=1;
      if(card.k==='DD'){again=true;log(`${p.name} は続けてプレイする`)}
      if(card.k==='NN'){render();await nnEffect(cur,prev)}
      if(!isNum(card)&&D(card.k).ops){render();await runCard(cur,card)}   // 「即」の自作カード
    }
    G.last=card;render();
    if(!again)G.cur=1-cur;
    await sleep(G.P.some(x=>x.cpu)?250:0);
  }
  G.cur=-1;G.n=0;
}
/* ---------- 1手戻る ----------
   人がカードを置く直前ごとに、ゲーム全体の状態を保存する（ゲーム中ずっと残す）。
   戻すたびに、1つ前に自分が置く場面へ戻る。何度でも押せて、ターンをまたいで戻れる。
   その間の効果・獲得・CPUの手もまとめて取り消される。決着の後にも使える。
   1台で2人対戦では相手の手を見られてしまうため使えない。 */
S.hist=[];
const HIST_MAX=400;
const canUndo=()=>G&&G.cfg.mode!=='hot';
// 置く場面を待っている時は、履歴の最後が「今」なので、その1つ前まで戻る
const undoable=()=>canUndo()&&S.hist.length>(G.await?1:0);
function snap(){const a=G.await;G.await=null;const c=structuredClone(G);G.await=a;return c}
function pushHist(){S.hist.push(snap());if(S.hist.length>HIST_MAX)S.hist.shift()}
function undo(){
  if(!undoable())return toast('これ以上は戻れない');
  if(G.await)S.hist.pop();
  if(G.win)dropHist(G.id);   // 決着を取り消すので、対戦履歴からも外す
  const from=G.turn;
  GEN++;G=S.hist.pop();S.sel=null;fxClear();RFX.clear();
  $('#modal').classList.remove('on');$('#cover').classList.remove('on');$('#peek')?.remove();
  log(`↶ 1手戻した${G.turn<from?`（ターン${G.turn}へ）`:''}`,1);
  if(G.turn<from)toast(`ターン${G.turn}の${G.n}刻まで戻った`);
  run(true).catch(e=>{if(e!=='stale')console.error(e)});
}
function humanPlay(i,n){return new Promise(async res=>{await ensureViewer(i);G.await={i,n,res};render()})}
function playSel(fd){
  const a=G&&G.await;if(!a||a.i!==S.viewer||S.sel==null)return;
  const card=G.P[S.viewer].hand[S.sel];if(!card)return;
  if(!fd&&!canUp(G.P[S.viewer],card.k,a.n))return;
  G.await=null;S.sel=null;a.res({card,fd});
}
async function nnEffect(i,prev){
  const p=G.P[i],ok=prev&&!prev.fd;let ch;
  if(p.cpu)ch=ok&&prev.owner!==i&&isNum(prev)?'prev':'next';
  else ch=(await ask(i,{title:'闇の帳',msg:ok?`直前のカード：${nm(prev)}（${G.P[prev.owner].name}）`:'直前に表向きのカードはない。',
    buttons:[{label:'直前のカードを裏向き',v:'prev',dis:!ok},{label:'直後のカードを裏向き',v:'next',pri:1}]})).v;
  if(ch==='prev'){prev.fd=true;log(`【闇の帳】：${nm(prev)} を裏向きに`)}
  else{G.nn=true;log('【闇の帳】：次にプレイされるカードが裏向きになる')}
}
async function cpuPlay(i,n){
  await sleep(500);
  const p=G.P[i],xxIn=p.hand.filter(c=>c.k==='XX').length;
  let best=null,bs=-1e9;
  for(const c of p.hand){
    if(!canUp(p,c.k,n))continue;
    let s=D(c.k).mp*10+Math.random()*(G.cfg.lv==='n'?32:6);   // 強さ「普通」は、選び方のゆらぎを大きくする
    if(['FF','HH','II','OO','KK','MM','JJ'].includes(c.k))s+=12;
    switch(c.k){
      case'XX':s=(xxIn>=2||p.xx>=1)?100:-5;break;
      case'BB':s=n===V('BB','slot')?(pSum(i)>pSum(1-i)?95:30):0;break;
      case'DD':s=45;break;
      case'EE':s=n<=V('EE','max')?30:0;break;
      case'LL':s=20;break;
      case'GG':s=22;break;   // 逆流の呪印：MP1だが、追い上げ時はMP3
      case'CC':s=ccTarget(i,G.slots)?50:12;break;
      case'PP':s=p.hand.some(x=>x.k==='ZZ')?26:8;break;
      case'QQ':s=G.P[1-i].hand.length>V('QQ','h')?28:16;break;
      case'NN':s=G.last&&G.last.owner!==i&&!G.last.fd?40:20;break;
    }
    if(s>bs){bs=s;best=c}
  }
  if(!best||bs<0)return{card:best||[...p.hand].sort((a,b)=>D(a.k).mp-D(b.k).mp)[0],fd:true};
  return{card:best,fd:false};
}

/* ---------- 2. アクションフェイズ ---------- */
async function actionPhase(){
  log('◆ アクションフェイズ',1);
  const order=G.slots.filter(c=>!c.fd&&isNum(c)).sort((a,b)=>D(b.k).p-D(a.k).p||a.slot-b.slot);
  for(const c of order){
    if(c.fd||!G.slots.includes(c))continue;   // 途中で裏向きになったカード・廃棄されたカードは飛ばす
    c.acted=true;G.acting=c.uid;render();fxCard(c);
    await sleep(550);
    for(let t=0;t<(c.dbl||1);t++){
      if(t)fxCard(c);
      await runCard(c.owner,c);
      if(G.win){G.acting=null;return}
    }
    G.acting=null;render();
  }
  G.mp=[0,1].map(altarMp);
  log(`MP合計：${G.P[0].name} ${G.mp[0]} / ${G.P[1].name} ${G.mp[1]}`);
  render();RFX.total([...document.querySelectorAll('#game .mpb')].map(midOf));await sleep(500);
  mpWinCheck();
}
// MP勝利（準備画面で「なし」にもできる）：MP合計が目標以上なら勝ち。2人とも届いたらMPの大きい方、同じなら引き分け
function mpWinCheck(){
  const goal=G.cfg.mpWin;if(!goal)return;
  const ok=[0,1].filter(i=>G.mp[i]>=goal);if(!ok.length)return;
  const [a,b]=G.P.map(p=>p.name);
  const w=ok.length===1?ok[0]:G.mp[0]===G.mp[1]?null:(G.mp[0]>G.mp[1]?0:1);
  finish(w==null?'draw':w+1,`MP勝利：MP合計 ${a} ${G.mp[0]} / ${b} ${G.mp[1]}（目標 ${goal}）`);
}
// カードの効果を発動する（自作カードは、読み取れた効果だけ）
async function runCard(i,c){
  const ops=D(c.k).ops;
  if(ops)for(const op of ops)await op(i,c);
  else await EFFECT[c.k]?.(i,c);
}
/* ---------- いろいろなカードで使う効果の部品 ---------- */
const plus=n=>(n>=0?'+':'')+n;
const drop=(list,c)=>list.splice(list.indexOf(c),1);
function addBonus(i,n){const p=G.P[i];p.bonus+=n;log(`${p.name} は次に引く枚数が${plus(n)}`)}
function addSlots(n){G.next=Math.min(V('JJ','cap'),G.next+n);log(`次のターンは${G.next}刻まで`)}
function lockCost(i,c){const p=G.P[i];p.lockC=Math.min(p.lockC??99,c);log(`${p.name} はこのターン、C${c}以上を獲得できない`)}
function revealHand(i,src){const p=G.P[i];if(p.hand.length)log(`【${D(src).n}】：${p.name} は廃棄できるカードがなく、手札を公開した（${p.hand.map(nm).join('、')}）`)}
// 手札を1枚選んで廃棄する。戻り値：廃棄したカード／null（しなかった）／false（廃棄できるカードがない）
// opt=しなくてもよい skip=選べないカード。CPUは、必ずの時はCの低いカード、任意の時は【燻る灰】だけ
async function discardHand(i,src,{opt=false,skip=()=>false,msg='自分の'}={}){
  const p=G.P[i],cand=p.hand.filter(x=>canTrash(x,src)&&!skip(x));
  if(!cand.length)return false;
  const t=await choose(i,{title:D(src).n,msg:`${msg}手札1枚を廃棄${opt?'してもよい':'する'}。`,optional:opt,
    buttons:[{label:'廃棄',v:1,pri:1,need:1},...(opt?[{label:'しない',v:0}]:[])]},cand,
    l=>opt?l.find(x=>x.k==='ZZ')||null:[...l].sort((a,b)=>D(a.k).c-D(b.k).c)[0]);
  if(!t)return null;
  drop(p.hand,t);trash(t);log(`${p.name} は手札の ${nm(t)} を廃棄`);
  return t;
}
// CPUが【血塗られた剣】で狙うカード：相手の【魔王の半霊】、なければC3以上で一番強いカード
function ccTarget(i,list){
  const val=c=>c.k==='XX'?99:D(c.k).c+mpOf(c);
  return list.filter(c=>c.owner!==i&&!c.fd&&canTrash(c,'CC')&&(c.k==='XX'||D(c.k).c>=3)).sort((a,b)=>val(b)-val(a))[0]||null;
}
// 手札などから1枚選ばせる共通処理（CPUは cpuPick で決める）
async function choose(i,spec,list,cpuPick){
  if(G.P[i].cpu)return cpuPick(list);
  const r=await ask(i,{max:1,min:spec.optional?0:1,...spec,cards:list.map((x,j)=>({k:x.k,val:j,note:spec.note?.(x)}))});
  return r.v&&r.sel.length?list[r.sel[0]]:null;
}
const EFFECT={
  ZZ(){},
  async XX(i){const p=G.P[i];p.xx++;log(`${p.name}：【魔王の半霊】が目覚める（${p.xx}/${V('XX','n')}）`);if(p.xx>=V('XX','n')){log('魔王、復活――',1);await fxFinale(i);finish(i+1,'魔王の半霊が二度目の目覚めを迎えた。')}else await fxAwake(i,p.xx)},
  BB(i,c){
    const a=pSum(i),b=pSum(1-i),up=V('BB','upto');
    log(`【終焉の儀式】：P合計 ${a} 対 ${b}`);
    if(a<=b)return;
    for(const x of G.slots)if(x.slot<=up)x.fd=true;
    log(`${up}刻までの全てのカードが裏向きになった`);
    for(let r=0;r<V('BB','get')&&G.xx.length;r++){const x=G.xx.pop();G.P[i].disc.push(x);logGet(i,[x],'【終焉の儀式】で獲得')}
    c.add+=V('BB','mp');
  },
  EE(){const s=V('EE','slot'),t=slotAt(s),pp=t?D(t.k).p:null;
    if(t&&!t.fd&&isNum(t)&&pp>=V('EE','lo')&&pp<=V('EE','hi')){t.dbl=(t.dbl||1)*V('EE','times');t.mul*=V('EE','mul');log(`【二重詠唱の魔紋】：${nm(t)} が強化された（効果${t.dbl}回・MP${t.mul}倍）`)}
    else log(`【二重詠唱の魔紋】：${s}刻に対象がない`);
  },
  async FF(i){
    const p=G.P[i],o=G.P[1-i];
    for(let r=0;r<V('FF','a')&&o.hand.length;r++){
      const t=o.hand[Math.random()*o.hand.length|0];
      log(`【覗魂の邪眼】：${o.name} の手札 ${nm(t)} を公開`);
      if(!canTrash(t,'FF'))log(`${nm(t)} は廃棄できない`);
      else{
        const yes=p.cpu?(D(t.k).c>=2):(await ask(i,{title:'覗魂の邪眼',msg:`${o.name} の手札が暴かれた。廃棄するか。`,big:1,cards:[{k:t.k}],buttons:[{label:'廃棄する',v:1,pri:1},{label:'しない',v:0}]})).v;
        if(yes){drop(o.hand,t);trash(t);log(`${nm(t)} を廃棄`)}
      }
    }
    for(let r=0;r<V('FF','b');r++)if(!await discardHand(i,'FF'))return revealHand(i,'FF');
  },
  GG(i,c){
    // MP合計は「今この時点で祭壇にある表向きのカード」で数える（このカード自身も含む）
    const a=altarMp(1-i),b=altarMp(i),ad=V('GG','add');
    if(a<=b){log(`【逆流の呪印】：MP ${b} 対 ${a}。相手が上回っていない`);return}
    c.add+=ad;
    log(`【逆流の呪印】：MP ${b} 対 ${a}。逆流し、このカードのMPが ${mpOf(c)} に`);
  },
  async HH(i){
    const p=G.P[i],rv=[];
    for(let k=0;k<V('HH','n');k++){if(!ensureDeck(p))break;rv.push(p.deck.pop())}
    if(!rv.length){log('【星詠みの水晶】：山札がない');return}
    log(`【星詠みの水晶】：${rv.map(nm).join('、')} を公開`);
    let del;
    if(p.cpu)del=rv.filter(x=>x.k==='ZZ');
    else{const r=await ask(i,{title:'星詠みの水晶',msg:'廃棄するカードを選ぶ（何枚でも）。残りは手札へ。',max:rv.length,min:0,cards:rv.map((x,j)=>({k:x.k,val:j,dis:!canTrash(x,'HH'),note:canTrash(x,'HH')?'':'廃棄できない'})),buttons:[{label:'決定',v:1,pri:1,need:1}]});del=r.sel.map(j=>rv[j])}
    for(const x of rv){if(del.includes(x)&&canTrash(x,'HH')){trash(x);log(`${nm(x)} を廃棄`)}else p.hand.push(x)}
  },
  async II(i){
    const p=G.P[i],o=G.P[1-i];
    if(ensureDeck(o))for(const t of o.deck.slice(-V('II','n')).reverse()){
      log(`【影盗みの爪】：${o.name} の山札の ${nm(t)} を公開`);
      if(isNum(t)&&D(t.k).p>=V('II','lo')&&D(t.k).p<=V('II','hi')&&!immune(t,'II')){
        const yes=p.cpu?(t.k!=='ZZ'):(await ask(i,{title:'影盗みの爪',msg:'このカードを奪うか。',big:1,cards:[{k:t.k}],buttons:[{label:'獲得する',v:1,pri:1},{label:'しない',v:0}]})).v;
        if(yes){drop(o.deck,t);p.disc.push(t);logGet(i,[t],'【影盗みの爪】で獲得');continue}
      }
      // 獲得しなかったカード（獲得できないカードも）は相手の捨札へ
      if(immune(t,'II')){log(`${nm(t)} は効果を受けない`);continue}
      drop(o.deck,t);o.disc.push(t);log(`${nm(t)} は ${o.name} の捨札へ`);
    }
    for(let r=0;r<V('II','m');r++)if(!await discardHand(i,'II',{opt:true}))return;
  },
  JJ(i){addBonus(i,V('JJ','draw'));addSlots(V('JJ','slot'))},
  KK(i){const o=G.P[1-i];let n=0;for(;n<V('KK','n')&&G.zz.length;n++)o.deck.push(G.zz.pop());log(n?`【灰被せの呪詛】：${o.name} の山札の上に【燻る灰】${n}枚`:'【灰被せの呪詛】：【灰の山札】が空')},
  MM(i){addBonus(1-i,V('MM','n'))},
  async OO(i){for(let r=0;r<V('OO','n');r++){
    const p=G.P[i],cand=p.disc.filter(x=>!immune(x,'OO'));
    if(!cand.length){log('【墓荒らしの囁き】：対象がない');return}
    let t,where='top';
    if(p.cpu)t=[...cand].sort((a,b)=>D(b.k).c-D(a.k).c)[0];
    else{const r=await ask(i,{title:'墓荒らしの囁き',msg:'捨札から1枚選ぶ。',max:1,min:1,cards:cand.map((x,j)=>({k:x.k,val:j})),buttons:[{label:'山札の上へ',v:'top',pri:1,need:1},{label:'手札へ',v:'hand',need:1}]});t=cand[r.sel[0]];where=r.v}
    drop(p.disc,t);
    (where==='top'?p.deck:p.hand).push(t);
    log(`【墓荒らしの囁き】：${nm(t)} を${where==='top'?'山札の上':'手札'}へ`);
  }},
  LL(i){lockCost(i,V('LL','c'))},
  async CC(i,c){
    const cand=G.slots.filter(x=>!x.fd&&canTrash(x,'CC'));
    const t=cand.length?await choose(i,{title:'血塗られた剣',msg:'祭壇にある表向きのカード1枚を廃棄してもよい。廃棄した場合、このカードもリフレッシュフェイズで廃棄する。',optional:1,
      note:x=>x===c?'このカード自身':`${x.slot}刻・${G.P[x.owner].name}`,buttons:[{label:'廃棄',v:1,pri:1,need:1},{label:'しない',v:0}]},cand,l=>ccTarget(i,l)):null;
    if(!t){log('【血塗られた剣】：廃棄しなかった');return}
    log(`【血塗られた剣】：祭壇の ${nm(t)}（${t.slot}刻）を廃棄`);
    drop(G.slots,t);trash(t);c.end='trash';
  },
  async PP(i,c){
    for(let r=0;r<V('PP','n');r++)if(!await discardHand(i,'PP')){c.add=-D('PP').mp;log('【貪欲の烙印】：手札を廃棄できず、このカードのMPは0になる');return}
  },
  async QQ(i){
    const o=1-i,h=G.P[o].hand.length;
    if(h<V('QQ','h')){log(`【寄生する腐虫】：${G.P[o].name} の手札は${h}枚。効果なし`);return}
    for(let r=0;r<V('QQ','n');r++)if(!await discardHand(o,'QQ',{skip:x=>x.k==='ZZ',msg:'相手の【寄生する腐虫】の効果。自分の【燻る灰】以外の'}))return revealHand(o,'QQ');
  }
};

/* ---------- 3. アクワイアフェイズ ---------- */
async function acquirePhase(){
  log('◆ アクワイアフェイズ',1);
  const head=G.area[0];   // 1番左のカード：誰も獲得しなければ廃棄
  for(const i of [G.first,1-G.first]){
    const p=G.P[i],mp=G.mp[i];
    // 盤面のサプライと同じ順（左端＝廃棄候補）。半霊の山札は最後に別の行で
    const items=G.area.map(c=>({c,src:'area'}));
    if(G.xx.length)items.push({c:G.xx[G.xx.length-1],src:'xx'});
    const locked=x=>p.lockC!=null&&D(x.c.k).c>=p.lockC;
    let pick=[];
    if(p.cpu){
      await sleep(500);let left=mp;
      const xx=items.find(x=>x.src==='xx');
      if(xx&&!locked(xx)&&left>=D('XX').c){pick.push(xx);left-=D('XX').c}
      const rest=items.filter(x=>x.src==='area'&&!locked(x)).sort((a,b)=>D(b.c.k).c-D(a.c.k).c+(Math.random()-.5));
      for(const x of rest)if(D(x.c.k).c<=left){pick.push(x);left-=D(x.c.k).c}
    }else{
      const doom=G.area[0];
      const r=await ask(i,{cols:Math.max(3,G.area.length),title:`カードを獲得（MP ${mp}）`,msg:'C合計がMP以下になるように、獲得するカードを選ぶ。',max:99,min:0,limit:mp,
        cards:items.map((x,j)=>({k:x.c.k,val:j,cost:D(x.c.k).c,dis:locked(x),
          cls:x.src==='area'?(x.c===doom?'doom sp':'sp'):'',flow:x.c===doom?'▼廃棄候補':'',
          head:j===0&&x.src==='area'?'サプライ（左から並び順）':x.src==='xx'?'半霊の山札':'',
          note:x.src==='xx'?`残り${G.xx.length}枚`:(locked(x)?'【枷の契約】で獲得できない':'')})),
        buttons:[{label:'獲得する',v:1,pri:1,need:1}]});
      pick=r.sel.map(j=>items[j]);
    }
    const take=pick.map(x=>x.src==='xx'?G.xx.pop():x.c);
    G.area=G.area.filter(c=>!take.includes(c));
    if(S.view==='play')RFX.gain(midOf($('#game .sup')),midOf($(i===S.viewer?'#game .mebar':'#game .opbar')),take.map(c=>colOf(D(c.k))).slice(0,6));
    p.disc.push(...take);
    logGet(i,take);
    render();
  }
  if(head&&G.area[0]===head){G.area.shift();trash(head);log(`${nm(head)} は誰にも獲得されず、廃棄された`)}
  refill();   // 残りは左につめ、右から補充
}

/* ---------- 4. リフレッシュフェイズ ---------- */
function refresh(){
  // 先に祭壇のカードを全部片付けてから、手札を捨てて引く（相手の捨札に置くカードがあるため）
  for(const c of G.slots){
    const p=G.P[c.owner],end=!c.fd&&(c.end||D(c.k).end);
    if(end==='trash'&&canTrash(c,c.k)){trash(c);log(`祭壇の ${nm(c)} は廃棄された`)}
    else if(end==='give'){const o=G.P[1-c.owner];o.disc.push(c);log(`祭壇の ${nm(c)} は ${o.name} の捨札へ`)}
    else p.disc.push(c);
  }
  G.slots=[];
  for(const i of [G.first,1-G.first]){
    const p=G.P[i],n=Math.max(0,HAND+p.bonus);
    p.disc.push(...p.hand);p.hand=[];
    draw(p,n);
    if(p.bonus)log(`${p.name} は ${n}枚引いた`);
    p.bonus=0;
  }
  G.limit=G.next;G.next=SLOTS;
}
// 最終ターンの終わり：デッキの【魔王の半霊】が多い方の勝ち。同じなら両者敗北
function judgeLast(){
  const xx=[0,1].map(i=>deckOf(i).filter(c=>c.k==='XX').length),[a,b]=G.P.map(p=>p.name);
  finish(xx[0]===xx[1]?'lose':xx[0]>xx[1]?1:2,`最終ターン終了：デッキの【魔王の半霊】 ${a} ${xx[0]}枚 / ${b} ${xx[1]}枚`);
}

/* =====================================================
   8. BGM・効果音：Web Audioでその場で鳴らすダークファンタジーの曲（オリジナル）
   ニ短調・8小節。場面で4段階に盛り上がる
   0 静か（準備・決着のあと）／1 メイン（弦のきざみと太鼓）／2 アクション・最終ターン（金管の旋律と合唱）／3 半霊が目覚めた（全部のせ）
   ===================================================== */
const BGM_KEY='rokkoku:bgm:v1';   // BGMをつけたかどうか（次の対戦のはじめに、自動でつける）
const BGM={on:false,ctx:null,timer:0,t:0,i:0};
RFX.audio(BGM);
const hz=m=>440*2**((m-69)/12);
const PROG=[{pad:[50,53,57,62],bass:38},{pad:[46,50,53,58],bass:34},{pad:[45,48,53,57],bass:41},{pad:[45,49,52,57],bass:33},
  {pad:[50,53,57,62],bass:38},{pad:[43,50,55,58],bass:31},{pad:[46,50,53,58],bass:34},{pad:[45,49,52,57],bass:33}];
// 金管の旋律：[長さ（8分音符いくつ分）, 音] を1小節ずつ
const MELO=[[[3,74],[1,77],[4,81]],[[2,82],[2,81],[4,77]],[[3,79],[1,77],[4,72]],[[2,76],[2,73],[4,69]],
  [[3,81],[1,82],[4,86]],[[2,86],[2,84],[4,82]],[[2,82],[2,81],[2,79],[2,77]],[[3,76],[1,77],[4,73]]];
const BAR=2.4;   // 1小節の秒数（♩＝100）
function bgmLevel(){
  if(!G||G.win||S.view!=='play')return 0;
  if(G.P.some(p=>p.xx>0))return 3;
  return G.phase==='action'||G.turn===G.lastTurn?2:1;
}
function bgmInit(){
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
  const c=new AC(),master=c.createGain(),comp=c.createDynamicsCompressor(),rev=c.createConvolver(),wet=c.createGain(),out=c.createGain(),dry=c.createGain();
  master.gain.value=0;master.connect(comp);comp.connect(c.destination);
  const len=c.sampleRate*3|0,ir=c.createBuffer(2,len,c.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len)**3}
  rev.buffer=ir;wet.gain.value=.5;out.connect(master);out.connect(rev);rev.connect(wet);wet.connect(master);dry.connect(master);
  const nb=c.createBuffer(1,c.sampleRate,c.sampleRate),a=nb.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  Object.assign(BGM,{ctx:c,master,out,dry,nb});return true;
}
function env(g,t,a,peak,hold,rel){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.setValueAtTime(peak,t+hold);g.gain.linearRampToValueAtTime(0,t+hold+rel)}
// 1つの音。lp=音のこもり具合（Hz）
function note(t,m,d,type,v,{lp=0,a=.01,rel=.12,det=0,to=BGM.out}={}){
  const c=BGM.ctx,s=c.createOscillator(),g=c.createGain();s.type=type;s.frequency.value=hz(m);s.detune.value=det;env(g,t,a,v,Math.max(a,d),rel);
  if(lp){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=lp;s.connect(f);f.connect(g)}else s.connect(g);
  g.connect(to);s.start(t);s.stop(t+Math.max(a,d)+rel+.05);
}
function drum(t,v,f0=105,f1=36,d=.5){const c=BGM.ctx,s=c.createOscillator(),g=c.createGain();s.type='sine';s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(f1,t+d*.6);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(g);g.connect(BGM.dry);s.start(t);s.stop(t+d+.05)}
function hat(t,v,d=.06,fq=6500,type='highpass',to=BGM.dry){const c=BGM.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=BGM.nb;s.loop=true;f.type=type;f.frequency.value=fq;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0005,t+d);s.connect(f);f.connect(g);g.connect(to);s.start(t,Math.random()*.5);s.stop(t+d+.02)}
function bar(t,n,lv){
  const c=BGM.ctx,o=BGM.out,ch=PROG[n%8],e=BAR/8;
  // パッド：わずかにずらしたノコギリ波を暗いフィルターに通す
  const lp=c.createBiquadFilter(),pg=c.createGain();lp.type='lowpass';lp.Q.value=2;lp.frequency.setValueAtTime(420,t);lp.frequency.linearRampToValueAtTime(800+lv*350,t+BAR*.6);lp.frequency.linearRampToValueAtTime(420,t+BAR+.8);
  env(pg,t,.5,.042,BAR-.1,.9);lp.connect(pg);pg.connect(o);
  for(const m of ch.pad)for(const dt of[-8,8]){const s=c.createOscillator();s.type='sawtooth';s.frequency.value=hz(m);s.detune.value=dt;s.connect(lp);s.start(t);s.stop(t+BAR+1)}
  note(t,ch.bass,BAR-.1,'sine',.17,{a:.2,rel:.5});
  // 鐘
  for(let k=0;k<8;k+=lv?2:1){if(Math.random()<(lv?.5:.45))continue;const m=ch.pad[Math.random()*4|0]+(Math.random()<.5?12:24),tt=t+k*e;note(tt,m,.02,'sine',.045,{rel:1.6});note(tt,m+17.6,.02,'sine',.01,{rel:.6})}
  if(!lv){if(n%4===0)drum(t,.4,90,38,1.3);return}
  // 弦のきざみ・低音・太鼓
  const arp=[0,2,1,2,3,2,1,2];
  for(let k=0;k<8;k++){note(t+k*e,ch.pad[arp[k]]+(lv>2?12:0),e*.5,'sawtooth',k%2?.028:.042,{lp:1500+lv*500,rel:.07,det:k%2?5:-5});note(t+k*e,ch.bass+(k%4===3?12:0),e*.6,'triangle',.11,{rel:.05,to:BGM.dry})}
  for(const k of lv>1?[0,3,4,6]:[0,3,4])drum(t+k*e,k?.5:.8);
  if(n%8===7)for(let k=0;k<6;k++)drum(t+BAR-(6-k)*e/2,.22+k*.08,150-k*9,55,.3);
  if(n%8===0)hat(t,.16,1.8,4200,'highpass',o);
  if(lv<2)return;
  // 金管の旋律・合唱・小太鼓
  let q=0;for(const[l,m]of MELO[n%8]){for(const dt of[-6,6])note(t+q*e,m-12,l*e*.86,'sawtooth',.038,{lp:2300,a:.03,det:dt});note(t+q*e,m-24,l*e*.86,'square',.02,{lp:900,a:.03});q+=l}
  for(const m of ch.pad.slice(1)){note(t,m+12,BAR-.2,'triangle',.028,{a:.3,rel:.5,det:9});note(t,m+12,BAR-.2,'triangle',.028,{a:.3,rel:.5,det:-9})}
  for(const k of[2,6])hat(t+k*e,.2,.17,1800,'bandpass');
  for(let k=0;k<8;k++)hat(t+k*e,k%2?.035:.06);
  if(lv<3)return;
  // 決戦：高い分散和音と、連打の太鼓
  for(let k=0;k<16;k++){note(t+k*e/2,ch.pad[(k*3)%4]+24,.05,'square',.012,{lp:4500,rel:.1});if(k%2)drum(t+k*e/2,.2,170,75,.16)}
  q=0;for(const[l,m]of MELO[n%8]){note(t+q*e,m,l*e*.86,'sawtooth',.02,{lp:3400,a:.03});q+=l}
}
function tick(){const c=BGM.ctx;while(BGM.t<c.currentTime+.6){bar(BGM.t,BGM.i,bgmLevel());BGM.t+=BAR;BGM.i++}}
function toggleBgm(){
  if(!BGM.ctx&&!bgmInit())return toast('この端末では音を出せない');
  const c=BGM.ctx,now=c.currentTime;
  BGM.on=!BGM.on;store.set(BGM_KEY,BGM.on?1:0);
  c.resume?.();
  BGM.master.gain.cancelScheduledValues(now);BGM.master.gain.setValueAtTime(BGM.master.gain.value,now);
  if(BGM.on){
    BGM.t=Math.max(BGM.t,now+.1);tick();clearInterval(BGM.timer);BGM.timer=setInterval(tick,200);
    BGM.master.gain.linearRampToValueAtTime(.5,now+.6);
  }else{
    BGM.master.gain.linearRampToValueAtTime(0,now+.8);
    clearInterval(BGM.timer);setTimeout(()=>{if(!BGM.on)c.suspend?.()},1000);
  }
  document.querySelectorAll('.bgmb').forEach(b=>b.classList.toggle('on',BGM.on));
}
document.addEventListener('visibilitychange',()=>{if(!BGM.ctx||!BGM.on)return;if(document.hidden)BGM.ctx.suspend();else{BGM.ctx.resume();BGM.t=Math.max(BGM.t,BGM.ctx.currentTime+.1)}});
$('#bgmT').addEventListener('click',toggleBgm);

$('#tabs').addEventListener('click',e=>{const v=e.target.dataset.v;if(!v)return;S.view=v;render()});

/* =====================================================
   9. 画面描画
   ===================================================== */
function render(){
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===S.view));
  const v=$('#view');
  v.onclick=v.oninput=null;
  if(S.view!=='play'||!G)document.body.classList.remove('ingame');
  if(S.view==='cards')return renderCards();
  if(S.view==='hist')return renderHist();
  if(S.view==='rules'){v.innerHTML=`<div class="gtools"><button data-rp="1">A4で印刷</button></div>${rulesHTML()}`;v.onclick=e=>{if(e.target.closest('[data-rp]'))rulesPrint()};fitText(v);return}
  if(!G)return renderSetup();
  renderGame();
}

/* ---------- 図鑑 ---------- */
S.gm='';   // タップした時の動き：'' 拡大／edit 数値を編集／wip 「調整中」タグをつける
const GM={edit:['数値を編集','✓ 編集をおわる','タップしたカードの C・MP・P とテキストの数値を変えられる（自作カードは全部変えられる）。変えた数値は対戦にも使われる（この端末に保存）。'],
  wip:['「調整中」タグ','✓ タグづけをおわる','タップしたカードに「調整中」タグをつける・外す。サプライ選択の絞り込みにも使える。']};
const cardMark=k=>D(k).custom?` class="cu" data-mark="${D(k).works?'自作':'自作・効果なし'}"`:edited(k)?' class="ed"':'';
function renderCards(){
  const v=$('#view'),keys=Object.keys(CARDS);
  v.innerHTML=`<div class="gtools">${Object.entries(GM).map(([m,[on,off]])=>`<button data-gm="${m}" class="${S.gm===m?'on':''}">${S.gm===m?off:on}</button>`).join('')}<button data-gt="add">＋ カードを追加</button><button data-gt="print">A4で印刷</button>${keys.some(edited)?'<button data-gt="reset">全て元に戻す</button>':''}</div>
  <p class="note2">${S.gm?`<b class="hi">${GM[S.gm][2]}</b>`:`全${keys.length}種。長押し・タップで拡大。`}</p>${sortBar()}
  <div class="gallery colwrap${S.gm?' editing':''}" ${colStyle(S.cols.cards)}>${sorted(keys).map(k=>`<div data-k="${k}"${cardMark(k)}>${wipTag(k)}${cardFull(k)}</div>`).join('')}</div>${colBar('cards')}`;
  v.onclick=async e=>{
    const b=e.target.closest('button'),ds=b?.dataset;
    if(b&&(onSort(b)||onCols(b,'cards')))return renderCards();
    if(ds?.gm){S.gm=S.gm===ds.gm?'':ds.gm;return renderCards()}
    if(ds?.gt==='print')return printView();
    if(ds?.gt==='add')return CUST.length>=CUST_MAX?toast(`自作カードは${CUST_MAX}種類まで`):custEdit(null);
    if(ds?.gt==='reset'){
      if(await confirmBox('全て元に戻す？','変えた C・MP・P とテキストの数値を、全部はじめの値に戻す。','元に戻す')){Object.keys(BASE).forEach(resetCard);saveEdits();toast('はじめの値に戻した')}
      return renderCards();
    }
    const k=e.target.closest('[data-k]')?.dataset.k;if(!k)return;
    if(S.gm==='wip'){toggleWip(k);return renderCards()}
    (S.gm==='edit'?(D(k).custom?custEdit:editCard):showDetail)(k);
  };
  fitText(v);
}

/* ---------- 並び替え（図鑑・サプライ選択） ----------
   同じボタンをもう一度押すと 昇順⇄降順。Pの「即」は一番速いので最大扱い */
const SORTS=[['name','名前'],['c','C'],['mp','MP'],['p','P']];
S.sort={by:'c',asc:false};
S.cols={cards:3,setup:4};
const colBar=v=>`<div class="colbar" aria-label="列数">${[5,4,3,2,1].map(n=>`<button data-cols="${n}" class="${S.cols[v]===n?'on':''}" aria-label="横${n}列">${n}</button>`).join('')}</div>`;
// 列が少ない時はカードが大きくなりすぎないよう幅に上限
const colStyle=n=>`style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${n>=4?8:12}px;max-width:${n*(n<=2?340:400)}px;margin-inline:auto"`;
function onCols(t,v){const n=t.dataset.cols;if(n==null)return false;S.cols[v]=+n;return true}
function sorted(keys){
  const {by,asc}=S.sort;if(by==='def')return keys;
  const val=k=>{const d=D(k);return by==='name'?d.y:by==='p'?(d.p??99):d[by]};
  return [...keys].sort((a,b)=>{const x=val(a),y=val(b);
    const r=by==='name'?x.localeCompare(y,'ja'):x-y;
    return (asc?r:-r)||D(a).y.localeCompare(D(b).y,'ja')});
}
const sortBar=()=>`<div class="sortbar">並び替え ${SORTS.map(([k,l])=>`<button data-sort="${k}" class="${S.sort.by===k?'on':''}">${l}${S.sort.by===k&&k!=='def'?(S.sort.asc?' ▲':' ▼'):''}</button>`).join('')}</div>`;
function onSort(t){const k=t.dataset.sort;if(k==null)return false;S.sort=S.sort.by===k?{by:k,asc:!S.sort.asc}:{by:k,asc:k==='name'};return true}

/* ---------- サプライ選択の検索・絞り込み ---------- */
S.f={q:'',c:'',p:'',st:''};
// 検索用に文字をそろえる：全角/半角・大文字/小文字・カタカナ/ひらがなを区別しない
const fold=t=>plain(t).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/\s+/g,'');
const F_STATE={sel:['選択中',k=>S.cfg.types.includes(k)],un:['未選択',k=>!S.cfg.types.includes(k)],wip:['調整中のみ',k=>WIP.has(k)],nowip:['調整中を除く',k=>!WIP.has(k)],cu:['自作のみ',k=>!!D(k).custom]};
const pVal=k=>String(D(k).p??'即');
function filtered(keys){
  const f=S.f,q=fold(f.q);
  return keys.filter(k=>{const d=D(k);
    return(!q||fold(d.n+d.y+tagOf(d)+fmt(d.tx,d)).includes(q))&&(f.c===''||String(d.c)===f.c)&&(f.p===''||pVal(k)===f.p)&&(!f.st||F_STATE[f.st][1](k))});
}
function filterBar(){
  const uniq=fn=>[...new Set(SUPPLY_KEYS.map(fn))].sort((a,b)=>(a==='即')-(b==='即')||a-b);
  const sel=(id,label,opts)=>`<select data-f="${id}" aria-label="${label}で絞り込む"><option value="">${label}：全て</option>${opts.map(([v,l])=>`<option value="${v}"${S.f[id]===v?' selected':''}>${l}</option>`).join('')}</select>`;
  return `<div class="filter"><input type="text" data-f="q" value="${esc(S.f.q)}" maxlength="30" placeholder="名前・効果で検索" aria-label="カードを検索">
  ${sel('c','C',uniq(k=>String(D(k).c)).map(v=>[v,'C'+v]))}${sel('p','P',uniq(pVal).map(v=>[v,'P'+v]))}${sel('st','状態',Object.entries(F_STATE).map(([v,[l]])=>[v,l]))}</div>`;
}

/* ---------- サプライ記録（5つまで。この端末に保存） ---------- */
const SET_KEY='rokkoku:supply:v1',SET_MAX=5;
const SETS=(a=>Array.from({length:SET_MAX},(_,j)=>{const t=Array.isArray(a)?a[j]:null;
  return Array.isArray(t)&&t.length&&t.length<=KINDS&&t.every(k=>isStr(k,15))?t:null}))(store.get(SET_KEY,[]));
const alive=types=>[...new Set(types)].filter(k=>SUPPLY_KEYS.includes(k));   // 消した自作カードを除く
function setSupply(types){
  S.cfg.types=alive(types);
  const lost=types.length-S.cfg.types.length;
  toast(lost?`もう無いカード${lost}種を除いて選んだ`:'サプライを選んだ');
}
function saveSet(j,types){SETS[j]=types;if(!store.set(SET_KEY,SETS))toast('この端末に保存できない')}
const setsHTML=()=>`<details class="sets"${S.setsOpen?' open':''}><summary>サプライ記録（${SETS.filter(Boolean).length}/${SET_MAX}）</summary>${SETS.map((t,j)=>`<div class="srow"><div><b>記録${j+1}</b><small>${t?`${t.length}種：${alive(t).map(k=>D(k).n).join('、')}`:'空き'}</small></div>
  <button data-set="save" data-j="${j}" ${S.cfg.types.length?'':'disabled'}>${t?'上書き':'今の選択を記録'}</button>${t?`<button data-set="use" data-j="${j}" class="pri">使う</button><button data-set="del" data-j="${j}">消す</button>`:''}</div>`).join('')}</details>`;
async function onSet(act,j){
  if(act==='use')return setSupply(SETS[j]);
  if(act==='save'){
    if(SETS[j]&&!await confirmBox(`記録${j+1}に上書き？`,'前の記録は消える。','上書きする'))return;
    saveSet(j,[...S.cfg.types]);return toast(`記録${j+1}に保存した`);
  }
  if(await confirmBox(`記録${j+1}を消す？`,'元に戻せない。','消す'))saveSet(j,null);
}
// 選んだカードはそのまま使い、残りの枠を未選択のカードからランダムで埋める
function fillRandom(){
  const c=S.cfg,rest=shuffle(SUPPLY_KEYS.filter(k=>!c.types.includes(k))).slice(0,KINDS-c.types.length);
  c.types=[...c.types,...rest];
  toast(`ランダムで追加：${rest.map(k=>D(k).n).join('、')}`);
}

/* ---------- 準備画面 ---------- */
function renderSupply(){
  const c=S.cfg,keys=filtered(sorted(SUPPLY_KEYS));
  $('#supn').textContent=keys.length<SUPPLY_KEYS.length?`${SUPPLY_KEYS.length}種のうち${keys.length}種を表示`:'タップで選択／長押しで拡大';
  $('#supg').innerHTML=keys.map(k=>`<div data-k="${k}" class="${c.types.includes(k)?'sel':'off'}">${wipTag(k)}${cardMid(k,1)}</div>`).join('')||'<p class="note2 none">当てはまるカードがない</p>';
  fitText($('#supg'));
}
function renderSetup(){
  const c=S.cfg,v=$('#view'),n=c.types.length,left=KINDS-n;
  const seg=(attr,list,cur)=>list.map(([val,label])=>`<button data-${attr}="${val}" class="${cur===val?'on':''}">${label}</button>`).join('');
  v.innerHTML=`<div class="setup">
  <div class="panel"><h3>対戦モード</h3>
    <div class="seg">${seg('m',[['cpu','CPUと対戦'],['hot','1台で2人対戦'],['solo','自分vs自分']],c.mode)}</div>
    <div class="names"><label>${c.mode==='cpu'?'あなたの名前':'名前（1人目）'}<input type="text" id="n0" value="${cleanName(c.names[0])}" maxlength="16"></label><label>${c.mode==='cpu'?`CPUの強さ<select id="lv">${[['n','普通'],['s','強い']].map(([k,t])=>`<option value="${k}"${c.lv===k?' selected':''}>${t}</option>`).join('')}</select>`:`名前（2人目）<input type="text" id="n1" value="${cleanName(c.names[1])}" maxlength="16">`}</label></div></div>
  <div class="panel"><h3>MP勝利<span class="note2">アクションフェイズでMP合計がこの数以上なら勝ち</span></h3>
    <div class="seg">${seg('mw',MP_WINS.map(x=>[x,x||'なし']),c.mpWin)}</div></div>
  <div class="panel">${spdBar()}</div>
  <div class="panel"><h3>サプライ（${KINDS}種類選ぶ）<span class="note2">${n}/${KINDS}</span></h3>
    <div class="seg"><button data-act="rec">おすすめ</button><button data-act="fill" ${left?'':'disabled'}>残り${left}種をランダム</button><button data-act="rnd">全てランダム</button><button data-act="clr" ${n?'':'disabled'}>全て外す</button></div>
    ${setsHTML()}${filterBar()}${sortBar()}<p class="note2" id="supn" style="margin:0"></p>
    <div class="cgrid" id="supg" ${colStyle(S.cols.setup)}></div></div>
  <div class="mbtns colwrap"><button class="pri" data-act="start" ${left?'disabled':''} style="min-width:200px">${left?`あと${left}種選ぶ`:'魔宴を始める'}</button></div>
  </div>${colBar('setup')}`;
  v.querySelector('.sets').ontoggle=e=>{S.setsOpen=e.target.open};
  // 入力欄の文字が消えないよう、検索・絞り込みではカードの一覧だけを描き直す
  v.oninput=e=>{
    const f=e.target.dataset.f;
    if(f){S.f[f]=e.target.value;renderSupply()}
    else if(e.target.id==='n0'||e.target.id==='n1')c.names[+e.target.id[1]]=cleanName(e.target.value);
    else if(e.target.id==='lv'){c.lv=e.target.value==='n'?'n':'s';store.set('rokkoku:cpulv',c.lv)}   // この端末に控える（CPUに名前は付けない）
  };
  const ACT={rec:()=>setSupply(DEFAULT_SUPPLY),fill:fillRandom,rnd:()=>{c.types=[];fillRandom()},clr:()=>{c.types=[]}};
  v.onclick=async e=>{
    const t=e.target.closest('button,[data-k]');if(!t)return;
    const{m,k,mw,act,set,j}=t.dataset;
    if(act==='start')return newGame();
    if(onSort(t)||onCols(t,'setup')){}
    else if(m){c.mode=m;c.names=[...NAMES[m]]}
    else if(mw!=null)c.mpWin=+mw;
    else if(act)ACT[act]();
    else if(set)await onSet(set,+j);
    else if(k){
      if(c.types.includes(k))c.types=c.types.filter(x=>x!==k);
      else if(left)c.types.push(k);
      else return toast(`選べるのは${KINDS}種類まで。外すカードをタップする。`);
    }else return;
    if(S.view==='play'&&!G)renderSetup();
  };
  renderSupply();
}

/* ---------- 対戦履歴（決着した対戦を自動で保存。この端末に30戦まで） ----------
   文字はふつうの文字で保存し、出す時に esc() する */
const HIST_KEY='rokkoku:history:v1',HISTORY_MAX=30,HIST_LINES=1000;
const MODES={cpu:'CPUと対戦',hot:'1台で2人対戦',solo:'自分vs自分'};
const okHist=h=>!!h&&typeof h==='object'&&isInt(h.id,1,9e15)&&!!MODES[h.mode]&&isInt(h.turns,1,9999)&&isStr(h.result,60)&&isStr(h.why,300)
  &&Array.isArray(h.names)&&h.names.length===2&&h.names.every(x=>isStr(x,16))&&Array.isArray(h.types)&&h.types.length<=KINDS&&h.types.every(x=>isStr(x,12))
  &&Array.isArray(h.log)&&h.log.length<=HIST_LINES&&h.log.every(l=>l&&isStr(l.s,1000));
let HIST=listOf(HIST_KEY,okHist,HISTORY_MAX);
function putHist(list){
  HIST=list.slice(0,HISTORY_MAX);
  // 保存できる量をこえたら、古い対戦の詳しい記録から消す
  while(!store.set(HIST_KEY,HIST)){const old=HIST.findLast(h=>h.log.length);if(!old)return toast('対戦履歴を保存できない');old.log=[]}
}
const dropHist=id=>putHist(HIST.filter(h=>h.id!==id));
function saveHist(){
  putHist([{id:G.id,mode:G.cfg.mode,names:G.P.map(p=>p.name),turns:G.turn,result:winText(),why:G.why,mpWin:G.cfg.mpWin,
    types:G.cfg.types.map(k=>plain(D(k)?.n??'')),log:G.log.slice(-HIST_LINES).map(l=>({s:plain(l.s).slice(0,1000),h:l.h}))},...HIST.filter(h=>h.id!==G.id)]);
}
/* ---------- データの引っ越し（別のブラウザや端末へ） ----------
   書き出し：保存してあるもの全部を1つのファイルに。読み込み：決まった名前のものだけ入れて開き直す（中身の形と長さは、開く時にいつもの確かめ方で確かめる） */
const MOVE_KEYS=[EDIT_KEY,CUST_KEY,WIP_KEY,SET_KEY,HIST_KEY];
function moveOut(){
  const data={};for(const k of MOVE_KEYS){const v=store.get(k,null);if(v!==null)data[k]=v}
  if(!Object.keys(data).length)return toast('まだ保存したデータがない');
  saveFile('rokkoku-data.json',new Blob([JSON.stringify({app:'rokkoku',v:1,data})],{type:'application/json'}));
}
async function moveIn(file){
  let j;try{if(file.size>8e6)throw 0;j=JSON.parse(await file.text());if(j?.app!=='rokkoku'||!j.data||typeof j.data!=='object')throw 0}catch(_){return toast('六刻の魔宴のデータではない')}
  const ks=MOVE_KEYS.filter(k=>Object.hasOwn(j.data,k)&&j.data[k]&&typeof j.data[k]==='object');
  if(!ks.length)return toast('データが入っていない');
  if(!await confirmBox('データを読み込む？','いまこの画面にある自作カード・履歴などは、読み込んだものに置きかわる。','読み込む'))return;
  const old=ks.map(k=>store.get(k,null));
  if(!ks.every(k=>store.set(k,j.data[k]))){ks.forEach((k,i)=>store.set(k,old[i]));return toast('大きすぎて保存できない')}
  location.reload();
}
function renderHist(){
  const v=$('#view');
  v.innerHTML=`<p class="note2">決着した対戦を自動で保存する（この端末に新しい順で${HISTORY_MAX}戦まで）。押すと、サプライと対戦の記録が見られる。</p>
  <div class="hist">${HIST.map(h=>`<details class="panel hrow"><summary><b>${esc(h.result)}</b><i>${new Date(h.id).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</i><span>${h.names.map(esc).join(' 対 ')}</span><i>${MODES[h.mode]}・${h.turns}ターン</i></summary>
    <p class="note2">サプライ：${h.types.map(esc).join('、')}<br>MP勝利：${isInt(h.mpWin,1,99)?h.mpWin:'なし'}</p>
    <div class="seg"><button data-hl="${h.id}" ${h.log.length?'':'disabled'}>対戦の記録</button><button data-hd="${h.id}">消す</button></div></details>`).join('')||'<p class="note2 none">まだ対戦がない</p>'}</div>
  ${HIST.length?'<div class="mbtns"><button data-hx="1">履歴を全て消す</button></div>':''}
  <div class="panel"><h3>データの引っ越し</h3><p class="note2">自作カード・変えた数値・サプライ記録・対戦履歴を、まとめてファイルにして別の場所へ移せる。（Ver.${esc(CFG.ver)}）</p>
  <div class="mbtns"><button data-mv="1">書き出す</button><label class="cfile">読み込む<input type="file" id="mvin" accept=".json,application/json"></label></div></div>`;
  $('#mvin').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)moveIn(f)};
  v.onclick=async e=>{
    const{hl,hd,hx,mv}=e.target.closest('button')?.dataset||{};
    if(mv)return moveOut();
    if(hl)return showLog(HIST.find(h=>h.id===+hl).log.map(l=>({s:esc(l.s),h:l.h})));
    if(hd&&await confirmBox('この履歴を消す？','元に戻せない。','消す'))dropHist(+hd);
    else if(hx&&await confirmBox('履歴を全て消す？','元に戻せない。','全て消す'))putHist([]);
    else return;
    renderHist();
  };
}

/* ---------- 対戦画面 ---------- */
const PHASE={main:'メイン',action:'アクション',acquire:'アクワイア',refresh:'リフレッシュ'};
function renderGame(){
  document.body.classList.add('ingame');
  const v=$('#view'),me=S.viewer,op=1-me,P=G.P;
  const N=Math.max(G.limit,6);
  const aw=G.await&&G.await.i===me?G.await:null;
  const hand=P[me].hand;
  if(S.sel!=null&&!hand[S.sel])S.sel=null;
  const sc=S.sel!=null?hand[S.sel]:null;
  const cols=`grid-template-columns:repeat(${N},minmax(0,1fr))`;
  const cells=side=>Array.from({length:N},(_,j)=>{
    const n=j+1,c=slotAt(n),mine=c&&c.owner===side;
    const cls=['slot',G.phase==='main'&&!c&&G.n===n&&G.cur===side&&'next',n>G.limit&&'off',mine&&G.acting===c.uid&&'acting',mine&&c.acted&&'acted'].filter(Boolean).join(' ');
    const inner=!mine?'':c.fd?cardBack(side===me||G.win?c.k:null):cardMid(c.k,1,{slot:1,x:c.mul>1?c.mul:c.dbl,mp:G.phase==='main'?null:baseMp(c)});
    return `<div class="${cls}" data-s="${n}">${inner}</div>`;
  }).join('');
  const ph=PHASE[G.phase];
  let msg,btns='';
  if(G.win){msg=winText();btns=`<button class="pri" data-g="again">もう一度</button><button data-g="menu">メニュー</button>`}
  else if(aw&&sc){const up=canUp(P[me],sc.k,aw.n);msg=`${aw.n}刻に【${D(sc.k).n}】${up?'':'（この刻には表向きでプレイできない）'}`;
    btns=`<button class="pri" data-g="up" ${up?'':'disabled'}>表向きでプレイ</button><button data-g="fd">裏向きでプレイ</button><button data-g="zoom">拡大</button>`}
  else if(aw)msg=`<b>${aw.n}刻</b>にプレイするカードを選ぶ（上へスワイプ／タップ）`;
  if(aw||G.win){if(canUndo())btns+=`<button data-g="undo" ${undoable()?'':'disabled'}>↶ 1手戻る</button>`}   // 2人対戦は「戻る」なし（プレイのボタンはそのまま出す）
  else if(sc){msg=`【${D(sc.k).n}】`;btns=`<button data-g="zoom">拡大</button>`}
  else if(G.phase==='main'&&G.cur>=0)msg=`${P[G.cur].name} が ${G.n}刻にプレイしようとしている…`;
  else if(G.phase==='action')msg='Pの大きい順に発動中…';
  else msg=`${ph}フェイズ`;
  // 1番左＝廃棄候補：誰にも獲得されなければ、アクワイアの後に廃棄
  const supply=G.area.map((c,j)=>`<div data-a="${j}"${j===0?' class="doom"':''}>${j===0?'<span class="flow">▼廃棄候補</span>':''}${cardMid(c.k)}</div>`).join('');
  v.innerHTML=`<div id="game">
  <div class="opbar${op===G.first?' first':''}"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><button class="menu bgmb${BGM.on?' on':''}" data-g="bgm" aria-label="BGM">♪</button>
    <div class="who"><b>${P[op].name}</b>${op===G.first?'<i>⚔ 先攻</i>':''}</div>
    <div class="ophand">${P[op].hand.map(()=>'<span></span>').join('')}<em>${P[op].hand.length}</em></div>
    <div class="chips"><span>山札<b>${P[op].deck.length}</b></span><span>捨札<b>${P[op].disc.length}</b></span></div></div>
  <div class="supply"><div class="piles"><div class="pile"><small>サプライの山札</small><b>${G.sup.length}</b></div><div class="pile xxp" data-x="1"><small>半霊の山札</small><b>${G.xx.length}</b></div><div class="pile trp" data-t="1"><small>廃棄置き場</small><b>${G.trash.length}</b></div></div>
    <div class="sup">${supply||'<span class="none">サプライなし</span>'}</div></div>
  <div class="mat">
    ${G.banner?`<div class="banner"><div>第${G.turn}ターン<b>先攻 ${P[G.first].name}</b></div></div>`:''}<div class="tl"><b>T${G.turn}</b>${ph}${G.turn===G.lastTurn?'<span class="sdl">最終ターン</span>':''}</div>
    ${G.mp[op]!=null?`<div class="mpb top">MP <b>${G.mp[op]}</b>${G.cfg.mpWin?` / ${G.cfg.mpWin}`:''}</div>`:''}
    <div class="row${op===G.first?' first':''}" style="${cols}">${cells(op)}</div>
    <div class="nums" style="${cols}">${Array.from({length:N},(_,j)=>`<span class="${G.phase==='main'&&G.n===j+1?'cur':''} ${j>=G.limit?'off':''}">${j+1}<small>刻</small></span>`).join('')}</div>
    <div class="row${me===G.first?' first':''}" style="${cols}">${cells(me)}</div>
    ${G.mp[me]!=null?`<div class="mpb">MP <b>${G.mp[me]}</b>${G.cfg.mpWin?` / ${G.cfg.mpWin}`:''}</div>`:''}
  </div>
  <div class="mebar${me===G.first?' first':''}"><div class="who"><b>${P[me].name}</b>${me===G.first?'<i>⚔ 先攻</i>':''}</div>
    <div class="chips"><span>手札<b>${hand.length}</b></span><span>山札<b>${P[me].deck.length}</b></span><span>捨札<b>${P[me].disc.length}</b></span></div></div>
  <div class="hand">${hand.map((c,j)=>`<div data-h="${j}" class="hc ${S.sel===j?'sel':''} ${aw&&canUp(P[me],c.k,aw.n)?'can':''}">${cardMid(c.k)}</div>`).join('')||'<span class="none">手札なし</span>'}</div>
  <div class="actbar"><button class="recent" data-g="log" aria-label="記録を開く">${G.log.slice(-2).map(l=>`<div>${l.s}</div>`).join('')}</button>
    <div class="am"><div class="msg">${msg}</div><div class="btns">${btns}</div></div></div>
  </div>`;
  fitHand();
  v.onclick=e=>{
    const t=e.target.closest('[data-h],[data-a],[data-x],[data-t],[data-s],[data-g]');if(!t)return;
    const ds=t.dataset,g=ds.g;
    if(ds.h!=null){const j=+ds.h;S.sel=S.sel===j?null:j;return render()}
    if(g==='up')return playSel(false);
    if(g==='fd')return playSel(true);
    if(g==='zoom'&&sc)return showDetail(sc.k);
    if(g==='again')return newGame();
    if(g==='log')return showLog();
    if(g==='undo')return undo();
    if(g==='menu')return menu();
    if(g==='bgm')return toggleBgm();
    if(ds.a!=null)return showDetail(G.area[+ds.a].k);
    if(ds.x)return showDetail('XX');
    if(ds.t)return showTrash();
    if(ds.s!=null){const c=slotAt(+ds.s);if(c&&(!c.fd||c.owner===me||G.win))showDetail(c.k)}
  };
}
// 手札・サプライ：はみ出す時はカードを重ねて、幅に全部収める
function fan(box){
  if(!box)return;
  const cs=[...box.children].filter(c=>c.dataset.h!=null||c.dataset.a!=null);if(!cs.length)return;
  const W=box.clientWidth,cw=cs[0].offsetWidth,n=cs.length,gap=6;
  let step=cw+gap;if(n>1&&n*cw+(n-1)*gap>W)step=(W-cw)/(n-1);
  cs.forEach((c,i)=>c.style.marginLeft=i?(step-cw)+'px':'0');
}
function fitHand(){fan($('#game .hand'));fan($('#game .sup'));fitText($('#game .mat')||undefined)}
addEventListener('resize',()=>{if(S.view==='play'&&G)fitHand();else fitText()});

/* ---------- 図鑑：数値の編集 ---------- */
// 「−　値　＋」の行。ボタンの data-step に名前、data-d に ±1 が入る
function stepRow(lab,key,val,lo,hi,{show=val,off=false}={}){
  const btn=(d,t,verb,dis)=>`<button data-step="${key}" data-d="${d}" aria-label="${plain(lab)}を${verb}" ${off||dis?'disabled':''}>${t}</button>`;
  return `<div class="erow"><span>${lab}</span>${btn(-1,'−','下げる',val<=lo)}<b>${show}</b>${btn(1,'＋','上げる',val>=hi)}</div>`;
}
const LAB={c:'<span class="kw c">C</span> コスト',mp:'<span class="kw m">MP</span> マジックポイント',p:'<span class="kw p">P</span> プライオリティ'};
function editCard(k){
  const m=$('#modal'),d=D(k);
  const draw=()=>{
    const ks=Object.keys(d.v);
    m.innerHTML=`<div class="mbox"><h2>${d.n}</h2><div class="msg">変えた数値は、カードのテキストと対戦の処理の両方に使われる。</div>
    <div class="big">${cardFull(k)}</div>
    <div class="elist"><h4>カードの値</h4>${stepRow(LAB.c,'c',d.c,0,9)}${stepRow(LAB.mp,'mp',d.mp,0,9)}${stepRow(LAB.p,'p',d.p??0,0,9,d.p===null?{show:'即',off:true}:{})}
    ${ks.length?`<h4>テキストの数値</h4>${ks.map(t=>stepRow(LB[k]?.[t]||t,'v.'+t,d.v[t],...RANGE(k,t),SIGNED.has(k+'.'+t)?{show:plus(d.v[t])}:{})).join('')}`:''}</div>
    <div class="mbtns"><button data-x="reset" ${edited(k)?'':'disabled'}>このカードを元に戻す</button><button class="pri" data-x="close">閉じる</button></div></div>`;
    fitText(m);
  };
  m.onclick=e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.step){
      const key=b.dataset.step,dl=+b.dataset.d;
      if(key.startsWith('v.')){const t=key.slice(2);d.v[t]=clamp(d.v[t]+dl,...RANGE(k,t))}
      else d[key]=clamp(d[key]+dl,0,9);
      saveEdits();const y=m.querySelector('.mbox').scrollTop;draw();m.querySelector('.mbox').scrollTop=y;return;
    }
    if(b.dataset.x==='reset'){resetCard(k);saveEdits();draw();return}
    if(b.dataset.x==='close'){m.classList.remove('on');m.onclick=null;render()}
  };
  draw();m.classList.add('on');m.querySelector('.mbox').scrollTop=0;
}

/* ---------- 図鑑：自作カードの追加・編集 ---------- */
function custEdit(id){
  const m=$('#modal'),old=CUST.find(x=>x.id===id),TMP='Utmp';
  const dr=old?{...old}:{id:'U'+Date.now().toString(36),n:'',c:3,mp:1,p:2,tag:'',tx:'',img:''};
  const clean=(v,n)=>String(v||'').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,'').slice(0,n);
  const prev=()=>{CARDS[TMP]=custDef({...dr,n:dr.n.trim()||'（名前）'});const b=m.querySelector('.cprev');b.innerHTML=cardFull(TMP);fitText(b);check()};
  const steps=()=>{m.querySelector('.csteps').innerHTML=stepRow(LAB.c,'c',dr.c,0,9)+stepRow(LAB.mp,'mp',dr.mp,0,9)+stepRow(LAB.p,'p',dr.p??-1,-1,9,dr.p===null?{show:'即'}:{})};
  // 効果を処理できるかのチェック（入力するたびに出し直す）
  const check=()=>{
    const e=readEffect(dr.tx,dr.tag);
    m.querySelector('.ccheck').innerHTML=!e.list.length?'<b>効果なし</b>（C・MP・P だけを使う）'
      :`<b class="${e.ok?'ok':'ng'}">${e.ok?'○ 対戦で効果を処理できる':'× 読み取れない文がある（対戦では C・MP・P だけを使う）'}</b><ul>${e.list.map(x=>`<li class="${x.ok?'ok':'ng'}">${x.ok?'○':'×'} ${esc(x.s)}</li>`).join('')}</ul>`;
  };
  const close=()=>{delete CARDS[TMP];m.classList.remove('on');m.onclick=m.oninput=m.onchange=null;render()};
  m.innerHTML=`<div class="mbox"><h2>${old?'自作カードを編集':'カードを追加'}</h2>
  <div class="msg">C・MP・P と、読み取れる書き方の効果が対戦に使われる。この端末に保存。</div>
  <div class="cedit"><div class="cprev"></div><div class="cform">
  <label>名前（12文字まで）<input type="text" id="cn" maxlength="12" value="${esc(dr.n)}" placeholder="例：血の契り"></label>
  <div class="csteps elist"></div>
  <label>条件など（任意・30文字まで）<input type="text" id="ctag" maxlength="30" value="${esc(dr.tag)}" placeholder="例：［3刻までにプレイ可能］"></label>
  <label>テキスト（160文字まで）<textarea id="ctx" maxlength="160" rows="4" placeholder="カードの効果を書く">${esc(dr.tx)}</textarea></label>
  <div class="ccheck"></div>
  <details class="chelp"><summary>処理できる書き方の例</summary><ul>${CE_HELP.map(t=>`<li>${t}</li>`).join('')}</ul></details>
  <div class="cimg"><label class="cfile">画像を選ぶ<input type="file" id="cimg" accept="image/*"></label><button data-c="noimg" ${dr.img?'':'disabled'}>画像を外す</button></div>
  </div></div>
  <div class="mbtns"><button class="pri" data-c="save">保存</button>${old?'<button data-c="del">削除</button>':''}<button data-c="cancel">やめる</button></div></div>`;
  m.oninput=e=>{const t=e.target;
    if(t.id==='cn')dr.n=clean(t.value,12);
    else if(t.id==='ctag')dr.tag=clean(t.value,30);
    else if(t.id==='ctx')dr.tx=clean(t.value,160);
    else return;prev()};
  m.onchange=async e=>{if(e.target.id!=='cimg'||!e.target.files[0])return;
    try{dr.img=await toArt(e.target.files[0]);m.querySelector('[data-c=noimg]').disabled=false;prev()}catch(_){toast('この画像は読み込めない')}
    e.target.value=''};
  m.onclick=async e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.step){const k=b.dataset.step,dl=+b.dataset.d;
      if(k==='p'){const v=clamp((dr.p??-1)+dl,-1,9);dr.p=v<0?null:v}
      else dr[k]=clamp(dr[k]+dl,0,9);
      steps();prev();return}
    const c=b.dataset.c;
    if(c==='noimg'){dr.img='';b.disabled=true;prev();return}
    if(c==='cancel')return close();
    if(c==='save'){
      dr.n=dr.n.trim();if(!dr.n)return toast('名前を入れてね');
      if(!okCust(dr))return toast('入力を確かめてね');
      const back=CUST.slice();
      if(old)CUST[CUST.indexOf(old)]={...dr};else CUST.push({...dr});
      if(!custSave()){CUST=back;return}
      custApply(dr);toast(old?'保存した':'カードを追加した');return close();
    }
    if(c==='del'){
      if(await confirmBox(`【${esc(old.n)}】を削除？`,'この自作カードを図鑑から消す。元に戻せない。','削除する')){
        CUST=CUST.filter(x=>x.id!==id);custSave();toggleWip(id,false);delete CARDS[id];
        if(SUPPLY_KEYS.includes(id))drop(SUPPLY_KEYS,id);
        S.cfg.types=alive(S.cfg.types);if(S.pc)delete S.pc[id];toast('削除した');
      }
      delete CARDS[TMP];m.onclick=m.oninput=m.onchange=null;return render();
    }
  };
  steps();prev();m.classList.add('on');m.querySelector('.mbox').scrollTop=0;
}

/* ---------- 印刷画面の共通部分（図鑑・ルールブック） ----------
   ctl=上の操作欄 out=紙のHTML fit=文字の大きさを合わせる処理 on=印刷・閉じる以外のボタン */
function printSheets(ctl,out,{fit=()=>{},on=()=>{}}={}){
  let pv=$('#printv');if(!pv){pv=document.createElement('div');pv.id='printv';document.body.append(pv)}
  pv.innerHTML=`<div class="pctl">${ctl}<div class="mbtns" style="margin:0"><button class="pri" data-px="print">印刷する</button><button data-px="close">閉じる</button></div></div>
  <div class="sheets"><div class="sin">${out}</div></div>`;
  // 画面では縮めて見せる。zoom だと Safari でカードの文字（cqw）まで縮んだまま印刷されるので、transform で縮める
  const sh=pv.querySelector('.sheets'),si=sh.firstElementChild;
  const layout=()=>{
    fitText(si);fit(si);
    const z=Math.min(1,(pv.clientWidth-24)/(210*96/25.4));
    si.style.transform=`scale(${z})`;sh.style.height=si.offsetHeight*z+'px';
  };
  layout();document.fonts?.ready.then(()=>{if(si.isConnected)layout()});
  pv.onclick=e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.px==='print'){window.print()}
    else if(b.dataset.px==='close')pv.remove();
    else on(b,pv);
  };
}
/* ---------- 図鑑：A4で印刷（63×88mm・1ページ9枚） ---------- */
const STD=k=>k==='XX'?10:k==='ZZ'?START_ASH*2+10:COPIES;
const P_ORDER=()=>[...SUPPLY_KEYS.slice().sort((a,b)=>D(b).c-D(a).c||D(a).y.localeCompare(D(b).y,'ja')),'XX','ZZ'];
function printView(){
  S.pc=S.pc||{};for(const k of P_ORDER())S.pc[k]??=STD(k);
  S.pm=S.pm||'front';
  const order=P_ORDER().flatMap(k=>Array(S.pc[k]).fill(k));
  const pages=[];for(let i=0;i<order.length;i+=9)pages.push(order.slice(i,i+9));
  const back=`<div class="pback"><img src="img/emblem.svg" alt=""><b>六刻の魔宴</b></div>`;
  const sheet=(cells,lbl)=>`<div class="sheet"><div class="pgrid">${cells.join('')}</div><div class="pfoot">${lbl}</div></div>`;
  const front=(pg,n)=>sheet(Array.from({length:9},(_,j)=>pg[j]?`<div class="pcell">${cardFull(pg[j])}</div>`:'<div class="pcell blank"></div>'),`六刻の魔宴　表 ${n}/${pages.length}　63×88mm　この線が5cm<span class="ruler"></span>`);
  // 裏面：長辺とじで表と重なるよう、各行を左右反対にする
  const rear=(pg,n)=>sheet(Array.from({length:9},(_,j)=>pg[Math.floor(j/3)*3+2-j%3]?`<div class="pcell">${back}</div>`:'<div class="pcell blank"></div>'),`六刻の魔宴　裏 ${n}/${pages.length}`);
  let out='';
  if(S.pm==='back')out=rear(Array(9).fill('ZZ'),1).replace(/ 1\/\d+/,'');
  else pages.forEach((pg,i)=>{out+=front(pg,i+1);if(S.pm==='duplex')out+=rear(pg,i+1)});
  const seg=[['front','表面のみ'],['duplex','両面（長辺とじ）'],['back','裏面だけ1ページ']].map(([v,l])=>`<button data-pm="${v}" class="${S.pm===v?'on':''}">${l}</button>`).join('');
  const rows=P_ORDER().map(k=>{const n=S.pc[k];return `<div class="xrow${n?' on':''}"><span class="xn">${D(k).n}<small>C${D(k).c}</small></span><button data-pk="${k}" data-d="-1" ${n?'':'disabled'}>−</button><b>${n}</b><button data-pk="${k}" data-d="1" ${n>=30?'disabled':''}>＋</button></div>`}).join('');
  const np=S.pm==='back'?1:pages.length*(S.pm==='duplex'?2:1);
  const ctl=`<h2>A4で印刷<span class="note2">63×88mm（TCGスタンダード）・1ページ9枚</span></h2>
  <div class="seg">${seg}</div>
  ${S.pm==='back'?'':`<details><summary>印刷する枚数（計${order.length}枚）</summary><div class="xlist" style="margin-top:8px">${rows}</div><div class="mbtns" style="justify-content:flex-start"><button data-px="std">標準の枚数（${P_ORDER().reduce((s,k)=>s+STD(k),0)}枚）</button><button data-px="zero">全て0枚</button></div></details>`}
  <p class="note2" style="margin:0">全${np}ページ。印刷の設定で倍率を<b>「100%（実際のサイズ）」</b>にする。両面は<b>長辺とじ</b>。印刷ボタンが効かない時は、ホーム画面に追加したアプリ版で開いて印刷する。</p>`;
  printSheets(ctl,out||'<p class="note2" style="text-align:center">印刷するカードがない</p>',{on(b,pv){
    const{pm,pk,d,px}=b.dataset,open=pv.querySelector('details')?.open;
    if(pm)S.pm=pm;
    else if(pk)S.pc[pk]=clamp(S.pc[pk]+ +d,0,30);
    else if(px)for(const k in S.pc)S.pc[k]=px==='std'?STD(k):0;
    printView();
    if(open&&!pm)pv.querySelector('details').open=true;
  }});
}

/* ---------- ルールブック：A4で印刷（3ページ。白い紙に読みやすく） ----------
   文章は rulesHTML() をそのまま使い、見出しごとにページへ割り振る。3ページ目にカード一覧をつける */
function rulesPrint(){
  const tmp=document.createElement('div');tmp.innerHTML=rulesHTML();
  const sec={};for(const s of tmp.querySelectorAll('section'))sec[s.querySelector('h3')?.textContent.replace(/（.*$/,'')]=s.outerHTML;
  const g=n=>sec[n]||'';
  const kinds=P_ORDER().filter(k=>k!=='XX'&&k!=='ZZ');
  const row=k=>{const d=D(k),tg=tagOf(d);return `<tr><th>${d.n}</th><td class="n">${d.c}</td><td class="n">${d.mp}</td><td class="n">${pShort(d)}</td><td>${tg?`<span class="rtag">${tg}</span>`:''}${txOf(d)}</td></tr>`};
  const list=`<section class="clist"><h3>カード一覧<small>サプライ${kinds.length}種・C の高い順</small></h3>
<table><thead><tr><th>カード</th><td class="n">C</td><td class="n">MP</td><td class="n">P</td><td>効果</td></tr></thead><tbody>
${['XX','ZZ'].map(row).join('')}<tr class="gap"><td colspan="5"></td></tr>${kinds.map(row).join('')}</tbody></table></section>`;
  const head=`<header class="rhead"><img src="img/emblem.svg" alt=""><div><h1>六刻の魔宴</h1><p>ルールブック　2人用カードゲーム</p></div></header>`;
  const page=(n,body)=>`<div class="sheet rsheet"><div class="rbp">${body}</div><div class="pfoot">六刻の魔宴　ルールブック　${n}/3</div></div>`;
  const out=page(1,`${head}${g('勝利条件')}<div class="rcols"><div class="rstack">${g('内容物')}${g('カードの見方')}</div>${g('場の配置')}</div>${g('準備')}`)
    +page(2,`${g('ターンの流れ')}<div class="rcols">${g('最終ターン')}${g('用語')}</div>${g('裁定')}`)
    +page(3,list);
  printSheets(`<h2>ルールブックを印刷<span class="note2">A4・3ページ</span></h2>
  <p class="note2" style="margin:0">印刷の設定で用紙を<b>A4</b>、倍率を<b>「100%（実際のサイズ）」</b>にする。印刷ボタンが効かない時は、ホーム画面に追加したアプリ版で開いて印刷する。</p>`,out,{fit(si){
    // ページからはみ出す時は、そのページの文字を少しずつ小さくする
    for(const b of si.querySelectorAll('.rbp')){b.style.fontSize='';let f=parseFloat(getComputedStyle(b).fontSize);for(let n=0;n<14&&b.scrollHeight>b.clientHeight+1;n++){f*=.96;b.style.fontSize=f+'px'}}
  }});
}

// 廃棄置き場の中身を、種類ごとの枚数つきで見せる
function showTrash(){
  if(!G.trash.length)return toast('廃棄置き場は空');
  const n={};for(const c of G.trash)n[c.k]=(n[c.k]||0)+1;
  const ks=Object.keys(n).sort((a,b)=>n[b]-n[a]);
  return modal({title:`廃棄置き場（${G.trash.length}枚）`,cols:3,cards:ks.map(k=>({k,note:`×${n[k]}`})),buttons:[{label:'閉じる'}]});
}
function showLog(lines=G.log.slice(-200)){return modal({title:'記録',msg:`<div id="logm">${lines.map(l=>`<p class="${l.h==='g'?'g':l.h?'h':''}">${l.s}</p>`).join('')}</div>`,buttons:[{label:'閉じる'}]})}
async function menu(){
  const r=await modal({title:'メニュー',msg:spdBar(),buttons:[{label:'記録を見る',v:'log'},{label:'カード図鑑',v:'cards'},{label:'ルール',v:'rules'},...(G.win?[]:[{label:'最初から',v:'redo'}]),{label:'ゲームをやめる',v:'quit'},{label:'閉じる',pri:1}]});
  if(r.v==='log')return showLog();
  if(r.v==='rules'){const q=await modal({title:'ルール',msg:rulesHTML(),buttons:[{label:'A4で印刷',v:'print'},{label:'閉じる'}]});if(q.v==='print')rulesPrint();return}
  if(r.v==='cards')return modal({title:'カード図鑑',msg:`<div class="gallery g2">${Object.keys(CARDS).map(cardFull).join('')}</div>`,buttons:[{label:'閉じる'}]});
  if(r.v==='redo'){
    if(await confirmBox('最初からやり直す？','サプライと設定は同じで、カードはまぜ直す。いまの対戦は履歴に残らない。','最初から')){$('#cover').classList.remove('on');newGame(G.cfg);toast('最初から始めた')}
    return;
  }
  if(r.v==='quit'){
    if(await confirmBox('ゲームをやめる？','途中の対戦は履歴に残らない。','ゲームをやめる')){GEN++;G=null;fxClear();$('#cover').classList.remove('on');render()}
  }
}

/* =====================================================
   10. ルール
   ===================================================== */
function rulesHTML(){
  const step=(n,t,lines)=>`<li><span class="n">${n}</span><div><h4>${t}</h4>${lines.map(l=>`<p class="sl">${l}</p>`).join('')}</div></li>`;
  return `<div class="rules">
<section class="goal"><h3>勝利条件</h3>
<p>同じターンに【魔王の半霊】を<b>2枚</b>アクションした方の勝ち。</p>
<p class="sub">MP勝利：アクションフェイズでMP合計が<b>${MP_WIN}</b>以上になった方の勝ち。2人とも届いたらMPの大きい方、同じなら引き分け。（目標は8〜12に変えても、なしにしてもよい。）</p></section>

<section><h3>内容物（${STD('ZZ')+STD('XX')+BUILTIN*COPIES}枚）</h3>
<ul>
<li>【燻る灰】${STD('ZZ')}枚　【魔王の半霊】${STD('XX')}枚　サプライ${BUILTIN}種×${COPIES}枚</li>
</ul></section>

<section><h3>カードの見方</h3>
<div class="anat"><div>${cardFull('EE')}</div><dl>
<div><dt><span class="k c">C</span>コスト</dt><dd>獲得に必要なMP。</dd></div>
<div><dt><span class="k m">MP</span>マジックポイント</dt><dd>獲得に使う力。</dd></div>
<div><dt><span class="k p">P</span>プライオリティ</dt><dd>大きいほど先に発動。<b>即</b>はプレイした瞬間に発動。</dd></div>
<div><dt>［ ］</dt><dd>条件を満たさない刻には、裏向きでしかプレイできない。</dd></div>
</dl></div></section>

<section><h3>場の配置</h3>
<div class="lay">
<div class="side"><div class="lb">相手の場（向かい側）</div><div class="r"><span>捨札</span><span class="k">山札</span></div></div>
<div class="mid">
<div class="row"><div class="lb">祭壇（2人で共有）</div>
<div class="r"><span>1刻</span><span>2刻</span><span>3刻</span><span>4刻</span><span>5刻</span><span>6刻</span><span class="o">7刻</span><span class="o">8刻</span></div>
<div class="cap">各刻にプレイできるのは2人で<b>1枚</b>だけ。7・8刻は【禁書の頁】で刻が増えた時だけ使う。</div></div>
<div class="row"><div class="lb">サプライ</div>
<div class="r"><span class="d">廃棄<br>候補</span><span>表</span><span>表</span><span>表</span><span>表</span><span class="k">山札</span></div>
<div class="cap">表向き<b>5枚</b>（一番左が廃棄候補）を横に並べ、サプライの山札はその右に置く。</div></div>
<div class="row"><div class="lb">共通の置き場</div>
<div class="r"><span class="k">半霊の<br>山札</span><span class="k">灰の<br>山札</span><span>廃棄<br>置き場</span></div></div>
</div>
<div class="side"><div class="lb">自分の場（手前）</div><div class="r"><span class="k">山札</span><span>捨札</span></div></div>
</div></section>

<section><h3>準備</h3>
<ul>
<li>サプライを<b>10種</b>選び、50枚全てをシャッフルしてサプライの山札とする。上から<b>5枚</b>を表向きで横に並べる。</li>
<li class="sub">おすすめサプライ：${DEFAULT_SUPPLY.map(k=>`【${D(k).n}】`).join('')}</li>
<li>【魔王の半霊】10枚を【半霊の山札】、【燻る灰】10枚を【灰の山札】として、共通の置き場に置く。</li>
<li>各自、【燻る灰】<b>7枚</b>をシャッフルして自分の山札とし、<b>5枚</b>引いて手札にする。</li>
<li>先攻と後攻を決める。</li>
</ul></section>

<section><h3>ターンの流れ</h3>
<ol class="steps">
${step(1,'メインフェイズ',['先攻から交互に、手札を1枚ずつ祭壇にプレイする。','<b>1刻</b>から順に、<b>6刻</b>まで埋めていく。','表向き・裏向きのどちらでプレイしてもよい。','手札がない人はパスし、もう1人が続けてプレイする。'])}
${step(2,'アクションフェイズ',['表向きのカードを<b>Pの大きい順</b>に発動する（同じなら若い刻から）。<b>即</b>のカードはプレイした時に発動済み。','全て発動したら、それぞれ自分のカードの<b>MP</b>を合計する。'])}
${step(3,'アクワイアフェイズ',['先攻から順に、<b>C合計がMP合計以下</b>になるように、サプライの表向きのカードと【魔王の半霊】（C5）を好きなだけ獲得し、自分の捨札に置く。','2人とも獲得し終えた時、<b>廃棄候補</b>（一番左）のカードが残っていれば廃棄する。','残ったカードを左に詰め、サプライの山札から右に補充して5枚にする。'])}
${step(4,'リフレッシュフェイズ',['祭壇の自分のカードと手札を、自分の捨札に置く。','自分の山札から<b>5枚</b>引く。','先攻と後攻を入れ替える。'])}
</ol></section>

<section><h3>最終ターン</h3>
<ul>
<li>サプライの山札が尽きたら、<b>次のターン</b>が最終ターンになる。</li>
<li>最終ターンが終わっても決着していなければ、デッキの【魔王の半霊】が多い方の勝ち。</li>
<li>同じ枚数なら<b>両者敗北</b>。</li>
</ul></section>

<section><h3>用語</h3>
<dl class="terms">
<dt>デッキ</dt><dd>自分の山札・捨札・手札と、祭壇にある自分のカードの全て。</dd>
<dt>プレイ</dt><dd>手札のカードを祭壇の刻に置くこと。</dd>
<dt>裏向き</dt><dd>効果はないものとし、MP・C・Pは0として扱う。自分の裏向きのカードは表を確認してよい。</dd>
<dt>廃棄</dt><dd>廃棄置き場に置く。【魔王の半霊】だけは代わりに【半霊の山札】へ戻る。</dd>
<dt>［ターン1］</dt><dd>1ターンに1枚だけ表向きでプレイできる。</dd>
</dl></section>

<section><h3>裁定</h3>
<ul>
<li>山札が尽きたら、捨札を混ぜて山札にする。</li>
<li>MPの増減はそのターンだけ。</li>
<li>【闇の帳】の「直前・直後」、【二重詠唱の魔紋】の「4刻のカード」は、相手のカードも対象になる。</li>
<li>【二重詠唱の魔紋】が2枚ある時は重なる（効果は<b>4回</b>、MPは<b>4倍</b>）。それでも、この効果でMPは7以上にならない。</li>
<li>【影盗みの爪】で獲得しなかったカードは、獲得できない<b>P</b>のカードも含めて相手の捨札にする。</li>
<li>【血塗られた剣】で廃棄されたカードは、MPに数えず、まだ発動していなければ発動しない。【血塗られた剣】自身も選べる。</li>
<li>【貪欲の烙印】は、カードの効果では廃棄できない。サプライの廃棄候補の時は、ほかのカードと同じように廃棄する。</li>
<li>【寄生する腐虫】で廃棄するカードは、手札を持つ相手が選ぶ。</li>
<li>【逆流の呪印】は、発動した時点で祭壇にあるカードのMPで比べる。</li>
</ul></section>
</div>`;
}

/* =====================================================
   11. 操作：スワイプでプレイ・長押しで拡大
   ===================================================== */
let sw=null,swUsed=false;
document.addEventListener('pointerdown',e=>{const el=e.target.closest('#game .hc');if(!el)return;swUsed=false;sw={el,i:+el.dataset.h,x:e.clientX,y:e.clientY,on:false};try{el.setPointerCapture(e.pointerId)}catch(_){}});
document.addEventListener('pointermove',e=>{if(!sw)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y;
  if(!sw.on&&dy<-10&&Math.abs(dy)>Math.abs(dx)){sw.on=true;sw.el.classList.add('drag')}
  if(sw.on){sw.el.style.transform=`translate(${dx}px,${Math.min(0,dy)}px)`;sw.el.classList.toggle('go',dy<-70)}});
document.addEventListener('pointerup',e=>{
  if(!sw)return;const s0=sw;sw=null;if(!s0.on)return;swUsed=true;
  const dy=e.clientY-s0.y;s0.el.classList.remove('drag','go');s0.el.style.transform='';
  if(dy>-70)return;
  const a=G&&G.await;if(!a||a.i!==S.viewer)return toast('今はプレイできない');
  const card=G.P[S.viewer].hand[s0.i];if(!card)return;
  S.sel=s0.i;
  if(!canUp(G.P[S.viewer],card.k,a.n)){render();return toast(`【${D(card.k).n}】は${a.n}刻に表向きでプレイできない（裏向きならボタンから）`)}
  playSel(false);
});
document.addEventListener('pointercancel',()=>{if(sw){sw.el.classList.remove('drag','go');sw.el.style.transform='';sw=null}});
document.addEventListener('click',e=>{if(swUsed&&e.target.closest('#game .hc')){e.stopPropagation();e.preventDefault();swUsed=false}},true);

function showDetail(k){
  const d=D(k),z=$('#zoom');
  const cnt=k==='XX'?'【半霊の山札】に10枚':k==='ZZ'?'初期デッキ＋【灰の山札】10枚':`サプライに${COPIES}枚`;
  z.innerHTML=`<div class="zc">${cardFull(k)}</div><div class="zi"><span>C（コスト）<b>${d.c}</b></span><span>MP（マジックポイント）<b>${d.mp}</b></span><span>P（プライオリティ）<b>${d.p===null?'即（プレイした瞬間に発動）':d.p}</b></span><span>${cnt}</span></div><div class="zx">タップで閉じる</div>`;
  z.classList.add('on');fitText(z);
}
$('#zoom').addEventListener('click',()=>$('#zoom').classList.remove('on'));
let lpT=0,lpFired=false,lpX=0,lpY=0;
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('[data-zk]');clearTimeout(lpT);lpFired=false;
  if(!el||e.target.closest('#zoom'))return;
  lpX=e.clientX;lpY=e.clientY;
  lpT=setTimeout(()=>{lpFired=true;navigator.vibrate?.(15);showDetail(el.dataset.zk)},420);
},true);
document.addEventListener('pointermove',e=>{if(Math.abs(e.clientX-lpX)+Math.abs(e.clientY-lpY)>12)clearTimeout(lpT)},true);
for(const t of ['pointerup','pointercancel'])document.addEventListener(t,()=>clearTimeout(lpT),true);
document.addEventListener('click',e=>{if(lpFired){e.stopPropagation();e.preventDefault();lpFired=false}},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-zk]'))e.preventDefault()});

render();
}
