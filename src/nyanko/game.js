/* ドロボーにゃんこ — game.js（ゲーム本体。cloud.js がログインを確かめてから読み込む） */
{
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
const $=id=>document.getElementById(id);
const W=11,D4=[[1,0],[-1,0],[0,1],[0,-1]];
let DPR=1,VW=0,VH=0,CS=32,OX=0;
function resize(){DPR=Math.min(window.devicePixelRatio||1,2);VW=innerWidth;VH=innerHeight;cv.width=Math.round(VW*DPR);cv.height=Math.round(VH*DPR);cv.style.width=VW+'px';cv.style.height=VH+'px';CS=Math.min(VW/W,58);OX=(VW-W*CS)/2}
addEventListener('resize',resize);addEventListener('orientationchange',()=>setTimeout(resize,200));resize();
let UID=0;const uid=()=>++UID;

// ---------- データ定義 ----------
const CMP={
 nz:{e:'🐾',t:v=>`足音-${v}%`},
 sp:{e:'⚡',t:v=>`スピード+${v}%`},
 su:{e:'😌',t:v=>`怪しまれにくさ+${v}%`},
 tm:{e:'⏳',t:v=>`制限時間+${v}秒`},
 cn:{e:'🪙',t:v=>`コイン+${v}%`},
 xp:{e:'📈',t:v=>`ポイント+${v}%`},
 vr:{e:'🕶️',t:v=>`敵の視界-${v}%`},
 mg:{e:'🧲',t:v=>`データ回収範囲+${v}`},
 hd:{e:'🌿',t:()=>'走っても草むらに隠れられる'},
 gr:{e:'🌙',t:v=>`開始${v}秒は見つからない`},
 fl:{e:'🪵',t:()=>'きしむ床が鳴らない'},
 sh:{e:'🍀',t:()=>'1回だけ見つかってもセーフ'},
 cr:{e:'✨',t:v=>`データを取ると${v}秒見つからない`},
 cd:{e:'🧊',t:v=>`警戒のゲージが${v}%早く下がる`},
 lz:{e:'🥽',t:v=>`レーザーに${Math.round(v)}回まで当たっても平気`},
 charm:{e:'💗',a:1,t:v=>`近くの警備員を${v}秒メロメロにして止める`},
 dash:{e:'💨',a:1,t:v=>`${v}秒間 足音なしで超高速`},
 hack:{e:'📡',a:1,t:v=>`近くのカメラとレーザーを${v}秒止める`},
 camo:{e:'👻',a:1,t:v=>`${v}秒間 だれにも見つからない`},
 lullaby:{e:'🎵',a:1,t:v=>`半径${v}マスの警備員をずっと眠らせる`},
 slow:{e:'🕰️',a:1,t:v=>`${v}秒間 敵の動きがスローになる`},
 blink:{e:'✨',a:1,t:v=>`向いている方へ最大${v}マス瞬間移動`},
 magnet:{e:'🧲',a:1,t:v=>`半径${v}マスのデータを引き寄せる`},
 box:{e:'📦',a:1,t:v=>`${v}秒間 ダンボールに変身（止まるか、ゆっくり歩けば見つからない）`},
 decoy:{e:'🎭',a:1,t:v=>`みがわりを置いて、${Math.round(v)}秒間 警備員の気を引く（本物は気づかれにくくなる）`},
 smoke:{e:'🌫️',a:1,t:v=>`足元に${v}秒間 大きなけむりを張る（中にいれば見つからない）`},
 wall:{e:'🌀',a:1,t:v=>`向いている方の壁や箱を、${v}マス先まですりぬけ、直後の1秒は見つからない`},
 rewind:{e:'⏪',a:1,t:v=>`${v}秒前の場所にもどり、警戒もなかったことにする`}
};
function parseSk(name,spec){const c=spec.split('+').map(t=>{const m=t.match(/^([a-z]+)([\d.]*)(?:x(\d))?$/);return{k:m[1],v:+m[2]||0,n:+(m[3]||1)}});const act=c.find(x=>CMP[x.k].a)||null;return{name,c,act,e:CMP[(act||c[0]).k].e}}
const TYPES={
 plain:{n:'ふつう猫'},mabo:{n:'まぼろし猫'},sp:{n:'伝説の猫'},
 moe:{n:'萌え猫',acc:'ribbon',ac:'#ff6b9a',ac2:'#8fd3ff',eyes:'kira',blush:1},
 boku:{n:'ぼく猫',acc:'cap',ac:'#3d8bff',ac2:'#ff6b5b',eyes:'normal',blush:1},
 onee:{n:'おねえさん猫',acc:'lash',ac:'#ff3b6b',ac2:'#b04cff',eyes:'lash'},
 ike:{n:'イケメン猫',acc:'shades',ac:'#11161a',ac2:'#3a2a60',eyes:'cool'},
 oji:{n:'いけおじ猫',acc:'stache',ac:'#3a2a20',ac2:'#e9eef0',eyes:'cool'},
 tsun:{n:'ツンデレ猫',acc:'twin',ac:'#ff3b5b',ac2:'#3d8bff',eyes:'tsun',blush:1},
 neru:{n:'ねぼすけ猫',acc:'nightcap',ac:'#7a8cff',ac2:'#ff8fb0',eyes:'sleepy'},
 doc:{n:'はかせ猫',acc:'glasses',ac:'#ffc46b',ac2:'#c9d6d4',eyes:'normal'},
 nin:{n:'忍者猫',acc:'band',ac:'#8b1d2c',ac2:'#3d5a8a',eyes:'cool'},
 roy:{n:'王子・姫猫',acc:'crown',ac:'#ffc46b',ac2:'#dfe7ec',eyes:'kira'},
 gal:{n:'ギャル猫',acc:'topshades',ac:'#ff5bd0',ac2:'#ffc46b',eyes:'kira',blush:1},
 genki:{n:'元気っ子猫',acc:'bandaid',ac:'#f3d2a8',eyes:'normal',blush:1},
 mahou:{n:'魔法使い猫',acc:'witch',ac:'#6a3cff',ac2:'#2b2a6b',eyes:'kira'},
 chef:{n:'コック猫',acc:'chef',ac:'#ffffff',eyes:'normal',blush:1},
 kaizoku:{n:'海賊猫',acc:'pirate',ac:'#ff3b5b',ac2:'#22323d',eyes:'cool'},
 idol:{n:'アイドル猫',acc:'idol',ac:'#ff8fe0',ac2:'#8fd3ff',eyes:'kira',blush:1},
 bushi:{n:'侍猫',acc:'samurai',ac:'#ffffff',ac2:'#ff3b5b',eyes:'cool'},
 tantei:{n:'探偵猫',acc:'detective',ac:'#a9763c',ac2:'#6f7d86',eyes:'normal'},
 santa:{n:'サンタ猫',acc:'santa',ac:'#ff3b5b',eyes:'kira',blush:1}
};
// ネコは80匹。能力（CMP の種類）の組み合わせは、全員ちがうものにする（似た猫を作らない）
// [id, 名前, ★, 種類, スキル名, 能力, '体 目 もよう もよう色1 もよう色2 L(明るい体)', ひとこと]
const CATS=[
 ['kuro','黒ネコ',1,'plain','ネコ歩き','nz20+sp5','22323d 7cffc4 none','闇にまぎれるのは、生まれつき得意。'],
 ['shiro','白ネコ',1,'plain','まっしろ肌','su12+cn12','e9eef0 5ab8ff none - - L','目立つ？ 気のせいだよ。'],
 ['tora','茶トラ',1,'plain','茶トラ走り','sp9+tm5','e08a3c ffd86b tabby a9561c - L','考えるより先に走ってる。'],
 ['saba','サバトラ',1,'plain','サバの目くらまし','vr8+nz14','8a959c b6ff7c tabby 465058','しま模様って、意外と見えにくいんだ。'],
 ['mike','三毛ネコ',2,'plain','三毛の箱入り','box2.8+gr2','f3ece2 ffd86b calico e08a3c 2a2a2a L','箱があったら、入るでしょ。'],
 ['hachi','ハチワレ',2,'plain','ハチワレ疾風','dash1.5+nz12','22323d 7cffc4 hachi f3ece2','八の字ひらいて、いざ全力。'],
 ['siam','シャム',2,'plain','シャムの流し目','charm1.8+cd40','efe2cc 5ab8ff siam 5a3d2b - L','見つめられたら、動けないでしょ？'],
 ['gold','金ネコ',3,'mabo','黄金の招き手','magnet4.5x2+cr1.8','f3c443 ff6b5b shine fff6c8 - L','データもお金も、むこうから来る。'],
 ['ghost','おばけネコ',3,'mabo','すりぬけ','wall4x2+fl+nz20','c8d8ff 8fd3ff ghost ffffff - L','壁？ そんなの、あったっけ。'],
 ['galaxy','星空ネコ',3,'mabo','星降る夜','slow4x2+vr12','2b2a6b ff9fb0 star fff1c1','夜空がゆっくり回りはじめる。'],
 ['moe0','ぷりん',1,'moe','ぷるぷるアピール','su13+xp8','ffe0a3 b5651d mask 8a4a1c - L','ぷるぷるしてたら、みんな許してくれるの。'],
 ['moe4','ここあ',2,'moe','ほっぺすりすり','charm2+cn16','a9744f ffe9c8 heart ff9fb0','すりすりは、あいさつだよ？'],
 ['moe5','あまね',3,'moe','天使のウインク','charm2.6x2+su14','ffd6e6 7a5cff heart ff5b8a - L','ウインク1回で、お仕事おわり！'],
 ['boku2','ぽんた',1,'boku','ぽんぽこ忍び','nz20+fl','a88a63 fff1a8 mask 4a3526','たぬきじゃないよ、ネコだよ。'],
 ['boku4','ちび太',2,'boku','すきまくぐり','wall3+nz12','7f93a8 ffd86b spot 4f6072','せまい所なら、ぼくにまかせて！'],
 ['boku5','はやと',3,'boku','光速スタート','dash2.8x2+gr2','2f6fd6 fff16b tabby 9fd0ff','よーい…もう着いた！'],
 ['boku6','ゆうま',3,'boku','ひみつ基地','box4x2+sp8','8fce8a 2c5a3a hachi f7ffe8 - L','ここ、ぼくの基地だから。ないしょね。'],
 ['onee1','カオル',1,'onee','香水の残り香','vr9+su9','cdb8ff 6a3cff none - - L','香りだけ残して、もういないの。'],
 ['onee4','アヤメ',2,'onee','夜の帳','smoke4+vr8','4a3a78 e2d0ff moon ffe9a8','夜は、わたしの味方なの。'],
 ['onee5','ローズ',3,'onee','薔薇のとげ','charm3x2+vr8','8b1d3c ffb3c8 shine ff8fa8','きれいな花には、ご用心。'],
 ['ike1','カイト',1,'ike','風を切る','sp8+su9','6fa8c9 fff1c1 tabby 3d6f8f','風が、オレを呼んでる。'],
 ['ike3','シオン',2,'ike','ふりむきざま','blink2.8+su10','3a2a60 c8a8ff siam 1d1438','ふりむいた時には、もう遅い。'],
 ['ike5','ノア',3,'ike','影を踏ませない','blink3x2+nz20','1d2328 ffd86b hachi ffffff','影すら、つかませない。'],
 ['oji0','ゲンさん',1,'oji','年の功','tm8+xp9','9a948a ffe0a8 spot 6a645a','あわてる泥棒は、もらいが少ないぞ。'],
 ['oji4','ダンディ',2,'oji','紳士のたしなみ','decoy4+cn18','5a4030 ffd9a0 hachi f7ead2','身代わりを置いておくのが、礼儀でね。'],
 ['oji6','ジョージ',3,'oji','いぶし銀','slow3.5x2+sh','b9bfc4 3a6a8a shine ffffff - L','人生、1回くらい見のがしてもらえるさ。'],
 ['tsun1','ツバキ',1,'tsun','ぷいっ','vr10+cn12','f2efe6 d62f4a heart e0405a - L','べ、別に見つかってもいいし！'],
 ['tsun3','カレン',2,'tsun','にらみつけ','charm1.4x2+sp6','e06a3a 7cffc4 tabby 8f3416','なに見てんのよ！'],
 ['tsun6','ルナ',3,'tsun','月夜のデレ','lullaby2.4+su20','c9cfe8 ff5b8a moon ffe48a - L','…今夜だけ、やさしくしてあげる。'],
 ['neru1','まくら',1,'neru','まくら投げ','gr3+su14+nz6','fbf3e6 8fa8ff spot d6c8ff - L','おやすみのあいさつは、まくらで。'],
 ['neru3','ふとん',2,'neru','おふとん包み','box2.4+nz8','b8d8f0 5a78b0 mask 88b0d6 - L','くるまったら、もう出られない…。'],
 ['neru5','すやすや',3,'neru','子守歌','lullaby2.4+nz20','8f86d8 fff1c1 star fff1c1','すやすや…きみも、すやすや…。'],
 ['doc1','メガネ',1,'doc','観察眼','vr10+xp9','4a6a8a b6ff7c none','死角は、計算ずみです。'],
 ['doc3','キュリー',2,'doc','ひらめき回路','hack5x2+xp14+lz2','a8f0d4 1f8a5e spot 4fc49a - L','ひらめいた！ 止まれー！'],
 ['doc6','テスラ',3,'doc','電磁パルス','hack5x3+lz2+nz18','3a4a6a fff16b star 8fe0ff','びりびりは、友だち。'],
 ['nin2','シノブ',1,'nin','忍び足','nz22+cd30','2b2f4a 8fd3ff none','足音？ とうの昔に捨てた。'],
 ['nin3','コタロウ',2,'nin','変わり身','decoy4+nz14','5a6a3a ffe48a mask 2c3a1c','それは拙者の身代わりにござる。'],
 ['nin5','カゲマル',3,'nin','影分身','decoy5x3+hd+su12','3b1f4a ff8fd0 siam 1a0c24','どれが本物か、わかるかな。'],
 ['nin6','ハンゾウ',3,'nin','隠形の術','camo1.4x2+nz10','1a2a2a 7cffc4 tabby 0a1414','見えぬものは、捕らえられぬ。'],
 ['roy2','ティアラ',1,'roy','きらめき','mg1.2+cn16','fff0f6 ff6b9a shine ffd0e4 - L','きらきらは、ぜんぶわたくしのもの。'],
 ['roy3','アーサー',2,'roy','王の威光','slow2.8+cn20','d9a441 3a4a9a hachi fff4d0 - L','みなの者、ゆるりと動くがよい。'],
 ['roy6','キング',3,'roy','王の帰還','camo1.4x2+cn35','7a1f3a ffd86b shine ffcf7a','王は、忍んで城へ帰る。'],
 ['gal0','ゆるふわ',1,'gal','ゆるふわ癒し','cn17+sp6','ffe3c2 ff7fb0 mask ffb3c8 - L','ゆる〜くかせいじゃお。'],
 ['gal3','ぱりぴ',2,'gal','パリピ乱入','dash1.7+cn18','ff9a4a 3affd0 spot ffe14a - L','うぇーい！ 通りまーす！'],
 ['gal5','キララ',3,'gal','キラキラ吸引','magnet4.5x2+su18+cr1.3','ff8fe0 fff16b star ffffff - L','キラキラは、ぜんぶ映えだから！'],
 ['genki2','ダイチ',1,'genki','大地を蹴る','sp10+fl+cd30','8a6a4a c8ff7c tabby 4a3424','床がきしむ前に、次の一歩！'],
 ['genki4','ツバサ',2,'genki','大ジャンプ','wall3+sp8','f6dcae 5ab8ff heart ff9a5a - L','とべば、だいたい解決する！'],
 ['genki5','タイヨウ',3,'genki','太陽パワー','dash3x2+sp9','ff7a3a fff6a8 shine ffe08a','今日も快晴！ 全力ダッシュ！'],
 ['mahou1','リリ',1,'mahou','ほうき乗り','sp8+hd','6a4ab8 a8ffd0 none','草むらの上は、すいすいだよ。'],
 ['mahou3','ルミナ',2,'mahou','時の魔法','rewind3x2+xp10','4a6ad8 ffe9a8 moon ffffff','いまの、なかったことにしたげる。'],
 ['mahou4','ノクス',2,'mahou','テレポート','wall3+gr2','241a3a b28cff star b28cff','扉より、こっちのほうが早い。'],
 ['mahou6','マーリン',3,'mahou','大魔導','rewind4x3+mg1.5','d8d0f0 5a3cd8 moon 8a6ae0 - L','時間とは、折りたためるものじゃよ。'],
 ['chef0','パン',1,'chef','つまみ食い','mg1.2+sp6','e8b878 7a3a1c spot b87a3a - L','手をのばせば、なんでも届くよ。'],
 ['chef4','ポトフ',2,'chef','じっくり煮込み','smoke4+mg1.2','f0c8a0 4a8a3a mask d87a4a - L','湯気の中は、あったかいよ。'],
 ['chef5','ムッシュ',3,'chef','フルコース','magnet5x2+tm10+cr1.3','fafafa 3a5ad8 hachi d8dce0 - L','前菜からデザートまで、残さず。'],
 ['kaizoku2','アン',1,'kaizoku','見張り台','vr11+tm5','c84a3a ffe9a8 mask 6a1c14','見えた！ ってことは、よけられる！'],
 ['kaizoku4','キッド',2,'kaizoku','砲撃','smoke3.6+sp7','3a5a6a ffb36b spot 1c323e','どーん！ けむりにまぎれて行くぜ！'],
 ['kaizoku6','ひげ船長',3,'kaizoku','七つの海','box3.8x2+cn35','2a5a8a ffe08a siam 143250','宝も自分も、箱に入れておけ。'],
 ['idol2','りおな',1,'idol','ステップ','sp8+xp8','b8f0ff ff5bb0 heart ff8fd0 - L','ワン、ツー、はいっ、ここまで来た！'],
 ['idol3','ゆいか',2,'idol','投げキッス','charm2+xp12','ffc2d4 8a3cff mask ff8fb8 - L','ファンのみんなー、止まってー！'],
 ['idol4','あんず',2,'idol','アンコール','rewind3x2+tm8','ffb86a 3a6ad8 hachi fff4e0 - L','アンコール？ じゃあもう1回！'],
 ['idol5','せいら',3,'idol','ステージライト','slow4x2+xp18','e0e8ff ff6bd0 star ffb3f0 - L','この瞬間は、わたしだけのもの。'],
 ['bushi1','ゴロウ',1,'bushi','不動心','su16+tm5','6a5a4a ffd0a0 none','動じぬ。…しっぽは動くが。'],
 ['bushi4','ヨシツネ',2,'bushi','八艘跳び','blink3+sp7','e8ecf0 c0304a tabby 9aa8b8 - L','ひらり。次の屋根へ。'],
 ['bushi5','ノブナガ',3,'bushi','天下布武','hack4x2+sh','1f1a1a ff5b3a shine a83a2a','からくりなど、恐るるに足らず。'],
 ['tantei0','ワトソン',1,'tantei','聞き込み','xp12+cd30','c8b08a 3a5a4a spot 8a6a44 - L','落ち着いて。まずは聞き込みから。'],
 ['tantei4','アケチ',2,'tantei','変装','box2.8+su10','8a8aa0 ffd86b hachi e8e8f0','変装？ これはただの箱ですが。'],
 ['tantei5','ホームズ',3,'tantei','名推理','magnet4x2+xp25+cr1.4','7a5a3a a8ffd0 siam 3a2818','手がかりは、もう集まっている。'],
 ['tantei6','ルパン',3,'tantei','怪盗の美学','camo1.8+mg1.2','f4f4fa b0203a mask 2a2a3a - L','予告どおり、いただいたよ。'],
 ['santa2','スノウ',1,'santa','雪の足あと','hd+nz16','f4faff 7ab8ff spot c8e0f4 - L','足あとは、雪が消してくれるの。'],
 ['santa4','ノエル',2,'santa','煙突くぐり','wall3+cn18','7a4a34 ffe9c8 heart ff5b5b','入口はいつも、えんとつです。'],
 ['santa6','サンタ',3,'santa','聖夜の吹雪','smoke5x2+cn40','d63a4a fff1c1 hachi ffffff','吹雪の夜ほど、仕事がはかどる。'],
 ['tenshi','天使ネコ',4,'sp','天使の子守歌','lullaby2.6+sh','fff8f0 5ab8ff none - - L','おやすみ。起きたら、ぜんぶ夢だよ。'],
 ['akuma','小悪魔ネコ',4,'sp','小悪魔の誘惑','charm4x3+cr1.2','3a2550 ff5b9a moon b28cff','ねえ、ちょっとだけ…こっち見て？'],
 ['robo','ロボネコ',4,'sp','システム掌握','hack8x3+vr20+nz30','b9c6cc ff3b5b shine ffffff - L','管理者権限ヲ、取得シマシタ。'],
 ['niji','虹ネコ',4,'sp','虹の橋','camo1.8x2+sp10','ffffff b28cff rainbow - - L','雨あがりにだけ、渡れる橋がある。'],
 ['kage','影の頭領',4,'sp','無影','camo1.9x2+cd50+fl','14181f ff3b5b none','影に、名などない。'],
 ['sakura','桜の精ネコ',4,'sp','花吹雪','smoke6x3+su25+cr1','ffd6e2 ff6b9a heart ff8fb0 - L','花びらの中に、いらっしゃい。'],
 ['yuki','雪の女王ネコ',4,'sp','絶対零度','slow5x3+vr18+lz3','e8f4ff 5ab8ff spot bfdcf4 - L','すべて、凍てつきなさい。'],
 ['daio','ネコ大王',4,'sp','大王の号令','lullaby3.5x2+cn50','f3c443 ff6b5b tabby d6921c - L','ねむれ！ 起きている者は、わが輩だけでよい！']
];
// ★4だけの見た目
const LEG={tenshi:{acc:'halo',ac:'#ffd86b',eyes:'kira',blush:1},akuma:{acc:'horns',ac:'#b28cff',eyes:'tsun',blush:1},robo:{acc:'antenna',ac:'#ff3b5b',eyes:'cool'},niji:{acc:'',eyes:'kira'},
 kage:{acc:'band',ac:'#8b1d2c',eyes:'cool'},sakura:{acc:'flower',ac:'#ff8fb0',eyes:'lash',blush:1},yuki:{acc:'crown',ac:'#bfe6ff',eyes:'lash'},daio:{acc:'crown',ac:'#ff5b73',eyes:'cool'}};
const SKINS=CATS.map(([id,name,r,t,sn,spec,look,say])=>{const T=TYPES[t],[body,eye,pat,p1,p2,l]=look.split(' '),h=c=>c&&c!=='-'?'#'+c:undefined;
  return{id,name,r,t,say,body:h(body),eye:h(eye),pat,p1:h(p1),p2:h(p2),light:l?1:undefined,acc:T.acc,ac:(r===2&&T.ac2)||T.ac,eyes:T.eyes,blush:T.blush,...LEG[id],sk:parseSk(sn,spec)}});
const SK={};SKINS.forEach(s=>SK[s.id]=s);
// 151匹だったころの猫 → 同じ種類・同じ★の猫に引き継ぐ（前のidは 種類＋0〜6 で、★は 1,1,1,2,2,3,3）
const HEIR={};for(const t in TYPES)if(TYPES[t].acc)[1,1,1,2,2,3,3].forEach((r,j)=>{if(!SK[t+j])HEIR[t+j]=SKINS.find(s=>s.t===t&&s.r===r).id});
// ---------- 衣装（あたま・かお・からだ の3か所。25種類×4色＝100着） ----------
// 形はネコのSVG座標（頭の中心 110,100・半径50）で書き、ゲーム画面では Path2D で同じ形を描く
// 部品：[d, 塗り, 線, 線の太さ, 'b'=頭のうしろ / 'eo'=穴あき]  塗り/線：c=本体色 a=差し色 k=黒 w=白 rb=にじいろ
const starD=(x,y,R)=>{let d='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?R*.45:R;d+=(i?'L':'M')+(x+Math.cos(a)*q).toFixed(1)+' '+(y+Math.sin(a)*q).toFixed(1)}return d+'Z'};
const cirD=(x,y,r)=>`M${x+r} ${y}a${r} ${r} 0 1 1-${r*2} 0a${r} ${r} 0 1 1 ${r*2} 0Z`;
const pearls=()=>{let d='';for(let i=0;i<=8;i++){const t=i/8,x=(1-t)*(1-t)*72+2*t*(1-t)*110+t*t*148,y=(1-t)*(1-t)*136+2*t*(1-t)*166+t*t*136;d+=cirD(+x.toFixed(1),+y.toFixed(1),4.5)}return d};
const COSS=[
 // [id, 名前, 場所, 基本レア度, [色A], [色B], 部品]
 ['ribbon','リボン','head',1,['あかい','#ff5b73','#fff1c1'],['みずいろの','#8fd3ff','#ffffff'],[['M146 58L128 47V69ZM146 58L164 47V69Z','c','k',2.5],[cirD(146,58,5),'a','k',2.5]]],
 ['beret','ベレー帽','head',1,['あかい','#d8344f','#3a1a20'],['くろい','#2a2f3a','#7a8490'],[['M64 64Q66 34 110 32Q154 34 158 58Q132 74 64 64Z','c','k',3],['M110 32q2-8 7-9','','k',3]]],
 ['knit','ニット帽','head',1,['みどりの','#3fbf7a','#e9fff3'],['ピンクの','#ff8fb0','#ffffff'],[['M64 70Q64 30 110 28Q156 30 156 70Z','c','k',3],['M62 62H158V76Q110 70 62 76Z','a','k',2.5],[cirD(110,24,9),'a','k',2.5]]],
 ['phones','ヘッドホン','head',1,['しろい','#e9eef0','#5ab8ff'],['くろい','#2a2f3a','#ff5b73'],[['M62 98Q60 40 110 38Q160 40 158 98','','k',9],['M62 98Q60 40 110 38Q160 40 158 98','','c',5],['M50 90q0-8 8-8h10v34H58q-8 0-8-8Z','c','k',2.5],['M170 90q0-8-8-8h-10v34h10q8 0 8-8Z','c','k',2.5],['M60 90v18M160 90v18','','a',3]]],
 ['straw','麦わら帽子','head',2,['むぎいろの','#f3d58a','#ff5b73'],['しろい','#f2f7f6','#3d8bff'],[['M42 66a68 15 0 1 0 136 0a68 15 0 1 0-136 0Z','c','k',3],['M78 66Q78 28 110 28Q142 28 142 66Z','c','k',3],['M78 52H142V62H78Z','a','',0]]],
 ['silk','シルクハット','head',2,['くろい','#22262e','#ff5b73'],['しろい','#f2f7f6','#b28cff'],[['M84 64V16H136V64Z','c','k',3],['M84 48H136V58H84Z','a','',0],['M64 64a46 9 0 1 0 92 0a46 9 0 1 0-92 0Z','c','k',3]]],
 ['tiara','ティアラ','head',2,['ぎんの','#dfe7ec','#5ab8ff'],['ばらいろの','#ff8fb0','#fff1c1'],[['M80 64Q110 40 140 64L135 68Q110 50 85 68Z','c','k',2],['M110 36l8 10-8 10-8-10Z','a','k',2],['M92 48l5 6-5 6-5-6ZM128 48l5 6-5 6-5-6Z','a','k',1.5]]],
 ['flower','花かんむり','head',2,['さくらいろの','#ffb3c8','#fff1c1'],['すみれいろの','#b28cff','#fff6c8'],[['M62 68Q110 44 158 68','','#3f9e4a',5],[cirD(66,66,8)+cirD(110,48,9)+cirD(154,66,8),'c','k',1.5],[cirD(87,55,7)+cirD(133,55,7),'a','k',1.5],[cirD(66,66,3)+cirD(110,48,3.5)+cirD(154,66,3),'#fff1c1','',0]]],
 ['bunny','うさ耳','head',2,['しろい','#f2f7f6','#ffb3c8'],['くろい','#2a2f3a','#ff5b9a'],[['M92 56Q78 6 92 2Q106 4 102 54Z','c','k',2.5],['M95 50Q88 16 94 10Q99 14 99 50Z','a','',0],['M118 54Q114 4 128 2Q142 6 128 56Z','c','k',2.5],['M121 50Q121 14 126 10Q132 16 125 50Z','a','',0],['M64 68Q110 46 156 68','','k',4]]],
 ['oni','鬼のツノ','head',2,['きいろい','#ffd86b','#ff6b5b'],['あおい','#5ab8ff','#ffffff'],[['M88 58Q82 28 96 18Q96 38 104 52Z','c','k',2.5],['M132 58Q138 28 124 18Q124 38 116 52Z','c','k',2.5],['M90 40l8-2M130 40l-8-2','','a',2.5]]],
 ['crown','王冠','head',3,['ぎんの','#dfe7ec','#5ab8ff'],['ばらいろの','#ff8fb0','#fff1c1'],[['M84 60L88 28 101 44 110 22 119 44 132 28 136 60Z','c','k',3],[cirD(110,50,4.5)+cirD(96,54,3.5)+cirD(124,54,3.5),'a','k',1.5]]],
 ['halo','天使の輪','head',3,['きいろい','#fff16b','#ffffff'],['みずいろの','#8fd3ff','#ffffff'],[['M78 26a32 8 0 1 0 64 0a32 8 0 1 0-64 0Z','','c',6],['M78 26a32 8 0 1 0 64 0a32 8 0 1 0-64 0Z','','w',1.5]]],
 ['roundgl','まるメガネ','face',1,['べっこうの','#a9763c','#fff1c1'],['あかい','#ff5b73','#fff1c1'],[[cirD(90,98,15)+cirD(130,98,15),'#ffffff22','c',3.5],['M105 96q5-4 10 0','','c',3]]],
 ['sungl','サングラス','face',1,['くろい','#1b2230','#7a8490'],['オレンジの','#ff8a3d','#fff1c1'],[['M74 90q0-4 4-4h24q4 0 4 4v8q0 10-10 10H84q-10 0-10-10ZM114 90q0-4 4-4h24q4 0 4 4v8q0 10-10 10h-12q-10 0-10-10Z','c','k',2.5],['M106 92h8','','k',2.5],['M80 92h8M120 92h8','','#ffffff99',3]]],
 ['hige','つけひげ','face',1,['ちゃいろの','#6a4a30','#3a2a20'],['しろい','#f2f7f6','#c9d6d4'],[['M110 112c-6-8-22-10-34 0 10 0 16 8 26 6 4-1 7-3 8-6 1 3 4 5 8 6 10 2 16-6 26-6-12-10-28-8-34 0Z','c','k',1.5]]],
 ['heartgl','ハートメガネ','face',2,['ピンクの','#ff5b9a','#ffffff'],['あかい','#ff3b5b','#ffffff'],[['M90 110C76 101 72 92 79 86C84 82 88 85 90 89C92 85 96 82 101 86C108 92 104 101 90 110ZM130 110C116 101 112 92 119 86C124 82 128 85 130 89C132 85 136 82 141 86C148 92 144 101 130 110Z','c','k',2.5],['M101 90q9-5 18 0','','k',2.5]]],
 ['stargl','星メガネ','face',2,['きいろい','#ffd86b','#ffffff'],['みずいろの','#8fd3ff','#ffffff'],[[starD(90,98,17)+starD(130,98,17),'c','k',2.2],['M104 94q6-4 12 0','','k',2.5]]],
 ['mask','舞踏会の仮面','face',3,['むらさきの','#7a4cff','#ffc46b'],['あかい','#c8203f','#ffc46b'],[['M66 92Q74 80 92 86Q110 92 128 86Q146 80 154 92Q150 112 132 108Q120 106 110 100Q100 106 88 108Q70 112 66 92Z'+cirD(90,97,10)+cirD(130,97,10),'c','k',2.5,'eo'],['M150 88Q168 66 160 50Q156 72 146 84Z','a','k',1.5]]],
 ['bowtie','蝶ネクタイ','body',1,['あかい','#ff3b5b','#ffffff'],['あおい','#3d8bff','#ffffff'],[['M110 152L90 141V163ZM110 152L130 141V163Z','c','k',2.5],[cirD(110,152,5),'a','k',2]]],
 ['bell','首輪と鈴','body',1,['あかい','#ff3b5b','#ffc46b'],['みどりの','#3fbf7a','#ffc46b'],[['M64 138Q110 164 156 138L158 147Q110 174 62 147Z','c','k',2],[cirD(110,160,8),'a','k',2],['M104 162h12','','k',1.5]]],
 ['muffler','マフラー','body',1,['あかい','#e0344f','#fff1c1'],['あおい','#3d6bd0','#fff1c1'],[['M134 148l6 28h14l-5-32Z','c','k',2.5],['M60 132Q110 162 160 132L162 147Q110 176 58 147Z','c','k',2.5],['M140 160h12M142 168h12','','a',3]]],
 ['cape','マント','body',2,['あかい','#c8203f','#ffc46b'],['よぞらいろの','#2b2a6b','#fff1c1'],[['M70 128Q110 142 150 128L180 170H40Z','c','k',3,'b'],[cirD(110,146,6),'a','k',2]]],
 ['necklace','真珠のネックレス','body',2,['しろい','#fffaf0','#ff8fb0'],['くろい','#3a3f4a','#8fd3ff'],[[pearls(),'c','#0b161c66',1],['M110 158l6 8-6 9-6-9Z','a','k',1.5]]],
 ['wings','天使の羽','body',3,['しろい','#f8fbff','#8fd3ff'],['ピンクの','#ffd6e2','#ff8fb0'],[['M66 118Q30 96 16 110Q22 124 38 128Q22 134 28 148Q48 148 68 134ZM154 118Q190 96 204 110Q198 124 182 128Q198 134 192 148Q172 148 152 134Z','c','k',2.5,'b'],['M34 116Q48 118 60 124M186 116Q172 118 160 124','','a',2,'b']]],
 ['devilw','悪魔の羽','body',3,['くろい','#2a1f3a','#ff5b9a'],['あかい','#8b1d2c','#ffc46b'],[['M66 116L22 90L28 108L12 112L26 124L16 138L64 134ZM154 116L198 90L192 108L208 112L194 124L204 138L156 134Z','c','k',2.5,'b'],['M30 108L60 124M190 108L160 124','','a',2,'b']]]
];
const COTIER=[null,null,['きんの','#ffd86b','#fff6c8'],['にじいろの','rb','#ffffff']];
const SLOTN={head:'あたま',face:'かお',body:'からだ'},SLOTS=['head','face','body'];
const COS=[];
COSS.forEach(([id,nm,slot,b,A,B,parts])=>[A,B,COTIER[2],COTIER[3]].forEach((p,t)=>COS.push({id:id+t,name:p[0]+nm,slot,r:Math.min(4,b+(t>=2?t-1:0)),c:p[1],a:p[2],parts})));
const CO={};COS.forEach(c=>CO[c.id]=c);
const HEADACC=new Set(['ribbon','twin','cap','crown','nightcap','band','witch','chef','pirate','idol','samurai','detective','santa','halo','horns','antenna','flower','lash','topshades','bandaid']),FACEACC=new Set(['shades','glasses','stache']);
const cosWorn=c=>['body','face','head'].map(s=>c&&CO[c[s]]).filter(Boolean);
const hideAcc=(sk,c)=>!!(c&&((CO[c.head]&&HEADACC.has(sk.acc))||(CO[c.face]&&FACEACC.has(sk.acc))));
function coCol(v,co,u){return !v?'none':v==='c'?(co.c==='rb'?`url(#cr${u})`:co.c):v==='a'?co.a:v==='k'?'#0b161c':v==='w'?'#ffffff':v}
function cosSVG(c,u,back){let s='';for(const co of cosWorn(c))for(const p of co.parts){if(!!back!==(p[4]==='b'))continue;
  s+=`<path d="${p[0]}" fill="${coCol(p[1],co,u)}"${p[2]?` stroke="${coCol(p[2],co,u)}" stroke-width="${p[3]}" stroke-linecap="round" stroke-linejoin="round"`:''}${p[4]==='eo'?' fill-rule="evenodd"':''}/>`}
  return s}
const cosDefs=u=>`<linearGradient id="cr${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff6b5b"/><stop offset=".25" stop-color="#ffc46b"/><stop offset=".5" stop-color="#7cffc4"/><stop offset=".75" stop-color="#8fd3ff"/><stop offset="1" stop-color="#b28cff"/></linearGradient>`;
const P2={};const p2=d=>P2[d]||(P2[d]=new Path2D(d));
function cosCanvas(x,y,r,layer,fx,fy){
  for(const co of cosWorn(S.cos)){if(layer==='back'?co.slot!=='body':layer!==co.slot)continue;if(co.slot==='face'&&fy<=-.7)continue;
    for(const p of co.parts){if((layer==='back')!==(p[4]==='b'))continue;
      ctx.save();ctx.translate(x,y);ctx.scale(r/50,r/50);if(co.slot==='face')ctx.translate(fx*15,fy*9);ctx.translate(-110,-100);
      const col=v=>{if(v==='c'&&co.c==='rb'){const g=ctx.createLinearGradient(40,0,180,0);['#ff6b5b','#ffc46b','#7cffc4','#8fd3ff','#b28cff'].forEach((q,i)=>g.addColorStop(i/4,q));return g}return coCol(v,co,0)};
      const path=p2(p[0]);ctx.lineCap='round';ctx.lineJoin='round';
      if(p[1]){ctx.fillStyle=col(p[1]);ctx.fill(path,p[4]==='eo'?'evenodd':'nonzero')}
      if(p[2]){ctx.strokeStyle=col(p[2]);ctx.lineWidth=p[3];ctx.stroke(path)}
      ctx.restore()}}}
// ---------- ネコの強化（ガチャでかぶると強くなる） ----------
// ★1〜3：同じネコを2匹集めるごとに緑の星が1つ（★と緑星の合計は4まで）。★4：2匹で「究極にゃんこ化」（虹色の星）
// 緑の星1つごとに効果×1.15。究極にゃんこ化は効果×1.3 と、使える回数+1
const GRN=1.15,UNL=1.3;
function gradeOf(id){const s=SK[id],n=Math.max(1,Math.floor((S.dp&&S.dp[id])||1));if(!s)return{g:0,u:0,n,max:1,next:0};
  if(s.r>=4)return{g:0,u:n>=2?1:0,n,max:n>=2,next:n>=2?0:2};
  const top=4-s.r,g=Math.min(top,Math.floor(n/2));return{g,u:0,n,max:g>=top,next:g>=top?0:(g+1)*2}}
const rnv=(v,m)=>{const x=v*m;return v>=5?Math.round(x):Math.round(x*10)/10};
const SKC={};
function skOf(s){const gr=gradeOf(s.id),key=s.id+':'+gr.g+':'+gr.u;if(SKC[key])return SKC[key];
  const m=gr.u?UNL:Math.pow(GRN,gr.g),b=s.sk;
  if(m===1)return SKC[key]=b;
  const c=b.c.map(x=>({k:x.k,v:x.v?rnv(x.v,m):0,n:x.n+(gr.u&&CMP[x.k].a?1:0)})),act=c.find(x=>CMP[x.k].a)||null;
  return SKC[key]={name:b.name,c,act,e:b.e}}
function starsHTML(s,cls){const gr=gradeOf(s.id);
  if(gr.u)return `<span class="stars rb ${cls||''}" title="究極にゃんこ化">${'★'.repeat(s.r)}</span>`;
  return `<span class="stars ${cls||''}">${'★'.repeat(s.r)}${gr.g?`<i class="gs">${'★'.repeat(gr.g)}</i>`:''}</span>`}
const frC=s=>{if(!S.owned.includes(s.id))return '';const g=gradeOf(s.id);return g.u?'ul':g.max&&s.r<4?'mx':''};
function gradeLine(s){const gr=gradeOf(s.id);
  if(gr.u)return '<p class="grl rbt">🌈 究極にゃんこ化ずみ！ 効果×1.3・回数+1</p>';
  const now=gr.g?`緑の星${gr.g}つ：効果×${Math.pow(GRN,gr.g).toFixed(2)}`:'';
  if(gr.max)return `<p class="grl">${now} ・ 最大まで強化ずみ</p>`;
  return `<p class="grl">${now?now+' ・ ':''}${s.r>=4?'あと1匹で究極にゃんこ化！':`あと${gr.next-gr.n}匹で強化！`}（${gr.n}/${gr.next}匹）</p>`}
// [id, 絵文字, 解放レベル(0=ショップ), エフェクト, 値段]
const ICONS=[['paw','🐾',1],['moon','🌙',2],['fish','🐟',4],['star','⭐',6],['dango','🍡',9],['ninja','🥷',11],['fire','🔥',14,'fire'],['gem','💎',18,'glow'],['crown','👑',22,'gold'],['ufo','🛸',26,'neon'],['galaxy','🌌',30,'galaxy'],
 ['fox','🦊',33],['dragon','🐉',36,'fire'],['rainbow','🌈',39,'rainbow'],['bolt','⚡',42,'neon'],['planet','🪐',45,'galaxy'],['unicorn','🦄',48,'rainbow'],['orb','🔮',51,'glow'],['firework','🎆',54,'neon'],['dragon2','🐲',57,'fire'],['invader','👾',60,'neon'],['bigstar','🌟',70,'gold'],['comet','💫',80,'galaxy'],['trophy','🏆',90,'gold'],['inf','♾️',100,'rainbow'],
 ['neko','🐱',0,'',150],['mewo','😺',0,'',150],['smug','😼',0,'',150],['scream','🙀',0,'',150],['kuroneko','🐈‍⬛',0,'',150],['sushi','🍣',0,'',150],['onigiri','🍙',0,'',150],['donut','🍩',0,'',150],['cake','🍰',0,'',150],['berry','🍓',0,'',150],['blossom','🌸',0,'',150],['sunflower','🌻',0,'',150],['clover','🍀',0,'',150],['maple','🍁',0,'',150],['snowman','⛄',0,'',150],['xmas','🎄',0,'',150],['pumpkin','🎃',0,'',150],['bow','🎀',0,'',150],['balloon','🎈',0,'',150],['music','🎵',0,'',150],['gamepad','🎮',0,'',150],['teddy','🧸',0,'',150],['oldkey','🗝️',0,'',150],['shield','🛡️',0,'',150],['swords','⚔️',0,'',150],['rocket','🚀',0,'',150],['boo','👻',0,'',150],['skull','💀',0,'',150],['alien','👽',0,'',150],['robot','🤖',0,'',150],['mask','🎭',0,'',150],['tophat','🎩',0,'',150],['cool','😎',0,'',150],['sparkheart','💖',0,'',150],
 ['comet2','☄️',0,'fire',600],['crystal','💎',0,'rainbow',800],['thunder','🌩️',0,'neon',700],['sakura2','🌸',0,'glow',500],['dragongold','🐉',0,'gold',1500],['lion','🦁',0,'gold',1200],['shoot','🌠',0,'galaxy',900],['fullmoon','🌕',0,'glow',600],['disco','🪩',0,'rainbow',900],['wand','🪄',0,'galaxy',800],['jackpot','🎰',0,'gold',777],['eagle','🦅',0,'fire',1000],['catneon','🐈',0,'neon',1000],['pawgold','🐾',0,'gold',800],['catgalaxy','😼',0,'galaxy',1000],['heartfire','❤️‍🔥',0,'fire',900]];
const icOf=id=>ICONS.find(a=>a[0]===id)||ICONS[0];
const hasIcon=a=>a[2]===1||(a[2]>1&&S.cl.includes(a[2]))||(S.icons||[]).includes(a[0]);
const icBox=(a,cls)=>`<span class="${cls||'icb'} ${a[3]?'fx-'+a[3]:''}"><span class="ie">${a[1]}</span></span>`;
const ITEMS=[
 {id:'mouse',name:'ネズミのおもちゃ',s:'ネズミ',p:60,thr:true,d:'投げるとチューチュー2回鳴く。せまい範囲の警備員だけ寄ってくる'},
 {id:'hourglass',name:'砂時計',s:'砂時計',p:80,thr:false,d:'制限時間が8秒のびる'},
 {id:'smoke',name:'けむり玉',s:'けむり',p:100,thr:false,d:'足元に小さなけむり。中にいれば3秒間見つからない'},
 {id:'chaff',name:'チャフグレネード',s:'チャフ',p:120,thr:true,d:'投げた先のカメラとレーザーを3秒止める（せまい範囲）'},
 {id:'sleep',name:'眠り玉',s:'眠り玉',p:150,thr:true,d:'当たった警備員を4秒だけ眠らせる'}
];
const SHT=1.0;    // 「1回だけセーフ」のあと、見つからない秒数
const BOXV=.55;   // ダンボール中、この速さまでなら見つからない（1＝全力）
let TRAIL=[],REACH=null;   // 時もどし用の足あと・出口まで行ける場所
let SKL=null,RIT=null,MOD={spd:1,noise:1,sus:1,time:0,coin:1,xp:1,vr:1,mag:0,hd:0,gr:0,fl:0,sh:0,cr:0,cd:0,lz:0},SMOKES=[],SLOWE=0,SHIELD=0;
function lvRew(lv){const ic=ICONS.find(a=>a[2]===lv&&lv>1);if(ic)return{k:'icon',id:ic[0],e:ic[1],label:'アイコン '+ic[1]+(ic[3]?' ✨':'')};
 if(lv%5===0){const v=lv%10===0?1000:500;return{k:'coin',v,label:v+' コイン'}}
 if(lv%2===1){const it=ITEMS[(lv>>1)%ITEMS.length],n=lv>=20?2:1;return{k:'item',id:it.id,n,label:it.name+' ×'+n}}
 const v=100+lv*10;return{k:'coin',v,label:v+' コイン'}}
function grantRew(lv){const w=lvRew(lv);if(w.k==='coin')S.coins+=w.v;if(w.k==='item')S.inv[w.id]=(S.inv[w.id]||0)+w.n;S.cl.push(lv);return w}
function canClaim(){const lv=lvInfo(S.xp).lv,a=[];for(let v=2;v<=lv;v++)if(!S.cl.includes(v))a.push(v);return a}
const rewIc=w=>w.k==='icon'?w.e:w.k==='coin'?(w.v>=500?'💰':'🪙'):IC2[w.id];
const ITM={};ITEMS.forEach(i=>ITM[i.id]=i);
const THEMES=[
 {name:'研究所',floor:'#13252d',dot:'rgba(255,255,255,.05)',wt:'#2f5462',wf:'#1d3843',we:'#4b7b8a',cr:['#a8663f','#e39e66','#c8834f'],bu:['#2f9e6e','#46c48a']},
 {name:'夜の庭園',floor:'#15291c',dot:'rgba(180,255,200,.06)',wt:'#2f6b3c',wf:'#1b4426',we:'#62b06a',cr:['#5d666b','#9aa3a8','#7b8489'],bu:['#b8507a','#ff8fb0'],water:true},
 {name:'港の倉庫',floor:'#2a221a',dot:'rgba(255,220,180,.06)',wt:'#5a4a3a',wf:'#3a2f25',we:'#8a7258',cr:['#2f5f78','#5fa0c4','#447f9e'],bu:['#2f9e6e','#46c48a']},
 {name:'夜の美術館',floor:'#221830',dot:'rgba(255,255,255,.05)',wt:'#5b3d73',wf:'#39254a',we:'#9d7ac0',cr:['#35606b','#8fd3ff','#5aa0b4'],bu:['#2f9e6e','#46c48a'],carpet:true}
];
// ガチャの金額は管理者用アプリで変えられる（cloud.js がサーバーから読んで NYA.cost に入れる。読めないときはこの値）
let COST=200;const REFS=[0,30,60,120,240],MAXST=50;

// ---------- セーブ ----------
const DEF={xp:0,best:1,coins:0,name:'',icon:'paw',icons:[],skin:'kuro',owned:['kuro'],bgm:true,vol:.55,ts:0,inv:{},eq:'',cl:[],dp:{},cown:[],cos:{},sp:1};
function cleanName(v){return typeof v==='string'?[...v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g,'').trim()].slice(0,12).join(''):''}
const nameOf=()=>S.name||'ななしのネコ';
const esc=t=>t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 卒業した猫と、かぶった数を、引き継ぎ先の猫に移す。最大強化をこえた分はコインで返す（もう移してあるデータには何もしない）
let MOVED=null;
function carry(o){
  if(!Array.isArray(o.owned)||!o.owned.some(id=>typeof id==='string'&&Object.hasOwn(HEIR,id)))return o;
  const old=o.dp&&typeof o.dp==='object'?o.dp:{},n=id=>Math.min(99,Math.max(1,Math.floor(+old[id]||1))),cnt={};let k=0,back=0;
  for(const id of new Set(o.owned)){if(typeof id!=='string')continue;const to=Object.hasOwn(HEIR,id)?HEIR[id]:id;if(to!==id)k++;if(Object.hasOwn(SK,to))cnt[to]=(cnt[to]||0)+n(id)}
  for(const id in cnt){const r=SK[id].r,top=r>=4?2:(4-r)*2,was=o.owned.includes(id)?n(id):0,cap=Math.max(top,was);if(cnt[id]>cap){back+=(cnt[id]-cap)*REFS[r];cnt[id]=cap}}
  MOVED={k,back};
  return{...o,owned:Object.keys(cnt),dp:cnt,skin:Object.hasOwn(HEIR,o.skin)?HEIR[o.skin]:o.skin,coins:(Math.floor(+o.coins)||0)+back};
}
function sanitize(o){const s={...DEF,owned:['kuro']};if(!o||typeof o!=='object')return s;o=carry(o);
 s.xp=Math.max(0,Math.floor(+o.xp||0));s.best=Math.min(MAXST,Math.max(1,Math.floor(+o.best||1)));s.coins=Math.max(0,Math.floor(+o.coins||0));
 s.icon=ICONS.some(i=>i[0]===o.icon)?o.icon:'paw';
 s.icons=Array.isArray(o.icons)?[...new Set(o.icons.filter(id=>ICONS.some(a=>a[0]===id&&a[4])))]:[];
 s.owned=Array.isArray(o.owned)?[...new Set(['kuro',...o.owned.filter(id=>typeof id==='string'&&Object.hasOwn(SK,id))])]:['kuro'];
 s.skin=s.owned.includes(o.skin)?o.skin:'kuro';s.bgm=o.bgm!==false;s.reset=+o.reset||0;s.name=cleanName(o.name);s.sp=Math.min(2,Math.max(1,+o.sp||1));s.vol=typeof o.vol==='number'&&o.vol>=0&&o.vol<=1?o.vol:(s.bgm?.55:0);s.ts=+o.ts||0;
 s.inv={};if(o.inv&&typeof o.inv==='object')for(const it of ITEMS){const v=Math.floor(+o.inv[it.id]||0);if(v>0)s.inv[it.id]=Math.min(999,v)}
 s.eq=ITM[o.eq]?o.eq:'';s.dp={};if(o.dp&&typeof o.dp==='object')for(const id of s.owned){const v=Math.floor(+o.dp[id]||0);if(v>1)s.dp[id]=Math.min(99,v)}s.cown=Array.isArray(o.cown)?[...new Set(o.cown.filter(id=>typeof id==='string'&&CO[id]))]:[];s.cos={};if(o.cos&&typeof o.cos==='object')for(const k of SLOTS){const id=o.cos[k];if(typeof id==='string'&&CO[id]&&CO[id].slot===k&&s.cown.includes(id))s.cos[k]=id}
 s.cl=Array.isArray(o.cl)?[...new Set(o.cl.map(v=>Math.floor(+v)).filter(v=>v>=2&&v<1000))]:[];return s}
function loadLocal(){try{const j=localStorage.getItem(NYA.key);if(j)return sanitize(JSON.parse(j));
 return sanitize({})}catch(e){return sanitize({})}}
let S=loadLocal(),DBR=null,dbBusy=false,dbDirty=false,dbT=null,cloud='wait';
function saveS(){S.ts=Date.now();try{localStorage.setItem(NYA.key,JSON.stringify(S))}catch(e){}dbSave()}
function dbSave(){if(!DBR){dbDirty=true;return}clearTimeout(dbT);dbT=setTimeout(dbFlush,500)}
function dbFlush(){if(!DBR)return;if(dbBusy){dbDirty=true;return}dbBusy=true;dbDirty=false;
 Promise.resolve().then(()=>DBR.set({xp:S.xp,best:S.best,coins:S.coins,icon:S.icon,skin:S.skin,owned:S.owned.slice(),icons:S.icons.slice(),bgm:S.bgm,vol:S.vol,reset:S.reset||0,name:S.name,ts:S.ts,inv:{...S.inv},eq:S.eq,cl:S.cl.slice(),dp:{...S.dp},cown:S.cown.slice(),cos:{...S.cos}})).catch(()=>{}).finally(()=>{dbBusy=false;if(dbDirty)dbFlush()})}
function merge(raw){const r=sanitize(raw);
 if(S.reset&&S.reset>=r.ts)return;
 if(r.reset&&r.reset>=S.ts){S=r;try{localStorage.setItem(NYA.key,JSON.stringify(S))}catch(e){}return}
 if(r.ts>S.ts){S.coins=r.coins;S.name=r.name;S.icon=r.icon;S.bgm=r.bgm;S.vol=r.vol;S.skin=r.skin;S.inv=r.inv;S.eq=r.eq;S.cos=r.cos}
 S.cl=[...new Set([...S.cl,...r.cl])];for(const id in r.dp)S.dp[id]=Math.max(S.dp[id]||1,r.dp[id]);
 S.xp=Math.max(S.xp,r.xp);S.best=Math.max(S.best,r.best);S.owned=[...new Set([...S.owned,...r.owned])];S.icons=[...new Set([...S.icons,...r.icons])];S.cown=[...new Set([...S.cown,...r.cown])];if(!S.owned.includes(S.skin))S.skin='kuro';S.ts=Math.max(S.ts,r.ts);
 try{localStorage.setItem(NYA.key,JSON.stringify(S))}catch(e){}}
NYA.free=()=>scr==='home'&&!(DBR&&(dbBusy||dbDirty));   // 新しい版が届いた時、ホーム画面にいる時だけ開き直す（cloud.js の keepFresh）
async function dbInit(){
 try{
  const api=NYA.api;
  if(!api){cloud='off';refreshHome();return}
  const raw=await api.get();
  if(raw&&typeof raw==='object')merge(raw);
  if(MOVED){const m=MOVED;MOVED=null;setTimeout(()=>{saveS();toast(`🐱 ネコが80匹にリニューアル！ ${m.k}匹を近いネコに引き継いだよ${m.back?`（+${m.back}コイン）`:''}`,6000)},900)}
  DBR={set:d=>api.set(d)};cloud='on';
  if(S.ts>0)dbFlush();
  claimCoins();
  if(BG.gain&&AC)BG.gain.gain.setTargetAtTime(bgmVol(),AC.currentTime,.1);
  refreshHome();
 }catch(e){cloud='off';refreshHome()}
}
function refreshHome(){if(scr==='home')home()}
// ログ（通信できるときだけ。失敗しても遊ぶのには関係ない）
function nlog(k,st,ok,c,n){const a=NYA.api;if(!a||!a.log||cloud!=='on')return;a.log(k,st,ok,c,n).catch(()=>{})}
// 管理者が調整したコインを受け取る（開いたとき・アプリに戻ってきたとき）
let claimT=0,claiming=false;
async function claimCoins(){const a=NYA.api;if(!a||!a.claim||cloud!=='on'||claiming||Date.now()-claimT<60000)return;claiming=true;claimT=Date.now();
 try{const rows=await a.claim();if(!Array.isArray(rows)||!rows.length)return;let sum=0;for(const r of rows){const v=Math.floor(+r.amount||0);if(Math.abs(v)<=10000000)sum+=v}
  if(!sum)return;S.coins=Math.max(0,S.coins+sum);saveS();
  if(sum>0){toast(`🎁 管理者から ${sum.toLocaleString()} コインが届いたよ！`,2600);[660,880,1320].forEach((f,i)=>snd(f,.12,'sine',.05,i*.07))}else toast(`コインが調整されました（${sum.toLocaleString()}）`,2600);
  if(scr==='home')home();else if(scr==='gacha'&&!document.querySelector('.cap.shake'))gacha(null);
 }catch(e){}finally{claiming=false}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')claimCoins()});

const needFor=lv=>Math.round(150+(lv-1)*80);
function lvInfo(x){let lv=1,rest=x;while(rest>=needFor(lv)){rest-=needFor(lv);lv++}return{lv,rest,need:needFor(lv)}}
const RANKS=[[1,'見習いネコ','#9fb7b8'],[5,'下忍','#8fd3ff'],[10,'中忍','#7cffc4'],[15,'上忍','#ffc46b'],[22,'影','#ff9fb0'],[30,'夜の伝説','#fff1c1']];
function rankOf(lv){let r=RANKS[0];for(const x of RANKS)if(lv>=x[0])r=x;return r}
const diffOf=st=>1+(st-1)*.2;

// ---------- 音 ----------
let AC=null,NB=null;
function initAudio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){AC=null}}
function snd(f,d,type,v,delay){if(!AC)return;try{const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+(delay||0);o.type=type||'square';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(v||.04,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d+.02)}catch(e){}}
function meow(){if(!AC)return;try{const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain(),f=AC.createBiquadFilter();const p=.85+Math.random()*.4;o.type='sawtooth';f.type='lowpass';f.frequency.value=1800;
 o.frequency.setValueAtTime(520*p,t);o.frequency.linearRampToValueAtTime(880*p,t+.13);o.frequency.linearRampToValueAtTime(480*p,t+.42);
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.07,t+.05);g.gain.exponentialRampToValueAtTime(.0001,t+.48);o.connect(f);f.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+.5)}catch(e){}}
function nbuf(){if(!NB){NB=AC.createBuffer(1,Math.floor(AC.sampleRate*.12),AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}return NB}
// BGM（その場で自動作曲するループ）
const BG={timer:null,gain:null,next:0,step:0,mode:'home'};
function bgmStart(){if(!AC||BG.timer)return;BG.gain=AC.createGain();BG.gain.gain.value=bgmVol();BG.gain.connect(AC.destination);BG.next=AC.currentTime+.1;BG.timer=setInterval(bgmTick,30)}
const bgmVol=()=>S.bgm?S.vol:0;
function setVol(v,save){S.vol=v;S.bgm=v>0;if(BG.gain&&AC)BG.gain.gain.setTargetAtTime(bgmVol(),AC.currentTime,.05);if(save)saveS()}
const volHTML=()=>`<label class="vol glass"><span>${S.vol>0?'🎵':'🔇'} BGM</span><input type="range" id="vol" min="0" max="100" step="5" value="${Math.round(S.vol*100)}" aria-label="BGMの音量"><b id="volv">${Math.round(S.vol*100)}</b></label>`;
// 演出速度（ガチャの演出。1.0〜2.0倍。この端末に控える）
const spHTML=()=>`<label class="vol glass"><span>⏩ 演出速度</span><input type="range" id="spx" min="1" max="2" step="0.1" value="${S.sp}"><b id="spv">${S.sp.toFixed(1)}倍</b></label>`;
function bindSp(){const e=$('spx');e.oninput=()=>{S.sp=+e.value;$('spv').textContent=S.sp.toFixed(1)+'倍'};e.onchange=()=>saveS()}
function bindVol(){const e=$('vol');if(!e)return;e.oninput=()=>{setVol(e.value/100);$('volv').textContent=e.value;e.parentNode.querySelector('span').textContent=(e.value>0?'🎵':'🔇')+' BGM'};e.onchange=()=>setVol(e.value/100,true)}
function setMode(m){BG.mode=m;if(m==='home')BG.run=false}
function bStep(t,alt){const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=nbuf();f.type='lowpass';f.frequency.value=alt?1300:900;g.gain.setValueAtTime(.32,t);g.gain.exponentialRampToValueAtTime(.0001,t+.07);s.connect(f);f.connect(g);g.connect(AC.destination);s.start(t);s.stop(t+.08);
 const o=AC.createOscillator(),g2=AC.createGain();o.type='sine';o.frequency.setValueAtTime(alt?95:80,t);o.frequency.exponentialRampToValueAtTime(45,t+.08);g2.gain.setValueAtTime(.22,t);g2.gain.exponentialRampToValueAtTime(.0001,t+.1);o.connect(g2);g2.connect(AC.destination);o.start(t);o.stop(t+.11)}
function bTone(f,t,d,type,v){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(BG.gain);o.start(t);o.stop(t+d+.02)}
function bKick(t){const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(42,t+.13);g.gain.setValueAtTime(.32,t);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(g);g.connect(BG.gain);o.start(t);o.stop(t+.22)}
function bHat(t,v){const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=nbuf();f.type='highpass';f.frequency.value=7000;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+.05);s.connect(f);f.connect(g);g.connect(BG.gain);s.start(t);s.stop(t+.06)}
const fr=st=>110*Math.pow(2,st/12);
function bSched(s,t){
 const bar=(s>>4)%4,i=s%16,R=[0,-4,-2,-5][bar],CH=[[0,3,7],[0,4,7],[0,4,7],[0,3,7]][bar],m=BG.mode;
 if(m==='home'){
  if(i===0)bTone(fr(R),t,1.8,'triangle',.13);
  if(i%4===0)bTone(fr(R+CH[(i/4)%3]+24),t,1,'sine',.04);
  if(i===6&&bar%2)bTone(fr(R+CH[2]+31),t,.8,'sine',.025);
 }else{
  if(BG.run&&i%2===0)bStep(t,(i/2)%2);
  if(i===0||i===7||i===10)bTone(fr(R),t,.28,'triangle',.17);
  if(i===0||i===8)bKick(t);
  if(i%2===0){const q=[0,1,2,1,0,2,1,2][i/2];bTone(fr(R+CH[q]+24),t,.16,'sine',m==='warn'?.055:.04)}
  if(m==='warn'?i%2===1:i%4===2)bHat(t,m==='warn'?.05:.03);
  if(m==='warn'&&i%8===4)bTone(fr(R+13),t,.2,'square',.02);
 }
}
function bgmTick(){if(!AC||AC.state!=='running')return;const sp=60/(BG.mode==='home'?84:(BG.mode==='warn'?112:100))/4;
 if(BG.next<AC.currentTime-.1)BG.next=AC.currentTime+.05;
 while(BG.next<AC.currentTime+.2){try{bSched(BG.step,BG.next)}catch(e){}BG.next+=sp;BG.step++}}
document.addEventListener('pointerdown',()=>{initAudio();if(AC&&AC.state==='suspended')AC.resume();bgmStart()},true);

// ---------- ステージ生成 ----------
let RNG=Math.random;
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const rnd=n=>Math.floor(RNG()*n);
const clp=(v,a,b)=>Math.max(a,Math.min(b,v));
// 難易度テーブル（ステージ1〜50で段階的に）
function DIF(s){s=Math.min(Math.max(1,s),MAXST);return{H:Math.round(24+s*1.4),g2:clp(.3+(s-1)*.05,0,.9),g3:clp((s-5)*.04,0,.65),crk:s>=2,cam:s>=2?clp(.3+(s-2)*.035,0,.9):0,las:s>=3?clp(.25+(s-3)*.03,0,.75):0,vr:4+s*.035,fov:1.15+s*.008,gsp:1.5+s*.015,sus:.9+s*.014,cr:3.7+s*.03}}
const TIERS=[[5,'かんたん','#7cffc4'],[15,'ふつう','#8fd3ff'],[30,'むずかしい','#ffc46b'],[45,'ベテラン','#ff9fb0'],[50,'伝説','#ff6b5b']];
const tierOf=s=>TIERS.find(t=>s<=t[0])||TIERS[TIERS.length-1];
const solidW=t=>t===undefined||t===1||t===2||t===6; // 歩けない
const sightB=t=>t===undefined||t===1||t===2;        // 視線を遮る
function bfsReach(m,sx,sy){const H=m.length,seen=new Uint8Array(H*W),q=[sy*W+sx];seen[q[0]]=1;for(let i=0;i<q.length;i++){const k=q[i],x=k%W,y=(k/W)|0;for(const[dx,dy]of D4){const nx=x+dx,ny=y+dy;if(ny<0||ny>=H)continue;const nk=ny*W+nx;if(seen[nk]||solidW(m[ny][nx]))continue;seen[nk]=1;q.push(nk)}}return seen}
function gen(stage,seed){
  const th=THEMES[(stage-1)%THEMES.length],DF=DIF(stage);RNG=mulberry(seed||1);
  for(let tr=0;tr<150;tr++){
    const H=DF.H;
    const m=Array.from({length:H},()=>new Array(W).fill(0));
    for(let y=0;y<H;y++){m[y][0]=m[y][W-1]=1}
    for(let x=0;x<W;x++){m[0][x]=1;m[H-1][x]=1}
    const ws=[];let y=H-11;
    while(y>7){ws.push(y);y-=8+rnd(4)}
    for(const wy of ws){for(let x=1;x<W-1;x++)m[wy][x]=1;const ng=RNG()<.55?2:1;for(let k=0;k<ng;k++){const gx=1+rnd(W-3);m[wy][gx]=m[wy][gx+1]=0}}
    const bounds=[H-1,...ws,0],secs=[];
    for(let i=0;i<bounds.length-1;i++){
      const top=bounds[i+1]+1,bot=bounds[i]-1;secs.push([top,bot]);
      if(i>0&&RNG()<.65){const sx=2+rnd(W-4),sy=top+1+rnd(Math.max(1,bot-top-3));for(let k=0;k<3;k++)if(sy+k<bot)m[sy+k][sx]=1}
      const nc=2+rnd(4);for(let k=0;k<nc;k++){const cx=1+rnd(W-2),cy=top+rnd(bot-top+1);if(m[cy][cx]===0)m[cy][cx]=2}
      if(th.water&&i>0&&RNG()<.65){const px=1+rnd(W-3),py=top+rnd(Math.max(1,bot-top));for(const[dx,dy]of[[0,0],[1,0],[0,1],[1,1]])if(m[py+dy]&&m[py+dy][px+dx]===0)m[py+dy][px+dx]=6}
      const nb=1+rnd(2);for(let k=0;k<nb;k++){const bx=1+rnd(W-3),by=top+rnd(bot-top);for(const[dx,dy]of[[0,0],[1,0],[0,1],[1,1]])if(RNG()<.85&&m[by+dy][bx+dx]===0)m[by+dy][bx+dx]=3}
    }
    for(let x=4;x<=6;x++){m[1][x]=4;m[2][x]=m[2][x]===1?1:0}
    for(let x=3;x<=7;x++){m[H-2][x]=0;m[H-3][x]=0}
    const sx=5,sy=H-2,seen=bfsReach(m,sx,sy);
    if(!seen[1*W+5])continue;
    if(DF.crk)secs.forEach(([top,bot],i)=>{if(!i)return;const n=2+rnd(1+Math.min(stage,24)/5|0);for(let k=0;k<n;k++){const x=1+rnd(W-2),yy=top+rnd(bot-top+1);if(m[yy][x]===0)m[yy][x]=5}});
    const guards=[],cams=[],chips=[],lasers=[];
    secs.forEach(([top,bot],i)=>{
      if(i===0)return;
      let n=1+(RNG()<DF.g2?1:0)+(RNG()<DF.g3?1:0);
      for(let k=0;k<n;k++){
        let wp=null;
        for(let a=0;a<12&&!wp;a++){
          if(RNG()<.3){const c=1+rnd(W-2);let s=-1,bs=0,be=0;for(let r=top;r<=bot+1;r++){const ok=r<=bot&&!solidW(m[r][c])&&seen[r*W+c];if(ok&&s<0)s=r;if(!ok&&s>=0){if(r-s>be-bs){bs=s;be=r}s=-1}}if(be-bs>=4)wp=[[c+.5,bs+.5],[c+.5,be-.5]]}
          else{const r=top+rnd(bot-top+1);let s=-1,bs=0,be=0;for(let x=1;x<=W-1;x++){const ok=x<W-1&&!solidW(m[r][x])&&seen[r*W+x];if(ok&&s<0)s=x;if(!ok&&s>=0){if(x-s>be-bs){bs=s;be=x}s=-1}}if(be-bs>=4)wp=[[bs+.5,r+.5],[be-.5,r+.5]]}
        }
        if(wp)guards.push({wp})
      }
      for(let k=0;k<6;k++){const cx=1+rnd(W-2),cy=top+rnd(bot-top+1);if(!solidW(m[cy][cx])&&m[cy][cx]!==4&&seen[cy*W+cx]){chips.push([cx+.5,cy+.5,RNG()<.18]);break}}
      if(RNG()<DF.las){
        for(let a=0;a<8;a++){const r=top+1+rnd(Math.max(1,bot-top-1));let s=-1,bs=0,be=0;for(let x=1;x<=W-1;x++){const ok=x<W-1&&m[r][x]!==1&&m[r][x]!==2&&m[r][x]!==6;if(ok&&s<0)s=x;if(!ok&&s>=0){if(x-s>be-bs){bs=s;be=x}s=-1}}
          if(be-bs>=5){lasers.push({y:r+.5,x0:bs,x1:be,on:1.3+Math.min(stage,50)*.016+RNG()*.7,off:Math.max(.9,1.6-stage*.012)+RNG()*.5,ph:RNG()*4});break}}
      }
    });
    for(const wy of ws){if(RNG()<DF.cam){for(let a=0;a<10;a++){const x=1+rnd(W-2);if(m[wy][x]===1&&!solidW(m[wy+1][x])){cams.push({x:x+.5,y:wy+1.02,base:Math.PI/2,sw:.9,sp:.4+Math.min(stage,50)*.006+RNG()*.4,ph:RNG()*6});break}}}}
    RNG=Math.random;return {m,H,guards,cams,chips,lasers,stage};
  }
  RNG=Math.random;return gen(stage,(seed||1)+1);
}

// ---------- 状態 ----------
let L=null,map=null,P=null,G=[],CAMS=[],CHIPS=[],FX=[],STONES=[],BELLS=[],PARTS=[],LASERS=[],TH=THEMES[0],SKN=SKINS[0];
let TEXTS=[],BAN=null,FLASH=null,SLOW=0,dustT=0;
let DFc=DIF(1),susBeep=0,maxM=0,hudS='',stage=1,state='title',scr='home',camY=0,stT=0,spotted=0,noiseT=0,gotChips=0,gotRare=0,dying=null,LIMIT=60,lastSec=-1;
const tile=(x,y)=>{const r=map[Math.floor(y)];return r?r[Math.floor(x)]:undefined};
const walkB=(x,y)=>solidW(tile(x,y));
const seeB=(x,y)=>sightB(tile(x,y));
function hitP(x,y,r){return walkB(x-r,y-r)||walkB(x+r,y-r)||walkB(x-r,y+r)||walkB(x+r,y+r)}
function los(x0,y0,x1,y1){const d=Math.hypot(x1-x0,y1-y0),n=Math.ceil(d/.12);for(let i=1;i<n;i++){const t=i/n;if(seeB(x0+(x1-x0)*t,y0+(y1-y0)*t))return false}return true}
const angD=(a,b)=>{let d=a-b;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d};
function findPath(fx,fy,tx,ty){
  const H=map.length,sx=Math.floor(fx),sy=Math.floor(fy),gx=Math.floor(tx),gy=Math.floor(ty);
  if(gy<0||gy>=H||solidW(tile(gx,gy)))return[];
  const prev=new Int32Array(H*W).fill(-1),s=sy*W+sx,g=gy*W+gx,q=[s];prev[s]=s;
  for(let i=0;i<q.length;i++){const k=q[i];if(k===g)break;const x=k%W,y=(k/W)|0;for(const[dx,dy]of D4){const nx=x+dx,ny=y+dy;if(ny<0||ny>=H)continue;const nk=ny*W+nx;if(prev[nk]!==-1||solidW(map[ny][nx]))continue;prev[nk]=k;q.push(nk)}}
  if(prev[g]===-1)return[];
  const p=[];let k=g;while(k!==s){p.push([k%W+.5,((k/W)|0)+.5]);k=prev[k]}return p.reverse();
}
function progress(){if(!P||!L||P.best===undefined)return 0;const s0=L.H-1.6;return Math.max(0,Math.min(1,(s0-P.best)/(s0-1.5)))}
function startStage(fresh){
  if(fresh||!L||L.stage!==stage)L=gen(stage,fresh==='alt'?(Math.random()*1e9|0)+1:stage*7919+13);DFc=DIF(stage);susBeep=0;
  TH=THEMES[(stage-1)%THEMES.length];SKN=SK[S.skin]||SKINS[0];
  map=L.m.map(r=>r.slice());
  P={x:5.5,y:L.H-1.6,a:-Math.PI/2,run:false,hid:false,mv:0,step:0,best:L.H-1.6,cam:0,sq:-1};
  G=L.guards.map(d=>{const[a,b]=d.wp;const an=Math.atan2(b[1]-a[1],b[0]-a[0]);return{wp:d.wp,x:a[0],y:a[1],a:an,ta:an,wi:0,st:'patrol',path:[],wait:.6+Math.random(),look:0,m:0,lx:0,ly:0,rp:0,susT:0,base:an,t:Math.random()*6,stun:0}});
  CAMS=L.cams.map(c=>({...c,a:c.base,m:0,off:0}));
  CHIPS=L.chips.map(c=>({x:c[0],y:c[1],rare:!!c[2],got:false}));
  LASERS=L.lasers.map(l=>({...l,dis:0}));
  FX=[];STONES=[];BELLS=[];PARTS=[];TEXTS=[];BAN=null;FLASH=null;SLOW=0;stT=0;spotted=0;gotChips=0;gotRare=0;dying=null;lastSec=-1;
  setupLoadout();LIMIT=Math.round(20+L.H*.55)+MOD.time;DFc.sus*=MOD.sus;DFc.vr*=MOD.vr;DFc.cr*=MOD.vr;
  buildItems();
  camY=P.y*CS-VH*.62;
  $('hs').textContent=stage;updHud();$('ht').textContent=LIMIT;$('tw').classList.remove('low');
  aimMode(false);hudS='';$('bf').style.transform='scaleX(0)';setStat('calm');
  toast(`STAGE ${stage} ・ ${TH.name} ・ ${tierOf(stage)[1]}`,1700);
  if(stage<=2&&S.best<=3)setTimeout(()=>{if(state==='play'&&L.stage===stage)toast('「？」は怪しまれてるサイン。視界から逃げよう',2800)},5200);
  if(stage===1&&S.xp<200)setTimeout(()=>{if(state==='play'&&stT<3)toast('ドラッグで移動 ・ アイテムはタップで前に投げる／長押しで狙う',3000)},1800);
  state='play';scr='game';setMode('play');
}
function updHud(){$('hc').textContent=gotChips+'/'+CHIPS.length;updItems()}
function setupLoadout(){
  const sk=skOf(SKN);MOD={spd:1,noise:1,sus:1,time:0,coin:1,xp:1,vr:1,mag:0,hd:0,gr:0,fl:0,sh:0,cr:0,cd:0,lz:0};
  for(const c of sk.c){const v=c.v;switch(c.k){case'nz':MOD.noise*=1-v/100;break;case'sp':MOD.spd*=1+v/100;break;case'su':MOD.sus*=1-v/100;break;case'tm':MOD.time+=v;break;case'cn':MOD.coin*=1+v/100;break;case'xp':MOD.xp*=1+v/100;break;case'vr':MOD.vr*=1-v/100;break;case'mg':MOD.mag+=v;break;case'hd':MOD.hd=1;break;case'gr':MOD.gr=v;break;case'fl':MOD.fl=1;break;case'sh':MOD.sh=1;break;case'cr':MOD.cr=v;break;case'cd':MOD.cd=v/100;break;case'lz':MOD.lz=Math.round(v);break}}
  SKL=sk.act?{k:sk.act.k,v:sk.act.v,n:sk.act.n,n0:sk.act.n,e:CMP[sk.act.k].e,name:sk.name}:{p:1,e:sk.e,name:sk.name};
  RIT=S.eq&&S.inv[S.eq]>0?{id:S.eq,used:false}:null;
  SMOKES=[];TRAIL=[];REACH=bfsReach(map,5,1);P.dash=0;P.box=0;SLOWE=0;SHIELD=MOD.sh;
  if(MOD.gr){P.cam=MOD.gr;P.camT=MOD.gr}
}
function buildItems(){
  const box=$('items');let h='';
  if(SKL){h+=`<button class="itm sk ${SKL.p?'pas':''}" data-slot="sk" aria-label="スキル ${SKL.name}"><i class="se">${SKL.e}</i><span>${SKL.name}</span>${SKL.p?'<small>常時</small>':SKL.n0>1?`<small>${SKL.n}</small>`:''}</button>`}
  if(RIT){const it=ITM[RIT.id];h+=`<button class="itm it" data-slot="it" aria-label="${it.name}">${IC2[it.id]}<span>${it.s}</span></button>`}
  box.innerHTML=h;
  for(const b of box.children){
    b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
      if(b.dataset.slot==='sk'){useSkill();return}
      if(state!=='play'||!RIT||RIT.used)return;
      if(!ITM[RIT.id].thr){useItem();return}
      if(AIM.on){aimMode(false);return}
      clearTimeout(HOLD);HOLD=setTimeout(()=>{HOLD=null;aimMode(true,RIT.id);snd(700,.06,'sine',.04)},380)});
    const up=quick=>()=>{if(b.dataset.slot!=='it'||!HOLD)return;clearTimeout(HOLD);HOLD=null;if(quick)autoThrow()};
    b.addEventListener('pointerup',up(true));b.addEventListener('pointercancel',up(false));
  }
}
function updItems(){for(const b of $('items').children){if(b.dataset.slot==='sk'){if(!SKL||SKL.p)continue;const act=P&&(P.cam>0||P.dash>0||P.box>0||SLOWE>0);const sm=b.querySelector('small');if(sm)sm.textContent=SKL.n;const spent=SKL.n<=0&&!act;b.disabled=spent;b.classList.toggle('spent',spent);b.classList.toggle('act',!!act)}else if(RIT){b.disabled=RIT.used;b.classList.toggle('spent',RIT.used);b.classList.toggle('on',AIM.on)}}}

// ---------- 入力 ----------
const J={id:null,ox:0,oy:0,x:0,y:0,vx:0,vy:0};
const AIM={on:false,id:null,x:0,y:0,ok:false,why:'',item:'mouse',has:false},THR=4.5;
function aimSet(cx,cy){AIM.x=(cx-OX)/CS;AIM.y=(cy+camY)/CS;AIM.why=aimCheck(AIM.x,AIM.y);AIM.ok=!AIM.why}
function aimCheck(x,y){if(Math.hypot(x-P.x,y-P.y)>THR)return'遠すぎて届かない！';const t=tile(x,y);if(t===undefined||t===1||t===2)return'そこには投げられない';const d=Math.hypot(x-P.x,y-P.y),n=Math.ceil(d/.1);for(let i=1;i<n;i++){if(tile(P.x+(x-P.x)*i/n,P.y+(y-P.y)*i/n)===1)return'壁の向こうには届かない';}return''}
let toastT=null;function toast(t,ms){const h=$('hint');h.textContent=t;h.style.opacity=1;clearTimeout(toastT);if(ms)toastT=setTimeout(()=>{h.style.opacity=0},ms)}
function aimMode(on,item){if(on&&(state!=='play'||!RIT||RIT.used))return;AIM.on=on;if(item)AIM.item=item;AIM.id=null;AIM.has=false;J.id=null;J.vx=J.vy=0;document.body.dataset.aim=on?'1':'';if(on)toast(ITM[AIM.item].name+'：投げたい場所をタップ（ボタンでやめる）',0);else $('hint').style.opacity=0;updItems()}
function consumeItem(){RIT.used=true;updItems()}
function spendItem(){if(!RIT||!RIT.used)return;S.inv[RIT.id]=Math.max(0,(S.inv[RIT.id]||0)-1);if(!S.inv[RIT.id]){delete S.inv[RIT.id];if(S.eq===RIT.id)S.eq=''}RIT=null}
let HOLD=null;
function autoThrow(){
  if(state!=='play'||!RIT||RIT.used)return;AIM.item=RIT.id;
  const c=Math.cos(P.a),sn=Math.sin(P.a);
  for(let d=THR-.05;d>=.6;d-=.1){const x=P.x+c*d,y=P.y+sn*d;if(!aimCheck(x,y)){throwItem(x,y);return}}
  snd(140,.12,'square',.04);toast('前が壁で投げられない… 長押しで狙ってね',1300);
}
function useItem(){
  if(state!=='play'||!RIT||RIT.used)return;const id=RIT.id,it=ITM[id];
  if(it.thr){if(AIM.on)aimMode(false);else aimMode(true,id);return}
  if(AIM.on)aimMode(false);
  if(id==='smoke'){SMOKES.push({x:P.x,y:P.y,t:0});burst(P.x,P.y,30,['#c9d6d4','#9fb7b8','#ffffff'],2.5,{s:2,life:.8});snd(220,.4,'sawtooth',.03);snd(160,.5,'triangle',.04,.05);toast('けむり玉！ 中にいれば3秒間見つからない',1600)}
  if(id==='hourglass'){LIMIT+=8;lastSec=-1;burst(P.x,P.y,30,['#ffc46b','#fff1c1'],3,{shape:'star',s:1.2});[660,880,1100].forEach((f,i)=>snd(f,.15,'sine',.05,i*.08));toast('砂時計！ 制限時間+8秒',1400)}
  consumeItem();
}
function useSkill(){
  if(state!=='play'||!SKL||SKL.p||SKL.n<=0)return;const v=SKL.v;let ok=true;
  if(AIM.on)aimMode(false);
  const near=r=>G.filter(g=>g.st!=='sleep'&&Math.hypot(g.x-P.x,g.y-P.y)<r);
  switch(SKL.k){
  case'camo':if(P.cam>0)return;P.cam=v;P.camT=v;snd(600,.15,'sine',.05);snd(900,.2,'sine',.05,.1);snd(1350,.25,'sine',.04,.2);toast(`${SKL.name}！ ${v}秒間見つからない`,1300);break;
  case'dash':if(P.dash>0)return;P.dash=v;snd(500,.1,'triangle',.05);snd(1000,.15,'triangle',.05,.06);burst(P.x,P.y,20,['#ffffff','#8fd3ff'],3,{s:1.2,life:.4});toast(`${SKL.name}！ 音を立てずに超高速`,1200);break;
  case'charm':{const gs=near(2.8);if(gs.length){for(const g of gs){g.stun=v;g.ch=1;g.path=[];g.m=0}burst(P.x,P.y,30,['#ff8fb0','#ffc2d4','#ffffff'],3.5,{s:1.4});FX.push({x:P.x,y:P.y,r:0,max:2.8,t:0,c:'#ff8fb0',lw:4});[880,1175,1568].forEach((f,i)=>snd(f,.15,'sine',.05,i*.07));toast(`${SKL.name}！ メロメロ〜💗`,1200)}else{ok=false;toast('近くに警備員がいない… もっと近づいて',1300)}break}
  case'hack':{let n=0;for(const c of CAMS)if(Math.hypot(c.x-P.x,c.y-P.y)<5.5){c.off=v;n++}for(const l of LASERS){const nx=Math.max(l.x0,Math.min(l.x1,P.x));if(Math.hypot(nx-P.x,l.y-P.y)<5.5){l.dis=v;n++}}
    if(n){FX.push({x:P.x,y:P.y,r:0,max:5.5,t:0,c:'#8fd3ff',lw:3});snd(2200,.08,'square',.03);snd(1800,.08,'square',.03,.08);snd(2600,.12,'square',.03,.16);toast(`${SKL.name}！ ${v}秒ストップ`,1300)}else{ok=false;toast('近くにカメラもレーザーもない…',1300)}break}
  case'lullaby':{const gs=near(v);if(gs.length){for(const g of gs){g.st='sleep';g.sleepT=0;g.path=[];g.stun=0;g.m=0}FX.push({x:P.x,y:P.y,r:0,max:v,t:0,c:'#b28cff',lw:4});burst(P.x,P.y,24,['#b28cff','#e2d0ff'],2.5);[784,659,523,392].forEach((f,i)=>snd(f,.3,'sine',.05,i*.18));toast(`${SKL.name}♪ ぐっすり… zzz`,1400)}else{ok=false;toast('近くに警備員がいない… もっと近づいて',1300)}break}
  case'slow':if(SLOWE>0)return;SLOWE=v;FX.push({x:P.x,y:P.y,r:0,max:8,t:0,c:'#b28cff',lw:3});[1200,900,600,400].forEach((f,i)=>snd(f,.25,'sine',.04,i*.1));toast(`${SKL.name}！ ${v}秒間スローモーション`,1300);break;
  case'blink':{const nx=Math.cos(P.a),ny=Math.sin(P.a);let d=0;while(d<v){const t=d+.1;if(hitP(P.x+nx*t,P.y+ny*t,.3))break;d=t}
    if(d<.6){ok=false;toast('その方向には跳べない…',1000)}else{burst(P.x,P.y,20,['#fff1c1','#8fd3ff'],2.5,{shape:'star'});P.x+=nx*d;P.y+=ny*d;burst(P.x,P.y,24,['#fff1c1','#8fd3ff','#ffffff'],3,{shape:'star'});snd(1600,.08,'sine',.05);snd(2400,.12,'sine',.04,.05);toast(`${SKL.name}！`,900)}break}
  case'magnet':{let n=0;for(const c of CHIPS)if(!c.got&&Math.hypot(c.x-P.x,c.y-P.y)<v){c.pull=1;n++}
    if(n){FX.push({x:P.x,y:P.y,r:0,max:v,t:0,c:'#ffc46b',lw:3});toast(`${SKL.name}！ データを引き寄せた`,1200)}else{ok=false;toast('近くにデータがない…',1100)}break}
  case'decoy':BELLS.push({x:P.x,y:P.y,n:Math.round(v),t:0,rr:5,doll:1});P.cam=Math.max(P.cam,.8);P.camT=P.cam;burst(P.x,P.y,24,['#fff1c1','#c9d6d4'],2.6,{s:1.5});snd(700,.08,'triangle',.05);snd(500,.12,'triangle',.05,.07);toast(`${SKL.name}！ みがわりを置いた`,1200);break;
  case'smoke':SMOKES.push({x:P.x,y:P.y,t:0,l:v,R:1.9});burst(P.x,P.y,46,SKN.id==='sakura'?['#ffb3d0','#ffd6e6','#ff8fb0']:['#c9d6d4','#9fb7b8','#ffffff'],3.4,{s:2,life:.9});snd(220,.4,'sawtooth',.03);snd(160,.5,'triangle',.04,.05);toast(`${SKL.name}！ ${v}秒間 中にいれば見つからない`,1500);break;
  case'wall':{const nx=Math.cos(P.a),ny=Math.sin(P.a);let d=0;for(let t=v;t>=.7;t-=.1){const x=P.x+nx*t,y=P.y+ny*t,k=Math.floor(y)*W+Math.floor(x);if(x>1&&x<W-1&&y>1&&y<map.length-1&&REACH[k]&&!hitP(x,y,.3)){d=t;break}}
    if(!d){ok=false;toast('その先には出られない…',1000)}else{const x0=P.x,y0=P.y;for(let i=0;i<=8;i++)burst(x0+nx*d*i/8,y0+ny*d*i/8,5,['#b28cff','#e2d0ff'],1.2,{s:1.2,life:.5});P.x+=nx*d;P.y+=ny*d;P.cam=Math.max(P.cam,1);P.camT=P.cam;FX.push({x:x0,y:y0,r:0,max:1.2,t:0,c:'#b28cff',lw:4},{x:P.x,y:P.y,r:0,max:1.6,t:0,c:'#e2d0ff',lw:5});snd(300,.12,'sine',.05);snd(900,.2,'sine',.05,.08);toast(`${SKL.name}！`,900)}break}
  case'rewind':{let q=TRAIL[0];for(const z of TRAIL)if(stT-z[0]>=v)q=z;if(!q){ok=false;break}burst(P.x,P.y,22,['#8fd3ff','#ffffff'],2.6);P.x=q[1];P.y=q[2];TRAIL=[];P.cam=Math.max(P.cam,.8);P.camT=P.cam;for(const g of G){g.m=0;if(g.st==='sus'||g.st==='inv'){g.st='ret';g.path=findPath(g.x,g.y,g.wp[g.wi][0],g.wp[g.wi][1])}}for(const c of CAMS)c.m=0;
    FX.push({x:P.x,y:P.y,r:0,max:3,t:0,c:'#8fd3ff',lw:5});flash('143,211,255',.3,.16);[1400,1050,800,600].forEach((f,i)=>snd(f,.12,'sine',.05,i*.06));toast(`${SKL.name}！ 時間をもどした`,1200);break}
  case'box':if(P.box>0)return;P.box=v;snd(300,.12,'triangle',.05);snd(450,.12,'triangle',.05,.08);toast(`${SKL.name}！ ゆっくり動けば見つからない`,1600);break;
  }
  if(ok){SKL.n--;updItems()}
}
cv.addEventListener('pointerdown',e=>{if(state!=='play')return;
  if(AIM.on){AIM.id=e.pointerId;AIM.has=true;aimSet(e.clientX,e.clientY);try{cv.setPointerCapture(e.pointerId)}catch(_){}return}
  if(J.id!==null)return;J.id=e.pointerId;J.ox=J.x=e.clientX;J.oy=J.y=e.clientY;J.vx=J.vy=0;try{cv.setPointerCapture(e.pointerId)}catch(_){}});
cv.addEventListener('pointermove',e=>{if(AIM.on&&e.pointerId===AIM.id){aimSet(e.clientX,e.clientY);return}if(e.pointerId!==J.id)return;J.x=e.clientX;J.y=e.clientY;let dx=J.x-J.ox,dy=J.y-J.oy;const d=Math.hypot(dx,dy),R=56;if(d>R*1.4){J.ox=J.x-dx/d*R*1.4;J.oy=J.y-dy/d*R*1.4;dx=J.x-J.ox;dy=J.y-J.oy}const m=Math.min(1,Math.hypot(dx,dy)/R);const dd=Math.hypot(dx,dy)||1;J.vx=dx/dd*m;J.vy=dy/dd*m});
const jEnd=e=>{if(AIM.on&&e.pointerId===AIM.id){AIM.id=null;if(e.type==='pointerup'){aimSet(e.clientX,e.clientY);if(AIM.ok){throwItem(AIM.x,AIM.y);aimMode(false)}else{snd(140,.12,'square',.04);toast(AIM.why,0)}}return}if(e.pointerId!==J.id)return;J.id=null;J.vx=J.vy=0};
cv.addEventListener('pointerup',jEnd);cv.addEventListener('pointercancel',jEnd);
document.addEventListener('touchmove',e=>{if(!e.target.closest||!e.target.closest('#ov'))e.preventDefault()},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());
document.addEventListener('dblclick',e=>e.preventDefault());
$('pz').addEventListener('click',()=>togglePause());
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(state==='play')togglePause();if(AC)AC.suspend().catch(()=>{})}else if(AC)AC.resume().catch(()=>{})});

function throwItem(x,y){
  const k=AIM.item;if(state!=='play'||!RIT||RIT.used)return;
  consumeItem();snd(520,.08,'triangle',.05);
  P.a=Math.atan2(y-P.y,x-P.x);
  STONES.push({x0:P.x,y0:P.y,x1:x,y1:y,t:0,dur:.25+Math.hypot(x-P.x,y-P.y)*.06,k});
}
function burst(x,y,n,cols,sp,o){o=o||{};for(let i=0;i<n;i++){const a=Math.random()*6.28,v=(sp||2)*(.4+Math.random());PARTS.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(o.up||0),t:0,life:(o.life||.5)+Math.random()*.5,c:cols[i%cols.length],s:(o.s||1)*(.6+Math.random()*.8),shape:o.shape,g:o.g||0,rot:Math.random()*6})}}
function gFlash(col,a){const e=document.createElement('i');e.className='gfl';e.style.background=col;e.style.setProperty('--a',a);document.body.appendChild(e);setTimeout(()=>e.remove(),900)}
function flash(col,t,amp){FLASH={col,t0:performance.now(),d:t,amp:amp||.3}}
function banner(txt,sub,col,rays){BAN={txt,sub,col,rays,t0:performance.now()}}
function popHud(g){const e=$('hc');e.classList.remove('pop','popg');void e.offsetWidth;e.classList.add(g?'popg':'pop')}
function confetti(n){const cols=['#7cffc4','#ffc46b','#ff9fb0','#8fd3ff','#fff1c1','#b28cff'];for(let i=0;i<n;i++){const c=document.createElement('i');c.className='cf';c.style.left=(Math.random()*100)+'vw';c.style.background=cols[i%cols.length];c.style.setProperty('--dx',((Math.random()-.5)*160)+'px');c.style.setProperty('--r',((Math.random()-.5)*1440)+'deg');c.style.setProperty('--d',(1.8+Math.random()*1.6)+'s');c.style.setProperty('--dl',(Math.random()*.6)+'s');if(Math.random()<.4){c.style.width='10px';c.style.height='10px';c.style.borderRadius='50%'}document.body.appendChild(c);setTimeout(()=>c.remove(),4200)}}
function land(s){
  const{x1:x,y1:y,k}=s;
  if(k==='mouse'){BELLS.push({x,y,n:2,t:0});toast('チューチュー！ 警備員をおびき寄せ中',1300)}
  else if(k==='chaff'){
    FX.push({x,y,r:0,max:3,t:0,c:'#8fd3ff'});burst(x,y,30,['#8fd3ff','#fff1c1','#ffffff'],4);
    snd(300,.35,'sawtooth',.04);snd(2200,.12,'square',.02,.05);snd(1800,.12,'square',.02,.15);
    let hit=0;
    for(const c of CAMS)if(Math.hypot(c.x-x,c.y-y)<3){c.off=3;hit++}
    for(const l of LASERS){const nx=Math.max(l.x0,Math.min(l.x1,x));if(Math.hypot(nx-x,l.y-y)<3){l.dis=3;hit++}}
    toast(hit?'チャフ成功！ 3秒間ストップ':'近くに止めるものがなかった…',1400);
  }else if(k==='sleep'){
    FX.push({x,y,r:0,max:1.2,t:0,c:'#b28cff'});burst(x,y,24,['#b28cff','#e2d0ff'],2);
    let n=0;for(const g of G)if(g.st!=='sleep'&&Math.hypot(g.x-x,g.y-y)<1.2){g.st='sleep';g.sleepT=4;g.path=[];g.stun=0;n++}
    snd(700,.2,'sine',.05);snd(500,.3,'sine',.05,.15);snd(350,.4,'sine',.05,.3);
    toast(n?'4秒間ぐっすり… zzz':'はずれ… 警備員の近くに投げよう',1400);
  }
}
function noise(x,y,r,src){
  FX.push({x,y,r:0,max:r,t:0,c:src==='stone'?'#fff1c1':'#ffffff'});
  for(const g of G){if(g.st==='sleep'||g.stun>0)continue;if(Math.hypot(g.x-x,g.y-y)<r){if(src==='step'&&g.st!=='inv')spotted++;g.st='inv';g.path=findPath(g.x,g.y,x,y);g.look=0;g.m=Math.max(g.m,.12)}}
}

// ---------- 更新 ----------

function vRange(){return DFc.vr}
const laserOn=l=>l.dis<=0&&((stT+l.ph)%(l.on+l.off))<l.on;
function update(dt){
  if(AIM.on)dt*=.3;
  if(SLOW>0){SLOW-=dt;dt*=.35}
  for(const p of PARTS){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.94;p.vy=p.vy*.94+(p.g||0)*dt}PARTS=PARTS.filter(p=>p.t<p.life);
  for(const tx of TEXTS)tx.t+=dt;TEXTS=TEXTS.filter(tx=>tx.t<1.2);
  if(dying){dying.t+=dt;if(dying.t>1.1){const w=dying.why;dying=null;showCaught(w)}return}
  stT+=dt;
  // 時間
  const tl=LIMIT-stT;
  if(tl<=0){$('ht').textContent='0';caught(null,'time');return}
  const sec=Math.ceil(tl);if(sec!==lastSec){lastSec=sec;$('ht').textContent=sec;const low=sec<=10;$('tw').classList.toggle('low',low);if(low)snd(sec<=5?1200:1000,.05,'square',.03)}
  // プレイヤー
  const vx=J.vx,vy=J.vy,mag=Math.hypot(vx,vy);
  P.run=mag>.86;P.mv=mag;
  if(P.cam>0){P.cam-=dt;if(P.cam<=0){P.cam=0;toast('迷彩が切れた！',1000);snd(400,.15,'sine',.04);updItems()}}
  if(P.dash>0){P.dash-=dt;if(P.dash<=0){P.dash=0;updItems()}}
  if(P.box>0){P.box-=dt;if(P.box<=0){P.box=0;toast('変身がとけた！',900);updItems()}}
  if(P.dash>0&&Math.random()<.5)PARTS.push({x:P.x+(Math.random()-.5)*.3,y:P.y+.2,vx:0,vy:-.2,t:0,life:.35,c:'#8fd3ff',s:2,shape:'dust'});
  if(mag>.12){const sp=(P.run?4.2:2.5*Math.min(1,mag/.86))*MOD.spd*(P.dash>0?1.7:1);const nx=vx/mag,ny=vy/mag;P.a=Math.atan2(ny,nx);const st=sp*dt;
    const steps=Math.ceil(st/.1);for(let i=0;i<steps;i++){const ddx=nx*st/steps,ddy=ny*st/steps;P.x+=ddx;if(hitP(P.x,P.y,.3))P.x-=ddx;P.y+=ddy;if(hitP(P.x,P.y,.3))P.y-=ddy}
    P.step+=st;
  }
  if(!TRAIL.length||stT-TRAIL[TRAIL.length-1][0]>=.1){TRAIL.push([stT,P.x,P.y]);if(TRAIL.length>80)TRAIL.shift()}
  P.hid=tile(P.x,P.y)===3&&(!P.run||MOD.hd);
  for(const s of SMOKES)s.t+=dt;SMOKES=SMOKES.filter(s=>s.t<(s.l||3));
  const inv=P.cam>0||(P.box>0&&mag<=BOXV)||SMOKES.some(s=>Math.hypot(s.x-P.x,s.y-P.y)<(s.R||1.2));
  BG.run=P.run&&!inv&&mag>.12;
  if(P.run&&!inv&&!(P.dash>0)){noiseT-=dt;if(noiseT<=0){noiseT=.32;noise(P.x,P.y,3.3*MOD.noise,'step')}dustT-=dt;if(dustT<=0){dustT=.09;const bx=P.x-Math.cos(P.a)*.3,by=P.y+.25-Math.sin(P.a)*.2;for(let k=0;k<2;k++)PARTS.push({x:bx+(Math.random()-.5)*.25,y:by,vx:-Math.cos(P.a)*.6+(Math.random()-.5)*.5,vy:-.3-Math.random()*.3,t:0,life:.45,c:'#c9d6d4',s:2.2,shape:'dust'})}}else noiseT=0;
  // きしむ床
  const tk=Math.floor(P.y)*W+Math.floor(P.x);
  if(tile(P.x,P.y)===5){if(P.sq!==tk){P.sq=tk;if(!inv&&!(P.dash>0)&&!MOD.fl){noise(P.x,P.y,2.9*MOD.noise,'step');snd(70,.16,'sawtooth',.05);snd(95,.1,'sawtooth',.03,.06);toast('ギシッ…！',700)}}}else P.sq=-1;
  // データ
  for(const c of CHIPS){if(c.pull&&!c.got){const dx=P.x-c.x,dy=P.y-c.y,dd=Math.hypot(dx,dy)||1,st=Math.min(dd,dt*12);c.x+=dx/dd*st;c.y+=dy/dd*st}if(!c.got&&Math.hypot(c.x-P.x,c.y-P.y)<.55+MOD.mag*.5){c.got=true;gotChips++;if(MOD.cr){P.cam=Math.max(P.cam,MOD.cr);P.camT=P.cam}
    const pts=Math.round((c.rare?50:10)*diffOf(stage));
    if(c.rare){gotRare++;
      burst(c.x,c.y,80,['#ffc46b','#fff1c1','#ffffff','#ff9fb0'],5.5,{s:1.7,shape:'star',g:3,life:.7});
      FX.push({x:c.x,y:c.y,r:0,max:3.2,t:0,c:'#ffc46b',lw:6},{x:c.x,y:c.y,r:0,max:5,t:-.12,c:'#fff1c1',lw:3});
      flash('255,196,107',.35,.14);banner('RARE!!','★ ポイント5倍 ★','#ffc46b',1);
      TEXTS.push({x:c.x,y:c.y,t:0,txt:'+'+pts,col:'#ffc46b',big:1});
      [880,1175,1568,2093,2637].forEach((f,i)=>snd(f,.16,'square',.04,i*.06));snd(2093,.5,'sine',.05,.32);snd(3136,.4,'sine',.03,.38);popHud(1)}
    else{
      burst(c.x,c.y,34,['#7cffc4','#ffffff','#8fd3ff'],3.6,{s:1.3,shape:'star',g:2});
      FX.push({x:c.x,y:c.y,r:0,max:1.9,t:0,c:'#7cffc4',lw:5});
      
      TEXTS.push({x:c.x,y:c.y,t:0,txt:'+'+pts,col:'#7cffc4'});
      snd(880,.08,'square',.045);snd(1320,.1,'square',.045,.06);snd(1760,.14,'sine',.04,.12);popHud(0)}
    updHud();
    if(gotChips===CHIPS.length&&CHIPS.length){setTimeout(()=>{if(state!=='play')return;banner('COMPLETE!','全データ回収 ボーナス×2','#7cffc4',1);flash('124,255,196',.3,.12);burst(P.x,P.y,60,['#7cffc4','#ffc46b','#ff9fb0','#8fd3ff'],5,{s:1.5,shape:'star',g:2.5,life:.8});[523,659,784,1046].forEach((f,i)=>snd(f,.2,'triangle',.06,i*.1))},c.rare?700:250)}}}
  if(tile(P.x,P.y)===4){clearStage();return}
  // レーザー
  for(const l of LASERS){if(l.dis>0)l.dis-=dt;if(!inv&&laserOn(l)&&Math.abs(P.y-l.y)<.28&&P.x>l.x0&&P.x<l.x1){if(MOD.lz>0){MOD.lz--;l.dis=1.5;flash('143,211,255',.25,.2);snd(1500,.15,'square',.04);toast('🥽 レーザーをはじいた！',1000);continue}caught(null,'laser');return}}
  // 投げ物
  for(const s of STONES){s.t+=dt;if(s.t>=s.dur&&!s.done){s.done=true;land(s)}}
  STONES=STONES.filter(s=>s.t<s.dur+.4);
  for(const b of BELLS){b.t-=dt;if(b.t<=0&&b.n>0){b.t=1;b.n--;noise(b.x,b.y,b.rr||3.2,'stone');snd(2400,.06,'square',.03);snd(2900,.08,'square',.03,.08);snd(2500,.06,'square',.03,.18)}b.life=(b.life||0)+dt}
  BELLS=BELLS.filter(b=>b.n>0||b.t>0);
  for(const f of FX){f.t+=dt;f.r=f.max*Math.max(0,Math.min(1,f.t/.5))}FX=FX.filter(f=>f.t<.7);maxM=0;
  // 警備員
  const realDt=dt;if(SLOWE>0){SLOWE-=dt;dt*=.18;if(SLOWE<=0){SLOWE=0;updItems()}}
  const R=vRange();
  for(const g of G){
    g.t+=dt;
    if(g.st==='sleep'){g.m=0;if(g.sleepT>0){g.sleepT-=dt;if(g.sleepT<=0){g.sleepT=0;g.st='inv';g.path=[];g.look=0;g.base=g.a}}continue}
    if(g.stun>0){g.m=0;g.stun-=dt;g.a+=dt*5;if(g.stun<=0){g.ch=0;g.st='ret';g.path=findPath(g.x,g.y,g.wp[g.wi][0],g.wp[g.wi][1])}continue}
    const dx=P.x-g.x,dy=P.y-g.y,d=Math.hypot(dx,dy);
    let vis=false;
    if(!inv){
      if(d<R&&Math.abs(angD(Math.atan2(dy,dx),g.a))<DFc.fov/2&&los(g.x,g.y,P.x,P.y))vis=!P.hid||(d<1.2&&P.mv>.12);
      if(d<.62){g.m=1;vis=true}
    }
    // 警戒ゲージ：近いと即発見、遠いと「？」でゆっくり溜まる
    if(vis){
      const lure=BELLS.some(b=>b.doll&&Math.hypot(b.x-g.x,b.y-g.y)<6)?.35:1;   // みがわりに気を取られている
      if(d<(lure<1?1.1:1.6))g.m=1;else g.m=(g.m||0)+dt*DFc.sus*lure*(P.run?1.5:1)/(.28+1.5*(d/R)*(d/R));
      g.lx=P.x;g.ly=P.y;g.susT=0;
      if(g.m>=1){g.m=1;g.st='found';g.ta=g.a=Math.atan2(dy,dx);caught(g,'guard');return}
      if(g.st!=='sus'){g.st='sus';g.path=[];g.rp=0;g.pop=0;snd(1050,.07,'sine',.04);snd(1400,.09,'sine',.04,.07)}
      if(!g.noted&&g.m>.35){g.noted=1;spotted++}
      if(g.m>.3){g.rp-=dt;if(g.rp<=0){g.rp=.35;g.path=findPath(g.x,g.y,P.x,P.y)}if(g.path.length)moveAlong(g,DFc.gsp*.75,dt)}
      g.ta=Math.atan2(dy,dx);
    }else{
      g.m=Math.max(0,(g.m||0)-dt*(g.st==='sus'?.18:.3)*(1+MOD.cd));
      if(g.st==='sus'){g.susT+=dt;g.ta=Math.atan2(g.ly-g.y,g.lx-g.x);if(g.susT>.7){g.st='inv';g.path=findPath(g.x,g.y,g.lx,g.ly);g.look=0}}
    }
    if(g.pop!==undefined)g.pop+=dt;
    maxM=Math.max(maxM,g.m||0);
    if(g.st==='sus'){g.a+=angD(g.ta,g.a)*Math.min(1,dt*7);continue}
    if(g.st==='patrol'){
      if(!g.path.length){if(g.wait>0){g.wait-=dt;g.ta=g.base+Math.sin(g.t*1.6)*.9}else{g.wi=(g.wi+1)%g.wp.length;g.path=findPath(g.x,g.y,g.wp[g.wi][0],g.wp[g.wi][1])}}
      else if(moveAlong(g,DFc.gsp,dt)){g.wait=1+Math.random()*1.2;g.base=g.a}
    }else if(g.st==='inv'){
      if(!g.path.length||moveAlong(g,DFc.gsp*1.25,dt)){if(!g.path.length){if(!g.look)g.base=g.a;g.look+=dt;g.ta=g.base+Math.sin(g.look*2.2)*1.3;if(g.look>3.6){g.st='ret';g.path=findPath(g.x,g.y,g.wp[g.wi][0],g.wp[g.wi][1])}}}
    }else if(g.st==='ret'){
      if(!g.path.length||moveAlong(g,DFc.gsp,dt)){g.st='patrol';g.wait=.5;g.base=g.a}
    }
    g.a+=angD(g.ta,g.a)*Math.min(1,dt*7);
  }
  // カメラ
  for(const c of CAMS){
    if(c.off>0){c.off-=dt;c.m=0;continue}
    c.a=c.base+Math.sin(c.ph)*c.sw;
    
    const dx=P.x-c.x,dy=P.y-c.y,d=Math.hypot(dx,dy);
    const vis=!inv&&d<DFc.cr&&Math.abs(angD(Math.atan2(dy,dx),c.a))<.42&&!P.hid&&los(c.x,c.y,P.x,P.y);
    if(vis){if(!c.on){c.on=1;c.pop=0;snd(1050,.07,'sine',.04);snd(1400,.09,'sine',.04,.07)}if(d<1.3)c.m=1;else c.m+=dt*DFc.sus*1.1/(.3+1.4*(d/DFc.cr)*(d/DFc.cr));if(!c.noted&&c.m>.35){c.noted=1;spotted++}if(c.m>=1){c.m=1;caught(c,'cam');return}}
    else{c.m=Math.max(0,c.m-dt*.5*(1+MOD.cd));c.ph+=dt*c.sp;if(c.m<=0)c.on=0}
    if(c.pop!==undefined)c.pop+=dt;
    maxM=Math.max(maxM,c.m);
  }
  dt=realDt;
  // HUD
  let su=maxM>.03;for(const g of G){if(g.st==='inv'||g.st==='sus')su=true}
  if(maxM>.03){susBeep-=dt;if(susBeep<=0){susBeep=.36-maxM*.22;snd(520+maxM*700,.05,'square',.022)}}else susBeep=0;
  setStat(AIM.on?'aim':inv?'camo':su?'warn':P.hid?'hide':P.run?'run':'calm');
  setMode(su?'warn':'play');
  if(P.y<P.best){P.best=P.y;$('bf').style.transform='scaleX('+progress().toFixed(3)+')'}
  const ty=Math.max(0,Math.min(L.H*CS-VH,P.y*CS-VH*.62));camY+=(ty-camY)*Math.min(1,dt*6);
}
function moveAlong(g,sp,dt){
  if(!g.path.length)return true;
  const[tx,ty]=g.path[0],dx=tx-g.x,dy=ty-g.y,d=Math.hypot(dx,dy),st=sp*dt;
  if(d>.01)g.ta=Math.atan2(dy,dx);
  if(d<=st){g.x=tx;g.y=ty;g.path.shift()}else{g.x+=dx/d*st;g.y+=dy/d*st}
  return !g.path.length;
}
function setStat(sk){if(hudS===sk)return;hudS=sk;$('st').textContent={alert:'発見！',warn:'警戒',hide:'隠れ中',run:'ダッシュ',calm:'潜伏中',aim:'狙い中',camo:'迷彩中'}[sk];document.body.dataset.s=sk}
function caught(who,why){
  if(why!=='time'&&SHIELD>0){SHIELD--;P.cam=SHT;P.camT=SHT;for(const g of G){g.m=0;if(g.st==='found'||g.st==='sus'){g.st='ret';g.path=findPath(g.x,g.y,g.wp[g.wi][0],g.wp[g.wi][1])}}for(const c of CAMS)c.m=0;flash('124,255,196',.4,.25);banner('セーフ！','🍀 1回だけ見のがしてもらえた','#7cffc4',1);[660,880,1320].forEach((f,i)=>snd(f,.15,'sine',.06,i*.08));updItems();return}
  aimMode(false);setStat('alert');state='dying';dying={t:0,who,why};setMode('home');
  if(why==='time'){snd(600,.15,'square',.05);snd(450,.15,'square',.05,.18);snd(300,.5,'square',.05,.36)}
  else{snd(200,.5,'sawtooth',.07);snd(120,.6,'sawtooth',.07,.18)}}

// ---------- ポイント計算 ----------
function calcPts(cleared,first){
  const d=diffOf(stage),it=[],nC=gotChips-gotRare;let base=0;
  const add=(k,v,cls)=>{v=Math.round(v);if(v>0){it.push([k,v,cls||'']);base+=v}};
  if(cleared){
    add('ゴール到達',100*d);
    if(nC)add('データ ×'+nC,nC*10*d);
    if(gotRare)add('★ レアデータ ×'+gotRare+'（5倍）',gotRare*50*d,'rare');
    const tl=Math.max(0,LIMIT-stT);add('残りタイム '+Math.ceil(tl)+'秒',tl*3*d);
  }else{
    const pr=progress();add('進んだ距離 '+Math.round(pr*100)+'%（半分）',pr*60*d*.5);
    if(nC)add('データ ×'+nC+'（半分）',nC*5*d);
    if(gotRare)add('★ レアデータ ×'+gotRare+'（半分）',gotRare*25*d,'rare');
  }
  const mul=[];let m=1;
  if(cleared){if(CHIPS.length&&gotChips===CHIPS.length){mul.push('全データ回収');m*=2}if(spotted===0){mul.push('完全ステルス');m*=2}}
  const total=Math.round(base*m*MOD.xp);
  let coin=cleared?(40+stage*8)*(1+mul.length*.5):(6+stage*2)*progress();if(first)coin+=100;
  return{it,base,mul,total,coins:Math.round(coin*MOD.coin),lucky:MOD.coin>1,first,xpb:MOD.xp>1?MOD.xp:0,d};
}
function rankHTML(x,from,tap){
  const i=lvInfo(x),r=rankOf(i.lv),pc=i.rest/i.need*100,ia=icOf(S.icon),ic=`<span class="ie">${ia[1]}</span>`;
  return `<div class="rank glass">${tap?`<div class="emb" style="--rc:${r[2]}"><b class="lvn">${i.lv}</b><small>Lv</small></div>`:`<div class="emb ${ia[3]?'fx-'+ia[3]:''}" style="--rc:${r[2]}">${ic}<small>Lv ${i.lv}</small></div>`}<div class="ri"><div class="rn"><b style="color:${r[2]}">${r[1]}</b><span>${x.toLocaleString()} pt</span></div><div class="xb"><i data-to="${pc.toFixed(1)}" style="width:${(from??pc).toFixed(1)}%;background:${r[2]}"></i></div><div class="nx">次のレベルまで ${(i.need-i.rest).toLocaleString()} pt</div></div></div>`;
}
function xpPanel(res){
  const b=lvInfo(S.xp);S.xp+=res.total;S.coins+=res.coins;saveS();
  const a=lvInfo(S.xp),ra=rankOf(a.lv),rb=rankOf(b.lv),up=a.lv>b.lv,rup=ra!==rb;
  const unl=[];for(let v=b.lv+1;v<=a.lv;v++){unl.push(`<span class="rc2"><small>Lv${v}</small>${lvRew(v).label}</span>`)}
  if(up)setTimeout(()=>{snd(784,.12,'sine',.06);snd(1046,.12,'sine',.06,.12);snd(1568,.35,'sine',.06,.24)},700);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{for(const e of card.querySelectorAll('.xb i'))e.style.width=e.dataset.to+'%';countUp()}));
  if(up)setTimeout(()=>confetti(70),900);
  return `<div class="xp glass"><div class="xh"><b>獲得ポイント</b><span>難易度 ×${res.d.toFixed(2)}</span></div>
  ${res.it.map(([k,v,c])=>`<div class="xr ${c}"><span>${k}</span><b>+${v}</b></div>`).join('')}
  ${res.mul.length?`<div class="xr mul"><span>${res.mul.join('・')}ボーナス <small>（小計 ${res.base}）</small></span><b>×${2**res.mul.length}</b></div>`:''}
  ${res.xpb?`<div class="xr mul"><span>スキル（ポイント）</span><b>×${res.xpb.toFixed(2)}</b></div>`:''}<div class="xr xt"><span>合計<em class="xc">🪙 +${res.coins}${res.first?' <small>初クリア+100</small>':''}${res.lucky?' <small>スキル</small>':''}</em></span><b id="cnt" data-n="${res.total}">+0</b></div></div>
  ${up?`<div class="lvbox glass" style="--rc:${(rup?ra:[0,0,'var(--mint)'])[2]}"><div class="lvup">${rup?`ランクアップ！ <b>${ra[1]}</b>`:`LEVEL UP！ <b>Lv ${a.lv}</b>`}</div>${unl.length?`<div class="unl"><div class="rcs">${unl.join('')}</div><button class="rwb" id="rw">🎁 受け取る</button></div>`:''}</div>`:''}
  ${rankHTML(S.xp,up?0:b.rest/b.need*100)}`;
}

// ---------- 画面 ----------
const ov=$('ov'),card=$('card');
const hm=$('hm');hm.onclick=()=>{ICP=null;home()};
function hideOv(){hm.hidden=true;ov.classList.add('off');J.id=null;J.vx=J.vy=0}
const SCROLL_OK=new Set(['cats','cos','road','icon','stages','items','how']);
function fitOv(){
  ov.classList.remove('tight');card.style.zoom='';
  if(ov.classList.contains('off')||SCROLL_OK.has(scr))return;
  const cs=getComputedStyle(ov),room=()=>ov.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
  if(card.offsetHeight<=room()+1)return;
  ov.classList.add('tight');
  const h=card.offsetHeight,r=room();
  if(h>r+1)card.style.zoom=Math.max(.75,r/h*.985).toFixed(3);
}
function showOv(){hm.hidden=scr==='home'||(scr==='game'&&state!=='clear');LSH.hid=false;document.body.classList.remove('lsh');LSH.skip=performance.now()+250;ov.classList.remove('off');ov.scrollTop=0;const rw=$('rw');if(rw)rw.onclick=roadScreen;fitOv();if(document.fonts&&document.fonts.status!=='loaded')document.fonts.ready.then(fitOv)}
addEventListener('resize',()=>fitOv());
// ネコ一覧・衣装：下にスクロールすると上のカードとホームボタンを隠し、上にスクロールすると戻す
const LSH={y:0,hid:false,skip:0};
ov.addEventListener('scroll',()=>{
  const y=ov.scrollTop,d=y-LSH.y;
  if(scr!=='cats'&&scr!=='cos'){LSH.y=y;return}
  const stk=card.querySelector('.stk'),h=stk?stk.offsetHeight:0;
  let hid=LSH.hid;
  if(y<=h*.6)hid=false;
  else if(performance.now()>LSH.skip){if(d>6)hid=true;else if(d<-6)hid=false;else return}
  LSH.y=y;
  if(hid!==LSH.hid){LSH.hid=hid;document.body.classList.toggle('lsh',hid)}
},{passive:true});
function countUp(){const e=$('cnt');if(!e)return;const n=+e.dataset.n,t0=performance.now(),D=Math.min(1200,300+n*1.2);let lt=0;
  (function f(now){const k=Math.min(1,(now-t0)/D),v=Math.round(n*(1-Math.pow(1-k,3)));e.textContent='+'+v.toLocaleString();if(now-lt>60&&k<1){lt=now;snd(1400+k*800,.03,'square',.02)}if(k<1)requestAnimationFrame(f);else{e.style.transform='scale(1.25)';e.style.transition='transform .2s';setTimeout(()=>e.style.transform='',200);snd(1568,.2,'sine',.05)}})(t0)}
function clearStage(){
  aimMode(false);state='clear';setMode('home');snd(660,.12,'sine',.06);snd(880,.12,'sine',.06,.12);snd(1320,.3,'sine',.06,.24);
  spendItem();const first=stage<MAXST&&stage+1>S.best;if(first)S.best=stage+1;const fin=stage>=MAXST;
  const res=calcPts(true,first),perfect=res.mul.length===2;
  nlog('stage',stage,true,res.coins,`${TH.name} ${stT.toFixed(1)}秒 データ${gotChips}/${CHIPS.length}${perfect?' PERFECT':''}${first?' 初クリア':''}`);
  card.innerHTML=`${perfect?'<span class="badge">PERFECT ・ ポイント4倍！</span>':''}<h2>${fin?'🏆 全ステージ制覇！':`STAGE ${stage} クリア`}</h2><p class="sub">${TH.name} ・ ${stT.toFixed(1)}秒 ・ データ ${gotChips}/${CHIPS.length}${gotRare?` ・ ★レア ${gotRare}`:''}</p>
  ${xpPanel(res)}
  <button class="go" id="b1">${fin?'ホームへ':`STAGE ${stage+1} へ`}</button><button class="go2 glass" id="b2">もう一度</button>`;
  showOv();confetti(fin?200:perfect?140:60);$('b1').onclick=fin?home:()=>{stage++;hideOv();startStage(true)};$('b2').onclick=()=>{hideOv();startStage(false)};
}
function showCaught(why){
  state='over';
  const res=calcPts(false),t={time:'時間切れ…',laser:'レーザーに触れた…',cam:'カメラに映った…',guard:'見つかった…'}[why]||'見つかった…';
  nlog('stage',stage,false,res.coins,`${TH.name} ${t}`);
  card.innerHTML=`<h2 style="color:var(--coral)">${t}</h2><p class="sub">STAGE ${stage} ・ ${TH.name}</p>
  ${xpPanel(res)}
  <button class="go" id="b1">リトライ</button><button class="go2 glass" id="b2">STAGEを選択</button><button class="go2 quit" id="bq">潜入をやめる</button>`;
  showOv();
  $('b1').onclick=()=>{hideOv();startStage(false)};$('b2').onclick=stageScreen;$('bq').onclick=home;
}
let last=performance.now();
function resume(){hideOv();state='play';setMode('play');last=performance.now()}
function pauseCard(){
  card.innerHTML=`<h2>一時停止</h2><p class="sub">STAGE ${stage} ・ ${TH.name}</p><button class="go" id="b1">再開</button><button class="go2 glass" id="b2">やりなおす</button><button class="go2 quit" id="bq">潜入をやめる</button>${volHTML()}`;showOv();bindVol();
  $('b1').onclick=resume;$('b2').onclick=()=>{hideOv();startStage(false)};
  $('bq').onclick=()=>{card.innerHTML=`<p class="tsm">潜入をやめてホームに戻りますか？</p><p class="sub">このステージのポイントはもらえないよ</p><button class="go danger" id="q1">やめてホームに戻る</button><button class="go2 glass" id="q2">つづける</button>`;showOv();
    $('q1').onclick=()=>{spendItem();home()};$('q2').onclick=pauseCard}}
function togglePause(){
  if(state==='play'){state='pause';aimMode(false);setMode('home');
    pauseCard();}
  else if(state==='pause')resume();
}

// ネコSVG
const SW=(x,y,r)=>`<path d="M${x-r} ${y}a${r} ${r} 0 1 1 ${r} ${r}a${r*.55} ${r*.55} 0 1 1-${r*.45}-${r*.7}" />`;
const KARA=pts=>`<g fill="none" stroke="#e9fff3" stroke-width="2.4" stroke-linecap="round" opacity=".85">${pts.map(p=>SW(...p)).join('')}</g>`;
function LOGO(){const u=uid();return `<svg class="logo" viewBox="0 0 340 170" role="img" aria-label="ドロボーにゃんこ"><defs>
<linearGradient id="lt${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe8"/><stop offset=".55" stop-color="#fff1c1"/><stop offset="1" stop-color="#ffc46b"/></linearGradient>
<clipPath id="tc${u}"><rect x="-80" y="-27" width="160" height="54" rx="16"/></clipPath></defs>
<g transform="translate(104 38)"><g class="tag"><rect x="-80" y="-27" width="160" height="54" rx="16" fill="#0b161c" transform="translate(0 4)"/><rect x="-80" y="-27" width="160" height="54" rx="16" fill="#2f9e6e"/><g clip-path="url(#tc${u})">${KARA([[-58,-12,7],[-22,16,6],[14,-14,7],[46,14,6],[70,-12,6],[-70,20,5]])}</g>
<rect x="-80" y="-27" width="160" height="54" rx="16" fill="none" stroke="#0b161c" stroke-width="4"/>
<text x="0" y="12" text-anchor="middle" font-family="'M PLUS Rounded 1c',sans-serif" font-weight="800" font-size="30" fill="#fff" stroke="#0b161c" stroke-width="7" paint-order="stroke" stroke-linejoin="round" textLength="132" lengthAdjust="spacingAndGlyphs">ドロボー</text></g></g>
<g transform="translate(286 30)"><path d="M0-16L4-4 16 0 4 4 0 16-4 4-16 0-4-4Z" fill="#ffc46b" class="tw"/></g>
<g transform="translate(318 66)"><path d="M0-9L2.4-2.4 9 0 2.4 2.4 0 9-2.4 2.4-9 0-2.4-2.4Z" fill="#7cffc4" class="tw tw2"/></g>
<text x="172" y="152" text-anchor="middle" textLength="312" lengthAdjust="spacingAndGlyphs" font-family="'M PLUS Rounded 1c',sans-serif" font-weight="800" font-size="78" fill="#0b161c" stroke="#0b161c" stroke-width="14" stroke-linejoin="round" transform="translate(0 7)">にゃんこ</text>
<text x="172" y="152" text-anchor="middle" textLength="312" lengthAdjust="spacingAndGlyphs" font-family="'M PLUS Rounded 1c',sans-serif" font-weight="800" font-size="78" fill="url(#lt${u})" stroke="#0b161c" stroke-width="12" paint-order="stroke" stroke-linejoin="round">にゃんこ</text>
<g transform="translate(300 104) rotate(18)"><circle r="9" fill="#ff9fb0" stroke="#0b161c" stroke-width="3"/><circle cx="-9" cy="-11" r="4.5" fill="#ff9fb0" stroke="#0b161c" stroke-width="2.5"/><circle cx="0" cy="-15" r="4.5" fill="#ff9fb0" stroke="#0b161c" stroke-width="2.5"/><circle cx="9" cy="-11" r="4.5" fill="#ff9fb0" stroke="#0b161c" stroke-width="2.5"/></g>
</svg>`}
function eyesSVG(sk){const e=sk.eye,st=sk.eyes||'normal',dk=sk.light?'#3a2a20':'#0e1a21';
 if(st==='sleepy')return `<path d="M80 98q10 8 20 0M120 98q10 8 20 0" stroke="${dk}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
 const big=st==='kira',rx=big?11:9,ry=big?14:st==='cool'?8:12,cy=st==='cool'?100:98;
 let s=`<g class="eye"><ellipse cx="90" cy="${cy}" rx="${rx}" ry="${ry}" fill="${e}"/><ellipse cx="130" cy="${cy}" rx="${rx}" ry="${ry}" fill="${e}"/><ellipse cx="90" cy="${cy+1}" rx="2.6" ry="${ry*.66}" fill="#0e1a21" opacity=".55"/><ellipse cx="130" cy="${cy+1}" rx="2.6" ry="${ry*.66}" fill="#0e1a21" opacity=".55"/><circle cx="93" cy="${cy-5}" r="${big?4:3}" fill="#fff"/><circle cx="133" cy="${cy-5}" r="${big?4:3}" fill="#fff"/>${big?`<circle cx="86" cy="${cy+6}" r="2" fill="#fff"/><circle cx="126" cy="${cy+6}" r="2" fill="#fff"/>`:''}</g>`;
 if(st==='cool')s+=`<path d="M79 93h22M119 93h22" stroke="${dk}" stroke-width="3.5" stroke-linecap="round"/>`;
 if(st==='tsun')s+=`<path d="M79 80l20 7M141 80l-20 7" stroke="${dk}" stroke-width="4" stroke-linecap="round"/>`;
 if(st==='lash')s+=`<path d="M80 89l-6-5M84 86l-3-6M140 89l6-5M136 86l3-6" stroke="${dk}" stroke-width="2.6" stroke-linecap="round"/>`;
 return s}
function accSVG(sk){const c=sk.ac||'#ff6b9a',k='#0b161c';
 const flower=(x,y)=>`<g transform="translate(${x} ${y})">${[0,72,144,216,288].map(a=>`<ellipse rx="6" ry="10" transform="rotate(${a}) translate(0 -8)" fill="${c}" stroke="${k}" stroke-width="1.5"/>`).join('')}<circle r="5" fill="#fff1c1"/></g>`;
 switch(sk.acc){
  case 'ribbon':return `<g transform="translate(146 58) rotate(18)"><path d="M0 0L-18-11V11ZM0 0L18-11V11Z" fill="${c}" stroke="${k}" stroke-width="2.5" stroke-linejoin="round"/><circle r="5" fill="${c}" stroke="${k}" stroke-width="2.5"/></g>`;
  case 'twin':return [70,150].map((x,i)=>`<g transform="translate(${x} 64) rotate(${i?20:-20})"><path d="M0 0L-12-8V8ZM0 0L12-8V8Z" fill="${c}" stroke="${k}" stroke-width="2" stroke-linejoin="round"/><circle r="3.5" fill="${c}" stroke="${k}" stroke-width="2"/></g>`).join('');
  case 'cap':return `<path d="M62 74Q64 36 110 34Q156 36 158 74Z" fill="${c}" stroke="${k}" stroke-width="3"/><path d="M110 74Q150 64 176 78Q150 84 110 76Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><circle cx="110" cy="36" r="4" fill="#fff"/><path d="M110 40V72" stroke="#ffffff55" stroke-width="2"/>`;
  case 'shades':return `<g stroke="${k}" stroke-width="2.5"><rect x="74" y="88" width="32" height="20" rx="9" fill="${c}"/><rect x="114" y="88" width="32" height="20" rx="9" fill="${c}"/><path d="M106 95h8" fill="none"/></g><path d="M80 93h8M120 93h8" stroke="#ffffff88" stroke-width="3" stroke-linecap="round"/>`;
  case 'topshades':return `<g stroke="${k}" stroke-width="2.5"><rect x="78" y="54" width="28" height="16" rx="8" fill="${c}"/><rect x="114" y="54" width="28" height="16" rx="8" fill="${c}"/><path d="M106 60h8" fill="none"/></g><rect x="82" y="57" width="20" height="10" rx="5" fill="#22323d"/><rect x="118" y="57" width="20" height="10" rx="5" fill="#22323d"/><path d="M146 116l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="#ffc46b"/>`;
  case 'glasses':return `<g fill="#ffffff22" stroke="${c}" stroke-width="3.5"><circle cx="90" cy="98" r="15"/><circle cx="130" cy="98" r="15"/></g><path d="M105 96q5-4 10 0" stroke="${c}" stroke-width="3" fill="none"/>`;
  case 'stache':return `<path d="M110 110c-4-5-14-7-24-1 6 0 10 6 18 5 3 0 5-2 6-4 1 2 3 4 6 4 8 1 12-5 18-5-10-6-20-4-24 1z" fill="${c}" stroke="${k}" stroke-width="1.5"/><circle cx="130" cy="98" r="14" fill="none" stroke="#ffc46b" stroke-width="3"/><path d="M143 104q6 14 2 30" stroke="#ffc46b" stroke-width="1.8" fill="none"/>`;
  case 'lash':return `<circle cx="64" cy="114" r="4" fill="#ffc46b" stroke="${k}" stroke-width="1.5"/>`+flower(148,58);
  case 'flower':return flower(148,58);
  case 'nightcap':return `<path d="M66 70Q80 26 120 26Q160 28 176 56Q164 50 150 46Q156 58 154 70Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><path d="M64 70Q110 56 156 70" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="176" cy="58" r="8" fill="#fff" stroke="${k}" stroke-width="2.5"/>`;
  case 'band':return `<path d="M60 74Q110 60 160 74V86Q110 72 60 86Z" fill="${c}" stroke="${k}" stroke-width="2.5"/><rect x="98" y="66" width="24" height="14" rx="3" fill="#c9d6d4" stroke="${k}" stroke-width="2"/><path d="M104 73h12" stroke="${k}" stroke-width="2"/><path d="M160 78q16 4 22 18M160 82q12 10 12 24" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  case 'crown':return `<path d="M86 58L90 30 102 44 110 24 118 44 130 30 134 58Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><circle cx="110" cy="48" r="4" fill="#ff5b73"/><circle cx="96" cy="52" r="3" fill="#5ab8ff"/><circle cx="124" cy="52" r="3" fill="#7cffc4"/>`;
  case 'bandaid':return `<g transform="translate(140 114) rotate(-25)"><rect x="-13" y="-5" width="26" height="10" rx="5" fill="${c}" stroke="#c49a6c" stroke-width="1.5"/><path d="M-3-2v4M3-2v4" stroke="#c49a6c" stroke-width="1.5"/></g><path d="M62 48l-8-8M68 42l-2-10M58 54l-10-2" stroke="#ffc46b" stroke-width="3" stroke-linecap="round"/>`;
  case 'halo':return `<ellipse cx="110" cy="30" rx="30" ry="8" fill="none" stroke="${c}" stroke-width="5"/><ellipse cx="110" cy="30" rx="30" ry="8" fill="none" stroke="#fff" stroke-width="1.5" opacity=".7"/>`;
  case 'horns':return `<path d="M86 56Q78 36 88 28Q88 42 98 52ZM134 56Q142 36 132 28Q132 42 122 52Z" fill="${c}" stroke="${k}" stroke-width="2.5" stroke-linejoin="round"/>`;
  case 'witch':return `<path d="M80 70L116 8Q124 2 127 12L140 70Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><path d="M84 62Q110 55 138 62" stroke="#ffc46b" stroke-width="6" fill="none"/><path d="M58 74Q110 58 162 74Q110 84 58 74Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><path d="M118 30l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="#fff1c1"/>`;
  case 'chef':return `<path d="M80 70V52Q66 50 70 36Q74 24 88 28Q92 14 110 16Q128 14 132 28Q146 24 150 36Q154 50 140 52V70Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><path d="M80 60H140" stroke="${k}" stroke-width="2" opacity=".3"/>`;
  case 'pirate':return `<path d="M60 72Q64 38 110 36Q156 38 160 72Q110 60 60 72Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><circle cx="92" cy="52" r="3" fill="#fff"/><circle cx="118" cy="46" r="3" fill="#fff"/><circle cx="138" cy="56" r="3" fill="#fff"/><path d="M158 64l18-6-4 14zM158 66l14 10-12 2z" fill="${c}" stroke="${k}" stroke-width="2" stroke-linejoin="round"/><path d="M64 82L156 72" stroke="${k}" stroke-width="2.5"/><ellipse cx="90" cy="98" rx="14" ry="13" fill="#11161a" stroke="${k}" stroke-width="2"/>`;
  case 'idol':return `<path d="M62 98Q60 44 110 42Q160 44 158 98" stroke="${k}" stroke-width="5" fill="none"/><circle cx="62" cy="100" r="10" fill="${c}" stroke="${k}" stroke-width="2.5"/><circle cx="158" cy="100" r="10" fill="${c}" stroke="${k}" stroke-width="2.5"/><path d="M64 110Q72 128 94 126" stroke="${k}" stroke-width="3" fill="none"/><circle cx="96" cy="126" r="4.5" fill="${k}"/><path d="M146 50l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z" fill="#ffc46b" stroke="${k}" stroke-width="1.5"/>`;
  case 'samurai':return `<path d="M102 50Q104 34 110 34Q116 34 118 50Z" fill="#22323d"/><path d="M110 36Q128 24 136 32" stroke="#22323d" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M60 76Q110 62 160 76V86Q110 72 60 86Z" fill="${c}" stroke="${k}" stroke-width="2"/><circle cx="110" cy="74" r="5" fill="${c==='#ff3b5b'?'#fff':'#ff3b5b'}"/><path d="M160 80q14 6 18 20" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  case 'detective':return `<path d="M64 72Q66 34 110 32Q154 34 156 72Z" fill="${c}" stroke="${k}" stroke-width="3"/><path d="M110 72Q140 66 164 76Q140 82 110 76ZM110 72Q80 66 56 76Q80 82 110 76Z" fill="${c}" stroke="${k}" stroke-width="2.5" stroke-linejoin="round"/><path d="M80 52Q110 40 140 52M74 62Q110 50 146 62" stroke="${k}" stroke-width="1.5" opacity=".35" fill="none"/><circle cx="110" cy="32" r="4" fill="${k}"/>`;
  case 'santa':return `<path d="M64 72Q76 26 118 24Q150 26 170 62Q156 56 146 54Q150 64 152 72Z" fill="${c}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/><path d="M62 72Q110 58 156 72" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="170" cy="64" r="8" fill="#fff" stroke="${k}" stroke-width="2.5"/>`;
  case 'antenna':return `<path d="M110 52V26" stroke="#6f7f86" stroke-width="4"/><circle cx="110" cy="24" r="6" fill="${c}"/><circle cx="70" cy="104" r="4" fill="#6f7f86"/><circle cx="150" cy="104" r="4" fill="#6f7f86"/>`;
 }return ''}
function catG(sk,u,scarf,co){
  const b=sk.body,e=sk.eye,p1=sk.p1||b,p2=sk.p2||b,earC=sk.pat==='siam'?p1:b;
  let pat='';
  if(sk.pat==='tabby')pat=`<path d="M98 56q3 9-1 16M110 52v18M122 56q-3 9 1 16M61 96h14M62 108h11M159 96h-14M158 108h-11" stroke="${p1}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  if(sk.pat==='calico')pat=`<g clip-path="url(#hc${u})"><circle cx="76" cy="70" r="28" fill="${p1}"/><circle cx="150" cy="134" r="26" fill="${p2}"/><circle cx="144" cy="62" r="14" fill="${p2}"/></g>`;
  if(sk.pat==='hachi')pat=`<g clip-path="url(#hc${u})"><path d="M110 70C98 88 70 98 56 126V160H164V126C150 98 122 88 110 70Z" fill="${p1}"/></g>`;
  if(sk.pat==='siam')pat=`<ellipse cx="110" cy="108" rx="31" ry="27" fill="${p1}" opacity=".8"/>`;
  if(sk.pat==='star')pat=`<g fill="${p1}">${[[80,70,3],[140,70,2.5],[126,136,2],[84,132,2.5],[152,112,2]].map(([x,y,r])=>`<path d="M${x} ${y-r*2.2}L${x+r*.6} ${y-r*.6}L${x+r*2.2} ${y}L${x+r*.6} ${y+r*.6}L${x} ${y+r*2.2}L${x-r*.6} ${y+r*.6}L${x-r*2.2} ${y}L${x-r*.6} ${y-r*.6}Z"/>`).join('')}</g>`;
  if(sk.pat==='rainbow')pat=`<g clip-path="url(#hc${u})" opacity=".55">${['#ff6b5b','#ffc46b','#fff16b','#7cffc4','#8fd3ff','#b28cff'].map((c,i)=>`<path d="M50 ${150-i*9}Q110 ${60-i*9} 170 ${150-i*9}" stroke="${c}" stroke-width="9" fill="none"/>`).join('')}</g>`;
  if(sk.pat==='shine')pat=`<path d="M74 84a40 40 0 0 1 28-30" stroke="${p1}" stroke-width="7" stroke-linecap="round" fill="none" opacity=".85"/>`;
  if(sk.pat==='heart')pat=`<path d="M110 74C104 66 92 60 92 70C92 78 104 84 110 90C116 84 128 78 128 70C128 60 116 66 110 74Z" transform="translate(110 72) scale(.62) translate(-110 -78)" fill="${p1}"/>`;
  if(sk.pat==='moon')pat=`<path d="M116 58a11 11 0 1 0 5 19a13 13 0 0 1-5-19Z" fill="${p1}"/><circle cx="124" cy="62" r="2.2" fill="${p1}"/>`;
  if(sk.pat==='spot')pat=`<g clip-path="url(#hc${u})" fill="${p1}"><ellipse cx="84" cy="66" rx="13" ry="9"/><ellipse cx="136" cy="62" rx="9" ry="7"/><ellipse cx="156" cy="106" rx="9" ry="12"/><ellipse cx="66" cy="118" rx="8" ry="11"/><ellipse cx="126" cy="142" rx="12" ry="7"/></g>`;
  if(sk.pat==='mask')pat=`<g clip-path="url(#hc${u})"><path d="M56 92Q82 72 110 90Q138 72 164 92V108Q138 122 110 106Q82 122 56 108Z" fill="${p1}" opacity=".85"/></g>`;
  // ★3はきらめき、★4は後光つき
  const gc=sk.pat==='rainbow'?'#ffc46b':sk.t==='sp'?sk.ac||e:e,sp4=(x,y,k)=>`<path d="M${x} ${y-k}Q${x} ${y} ${x+k} ${y}Q${x} ${y} ${x} ${y+k}Q${x} ${y} ${x-k} ${y}Q${x} ${y} ${x} ${y-k}Z"/>`;
  const aura=!(sk.r>2)?'':(sk.r>3?`<g opacity=".5" stroke="${gc}" stroke-width="5" stroke-linecap="round">${Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,q=i%2?64:70;return `<path d="M${(110+Math.cos(a)*58).toFixed(1)} ${(100+Math.sin(a)*58).toFixed(1)}L${(110+Math.cos(a)*q).toFixed(1)} ${(100+Math.sin(a)*q).toFixed(1)}"/>`}).join('')}</g>`:'')+`<g fill="${gc}" opacity=".9">${sp4(48,58,9)}${sp4(176,82,7)}${sp4(170,140,9)}${sk.r>3?sp4(50,142,8)+sp4(110,26,7):''}</g>`;
  const mc=sk.light?'#8a5a44':e;
  const ears=`<path d="M72 78L70 30L104 58ZM148 78L150 30L116 58Z" fill="${earC}"/>${sk.pat==='calico'?`<path d="M72 78L70 30L104 58Z" fill="${p1}"/>`:''}<path d="M78 66L77 44L94 58ZM142 66L143 44L126 58Z" fill="#ff9fb0"/>`;
  const sc=scarf?`<clipPath id="sf${u}"><path d="M110 46a55 55 0 1 1 0 110a55 55 0 1 1 0-110ZM110 77a35 31 0 1 0 0 62a35 31 0 1 0 0-62Z" clip-rule="evenodd"/></clipPath>
  <path d="M110 46a55 55 0 1 1 0 110a55 55 0 1 1 0-110ZM110 77a35 31 0 1 0 0 62a35 31 0 1 0 0-62Z" fill="#2f9e6e" fill-rule="evenodd"/>
  <g clip-path="url(#sf${u})">${KARA([[80,62,7],[112,54,6],[142,64,7],[66,98,6],[156,100,6],[76,134,7],[146,134,7],[110,152,5]])}</g>
  <path d="M110 77a35 31 0 1 0 0 62a35 31 0 1 0 0-62Z" fill="none" stroke="#237a54" stroke-width="3"/>
  ${ears}
  <g transform="translate(110 152)"><path d="M-4 0C-16-10-30-6-26 4-22 12-10 8-4 2Z" fill="#2f9e6e" stroke="#237a54" stroke-width="2"/><path d="M4 0C16-10 30-6 26 4 22 12 10 8 4 2Z" fill="#2f9e6e" stroke="#237a54" stroke-width="2"/><path d="M-6 3C-10 12-12 18-8 24M6 3C10 12 12 18 8 24" stroke="#2f9e6e" stroke-width="6" stroke-linecap="round" fill="none"/><circle r="7" fill="#46c48a" stroke="#237a54" stroke-width="2"/></g>`:'';
  return `<defs>${cosDefs(u)}<clipPath id="hc${u}"><circle cx="110" cy="100" r="50"/></clipPath><radialGradient id="eg${u}"><stop offset="0" stop-color="${e}" stop-opacity=".5"/><stop offset="1" stop-color="${e}" stop-opacity="0"/></radialGradient></defs>
  ${aura}<g${sk.pat==='ghost'?' opacity=".75"':''}><path d="M66 128q-38-6-34-46q2-14 14-12" stroke="${earC}" stroke-width="13" fill="none" stroke-linecap="round"/>
  ${cosSVG(co,u,1)}${ears}
  <circle cx="110" cy="100" r="50" fill="${b}"/>${pat}<path d="M68 80a50 50 0 0 1 60-29" stroke="${sk.light?'#ffffff':'#7cffc4'}" stroke-width="3" fill="none" opacity=".45" stroke-linecap="round"/>
  <circle cx="90" cy="98" r="22" fill="url(#eg${u})"/><circle cx="130" cy="98" r="22" fill="url(#eg${u})"/>
  ${eyesSVG(sk)}${sk.blush?'<ellipse cx="74" cy="116" rx="9" ry="5" fill="#ff7f9f" opacity=".5"/><ellipse cx="146" cy="116" rx="9" ry="5" fill="#ff7f9f" opacity=".5"/>':''}
  <path d="M104 116q6 5 12 0" stroke="${sk.acc==='lash'?sk.ac:mc}" stroke-width="${sk.acc==='lash'?3.5:2.5}" fill="none" stroke-linecap="round" opacity="${sk.acc==='lash'?1:.7}"/>${sc}${hideAcc(sk,co)?'':accSVG(sk)}${cosSVG(co,u)}</g>`;
}
function heroSVG(sk){const u=uid();return `<svg viewBox="0 0 220 170" aria-hidden="true"><defs><radialGradient id="cg${u}" cx="1" cy="0" r="1.1"><stop offset="0" stop-color="#fff1c1" stop-opacity=".5"/><stop offset="1" stop-color="#fff1c1" stop-opacity="0"/></radialGradient></defs>
<path d="M230 -10 L70 120 L180 150 Z" fill="url(#cg${u})"/><ellipse cx="110" cy="152" rx="52" ry="10" fill="#000" opacity=".35"/>
<g transform="translate(178 136)"><ellipse cx="0" cy="18" rx="26" ry="6" fill="#000" opacity=".3"/><clipPath id="bs${u}"><circle r="22"/></clipPath><circle r="22" fill="#2f9e6e"/><g clip-path="url(#bs${u})" transform="translate(-110 -100)">${KARA([[98,92,6],[122,104,6],[104,116,5],[124,84,5]])}</g><path d="M-8-20C-14-34-2-36 0-24 2-36 14-34 8-20Z" fill="#2f9e6e" stroke="#237a54" stroke-width="2"/><circle cx="0" cy="-20" r="5" fill="#46c48a" stroke="#237a54" stroke-width="2"/><path d="M-6 4l4 4" stroke="#ffc46b" stroke-width="0"/><g transform="translate(14 -2) rotate(30)"><circle r="5" fill="none" stroke="#ffc46b" stroke-width="3"/><path d="M5 0h12M13 0v5M17 0v4" stroke="#ffc46b" stroke-width="3" stroke-linecap="round"/></g></g>
<g class="bob"><g class="cat">${catG(sk,u,cosWorn(S.cos).length?0:1,S.cos)}</g></g></svg>`}
const smallCat=sk=>`<svg viewBox="28 22 164 136" aria-hidden="true">${catG(sk,uid())}</svg>`;
const SIL={body:'#33454f',eye:'#33454f',pat:'none'};
const CAPC={1:'#9fb7b8',2:'#5ab8ff',3:'#ffc46b',4:'url(#cpr)'};
const capSVG=r=>`<svg viewBox="0 0 150 150" aria-hidden="true"><defs><linearGradient id="cpr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff6b5b"/><stop offset=".25" stop-color="#ffc46b"/><stop offset=".5" stop-color="#7cffc4"/><stop offset=".75" stop-color="#8fd3ff"/><stop offset="1" stop-color="#b28cff"/></linearGradient></defs><ellipse cx="75" cy="138" rx="40" ry="7" fill="#000" opacity=".3"/><path d="M25 75a50 50 0 0 1 100 0z" fill="${r?CAPC[r]:'#ff9fb0'}"/><path d="M25 75a50 50 0 0 0 100 0z" fill="#f2f7f6"/><rect x="22" y="70" width="106" height="10" rx="5" fill="#ffc46b"/><path d="M48 50a30 30 0 0 1 22-18" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".6"/><text x="75" y="118" text-anchor="middle" font-size="28" font-weight="800" fill="#9fb7b8" font-family="sans-serif">?</text></svg>`;
const IC={
 move:'<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="none" stroke="#7cffc4" stroke-width="2" opacity=".5"/><circle cx="18" cy="10" r="5" fill="#7cffc4"/></svg>',
 eye:'<svg viewBox="0 0 28 28"><path d="M4 14 L26 4 L26 24 Z" fill="#fff1c1" opacity=".75"/><circle cx="5" cy="14" r="4" fill="#ffd7b0"/></svg>',
 hide:'<svg viewBox="0 0 28 28"><circle cx="9" cy="17" r="7" fill="#2f9e6e"/><circle cx="19" cy="17" r="7" fill="#2f9e6e"/><circle cx="14" cy="11" r="7" fill="#46c48a"/><circle cx="11" cy="15" r="1.8" fill="#7cffc4"/><circle cx="17" cy="15" r="1.8" fill="#7cffc4"/></svg>',
 rare:'<svg viewBox="0 0 28 28"><rect x="8" y="8" width="12" height="12" rx="3" transform="rotate(45 14 14)" fill="#ffc46b"/><path d="M23 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#fff1c1"/></svg>',
 time:'<svg viewBox="0 0 28 28"><circle cx="14" cy="15" r="10" fill="none" stroke="#fff1c1" stroke-width="2.5"/><path d="M14 9v6l4 3" stroke="#fff1c1" stroke-width="2.5" stroke-linecap="round" fill="none"/><rect x="11" y="2" width="6" height="3" rx="1.5" fill="#fff1c1"/></svg>',
 laser:'<svg viewBox="0 0 28 28"><rect x="2" y="10" width="5" height="8" rx="2" fill="#5a2a33"/><rect x="21" y="10" width="5" height="8" rx="2" fill="#5a2a33"/><path d="M7 14h14" stroke="#ff5b73" stroke-width="2.5"/></svg>'
};
const IC2={
 mouse:'<svg viewBox="0 0 40 40"><ellipse cx="20" cy="34" rx="13" ry="3" fill="#000" opacity=".3"/><path d="M9 27q-6 0-5-7" stroke="#ff9fb0" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="20" cy="26" rx="12" ry="8" fill="#c9ccd6"/><path d="M15 19v-6m-3 0h6" stroke="#ffc46b" stroke-width="2.6" stroke-linecap="round"/><circle cx="26" cy="18" r="5" fill="#c9ccd6"/><circle cx="26" cy="18" r="3" fill="#ffb3c8"/><circle cx="27" cy="25" r="1.6" fill="#1b2230"/><circle cx="32" cy="27" r="1.8" fill="#ff6b9a"/><path d="M15 33v2M23 33v2" stroke="#9aa0ad" stroke-width="2" stroke-linecap="round"/><path d="M34 8l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill="#fff1c1"/></svg>',
 smoke:'<svg viewBox="0 0 40 40"><circle cx="13" cy="20" r="7" fill="#9fb7b8"/><circle cx="25" cy="17" r="8" fill="#c9d6d4"/><circle cx="19" cy="10" r="6" fill="#e3ecea"/><circle cx="31" cy="8" r="3" fill="#e3ecea" opacity=".7"/><circle cx="20" cy="29" r="7" fill="#2b3a40"/><circle cx="17.5" cy="26.5" r="2" fill="#fff" opacity=".4"/><path d="M20 22v-3" stroke="#ff6b5b" stroke-width="2.4" stroke-linecap="round"/></svg>',
 hourglass:'<svg viewBox="0 0 40 40"><rect x="10" y="5" width="20" height="4" rx="2" fill="#a9763c"/><rect x="10" y="31" width="20" height="4" rx="2" fill="#a9763c"/><path d="M13 9h14c0 7-5 8-5 11s5 4 5 11H13c0-7 5-8 5-11s-5-4-5-11z" fill="#8fd3ff" fill-opacity=".3" stroke="#e9fff3" stroke-width="1.6"/><path d="M15 12h10c-1 4-4 5-5 6-1-1-4-2-5-6zM14 30c1-4 4-5 6-6 2 1 5 2 6 6z" fill="#ffc46b"/></svg>',
 stone:'<svg viewBox="0 0 40 40"><ellipse cx="20" cy="31" rx="12" ry="3" fill="#000" opacity=".3"/><path d="M8 24c0-8 6-13 13-13s11 5 11 11-5 8-12 8S8 29 8 24z" fill="#c9d6d4"/><path d="M13 19c2-4 6-5 9-5" stroke="#fff" stroke-width="2.5" stroke-linecap="round" fill="none" opacity=".7"/></svg>',
 bell:'<svg viewBox="0 0 40 40"><path d="M12 27c2-3 2-6 2-10a6 6 0 0 1 12 0c0 4 0 7 2 10z" fill="#ffc46b"/><rect x="10" y="26" width="20" height="3" rx="1.5" fill="#e0a040"/><circle cx="20" cy="31" r="2.6" fill="#e0a040"/><path d="M31 12q3 3 0 7M9 12q-3 3 0 7" stroke="#fff1c1" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
 camo:'<svg viewBox="0 0 40 40"><path d="M12 16l1-9 6 5zM28 16l-1-9-6 5z" fill="#8fd3ff" opacity=".45"/><circle cx="20" cy="22" r="10" fill="#8fd3ff" opacity=".18" stroke="#8fd3ff" stroke-width="2.4" stroke-dasharray="3 3"/><circle cx="16" cy="22" r="1.8" fill="#8fd3ff"/><circle cx="24" cy="22" r="1.8" fill="#8fd3ff"/></svg>',
 chaff:'<svg viewBox="0 0 40 40"><rect x="13" y="14" width="14" height="18" rx="5" fill="#b9c6c4"/><rect x="16" y="9" width="8" height="6" rx="2" fill="#6f7f86"/><path d="M13 21h14" stroke="#6f7f86" stroke-width="2"/><path d="M32 7l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM8 22l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#8fd3ff"/></svg>',
 sleep:'<svg viewBox="0 0 40 40"><circle cx="18" cy="24" r="9" fill="#b28cff"/><circle cx="15" cy="21" r="2.5" fill="#fff" opacity=".6"/><text x="26" y="16" font-size="11" font-weight="800" fill="#fff1c1" font-family="sans-serif">z</text><text x="31" y="9" font-size="8" font-weight="800" fill="#fff1c1" font-family="sans-serif">z</text></svg>'
};

// ホーム
const SAYS=['にゃ！','にゃーん','ごろごろ…','？','ふしゃー！','すりすり','にゃっ！','…zzz','ぺろぺろ'];
let pets=0,sayT=null;
function petCat(){
  const c=card.querySelector('.cat'),hero=$('hero');if(!c)return;
  const anims=['jump','spin','squish','wig'];c.classList.remove(...anims);void c.getBoundingClientRect();c.classList.add(anims[rnd(anims.length)]);
  const s=$('say');s.textContent=SAYS[rnd(SAYS.length)];s.classList.add('show');clearTimeout(sayT);sayT=setTimeout(()=>s.classList.remove('show'),1100);
  meow();pets++;
  if(pets%4===0){for(let i=0;i<5;i++){const h=document.createElement('span');h.className='heart';h.textContent=['💗','💕','✨'][i%3];h.style.left=(60+Math.random()*100)+'px';h.style.top=(40+Math.random()*50)+'px';h.style.animationDelay=(i*.08)+'s';hero.appendChild(h);setTimeout(()=>h.remove(),1400)}}
}
// 今行ける最大のステージに潜入
const goLabel=()=>`STAGE ${Math.max(1,S.best)} に潜入`;
function goBest(){stage=Math.max(1,S.best);hideOv();startStage(true)}
function home(){
  state='title';scr='home';setMode('home');aimMode(false);
  const sk=SK[S.skin]||SKINS[0],cc=canClaim().length;
  const ia=icOf(S.icon),lv=lvInfo(S.xp).lv;
  card.innerHTML=`<div class="phead"><button class="avt" id="av" aria-label="アイコンを変える">${icBox(ia)}</button><button class="pname" id="pn" aria-label="名前を変える"><b>${esc(nameOf())}</b><span>Lv ${lv} ・ ${rankOf(lv)[1]}</span></button></div>
  <div class="hero" id="hero" role="button" aria-label="ネコをなでる"><div class="say" id="say"></div>${heroSVG(sk)}</div><h1>${LOGO()}</h1><p class="en">DOROBO NYANKO · STEALTH HEIST</p>
  ${rankHTML(S.xp,null,true)}
  <span class="coin glass">${S.coins.toLocaleString()} コイン</span>
  <div class="loadout"><button class="mycat glass" id="mc" aria-label="ネコ一覧を見る">${smallCat(sk)}<div class="mi"><b>${sk.name} ${starsHTML(sk)}</b><span class="ty">${TYPES[sk.t].n}</span><small>${sk.sk.e} ${sk.sk.name}</small><em>ネコ一覧 ${S.owned.length}/${SKINS.length}</em></div><span class="chev">›</span></button><button class="myeq mycos glass" id="mco" aria-label="衣装を着がえる"><span class="eh">衣装</span>${cosWorn(S.cos).length?`<svg viewBox="8 -4 204 172" aria-hidden="true">${catG({body:'#c9d6d4',eye:'#5a6a70',pat:'none',light:1},uid(),0,S.cos)}</svg><b>着がえる</b>`:'<span class="ne">👗</span><b>なし</b>'}<em>${S.cown.length}/${COS.length}着</em></button><button class="myeq glass" id="me" aria-label="今の装備を変える"><span class="eh">今の装備</span>${S.eq?`${IC2[S.eq]}<b>${ITM[S.eq].s}</b><em>のこり ${S.inv[S.eq]||0}</em>`:`<span class="ne">🎒</span><b>なし</b><em>タップで選ぶ</em>`}</button></div>
  <button class="go" id="b1">${goLabel()}</button>
  <div class="tabbar"><button class="tb glass" id="bs" aria-label="ステージ選択">🗺️</button><button class="tb glass" id="mg" aria-label="ネコガチャ">🎰</button><button class="tb glass" id="mit" aria-label="アイテム">🎒</button><button class="tb glass" id="mr" aria-label="レベル報酬">🎁${cc?`<span class="bdg">${cc}</span>`:''}</button><button class="tb glass" id="mset" aria-label="設定">⚙️</button></div>
  <p class="best">${cloud==='on'?'☁️ セーブデータはサーバーに自動保存中':cloud==='wait'?'セーブデータを読み込み中…':'セーブデータはこの端末に保存'}</p>`;
  showOv();
  $('hero').onclick=petCat;
  $('b1').onclick=goBest;
  $('bs').onclick=stageScreen;$('av').onclick=iconScreen;$('pn').onclick=()=>nameScreen(home);$('mset').onclick=settingsScreen;$('me').onclick=itemScreen;$('mc').onclick=()=>{GSEL=S.skin;GF=(SK[S.skin]||SKINS[0]).r;catScreen()};
  $('mit').onclick=itemScreen;$('mco').onclick=cosScreen;$('mr').onclick=roadScreen;$('mg').onclick=()=>gacha(null,'cat');
}
function nameScreen(back){
  scr='name';
  card.innerHTML=`<p class="tsm">名前を変える</p><p class="sub">12文字まで</p>
  <input class="nmin" id="nm" type="text" maxlength="12" value="${esc(S.name)}" placeholder="ななしのネコ" autocomplete="off" enterkeyhint="done">
  <button class="go" id="ok" style="margin-top:12px">決定</button><button class="go2 glass" id="bk">やめる</button>`;
  showOv();const e=$('nm');setTimeout(()=>{try{e.focus();e.select()}catch(_){}},150);
  const done=()=>{S.name=cleanName(e.value);saveS();snd(880,.08,'sine',.05);snd(1320,.1,'sine',.05,.07);back();toast('名前を「'+nameOf()+'」にしたよ',1400)};
  $('ok').onclick=done;e.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();done()}};if($('bk'))$('bk').onclick=back;
}
function settingsScreen(){
  scr='settings';
  card.innerHTML=`<p class="tsm">⚙️ 設定</p>
  <div class="setl">${volHTML()}${spHTML()}
  <button class="srow glass" id="sn">✏️ <span>名前</span><em>${esc(nameOf())}</em></button>
  <button class="srow glass" id="si">🏷️ <span>アイコン</span><em>${icOf(S.icon)[1]}</em></button>
  <button class="srow glass" id="sh">📖 <span>あそびかた</span></button>
  <button class="srow glass" id="sm">🏠 <span>ちゃむげーむのホームに戻る</span></button>
  <button class="srow glass" id="so">🚪 <span>ログアウト</span><em>${esc(NYA.who)}</em></button>
  <button class="srow glass del" id="sd">🗑️ <span>セーブデータを削除</span></button></div>
  <p class="best">${cloud==='on'?'☁️ セーブデータはサーバーに自動保存中':cloud==='wait'?'セーブデータを読み込み中…':'セーブデータはこの端末に保存'}</p>
  `;
  showOv();bindVol();bindSp();
  $('sn').onclick=()=>nameScreen(settingsScreen);$('si').onclick=iconScreen;$('sh').onclick=howScreen;$('sd').onclick=()=>delScreen(1);$('sm').onclick=()=>{location.href=CFG.home};$('so').onclick=()=>NYA.logout();if($('bk'))$('bk').onclick=home;
}
let ICP=null;
function iconScreen(){
  scr='icon';const lv=lvInfo(S.xp).lv,cur=icOf(S.icon);
  const cell=a=>{const own=hasIcon(a),sel=S.icon===a[0],pend=ICP===a[0];
    const sub=own?(sel?'✓ 使用中':'つける'):a[4]?(pend?'もう一度タップで購入':`🪙${a[4]}`):`Lv ${a[2]}`;
    return `<button class="icl glass ${sel?'sel':''} ${own?'':a[4]?'buy':'lock'} ${pend?'pend':''}" data-ic="${a[0]}">${icBox(a)}<span class="${a[4]&&!own?'pr':''}">${sub}</span></button>`};
  const mine=ICONS.filter(hasIcon),lvI=ICONS.filter(a=>a[2]>1&&!hasIcon(a)),shop=ICONS.filter(a=>a[4]&&!a[3]&&!hasIcon(a)),fancy=ICONS.filter(a=>a[4]&&a[3]&&!hasIcon(a));
  const cnt=ICONS.filter(hasIcon).length;
  card.innerHTML=`<p class="tsm">アイコン</p><p class="sub">${cnt}/${ICONS.length} 個ゲット ・ いま Lv ${lv}</p>
  <div style="display:flex;justify-content:center;margin:0 0 10px"><span class="icb ${cur[3]?'fx-'+cur[3]:''}" style="width:84px;height:84px;font-size:46px;border-radius:26px"><span class="ie">${cur[1]}</span></span></div>
  <span class="coin glass">${S.coins.toLocaleString()} コイン</span>
  <p class="st own">✅ 持ってるアイコン（${mine.length}）・タップでつけかえ</p><div class="igrid mine">${mine.map(cell).join('')}</div>
  ${fancy.length?`<p class="st">✨ キラキラアイコン（コインで買える）</p><div class="igrid">${fancy.map(cell).join('')}</div>`:''}
  ${shop.length?`<p class="st">🛍️ アイコンショップ</p><div class="igrid">${shop.map(cell).join('')}</div>`:''}
  ${lvI.length?`<p class="st">🎁 レベル報酬でもらえる</p><div class="igrid">${lvI.map(cell).join('')}</div>`:''}
  `;showOv();
  for(const b of card.querySelectorAll('[data-ic]'))b.onclick=()=>{const a=icOf(b.dataset.ic),y=ov.scrollTop;
    if(hasIcon(a)){S.icon=a[0];ICP=null;saveS();snd(880,.08,'sine',.05)}
    else if(a[4]){if(S.coins<a[4]){ICP=null;toast(`コインが足りない…（あと ${a[4]-S.coins}）`,1300);snd(140,.12,'square',.04)}
      else if(ICP!==a[0]){ICP=a[0];snd(660,.06,'sine',.04)}
      else{S.coins-=a[4];S.icons.push(a[0]);S.icon=a[0];ICP=null;saveS();[660,880,1320].forEach((f,i)=>snd(f,.12,'sine',.05,i*.07));if(a[3])confetti(40);toast(a[1]+' ゲット！',1200)}}
    else{toast(`Lv ${a[2]} のレベル報酬で手に入るよ`,1300)}
    iconScreen();ov.scrollTop=y};
  if($('bk'))$('bk').onclick=()=>{ICP=null;home()};
}
function delScreen(step){
  scr='del';const lv=lvInfo(S.xp).lv;
  card.innerHTML=step===1?`<p class="tsm">🗑️ セーブデータを削除</p><p class="sub">ぜんぶ消えて、最初からになるよ</p>
  <div class="xp glass"><div class="xr"><span>レベル</span><b>Lv ${lv}</b></div><div class="xr"><span>ステージ</span><b>${S.best}</b></div><div class="xr"><span>コイン</span><b>${S.coins.toLocaleString()}</b></div><div class="xr"><span>ネコ</span><b>${S.owned.length}匹</b></div><div class="xr"><span>アイコン・アイテム</span><b>ぜんぶ</b></div></div>
  <button class="go danger" id="d1">削除する</button><button class="go2 glass" id="bk">やめる</button>`
  :`<p class="tsm" style="color:var(--coral)">ほんとうに消していい？</p><p class="sub">消したデータは元にもどせないよ。<br>クラウドのセーブも消えるよ</p>
  <button class="go danger" id="d2">完全に削除する</button><button class="go2 glass" id="bk">やめる</button>`;
  showOv();if($('bk'))$('bk').onclick=settingsScreen;
  if(step===1)$('d1').onclick=()=>{snd(300,.1,'square',.04);delScreen(2)};
  else $('d2').onclick=()=>{const vol=S.vol,bgm=S.bgm;S=sanitize({});S.vol=vol;S.bgm=bgm;S.reset=Date.now()+1;saveS();if(DBR)dbFlush();snd(400,.2,'sine',.05);snd(200,.4,'sine',.05,.15);home();toast('セーブデータを削除したよ',1800)};
}
function howScreen(){
  scr='how';
  card.innerHTML=`<p class="tsm">あそびかた</p><p class="sub">見つからずに上の出口へ！</p>
  <div class="how"><div class="glass">${IC.move}<b>移動</b>ドラッグ。大きく動かすとダッシュ（音が出る）</div><div class="glass">${IC.eye}<b>「？」に注意</b>ゲージ満タンでアウト</div><div class="glass">${IC.hide}<b>草むら</b>止まれば隠れられる</div><div class="glass">${IC.laser}<b>レーザー</b>消えたすきに通る</div><div class="glass">${IC.rare}<b>★レアデータ</b>ポイント5倍</div><div class="glass">${IC.time}<b>早くクリア</b>残り時間でボーナス</div></div>
  <div class="how"><div class="glass"><b>🔵 スキル</b>ネコごとにちがう。タップで発動</div><div class="glass"><b>🟢 アイテム</b>タップで前に投げる。長押しで狙う</div></div>
  <div class="xp glass"><div class="xr mul"><span>全データ回収</span><b>×2</b></div><div class="xr mul"><span>完全ステルス</span><b>×2</b></div></div>
  <button class="go2 glass" id="bk">設定へもどる</button>`;showOv();if($('bk'))$('bk').onclick=settingsScreen;
}
function stageScreen(){
  scr='stages';
  card.innerHTML=`<p class="tsm">ステージ選択</p><p class="sub">到達したステージまで選べるよ（全${MAXST}）</p>
  ${TIERS.map((t,ti)=>{const a=ti?TIERS[ti-1][0]+1:1;return `<p class="st" style="color:${t[2]}">${t[1]}（${a}〜${t[0]}）</p><div class="sgrid">${Array.from({length:t[0]-a+1},(_,i)=>{const s=a+i;return s<=S.best?`<button class="sc glass ${s===S.best?'cur':''}" data-st="${s}" style="--tc:${t[2]}">${s}</button>`:`<div class="sc glass lock" style="--tc:${t[2]}">🔒</div>`}).join('')}</div>`}).join('')}
  `;showOv();
  for(const b of card.querySelectorAll('[data-st]'))b.onclick=()=>{stage=+b.dataset.st;hideOv();startStage(true)};
  if($('bk'))$('bk').onclick=home;
}
let GF=1,GSEL=null;
const skLine=sk=>{const k=skOf(sk);return `<div class="skl">${k.e} <b>${k.name}</b>${k.act?`（潜入ごとに${k.act.n}回）`:'（常時）'}<br><span>${k.c.map(c=>(CMP[c.k].a?'▶ ':'')+CMP[c.k].t(c.v)).join(' ・ ')}</span></div>`};
const sayLine=sk=>`<p class="say2">「${sk.say}」</p>`;
function catCard(sk,mid){return `<div class="rev glass r${sk.r}">${smallCat(sk)}<div>${starsHTML(sk)}</div><b>${sk.name}</b><span class="ty">${TYPES[sk.t].n}</span>${mid||''}${sayLine(sk)}${skLine(sk)}${gradeLine(sk)}${S.skin!==sk.id?'<button class="go2 glass" id="wear" style="margin-top:0">このネコに決定</button>':'<p style="margin:0">✓ 選択中</p>'}</div>`}
function catMini(sk){return `<div class="rev cmp glass r${sk.r} ${frC(sk)}"><div class="cmi">${smallCat(sk)}</div><div class="cmt"><div class="cmh"><b>${sk.name}</b>${starsHTML(sk)}</div><span class="ty">${TYPES[sk.t].n}</span>${gradeLine(sk)}</div>${sayLine(sk)}${skLine(sk)}${S.skin!==sk.id?'<button class="go2 glass" id="wear">このネコに決定</button>':`<p class="inn">✓ 選択中</p><button class="go" id="sgo">${goLabel()}</button>`}</div>`}
function catScreen(){
  scr='cats';const cur=GSEL&&S.owned.includes(GSEL)?SK[GSEL]:SK[S.skin]||SKINS[0];
  const cnt=r=>SKINS.filter(s=>s.r===r&&S.owned.includes(s.id)).length+'/'+SKINS.filter(s=>s.r===r).length;
  card.innerHTML=`<div class="stk"><p class="tsm">ネコ一覧 <small>${S.owned.length}/${SKINS.length}匹</small></p>
  <div id="gbox">${catMini(cur)}</div>
  <button class="go2 glass gto" id="tg">🎰 猫ガチャへ</button>
  <div class="tabs">${[1,2,3,4].map(r=>`<button class="tab ${GF===r?'on':''}" data-gf="${r}">${'★'.repeat(r)}<span>${cnt(r)}</span></button>`).join('')}</div></div>
  <div class="grid">${SKINS.filter(s=>s.r===GF).map(s=>S.owned.includes(s.id)?`<button class="cell glass r${s.r} ${frC(s)} ${cur.id===s.id?'sel':''}" data-sk="${s.id}">${smallCat(s)}<b>${s.name}</b>${(g=>g.g||g.u?starsHTML(s,'sm'):'')(gradeOf(s.id))}<span>${s.sk.e} ${s.sk.name}</span></button>`:`<div class="cell glass lock r${s.r}">${smallCat(SIL)}<b>？？？</b><span>${TYPES[s.t].n}</span></div>`).join('')}</div>
`;
  showOv();
  for(const b of card.querySelectorAll('[data-sk]'))b.onclick=()=>{GSEL=b.dataset.sk;meow();catScreen()};
  for(const b of card.querySelectorAll('[data-gf]'))b.onclick=()=>{GF=+b.dataset.gf;const y=ov.scrollTop;catScreen();ov.scrollTop=y};
  if($('wear'))$('wear').onclick=()=>{S.skin=cur.id;saveS();meow();const y=ov.scrollTop;catScreen();ov.scrollTop=y};
  if($('sgo'))$('sgo').onclick=goBest;
  $('tg').onclick=()=>gacha(null,'cat');if($('bk'))$('bk').onclick=home;
}
// ---------- ガチャ（ネコガチャ・衣装ガチャ） ----------
let GM='cat';
let COSTC=100;
const okCost=v=>Number.isInteger(v)&&v>=1&&v<=1000000;
function setCost(c){if(c&&okCost(c.cat)&&okCost(c.cos)){const ch=c.cat!==COST||c.cos!==COSTC;COST=c.cat;COSTC=c.cos;return ch}return false}
setCost(NYA.cost);
// ガチャを開いたとき、金額が変わっていないかサーバーに聞く（変わっていたら画面を描き直す）
let costT=0;
function refreshCost(){const a=NYA.api;if(!a||!a.cfg||Date.now()-costT<30000)return;costT=Date.now();
  a.cfg().then(c=>{if(setCost(c)){NYA.saveCost(c);if(scr==='gacha'&&!document.querySelector('.cap.shake'))gacha(null)}}).catch(()=>{})}
const costOf=()=>GM==='cos'?COSTC:COST;
// 最大まで強化ずみのネコ・持っている衣装はガチャに出ない。あるレア度が全部出ないときは、残りのレア度で確率を割り直す
const GW={1:.5,2:.3,3:.15,4:.05};
const canDraw=s=>!S.owned.includes(s.id)||!gradeOf(s.id).max;
const canCos=c=>!S.cown.includes(c.id);
function drawFrom(list,can){const pools={};let tot=0;for(const r of [1,2,3,4]){const p=list.filter(s=>s.r===r&&can(s));if(p.length){pools[r]=p;tot+=GW[r]}}
  if(!tot)return null;let x=Math.random()*tot;for(const r of [4,3,2,1]){if(!pools[r])continue;x-=GW[r];if(x<0)return pools[r][rnd(pools[r].length)]}
  const r=+Object.keys(pools)[0];return pools[r][rnd(pools[r].length)]}
const drawCat=()=>drawFrom(SKINS,canDraw);
const allMax=()=>!SKINS.some(canDraw);
const allCos=()=>!COS.some(canCos);
// 画面に出す確率は drawFrom と同じ計算で出す
function rateText(list,can,none){list=list||SKINS;can=can||canDraw;none=none||'出ない（全部最大）';const has={};let tot=0;for(const r of [1,2,3,4])if(list.some(s=>s.r===r&&can(s))){has[r]=1;tot+=GW[r]}
  if(!tot)return '出る確率：もう出るものがないよ';
  const pc=v=>{const x=v*100;return (Math.abs(x-Math.round(x))<.05?Math.round(x):x.toFixed(1))+'%'};
  return '出る確率：'+[1,2,3,4].map(r=>'★'.repeat(r)+' '+(has[r]?pc(GW[r]/tot):none)).join(' ・ ')}
const cosStars=c=>`<span class="stars">${'★'.repeat(c.r)}</span>`;
const cosPrev=(co,sk,only)=>{const c=only?{}:{...S.cos};if(co)c[co.slot]=co.id;return `<svg viewBox="8 -4 204 172" aria-hidden="true">${catG(sk||SK[S.skin]||SKINS[0],uid(),0,c)}</svg>`};
function cosCard(co,mid){const on=S.cos[co.slot]===co.id;return `<div class="rev glass r${co.r}">${cosPrev(co,0,1)}<div>${cosStars(co)}</div><b>${co.name}</b><span class="ty">${SLOTN[co.slot]}</span>${mid||''}${on?'<p style="margin:0">✓ 着ている</p>':'<button class="go2 glass" id="wearc" style="margin-top:0">着てみる</button>'}</div>`}
// 1回分を引く（コインは払わない）。出るものがないときは null
function drawOne(cos){
  if(cos){const co=drawFrom(COS,canCos);if(!co)return null;S.cown.push(co.id);return{co,fresh:1}}
  const sk=drawCat();if(!sk)return null;
  const dup=S.owned.includes(sk.id);let up='',refund=0;
  if(!dup)S.owned.push(sk.id);
  else{const b=gradeOf(sk.id);if(b.max){refund=REFS[sk.r];S.coins+=refund}else{S.dp[sk.id]=Math.min(99,b.n+1);const a=gradeOf(sk.id);up=a.u>b.u?'u':a.g>b.g?'g':''}}
  return{sk,dup,up,refund,fresh:1}}
const resMsg=res=>res.co||!res.dup?'<p class="new">NEW！ ゲットした！</p>':res.up==='u'?'<p class="new rbt">🌈 究極にゃんこ化！ 性能が超強化された！</p>':res.up==='g'?'<p class="new grt">かぶった！強化！</p>':res.refund?`<p>最大まで強化ずみ… +${res.refund}コイン</p>`:(()=>{const gr=gradeOf(res.sk.id);return `<p class="grt">かぶった！強化！（${gr.n-gr.g*2}/2）</p>`})();
const resTag=res=>res.co||!res.dup?'<em class="tg new">NEW</em>':res.up==='u'?'<em class="tg rbt">究極化！</em>':res.up==='g'?'<em class="tg grt">強化！</em>':res.refund?`<em class="tg">+${res.refund}🪙</em>`:'<em class="tg grt">かぶり</em>';
const HDS=['','','レア！','超レア!!','★★★★ 伝説!!!'];
function gacha(res,mode){
  if(mode)GM=mode;scr='gacha';const cos=GM==='cos',cost=costOf(),done=cos?allCos():allMax();
  let top;
  if(res&&res.multi){const L=res.multi,r=Math.max(...L.map(x=>(x.co||x.sk).r));
    top=`<div class="gfx ${res.fresh?'g'+r:''}">${res.fresh&&r>=2?`<p class="ghd gh${r}">${HDS[r]}</p>`:'<p class="ghd">10連の結果</p>'}<div class="grid g11r">${L.map((x,i)=>{const o=x.co||x.sk;return `<button class="cell glass r${o.r} ${x.sk?frC(x.sk):''}" data-ri="${i}">${x.co?cosPrev(x.co,0,1):smallCat(x.sk)}<b>${o.name}</b>${x.co?cosStars(x.co):starsHTML(x.sk,'sm')}${resTag(x)}</button>`}).join('')}</div>${res.back?`<p class="sub" style="margin:0 0 8px">出るものがなくなったので ${res.back} コイン返したよ</p>`:''}</div>`}
  else if(res){const r=(res.co||res.sk).r,hd=res.fresh&&r>=2?`<p class="ghd gh${r}">${HDS[r]}</p>`:'';
    top=`<div class="gfx ${res.fresh?'g'+r:''}">${hd}${res.co?cosCard(res.co,resMsg(res)):catCard(res.sk,resMsg(res))}</div>`}
  else{top=`<div class="cap" id="cap">${capSVG()}</div>`;refreshCost()}
  const c10=cost*9;
  card.innerHTML=`<p class="tsm">${cos?'衣装ガチャ':'ネコガチャ'}</p>
  <div class="tabs gtab"><button class="tab ${cos?'':'on'}" data-gm="cat">🐱 猫ガチャ<span>${S.owned.length}/${SKINS.length}匹</span></button><button class="tab ${cos?'on':''}" data-gm="cos">👗 衣装ガチャ<span>${S.cown.length}/${COS.length}着</span></button></div>
  <p class="sub">${cos?`全${COS.length}着！ 持っている衣装は出ないよ`:`全${SKINS.length}種類！ かぶったらネコが強化されるよ`}</p>
  <div class="coins"><span class="coin glass cst">1回 ${cost}</span><span class="coin glass">${S.coins.toLocaleString()} コイン</span></div>
  <div id="gbox">${top}</div>
  ${done?`<button class="go" disabled>${cos?'🏆 全部の衣装を集めた！':'🏆 全部のネコを最大まで強化ずみ！'}</button>`:`<div class="gbtn"><button class="go" id="gp" ${S.coins<cost?'disabled':''}>${res&&!res.multi?'もう1回':'1回まわす'}<small>${S.coins<cost?`あと ${cost-S.coins} コイン`:`${cost} コイン`}</small></button><button class="go g11" id="g11" ${S.coins<c10?'disabled':''}>10連まわす<span class="free">1回無料</span><small>${S.coins<c10?`あと ${(c10-S.coins).toLocaleString()} コイン`:`${c10.toLocaleString()} コイン`}</small></button></div>`}
  <p class="sub" style="font-size:12px;margin-top:12px">${cos?rateText(COS,canCos,'出ない（全部集めた）'):rateText()}<br>${cos?'1回出た衣装は、もう出ないよ':'最大まで強化したネコは出ないよ'}<br>10連は1回無料！ 9回分のコインで10回まわせるよ</p>
  ${cos?`<button class="go2 glass" id="tc">👗 衣装を着がえる（${S.cown.length}/${COS.length}）</button>`:`<button class="go2 glass" id="tc">🐱 ネコ一覧（${S.owned.length}/${SKINS.length}）</button>`}`;
  showOv();
  for(const b of card.querySelectorAll('[data-gm]'))b.onclick=()=>{if(GM!==b.dataset.gm){snd(880,.06,'sine',.04);gacha(null,b.dataset.gm)}};
  if($('wear'))$('wear').onclick=()=>{S.skin=res.sk.id;saveS();meow();gacha({...res,fresh:0})};
  if($('wearc'))$('wearc').onclick=()=>{S.cos[res.co.slot]=res.co.id;saveS();snd(880,.08,'sine',.05);gacha({...res,fresh:0})};
  for(const b of card.querySelectorAll('[data-ri]'))b.onclick=()=>{const x=res.multi[+b.dataset.ri];if(x.co){CSL=x.co.slot;CR=x.co.r;cosScreen()}else{GSEL=x.sk.id;GF=x.sk.r;catScreen()}};
  if($('gp'))$('gp').onclick=()=>pull(1);if($('g11'))$('g11').onclick=()=>pull(10);
  $('tc').onclick=cos?()=>{if(res&&res.co){CSL=res.co.slot;CR=res.co.r}cosScreen()}:()=>{GSEL=res&&res.sk?res.sk.id:S.skin;GF=(SK[GSEL]||SKINS[0]).r;catScreen()};
}
// n=1：1回。n=10：10連（1回無料。9回分のコインで10回。出るものがなくなったら、引けなかった分のコインを返す）
function pull(n){
  const cos=GM==='cos',cost=costOf(),pay=n===10?cost*9:cost;
  if(S.coins<pay||(cos?allCos():allMax()))return;
  S.coins-=pay;const L=[];
  for(let i=0;i<n;i++){const x=drawOne(cos);if(!x)break;L.push(x)}
  if(!L.length){S.coins+=pay;return}
  let res,back=0;
  if(n===10){back=pay-Math.max(0,L.length-1)*cost;S.coins+=back;res={multi:L,back,fresh:1}}else res=L[0];
  {const cnt=[1,2,3,4].map(r=>L.filter(x=>(x.co||x.sk).r===r).length);nlog('gacha',null,null,-(pay-back),`${cos?'衣装':'猫'}×${L.length}${n===10?'（10連）':''} `+[4,3,2,1].filter(r=>cnt[r-1]).map(r=>'★'+r+':'+cnt[r-1]).join(' '))}
  const lastC=[...L].reverse().find(x=>x.co),lastS=[...L].reverse().find(x=>x.sk);
  if(lastC){CSL=lastC.co.slot;CR=lastC.co.r}if(lastS){GF=lastS.sk.r;GSEL=lastS.sk.id}
  saveS();
  const rar=Math.max(...L.map(x=>(x.co||x.sk).r)),big=L.some(x=>x.up==='u');
  // レア度ごとの演出：★1 あっさり → ★4 いちばん派手（★4は途中でカプセルが虹色に変わる）
  const WAIT={1:900,2:1150,3:1600,4:2400}[rar]+(n===10?300:0),WT=WAIT/S.sp;
  for(const b of card.querySelectorAll('#gp,#g11,[data-gm]'))b.disabled=true;
  $('gbox').innerHTML=`<div class="cap shake s${rar}" style="--sd:${WT}ms">${capSVG(rar===4?3:rar)}</div>`;ov.scrollTop=0;
  const ticks=Math.round(WAIT/220);for(let i=0;i<ticks;i++)snd(300+i*(rar>=3?45:30),.08,'square',.03,i*.2/S.sp);
  if(rar===4)setTimeout(()=>{const c=card.querySelector('.cap');if(!c)return;c.innerHTML=capSVG(4);c.classList.add('promo');gFlash('#fff',.5);[1568,2093,2637].forEach((f,i)=>snd(f,.12,'sine',.05,i*.06))},WT*.55);
  setTimeout(()=>{if(scr!=='gacha')return;gacha(res);ov.scrollTop=0;
    if(rar===4){gFlash('#fff',.9);[523,659,784,1046,1318,1568,2093].forEach((f,i)=>snd(f,.22,'triangle',.06,i*.09));snd(2637,.6,'sine',.05,.7);snd(3136,.6,'sine',.04,.8)}
    else if(rar===3){gFlash('#ffc46b',.5);[784,988,1175,1568,1976].forEach((f,i)=>snd(f,.18,'sine',.05,i*.09))}
    else if(rar===2){[660,880,1175].forEach((f,i)=>snd(f,.15,'sine',.05,i*.1))}
    else{snd(660,.12,'sine',.045);snd(880,.15,'sine',.045,.1)}
    const cf={1:0,2:20,3:70,4:180}[rar]+(big?100:L.some(x=>x.up==='g')?30:0);if(cf)confetti(cf);
    if(L.some(x=>x.sk&&!x.dup))setTimeout(meow,450)},WT);
}
// ---------- 衣装の着がえ ----------
let CSL='head',CR=1;
function cosScreen(){
  scr='cos';const sk=SK[S.skin]||SKINS[0];
  const rs=[1,2,3,4].filter(r=>COS.some(c=>c.slot===CSL&&c.r===r));if(!rs.includes(CR))CR=rs[0];
  const rcnt=r=>{const a=COS.filter(c=>c.slot===CSL&&c.r===r);return a.filter(c=>S.cown.includes(c.id)).length+'/'+a.length};
  const cnt=s=>COS.filter(c=>c.slot===s&&S.cown.includes(c.id)).length+'/'+COS.filter(c=>c.slot===s).length;
  const worn=SLOTS.map(s=>{const c=CO[S.cos[s]];return `<button class="wchip glass ${c?'':'none'}" ${c?`data-off="${s}"`:'disabled'}><i>${SLOTN[s]}</i><b>${c?c.name:'なし'}</b>${c?'<em>はずす ✕</em>':''}</button>`}).join('');
  card.innerHTML=`<div class="stk"><p class="tsm">衣装 <small>${S.cown.length}/${COS.length}着</small></p>
  <div class="rev cosv glass"><div class="cvi">${cosPrev(null,sk)}</div><div class="wlist">${worn}</div></div>
  <button class="go2 glass gto" id="tg">👗 衣装ガチャへ</button>
  <div class="tabs">${SLOTS.map(s=>`<button class="tab ${CSL===s?'on':''}" data-sl="${s}">${SLOTN[s]}<span>${cnt(s)}</span></button>`).join('')}</div>
  <div class="tabs rtab">${rs.map(r=>`<button class="tab ${CR===r?'on':''}" data-cr="${r}">${'★'.repeat(r)}<span>${rcnt(r)}</span></button>`).join('')}</div></div>
  <div class="grid">${COS.filter(c=>c.slot===CSL&&c.r===CR).map(c=>S.cown.includes(c.id)?`<button class="cell glass r${c.r} ${S.cos[c.slot]===c.id?'sel':''}" data-co="${c.id}">${cosPrev(c,sk,1)}<b>${c.name}</b>${cosStars(c)}</button>`:`<div class="cell glass lock r${c.r}">${smallCat(SIL)}<b>？？？</b>${cosStars(c)}</div>`).join('')}</div>`;
  showOv();
  const keep=f=>()=>{const y=ov.scrollTop;f();cosScreen();ov.scrollTop=y};
  for(const b of card.querySelectorAll('[data-co]'))b.onclick=keep(()=>{const c=CO[b.dataset.co];S.cos[c.slot]=S.cos[c.slot]===c.id?'':c.id;saveS();snd(880,.08,'sine',.05)});
  for(const b of card.querySelectorAll('[data-off]'))b.onclick=keep(()=>{S.cos[b.dataset.off]='';saveS();snd(600,.08,'sine',.04)});
  for(const b of card.querySelectorAll('[data-sl]'))b.onclick=keep(()=>{CSL=b.dataset.sl});
  for(const b of card.querySelectorAll('[data-cr]'))b.onclick=keep(()=>{CR=+b.dataset.cr});
  $('tg').onclick=()=>gacha(null,'cos');
}
function itemScreen(){
  scr='items';
  card.innerHTML=`<p class="tsm">アイテム</p>
  <span class="coin glass">${S.coins.toLocaleString()} コイン</span>
  <div class="ilist">${ITEMS.map(it=>{const n=S.inv[it.id]||0,eq=S.eq===it.id;return `<div class="irow glass ${eq?'eq':''} ${n?'':'none'}" data-eq="${it.id}" role="button" aria-label="${it.name}を装備">${IC2[it.id]}<div class="ii"><b>${it.name}${eq?' <i class="eqt">✓ 装備中</i>':''}</b><span>${it.d}</span><em>所持 ×${n}</em></div><div class="ibt"><button data-buy="${it.id}" ${S.coins<it.p?'disabled':''}>🪙${it.p}で買う</button></div></div>`}).join('')}</div>
  `;
  showOv();
  for(const b of card.querySelectorAll('[data-eq]'))b.onclick=()=>{const id=b.dataset.eq;if(!S.inv[id]&&S.eq!==id){snd(140,.1,'square',.04);toast('持ってないよ。まずは買ってね',1200);return}S.eq=S.eq===id?'':id;saveS();snd(880,.08,'sine',.05);const y=ov.scrollTop;itemScreen();ov.scrollTop=y};
  for(const b of card.querySelectorAll('[data-buy]'))b.onclick=e=>{e.stopPropagation();const it=ITM[b.dataset.buy];if(S.coins<it.p)return;S.coins-=it.p;S.inv[it.id]=(S.inv[it.id]||0)+1;if(!S.eq)S.eq=it.id;saveS();[660,990].forEach((f,i)=>snd(f,.1,'sine',.05,i*.07));const y=ov.scrollTop;itemScreen();ov.scrollTop=y};
  if($('bk'))$('bk').onclick=home;
}
function roadScreen(){
  scr='road';const I=lvInfo(S.xp),lv=I.lv,top=Math.max(lv+10,20);let rows='';
  for(let v=top;v>=1;v--){
    if(v===1){rows+=`<div class="rw got start"><div class="nd"><i>START</i></div></div>`;continue}
    const w=lvRew(v),got=v<=lv,cl=S.cl.includes(v),can=got&&!cl;
    rows+=`<div class="rw ${v%2?'R':'L'} ${got?'got':'lock'} ${can?'can':''} ${v===lv?'cur':''} ${v===lv+1?'half':''}" data-lv="${v}"><div class="rc">${can?'<span class="tap">タップで受け取る</span>':''}<div class="ped"><span class="ri2">${rewIc(w)}</span>${cl?'<span class="ck">✓</span>':''}${!got?'<span class="lk">🔒</span>':''}</div><b>${w.label}</b></div><div class="nd"><i>Lv${v}</i></div></div>`}
  const cn=canClaim().length;
  card.innerHTML=`<div class="rhead"><h2>レベルロード</h2><p>次のレベルまで ${(I.need-I.rest).toLocaleString()} pt ・ ${rankOf(lv)[1]}</p></div>
  <div class="road">${rows}</div>
  <div class="rbar">${cn>1?`<button class="cbtn" id="ca">🎁 まとめて受け取る（${cn}個）</button>`:''}<div class="rrow"><div class="hex"><b>Lv ${lv}</b><span>${S.xp.toLocaleString()} pt</span></div><button class="xbtn" id="bk" aria-label="閉じる">✕</button></div></div>`;
  showOv();
  for(const e of card.querySelectorAll('.rw.can'))e.onclick=()=>claim(+e.dataset.lv);
  if($('ca'))$('ca').onclick=()=>{const a=canClaim();a.forEach(grantRew);saveS();confetti(80);[523,659,784,1046,1318].forEach((f,i)=>snd(f,.18,'triangle',.05,i*.08));toast('🎁 '+a.length+'個まとめて受け取った！',1600);roadScreen()};
  if($('bk'))$('bk').onclick=home;
  const c=card.querySelector('.rw.can')||card.querySelector('.rw.cur');if(c)requestAnimationFrame(()=>c.scrollIntoView({block:'center'}));
}
function claim(v){if(S.cl.includes(v)||v>lvInfo(S.xp).lv)return;const w=grantRew(v);saveS();
  [784,1046,1568].forEach((f,i)=>snd(f,.15,'sine',.06,i*.08));confetti(30);
  const el=card.querySelector(`.rw[data-lv="${v}"]`);if(el){el.classList.add('pop');el.classList.remove('can');el.querySelector('.ped').insertAdjacentHTML('beforeend','<span class="ck">✓</span>');const t=el.querySelector('.tap');if(t)t.remove();el.onclick=null}
  toast('🎁 '+w.label+' ゲット！',1400);
  const cn=canClaim().length,ca=$('ca');if(ca){if(cn>1)ca.textContent=`🎁 まとめて受け取る（${cn}個）`;else ca.remove()}}

// ---------- 描画 ----------
const FONT='"Outfit","M PLUS Rounded 1c",sans-serif';
function rr(x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else{ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}}
function circ(x,y,r){ctx.beginPath();ctx.arc(x,y,Math.max(0,r),0,Math.PI*2)}
function cone(x,y,a,fov,R){const pts=[];const n=24;for(let i=0;i<=n;i++){const an=a-fov/2+fov*i/n,c=Math.cos(an),s=Math.sin(an);let d=0;while(d<R){d+=.12;if(seeB(x+c*d,y+s*d)){d-=.06;break}}pts.push([x+c*d,y+s*d])}return pts}
function drawCone(x,y,a,fov,R,col){
  const pts=cone(x,y,a,fov,R);const g=ctx.createRadialGradient(x*CS,y*CS,CS*.2,x*CS,y*CS,R*CS);g.addColorStop(0,col+'70');g.addColorStop(.7,col+'26');g.addColorStop(1,col+'00');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x*CS,y*CS);for(const p of pts)ctx.lineTo(p[0]*CS,p[1]*CS);ctx.closePath();ctx.fill();
}
function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.fillStyle='#0a1419';ctx.fillRect(0,0,VW,VH);
  if(!map)return;
  const tm=performance.now()/1000,d=CS*.3;
  ctx.save();ctx.translate(OX,-camY);
  const y0=Math.max(0,Math.floor(camY/CS)-1),y1=Math.min(map.length-1,y0+Math.ceil(VH/CS)+2);
  // 床
  ctx.fillStyle=TH.floor;ctx.fillRect(0,y0*CS,W*CS,(y1-y0+1)*CS);
  if(TH.carpet){ctx.fillStyle='rgba(255,107,91,.08)';ctx.fillRect(4*CS,y0*CS,3*CS,(y1-y0+1)*CS);ctx.fillStyle='rgba(255,196,107,.12)';ctx.fillRect(4*CS,y0*CS,2,(y1-y0+1)*CS);ctx.fillRect(7*CS-2,y0*CS,2,(y1-y0+1)*CS)}
  ctx.fillStyle=TH.dot;
  for(let y=y0;y<=y1+1;y++)for(let x=1;x<W;x++)ctx.fillRect(x*CS-1,y*CS-1,2,2);
  for(let y=y0;y<=y1;y++)for(let x=0;x<W;x++){const t=map[y][x],px=x*CS,py=y*CS;
    if(t===5){ctx.fillStyle='rgba(214,170,110,.17)';rr(px+2,py+2,CS-4,CS-4,4);ctx.fill();ctx.strokeStyle='rgba(214,170,110,.32)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(px+4,py+CS*.36);ctx.lineTo(px+CS-4,py+CS*.36);ctx.moveTo(px+4,py+CS*.68);ctx.lineTo(px+CS-4,py+CS*.68);ctx.moveTo(px+CS*.6,py+CS*.4);ctx.lineTo(px+CS*.5,py+CS*.62);ctx.stroke()}
    else if(t===6){ctx.fillStyle='#1d4e68';ctx.fillRect(px,py,CS+.6,CS+.6);const ph=(tm*.6+x*.37+y*.53)%1;ctx.strokeStyle=`rgba(143,211,255,${.3*(1-ph)})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(px+CS*.5,py+CS*.5,CS*.4*ph+2,CS*.18*ph+1,0,0,7);ctx.stroke()}}
  // 出口
  if(y0<=3){const p=.5+.5*Math.sin(tm*3);ctx.fillStyle=`rgba(124,255,196,${.12+p*.12})`;rr(4*CS+4,CS+4,3*CS-8,CS*1.6,12);ctx.fill();ctx.strokeStyle='rgba(124,255,196,.7)';ctx.lineWidth=2;ctx.stroke();
    ctx.strokeStyle='#7cffc4';ctx.lineWidth=3;ctx.lineCap='round';for(let i=0;i<3;i++){const o=((tm*.8+i/3)%1);ctx.globalAlpha=Math.sin(o*Math.PI);const yy=CS*(2.4-o*1.2);ctx.beginPath();ctx.moveTo(5.5*CS-CS*.3,yy+CS*.18);ctx.lineTo(5.5*CS,yy);ctx.lineTo(5.5*CS+CS*.3,yy+CS*.18);ctx.stroke()}ctx.globalAlpha=1}
  // レーザー
  for(const l of LASERS){if(l.y<y0-1||l.y>y1+1)continue;const on=laserOn(l),cyc=(stT+l.ph)%(l.on+l.off),pre=!on&&l.dis<=0&&cyc>l.on+l.off-.5,Y=l.y*CS,X0=l.x0*CS,X1=l.x1*CS;
    if(on){ctx.strokeStyle='rgba(255,59,91,.22)';ctx.lineWidth=CS*.24;ctx.beginPath();ctx.moveTo(X0,Y);ctx.lineTo(X1,Y);ctx.stroke();ctx.strokeStyle='#ff5b73';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(X0,Y);ctx.lineTo(X1,Y);ctx.stroke()}
    else if(pre){ctx.strokeStyle='rgba(255,91,115,.4)';ctx.setLineDash([4,6]);ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(X0,Y);ctx.lineTo(X1,Y);ctx.stroke();ctx.setLineDash([])}
    for(const ex of[X0,X1]){ctx.fillStyle=l.dis>0?'#3a4a52':'#5a2a33';rr(ex-CS*.12,Y-CS*.17,CS*.24,CS*.34,4);ctx.fill();ctx.fillStyle=on?'#ff3b5b':l.dis>0?'#6f7f86':'#7a3a44';circ(ex,Y,CS*.06);ctx.fill()}}
  // データ
  for(const c of CHIPS){if(c.got||c.y<y0-1||c.y>y1+1)continue;const b=Math.sin(tm*3+c.x)*CS*.1,pu=1+.08*Math.sin(tm*6+c.y),s=CS*(c.rare?.42:.34)*pu,X=c.x*CS,Y=c.y*CS+b,col=c.rare?'255,196,107':'124,255,196';
    // 光の柱
    const pg=ctx.createLinearGradient(X,Y-CS*1.6,X,Y);pg.addColorStop(0,`rgba(${col},0)`);pg.addColorStop(1,`rgba(${col},${.22+.1*Math.sin(tm*4+c.x)})`);ctx.fillStyle=pg;ctx.fillRect(X-CS*(c.rare?.2:.13),Y-CS*1.6,CS*(c.rare?.4:.26),CS*1.6);
    // 床の波紋
    for(let k=0;k<2;k++){const o=(tm*.7+k*.5+c.x*.1)%1;ctx.strokeStyle=`rgba(${col},${.5*(1-o)})`;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(X,c.y*CS+CS*.3,CS*(.15+o*.55),CS*(.06+o*.2),0,0,7);ctx.stroke()}
    if(c.rare){ctx.save();ctx.translate(X,Y);ctx.rotate(tm*.8);ctx.fillStyle='rgba(255,196,107,.16)';for(let k=0;k<8;k++){ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-CS*.12,-CS*1.05);ctx.lineTo(CS*.12,-CS*1.05);ctx.closePath();ctx.fill()}ctx.restore()}
    const g=ctx.createRadialGradient(X,Y,0,X,Y,CS*(c.rare?.85:.6));g.addColorStop(0,`rgba(${col},.5)`);g.addColorStop(1,`rgba(${col},0)`);ctx.fillStyle=g;circ(X,Y,CS*(c.rare?.85:.6));ctx.fill();
    ctx.save();ctx.translate(X,Y);ctx.rotate(Math.PI/4+(c.rare?tm*1.5:0));ctx.fillStyle=c.rare?'#ffc46b':'#7cffc4';rr(-s/2,-s/2,s,s,3);ctx.fill();ctx.fillStyle='#fff';rr(-s/2+2,-s/2+2,s*.35,s*.35,2);ctx.fill();ctx.restore();
    {const n=c.rare?4:2;ctx.fillStyle=c.rare?'#fff1c1':'#e9fff3';for(let i=0;i<n;i++){const a=tm*(c.rare?2.4:1.8)+i*6.28/n,rr2=CS*(c.rare?.6:.45),sz=CS*.06*(1+Math.sin(tm*6+i));ctx.save();ctx.translate(X+Math.cos(a)*rr2,Y+Math.sin(a)*rr2);ctx.rotate(Math.PI/4);ctx.fillRect(-sz,-sz,sz*2,sz*2);ctx.restore()}}}
  // 視界
  const R=vRange();
  for(const g of G){if(g.y<y0-6||g.y>y1+6||g.st==='sleep'||g.stun>0)continue;const gm=g.m||0;drawCone(g.x,g.y,g.a,DFc.fov,R,g.st==='found'?'#ff6b5b':gm>.6?'#ff8a5b':(g.st==='sus'||g.st==='inv'||gm>.03)?'#ffc46b':'#fff1c1')}
  for(const c of CAMS){if(c.y<y0-6||c.y>y1+6||c.off>0)continue;drawCone(c.x,c.y,c.a,.84,DFc.cr,c.m>=1?'#ff6b5b':c.m>.03?'#ffc46b':'#8fd3ff')}
  // 波紋・投げ物・鈴
  for(const f of FX){if(f.t<0)continue;ctx.strokeStyle=f.c;ctx.globalAlpha=Math.max(0,1-f.t/.7)*(f.lw?.9:.6);ctx.lineWidth=(f.lw||2)*(1-f.t/.8);circ(f.x*CS,f.y*CS,f.r*CS);ctx.stroke();ctx.globalAlpha=1}
  for(const b of BELLS){const X=b.x*CS,Y=b.y*CS,s=CS;ctx.save();ctx.translate(X,Y);ctx.rotate(Math.sin(tm*22)*.12);
    if(b.doll){ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,s*.3,s*.3,s*.1,0,0,7);ctx.fill();ctx.fillStyle=SKN.body;for(const q of[-1,1]){ctx.beginPath();ctx.moveTo(q*s*.27,-s*.05);ctx.lineTo(q*s*.25,-s*.38);ctx.lineTo(q*s*.05,-s*.22);ctx.closePath();ctx.fill()}circ(0,0,s*.3);ctx.fill();ctx.strokeStyle='#fff1c1';ctx.lineWidth=2;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle=SKN.eye;ctx.lineWidth=2.5;ctx.lineCap='round';for(const q of[-1,1]){ctx.beginPath();ctx.moveTo(q*s*.11-s*.04,-s*.04);ctx.lineTo(q*s*.11+s*.04,s*.04);ctx.moveTo(q*s*.11+s*.04,-s*.04);ctx.lineTo(q*s*.11-s*.04,s*.04);ctx.stroke()}ctx.restore();
      if(b.t>.45){ctx.font=`800 ${Math.round(CS*.28)}px ${FONT}`;ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#0b161c';ctx.strokeText('にゃーん',X,Y-CS*.5);ctx.fillStyle='#fff1c1';ctx.fillText('にゃーん',X,Y-CS*.5)}continue}
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,s*.12,s*.22,s*.07,0,0,7);ctx.fill();
    ctx.strokeStyle='#ff9fb0';ctx.lineWidth=2;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-s*.18,0);ctx.quadraticCurveTo(-s*.34,-s*.02,-s*.3,-s*.16);ctx.stroke();
    ctx.fillStyle='#c9ccd6';ctx.beginPath();ctx.ellipse(0,0,s*.2,s*.13,0,0,7);ctx.fill();
    ctx.strokeStyle='#ffc46b';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-s*.06,-s*.12);ctx.lineTo(-s*.06,-s*.24);ctx.moveTo(-s*.13,-s*.24);ctx.lineTo(s*.01,-s*.24);ctx.stroke();
    ctx.fillStyle='#ffb3c8';circ(s*.1,-s*.11,s*.06);ctx.fill();ctx.fillStyle='#1b2230';circ(s*.14,-s*.02,s*.025);ctx.fill();ctx.fillStyle='#ff6b9a';circ(s*.21,s*.01,s*.03);ctx.fill();
    ctx.restore();
    if(b.t>.55){ctx.font=`800 ${Math.round(CS*.28)}px ${FONT}`;ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#0b161c';ctx.globalAlpha=Math.min(1,(b.t-.55)/.2);ctx.strokeText('チュー!',X,Y-CS*.38);ctx.fillStyle='#fff1c1';ctx.fillText('チュー!',X,Y-CS*.38);ctx.globalAlpha=1}}
  const SC={mouse:'#c9ccd6',chaff:'#b9c6c4',sleep:'#b28cff'};
  for(const s of STONES){if(s.done)continue;const t=Math.min(1,s.t/s.dur),x=s.x0+(s.x1-s.x0)*t,y=s.y0+(s.y1-s.y0)*t,h=Math.sin(t*Math.PI)*CS*.9;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(x*CS,y*CS,CS*.1,CS*.05,0,0,7);ctx.fill();ctx.fillStyle=SC[s.k]||'#c9d6d4';circ(x*CS,y*CS-h,CS*(s.k==='stone'?.1:.13));ctx.fill()}
  // キャラ
  for(const g of G){if(g.y<y0-2||g.y>y1+2)continue;drawGuard(g,tm)}
  drawPlayer(tm);
  // 草むら
  for(let y=y0;y<=y1;y++)for(let x=0;x<W;x++){if(map[y][x]!==3)continue;const px=x*CS,py=y*CS,w=Math.sin(tm*1.5+x*.7+y)*CS*.03;
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(px+CS*.5,py+CS*.85,CS*.5,CS*.16,0,0,7);ctx.fill();
    ctx.fillStyle=TH.bu[0];circ(px+CS*.27+w,py+CS*.6,CS*.3);ctx.fill();circ(px+CS*.73-w,py+CS*.6,CS*.3);ctx.fill();
    ctx.fillStyle=TH.bu[1];circ(px+CS*.5,py+CS*.38+w,CS*.33);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.18)';circ(px+CS*.42,py+CS*.26+w,CS*.09);ctx.fill()}
  for(const s of SMOKES){const sl=s.l||3,z=(s.R||1.2)/1.2,k=(s.t<.3?s.t/.3:s.t>sl-.7?Math.max(0,(sl-s.t)/.7):1)*.75;for(let i=0;i<8;i++){const a=i*.8+tm*.3,rr4=CS*z*(.6+.5*Math.sin(i*1.7+tm*.8));ctx.fillStyle=s.l&&SKN.id==='sakura'?`rgba(255,184,212,${.3*k})`:`rgba(200,214,212,${.3*k})`;circ(s.x*CS+Math.cos(a)*rr4*.85,s.y*CS+Math.sin(a)*rr4*.65,CS*z*(.7+.15*Math.sin(tm*2+i))*k);ctx.fill()}}
  if(P.hid)drawEyes(tm,1,1);
  // 壁と箱（2.5D）
  for(let y=y0;y<=y1;y++)for(let x=0;x<W;x++){
    const t=map[y][x],px=x*CS,py=y*CS;
    if(t===1){const below=map[y+1]&&map[y+1][x]===1;
      if(!below){ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(px,py+CS,CS+.6,CS*.24);ctx.fillStyle=TH.wf;ctx.fillRect(px,py+CS-d,CS+.6,d)}
      ctx.fillStyle=TH.wt;ctx.fillRect(px,py-d,CS+.6,below?CS+.6:CS);
      if(!(map[y-1]&&map[y-1][x]===1)){ctx.fillStyle=TH.we;ctx.fillRect(px,py-d,CS+.6,2)}
    }else if(t===2){const i=CS*.1,w=CS-2*i,h=d*.85;
      ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(px+CS*.5,py+CS*.9,CS*.48,CS*.14,0,0,7);ctx.fill();
      ctx.fillStyle=TH.cr[0];rr(px+i,py+i,w,w,6);ctx.fill();
      ctx.fillStyle=TH.cr[1];rr(px+i,py+i-h,w,w,6);ctx.fill();
      ctx.strokeStyle=TH.cr[2];ctx.lineWidth=Math.max(1.5,CS*.05);ctx.beginPath();ctx.moveTo(px+i+w*.25,py+i-h+w*.3);ctx.lineTo(px+i+w*.75,py+i-h+w*.3);ctx.moveTo(px+i+w*.25,py+i-h+w*.6);ctx.lineTo(px+i+w*.75,py+i-h+w*.6);ctx.stroke()}
  }
  // 監視カメラ
  for(const c of CAMS){if(c.y<y0-2||c.y>y1+2)continue;const X=c.x*CS,Y=c.y*CS-d*.5;ctx.fillStyle='#16303a';rr(X-CS*.22,Y-CS*.12,CS*.44,CS*.24,6);ctx.fill();
    if(c.off>0){ctx.fillStyle='#4a5a62';circ(X,Y,CS*.07);ctx.fill();if(Math.sin(tm*20)>.6){ctx.fillStyle='#8fd3ff';ctx.fillRect(X+CS*.15,Y-CS*.2,2,2);ctx.fillRect(X-CS*.2,Y+CS*.1,2,2)}continue}
    const lc=c.m>.4?'#ff6b5b':'#8fd3ff',lx=X+Math.cos(c.a)*CS*.12,ly=Y+Math.sin(c.a)*CS*.08;const g=ctx.createRadialGradient(lx,ly,0,lx,ly,CS*.3);g.addColorStop(0,lc+'aa');g.addColorStop(1,lc+'00');ctx.fillStyle=g;circ(lx,ly,CS*.3);ctx.fill();ctx.fillStyle=lc;circ(lx,ly,CS*.07);ctx.fill()}
  // パーティクル
  for(const p of PARTS){const k=Math.max(0,1-p.t/p.life),s=CS*.07*(p.s||1);ctx.fillStyle=p.c;
    if(p.shape==='dust'){ctx.globalAlpha=k*.35;circ(p.x*CS,p.y*CS,s*(1.4-k*.6));ctx.fill()}
    else if(p.shape==='star'){ctx.globalAlpha=k;ctx.save();ctx.translate(p.x*CS,p.y*CS);ctx.rotate(p.rot+p.t*8);const r=s*1.1;ctx.beginPath();for(let j=0;j<8;j++){const rr3=j%2?r*.38:r;ctx.lineTo(Math.cos(j*Math.PI/4)*rr3,Math.sin(j*Math.PI/4)*rr3)}ctx.closePath();ctx.fill();ctx.restore()}
    else{ctx.globalAlpha=k;ctx.fillRect(p.x*CS-s/2,p.y*CS-s/2,s,s)}}ctx.globalAlpha=1;
  // ポイント表示
  for(const tx of TEXTS){const k=tx.t/1.2,sc=tx.t<.15?.4+tx.t/.15*.9:1.3-Math.min(.3,(tx.t-.15)*1.5);ctx.save();ctx.translate(tx.x*CS,tx.y*CS-CS*(.4+k*1.4));ctx.scale(sc,sc);ctx.globalAlpha=k>.7?(1-k)/.3:1;ctx.font=`800 ${tx.big?28:20}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle='#0b161c';ctx.strokeText(tx.txt,0,0);ctx.fillStyle=tx.col;ctx.fillText(tx.txt,0,0);ctx.restore()}ctx.globalAlpha=1;ctx.textBaseline='alphabetic';
  // 吹き出し
  for(const g of G){if(g.y<y0-2||g.y>y1+2)continue;drawBubble(g,tm)}
  for(const c of CAMS){if(c.off>0||c.m<=.03||c.y<y0-2||c.y>y1+2)continue;qBubble(c.x*CS,c.y*CS+CS*.75,c.m,tm,c.pop)}
  if(AIM.on)drawAim(tm);
  ctx.restore();
  // 闇
  const px=OX+P.x*CS,py=P.y*CS-camY,vg=ctx.createRadialGradient(px,py,CS*2.2,px,py,Math.max(VW,VH)*.8);vg.addColorStop(0,'rgba(6,14,18,0)');vg.addColorStop(1,'rgba(6,14,18,.7)');ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
  if(SLOWE>0){ctx.fillStyle=`rgba(178,140,255,${.08+.03*Math.sin(tm*3)})`;ctx.fillRect(0,0,VW,VH)}
  if(P.cam>0){ctx.fillStyle=`rgba(143,211,255,${.06+.03*Math.sin(tm*10)})`;ctx.fillRect(0,0,VW,VH)}
  if(FLASH){const a=(performance.now()-FLASH.t0)/1000/FLASH.d;if(a>=1)FLASH=null;else{ctx.fillStyle=`rgba(${FLASH.col},${FLASH.amp*(1-a)})`;ctx.fillRect(0,0,VW,VH)}}
  if(BAN){const a=(performance.now()-BAN.t0)/1000,life=1.2;if(a>=life)BAN=null;else{const cx=VW/2,cy=VH*.28,sc=a<.25?(()=>{const q=a/.25;return 1+2.2*Math.pow(q-1,3)+1.2*Math.pow(q-1,2)})():1,al=a>life-.35?(life-a)/.35:1;
    ctx.save();ctx.globalAlpha=al;
    if(BAN.rays){ctx.save();ctx.translate(cx,cy);ctx.rotate(a*.8);for(let k=0;k<12;k++){ctx.rotate(Math.PI/6);ctx.fillStyle=k%2?BAN.col+'22':BAN.col+'40';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-30,-VW*.45);ctx.lineTo(30,-VW*.45);ctx.closePath();ctx.fill()}ctx.restore()}
    ctx.translate(cx,cy);ctx.scale(sc,sc);ctx.rotate(-.06);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    ctx.font=`800 ${Math.min(52,VW*.13)}px ${FONT}`;ctx.lineWidth=12;ctx.strokeStyle='#0b161c';ctx.strokeText(BAN.txt,0,0);ctx.fillStyle=BAN.col;ctx.fillText(BAN.txt,0,0);
    ctx.font=`800 18px "M PLUS Rounded 1c",sans-serif`;ctx.lineWidth=6;ctx.strokeText(BAN.sub,0,44);ctx.fillStyle='#fff';ctx.fillText(BAN.sub,0,44);
    ctx.restore();ctx.textBaseline='alphabetic'}}
  if(dying){ctx.fillStyle=dying.why==='time'?`rgba(255,196,107,${.35*Math.max(0,1-dying.t)})`:`rgba(255,107,91,${.4*Math.max(0,1-dying.t)})`;ctx.fillRect(0,0,VW,VH)}
  // スティック
  if(J.id!==null){const c=P.run?'255,107,91':'255,255,255';ctx.fillStyle=`rgba(${c},.07)`;circ(J.ox,J.oy,58);ctx.fill();ctx.strokeStyle=`rgba(${c},.3)`;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=P.run?'#ff6b5b':'rgba(255,255,255,.9)';circ(J.ox+J.vx*58,J.oy+J.vy*58,22);ctx.fill();
    const lb=P.run?'DASH':P.mv>.12?'SNEAK':'';if(lb){ctx.font=`700 12px ${FONT}`;ctx.textAlign='center';ctx.fillStyle=`rgba(${c},.8)`;ctx.fillText(lb,J.ox,J.oy-72)}}
}
function drawAim(tm){
  const X=P.x*CS,Y=P.y*CS,rad={mouse:3.2,chaff:3,sleep:1.2}[AIM.item]||4.6;
  ctx.fillStyle='rgba(124,255,196,.07)';circ(X,Y,THR*CS);ctx.fill();
  ctx.setLineDash([6,6]);ctx.lineDashOffset=-tm*20;ctx.strokeStyle='rgba(124,255,196,.75)';ctx.lineWidth=2;circ(X,Y,THR*CS);ctx.stroke();
  if(AIM.has){const col=AIM.ok?'#7cffc4':'#ff6b5b',tx=AIM.x*CS,ty=AIM.y*CS,mx=(X+tx)/2,my=(Y+ty)/2-Math.hypot(tx-X,ty-Y)*.35;
    ctx.strokeStyle=col;ctx.globalAlpha=.8;ctx.beginPath();ctx.moveTo(X,Y);ctx.quadraticCurveTo(mx,my,tx,ty);ctx.stroke();ctx.globalAlpha=1;ctx.setLineDash([]);
    const r=CS*.32+Math.sin(tm*6)*2;ctx.lineWidth=3;circ(tx,ty,r);ctx.stroke();
    if(AIM.ok){ctx.fillStyle='rgba(124,255,196,.25)';circ(tx,ty,r);ctx.fill();ctx.strokeStyle=AIM.item==='sleep'?'rgba(178,140,255,.6)':AIM.item==='chaff'?'rgba(143,211,255,.5)':'rgba(255,241,193,.35)';ctx.lineWidth=1.5;circ(tx,ty,rad*CS);ctx.stroke()}
    else{ctx.beginPath();ctx.moveTo(tx-r*.5,ty-r*.5);ctx.lineTo(tx+r*.5,ty+r*.5);ctx.moveTo(tx+r*.5,ty-r*.5);ctx.lineTo(tx-r*.5,ty+r*.5);ctx.stroke()}}
  ctx.setLineDash([]);
}
function drawGuard(g,tm){
  const x=g.x*CS,y=g.y*CS,r=CS*.42,fx=Math.cos(g.a),fy=Math.sin(g.a),sl=g.st==='sleep';
  const mv=g.path&&g.path.length,bob=mv?Math.abs(Math.sin(g.t*9))*r*.1:0,by=y-bob+(sl?r*.15:0);
  ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(x,y+r*.6,r*.8,r*.28,0,0,7);ctx.fill();
  if(sl)ctx.globalAlpha=.8;
  ctx.fillStyle='#3d5bb0';rr(x-r*.68,by-r*.15,r*1.36,r*.9,r*.42);ctx.fill();
  if(!sl){ctx.fillStyle='#fff1c1';circ(x+fx*r*.72,by+r*.25+fy*r*.25,r*.15);ctx.fill()}
  ctx.fillStyle='#ffd7b0';circ(x,by-r*.42,r*.56);ctx.fill();
  ctx.fillStyle='#22377a';ctx.beginPath();ctx.arc(x,by-r*.48,r*.58,Math.PI*1.02,Math.PI*1.98);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.ellipse(x+(sl?0:fx*r*.25),by-r*.52,r*.5,r*.14,0,0,7);ctx.fill();
  ctx.fillStyle='#fff1c1';circ(x,by-r*.82,r*.08);ctx.fill();
  if(sl||g.stun>0){ctx.strokeStyle='#1b2230';ctx.lineWidth=Math.max(1.2,r*.08);ctx.lineCap='round';const ey=by-r*.3;
    if(sl){ctx.beginPath();ctx.moveTo(x-r*.3,ey);ctx.lineTo(x-r*.1,ey);ctx.moveTo(x+r*.1,ey);ctx.lineTo(x+r*.3,ey);ctx.stroke()}
    else{for(const s of[-1,1]){ctx.beginPath();ctx.arc(x+s*r*.2,ey,r*.08,0,5);ctx.stroke()}}}
  else if(fy>-.7){const ex=fx*r*.22,ey=by-r*.32+Math.max(0,fy)*r*.08;ctx.fillStyle='#1b2230';circ(x-r*.2+ex,ey,r*.075);ctx.fill();circ(x+r*.2+ex,ey,r*.075);ctx.fill()}
  ctx.globalAlpha=1;
  if(g.stun>0){for(let i=0;i<3;i++){const a=tm*5+i*2.1;ctx.save();ctx.translate(x+Math.cos(a)*r*.6,by-r*1.05+Math.sin(a)*r*.2);if(g.ch){ctx.fillStyle='#ff8fb0';const s=r*.11;ctx.beginPath();ctx.moveTo(0,s*1.2);ctx.bezierCurveTo(-s*2,-s*.2,-s*.8,-s*1.6,0,-s*.5);ctx.bezierCurveTo(s*.8,-s*1.6,s*2,-s*.2,0,s*1.2);ctx.fill()}else{ctx.fillStyle='#fff1c1';ctx.rotate(Math.PI/4);const s=r*.09;ctx.fillRect(-s,-s,s*2,s*2)}ctx.restore()}}
}
function qBubble(x,y,m,tm,pop){
  const p=pop===undefined?1:pop<.18?.4+pop/.18*.9:pop<.3?1.3-(pop-.18)/.12*.3:1,s=CS*.56*p*(1+m*.2),yy=y-s*.4+Math.sin(tm*8)*1.5,hot=m>.65;
  ctx.save();ctx.fillStyle='#fff1c1';rr(x-s*.45,yy-s*.5,s*.9,s,s*.4);ctx.fill();ctx.clip();ctx.fillStyle=hot?'#ff6b5b':'#ffc46b';ctx.fillRect(x-s*.5,yy+s*.5-s*m,s,s*m);ctx.restore();
  ctx.strokeStyle='#0b161c';ctx.lineWidth=2;rr(x-s*.45,yy-s*.5,s*.9,s,s*.4);ctx.stroke();
  ctx.fillStyle=hot?'#fff':'#3a2a00';ctx.font=`800 ${Math.round(s*.72)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',x,yy+1);ctx.textBaseline='alphabetic';
}
function drawBubble(g,tm){
  const x=g.x*CS,y=g.y*CS-CS*.36*1.7;
  if(g.st==='sleep'){ctx.font=`800 ${Math.round(CS*.32)}px ${FONT}`;ctx.textAlign='center';ctx.fillStyle='#e2d0ff';for(let i=0;i<2;i++){const o=(tm*.6+i*.5)%1;ctx.globalAlpha=Math.sin(o*Math.PI);ctx.fillText('z',x+CS*.2+o*CS*.3,y-o*CS*.5)}ctx.globalAlpha=1;return}
  if(g.st!=='found'){if(g.st==='sus'||g.st==='inv'||(g.m||0)>.03)qBubble(x,y,g.m||0,tm,g.st==='sus'?g.pop:undefined);return}
  const b='!';
  if(b){const s=CS*.5,yy=y-s*.4+Math.sin(tm*8)*1.5;ctx.fillStyle=b==='!'?'#ff6b5b':'#fff1c1';rr(x-s*.45,yy-s*.5,s*.9,s,s*.4);ctx.fill();ctx.fillStyle=b==='!'?'#fff':'#3a2a00';ctx.font=`800 ${Math.round(s*.75)}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(b,x,yy+1);ctx.textBaseline='alphabetic'}
}
function catGeo(tm){const r=CS*.36,bob=P.mv>.12?Math.abs(Math.sin(P.step*5.5))*r*.2:Math.sin(tm*2)*r*.04;return{x:P.x*CS,y:P.y*CS-r*.15-bob,r}}
function drawEyes(tm,glow,al){
  const{x,y,r}=catGeo(tm),fx=Math.cos(P.a),fy=Math.sin(P.a),ex=fx*r*.3,ey=fy*r*.18,e=SKN.eye;
  const bl=(tm%3.4)<.12?.15:1;ctx.globalAlpha=al;
  for(const s of[-1,1]){const X=x+s*r*.36+ex,Y=y+ey;
    if(glow){const g=ctx.createRadialGradient(X,Y,0,X,Y,r*.5);g.addColorStop(0,e+'80');g.addColorStop(1,e+'00');ctx.fillStyle=g;circ(X,Y,r*.5);ctx.fill()}
    ctx.fillStyle=e;ctx.beginPath();ctx.ellipse(X,Y,r*.16,r*.21*bl,0,0,7);ctx.fill();
    if(bl>.5){ctx.fillStyle='#fff';circ(X+r*.05,Y-r*.07,r*.055);ctx.fill()}}
  ctx.globalAlpha=1;
}
function drawAccC(tm,al){const sk=SKN;if(!sk.acc||hideAcc(sk,S.cos))return;const{x,y,r}=catGeo(tm),fx=Math.cos(P.a),fy=Math.sin(P.a),c=sk.ac||'#ff6b9a',ex=fx*r*.3,ey=y+fy*r*.18;ctx.globalAlpha=al;ctx.lineJoin='round';
  const bow=(bx,by,s)=>{ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx-s,by-s*.6);ctx.lineTo(bx-s,by+s*.6);ctx.closePath();ctx.moveTo(bx,by);ctx.lineTo(bx+s,by-s*.6);ctx.lineTo(bx+s,by+s*.6);ctx.closePath();ctx.fill();circ(bx,by,s*.3);ctx.fill()};
  switch(sk.acc){
   case'ribbon':bow(x+r*.6,y-r*.85,r*.38);break;
   case'twin':bow(x-r*.75,y-r*.7,r*.28);bow(x+r*.75,y-r*.7,r*.28);break;
   case'flower':case'lash':{ctx.fillStyle=c;for(let i=0;i<5;i++){const a=i*1.2566+tm;circ(x+r*.62+Math.cos(a)*r*.17,y-r*.82+Math.sin(a)*r*.17,r*.13);ctx.fill()}ctx.fillStyle='#fff1c1';circ(x+r*.62,y-r*.82,r*.1);ctx.fill();break}
   case'cap':ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y-r*.35,r*.82,Math.PI,0);ctx.closePath();ctx.fill();ctx.beginPath();ctx.ellipse(x+fx*r*.55,y-r*.35+fy*r*.2,r*.5,r*.16,0,0,7);ctx.fill();break;
   case'crown':ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x-r*.45,y-r*.8);ctx.lineTo(x-r*.5,y-r*1.3);ctx.lineTo(x-r*.22,y-r*1.05);ctx.lineTo(x,y-r*1.4);ctx.lineTo(x+r*.22,y-r*1.05);ctx.lineTo(x+r*.5,y-r*1.3);ctx.lineTo(x+r*.45,y-r*.8);ctx.closePath();ctx.fill();break;
   case'nightcap':ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x-r*.8,y-r*.55);ctx.quadraticCurveTo(x,y-r*1.6,x+r*1.3,y-r*1.1);ctx.lineTo(x+r*.8,y-r*.55);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';circ(x+r*1.3,y-r*1.1,r*.2);ctx.fill();break;
   case'band':{ctx.fillStyle=c;ctx.fillRect(x-r*.95,y-r*.62,r*1.9,r*.26);ctx.strokeStyle=c;ctx.lineWidth=r*.16;ctx.lineCap='round';const sd=fx>=0?-1:1,w=Math.sin(tm*8)*r*.15;ctx.beginPath();ctx.moveTo(x+sd*r*.9,y-r*.5);ctx.quadraticCurveTo(x+sd*r*1.4,y-r*.4+w,x+sd*r*1.7,y-r*.1-w);ctx.stroke();break}
   case'halo':ctx.strokeStyle=c;ctx.lineWidth=r*.15;ctx.beginPath();ctx.ellipse(x,y-r*1.35,r*.55,r*.16,0,0,7);ctx.stroke();break;
   case'horns':ctx.fillStyle=c;for(const s of[-1,1]){ctx.beginPath();ctx.moveTo(x+s*r*.25,y-r*.85);ctx.lineTo(x+s*r*.45,y-r*1.35);ctx.lineTo(x+s*r*.5,y-r*.8);ctx.closePath();ctx.fill()}break;
   case'antenna':ctx.strokeStyle='#6f7f86';ctx.lineWidth=r*.1;ctx.beginPath();ctx.moveTo(x,y-r*.9);ctx.lineTo(x,y-r*1.5);ctx.stroke();ctx.fillStyle=c;circ(x,y-r*1.55,r*.16);ctx.fill();break;
   case'witch':ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y-r*.62,r*1.05,r*.26,0,0,7);ctx.fill();ctx.beginPath();ctx.moveTo(x-r*.55,y-r*.66);ctx.lineTo(x+r*.25,y-r*1.75);ctx.lineTo(x+r*.55,y-r*.66);ctx.closePath();ctx.fill();ctx.fillStyle='#ffc46b';ctx.fillRect(x-r*.48,y-r*.84,r*.98,r*.12);break;
   case'chef':ctx.fillStyle=c;ctx.fillRect(x-r*.5,y-r*1,r,r*.4);for(const[a2,b2]of[[-.4,-1.15],[0,-1.35],[.4,-1.15]]){circ(x+a2*r,y+b2*r,r*.32);ctx.fill()}break;
   case'pirate':ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y-r*.38,r*.86,Math.PI,0);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';for(const a2 of[-.4,.1,.5]){circ(x+a2*r,y-r*.8,r*.07);ctx.fill()}break;
   case'idol':ctx.strokeStyle='#0b161c';ctx.lineWidth=r*.12;ctx.beginPath();ctx.arc(x,y-r*.1,r*.95,Math.PI*1.1,Math.PI*1.9);ctx.stroke();ctx.fillStyle=c;for(const s2 of[-1,1]){circ(x+s2*r*.92,y-r*.05,r*.2);ctx.fill()}ctx.fillStyle='#ffc46b';circ(x+r*.55,y-r*.95,r*.14);ctx.fill();break;
   case'samurai':ctx.fillStyle=c;ctx.fillRect(x-r*.95,y-r*.62,r*1.9,r*.24);ctx.fillStyle='#22323d';ctx.beginPath();ctx.ellipse(x,y-r*1.05,r*.16,r*.3,0,0,7);ctx.fill();ctx.fillRect(x,y-r*1.32,r*.42,r*.14);break;
   case'detective':ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y-r*.38,r*.84,Math.PI,0);ctx.closePath();ctx.fill();ctx.beginPath();ctx.ellipse(x,y-r*.38,r*1.2,r*.16,0,0,7);ctx.fill();break;
   case'santa':ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x-r*.85,y-r*.55);ctx.quadraticCurveTo(x,y-r*1.6,x+r*1.3,y-r*1.05);ctx.lineTo(x+r*.85,y-r*.55);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(x-r*.9,y-r*.68,r*1.8,r*.2);circ(x+r*1.3,y-r*1.05,r*.2);ctx.fill();break;
   case'topshades':ctx.fillStyle='#22323d';ctx.strokeStyle=c;ctx.lineWidth=r*.08;for(const s of[-1,1]){rr(x+s*r*.38-r*.25,y-r*.95,r*.5,r*.28,r*.12);ctx.fill();ctx.stroke()}break;
  }
  if(fy>-.7){
   if(sk.acc==='shades'){ctx.fillStyle=c;for(const s of[-1,1]){rr(x+s*r*.36+ex-r*.27,ey-r*.18,r*.54,r*.34,r*.14);ctx.fill()}ctx.fillRect(x+ex-r*.12,ey-r*.08,r*.24,r*.06)}
   if(sk.acc==='pirate'){ctx.fillStyle='#11161a';circ(x-r*.36+ex,ey,r*.22);ctx.fill()}
   if(sk.acc==='glasses'){ctx.strokeStyle=c;ctx.lineWidth=r*.09;for(const s of[-1,1]){circ(x+s*r*.36+ex,ey,r*.26);ctx.stroke()}}
   if(sk.acc==='stache'){ctx.fillStyle=c;const my=y+r*.45+fy*r*.1;ctx.beginPath();ctx.ellipse(x+ex-r*.16,my,r*.2,r*.08,.3,0,7);ctx.ellipse(x+ex+r*.16,my,r*.2,r*.08,-.3,0,7);ctx.fill()}
  }
  ctx.globalAlpha=1}
function drawPlayer(tm){
  const{x,y,r}=catGeo(tm),fx=Math.cos(P.a),sk=SKN,b=sk.body,p1=sk.p1||b,earC=sk.pat==='siam'?p1:b;
  let al=1;if(P.hid)al=.35;if(sk.pat==='ghost')al*=.68+.1*Math.sin(tm*4);if(P.cam>0)al=.22+.08*Math.sin(tm*20);
  ctx.globalAlpha=al;
  ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(P.x*CS,P.y*CS+r*.55,r*.85,r*.3,0,0,7);ctx.fill();
  if(sk.r>2&&!P.hid&&!(P.cam>0)&&!(P.box>0)){const gc=sk.t==='sp'&&sk.ac||sk.eye,g=ctx.createRadialGradient(x,y,r*.8,x,y,r*2);g.addColorStop(0,gc+'50');g.addColorStop(1,gc+'00');ctx.fillStyle=g;circ(x,y,r*2);ctx.fill();if(sk.r>3){ctx.fillStyle=gc;for(let i=0;i<3;i++){const a=tm*1.6+i*2.09;circ(x+Math.cos(a)*r*1.6,y+Math.sin(a)*r*.75,r*.1);ctx.fill()}}}
  const side=fx>=0?-1:1,sw=Math.sin(tm*(P.mv>.12?9:3))*r*.35;
  ctx.strokeStyle=earC;ctx.lineWidth=r*.3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+side*r*.5,y+r*.6);ctx.quadraticCurveTo(x+side*r*1.5,y+r*.6,x+side*r*1.35+sw*.5,y-r*.4+sw*.3);ctx.stroke();
  for(const s of[-1,1]){ctx.fillStyle=sk.pat==='calico'&&s<0?p1:earC;ctx.beginPath();ctx.moveTo(x+s*r*.9,y-r*.25);ctx.lineTo(x+s*r*.82,y-r*1.2);ctx.lineTo(x+s*r*.2,y-r*.8);ctx.closePath();ctx.fill()}
  ctx.fillStyle='#ff9fb0';
  for(const s of[-1,1]){ctx.beginPath();ctx.moveTo(x+s*r*.75,y-r*.45);ctx.lineTo(x+s*r*.72,y-r*.95);ctx.lineTo(x+s*r*.38,y-r*.72);ctx.closePath();ctx.fill()}
  cosCanvas(x,y,r,'back',fx,Math.sin(P.a));ctx.globalAlpha=al;
  ctx.fillStyle=b;circ(x,y,r);ctx.fill();
  if(sk.light){ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1.5;ctx.stroke()}
  ctx.save();circ(x,y,r);ctx.clip();
  if(sk.pat==='tabby'){ctx.strokeStyle=p1;ctx.lineWidth=r*.16;ctx.lineCap='round';for(const i of[-1,0,1]){ctx.beginPath();ctx.moveTo(x+i*r*.38,y-r*.95);ctx.lineTo(x+i*r*.3,y-r*.5);ctx.stroke()}}
  if(sk.pat==='calico'){ctx.fillStyle=p1;circ(x-r*.5,y-r*.45,r*.55);ctx.fill();ctx.fillStyle=sk.p2;circ(x+r*.55,y+r*.4,r*.5);ctx.fill()}
  if(sk.pat==='hachi'){ctx.fillStyle=p1;ctx.beginPath();ctx.moveTo(x,y-r*.35);ctx.quadraticCurveTo(x-r*.5,y+r*.1,x-r*1.1,y+r*.6);ctx.lineTo(x-r,y+r*1.1);ctx.lineTo(x+r,y+r*1.1);ctx.lineTo(x+r*1.1,y+r*.6);ctx.quadraticCurveTo(x+r*.5,y+r*.1,x,y-r*.35);ctx.fill()}
  if(sk.pat==='siam'){ctx.fillStyle=p1;ctx.globalAlpha=al*.85;ctx.beginPath();ctx.ellipse(x+fx*r*.15,y+r*.15,r*.6,r*.5,0,0,7);ctx.fill()}
  if(sk.pat==='star'){ctx.fillStyle=p1;for(const[a,b2,s]of[[-.5,-.4,.09],[.45,-.3,.07],[.2,.5,.06],[-.35,.4,.07]]){const tw=.6+.4*Math.sin(tm*4+a*9);circ(x+a*r,y+b2*r,r*s*1.6*tw);ctx.fill()}}
  if(sk.pat==='rainbow'){ctx.lineWidth=r*.16;['#ff6b5b','#ffc46b','#fff16b','#7cffc4','#8fd3ff','#b28cff'].forEach((c,i)=>{ctx.strokeStyle=c;ctx.globalAlpha=al*.6;ctx.beginPath();ctx.arc(x,y+r*.9,r*(1.2-i*.15),Math.PI,0);ctx.stroke()});ctx.globalAlpha=al}
  if(sk.pat==='heart'){ctx.fillStyle=p1;const hx=x+fx*r*.12,hy=y-r*.5,q=r*.16;circ(hx-q*.8,hy,q);ctx.fill();circ(hx+q*.8,hy,q);ctx.fill();ctx.beginPath();ctx.moveTo(hx-q*1.7,hy+q*.4);ctx.lineTo(hx,hy+q*2.3);ctx.lineTo(hx+q*1.7,hy+q*.4);ctx.closePath();ctx.fill()}
  if(sk.pat==='moon'){ctx.strokeStyle=p1;ctx.lineWidth=r*.12;ctx.lineCap='round';ctx.beginPath();ctx.arc(x+fx*r*.12,y-r*.52,r*.17,Math.PI*.35,Math.PI*1.65);ctx.stroke()}
  if(sk.pat==='spot'){ctx.fillStyle=p1;for(const[a,b2,q]of[[-.5,-.6,.24],[.5,-.7,.18],[.85,.15,.2],[-.85,.4,.2],[.3,.8,.22]]){circ(x+a*r,y+b2*r,q*r);ctx.fill()}}
  if(sk.pat==='mask'){ctx.fillStyle=p1;ctx.globalAlpha=al*.85;ctx.beginPath();ctx.ellipse(x+fx*r*.25,y+Math.sin(P.a)*r*.15,r*.85,r*.3,0,0,7);ctx.fill();ctx.globalAlpha=al}
  if(sk.pat==='shine'){ctx.strokeStyle=p1;ctx.lineWidth=r*.18;ctx.lineCap='round';ctx.beginPath();ctx.arc(x,y,r*.7,Math.PI*1.1,Math.PI*1.45);ctx.stroke()}
  // 唐草の頬かむり
  // 衣装を着ているときは、頬かむりを外す
  const hx=x+fx*r*.22,hy=y+r*.14,dress=cosWorn(S.cos).length>0;ctx.globalAlpha=al;
  if(!dress){ctx.fillStyle='#2f9e6e';ctx.beginPath();ctx.arc(x,y,r*1.1,0,7);ctx.ellipse(hx,hy,r*.8,r*.62,0,0,7);ctx.fill('evenodd');
  ctx.strokeStyle='rgba(233,255,243,.8)';ctx.lineWidth=Math.max(1,r*.07);
  for(const[a2,b2]of[[-.55,-.62],[.05,-.82],[.6,-.55]]){ctx.beginPath();ctx.arc(x+a2*r,y+b2*r,r*.14,0,Math.PI*1.6);ctx.stroke()}}
  ctx.restore();ctx.globalAlpha=al;
  if(!dress){ctx.fillStyle='#46c48a';circ(hx,y+r*.98,r*.16);ctx.fill();ctx.fillStyle='#2f9e6e';ctx.beginPath();ctx.ellipse(hx-r*.24,y+r*.95,r*.2,r*.11,.4,0,7);ctx.ellipse(hx+r*.24,y+r*.95,r*.2,r*.11,-.4,0,7);ctx.fill()}
  ctx.strokeStyle=sk.light?'rgba(255,255,255,.6)':'rgba(124,255,196,.55)';ctx.lineWidth=Math.max(1.5,r*.1);ctx.beginPath();ctx.arc(x,y,r*.9,Math.PI*1.15,Math.PI*1.6);ctx.stroke();
  ctx.globalAlpha=1;
  if(P.cam>0){ctx.save();ctx.setLineDash([4,5]);ctx.lineDashOffset=-tm*30;ctx.strokeStyle='rgba(143,211,255,.85)';ctx.lineWidth=2;circ(x,y,r*1.35);ctx.stroke();
    ctx.setLineDash([]);ctx.strokeStyle='#8fd3ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r*1.6,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,P.cam/(P.camT||2)));ctx.stroke();ctx.restore()}
  if(!P.hid){const ca=P.cam>0?.45:1;drawEyes(tm,0,ca);drawAccC(tm,ca);ctx.globalAlpha=ca*(sk.pat==='ghost'?.85:1);for(const l of['body','face','head'])cosCanvas(x,y,r,l,fx,Math.sin(P.a));ctx.globalAlpha=1}
  if(P.box>0){const w=r*2.4,h=r*2,bx=x,by=y+r*.1;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(bx,by+h*.5,w*.55,h*.15,0,0,7);ctx.fill();
    ctx.fillStyle='#b98a52';rr(bx-w/2,by-h/2,w,h,4);ctx.fill();ctx.fillStyle='#d6a96c';rr(bx-w/2,by-h/2,w,h*.32,4);ctx.fill();ctx.fillStyle='#ecd6a6';ctx.fillRect(bx-w*.08,by-h/2,w*.16,h*.32);
    ctx.fillStyle='#3a2a1a';rr(bx-w*.32,by,w*.64,h*.16,3);ctx.fill();if(P.mv<=BOXV||Math.sin(tm*6)>0){ctx.fillStyle=SKN.eye;circ(bx-w*.13,by+h*.08,r*.08);ctx.fill();circ(bx+w*.13,by+h*.08,r*.08);ctx.fill()}
    if(P.mv>BOXV){ctx.font=`800 ${Math.round(r*.7)}px ${FONT}`;ctx.textAlign='center';ctx.fillStyle='#ffc46b';ctx.fillText('!',bx+w*.6,by-h*.4)}}
}

// ---------- ループ ----------
function loop(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;
  if(state==='play'||state==='dying')update(dt);
  draw();
  requestAnimationFrame(loop);
}
L=gen(1,7932);map=L.m;P={x:5.5,y:L.H-1.6,a:-Math.PI/2,hid:false,mv:0,step:0,run:false,cam:0};
G=L.guards.map(d=>({wp:d.wp,x:d.wp[0][0],y:d.wp[0][1],a:0,ta:0,st:'patrol',m:0,t:0,path:[],stun:0}));
camY=Math.max(0,L.H*CS-VH);
home();
requestAnimationFrame(loop);
dbInit();
}
