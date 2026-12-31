#!/bin/bash
# アプリの元（babo/src）から、対戦場用の写しを作る： mkapp.sh game 出力
g=$1;o=/home/claude/w/$2;rm -rf $o;mkdir -p $o;cp -r /home/claude/babo/src $o/src
python3 - $g $o <<'P'
import re,sys
g,S=sys.argv[1:3];b=open(f'{S}/src/js/card/d-engine.js').read();f=f'{S}/src/{g}/js/engine.js';e=open(f).read()
def cls(s,n):
    i=s.index(f'class {n} ');j=s.index('\n}\n',i)+3;return re.sub(r'\bawait\s+','',re.sub(r'\basync\s+','',s[i:j]))
t=cls(b,'GameBase').replace('class GameBase ','class GameBaseS ')+cls(e,'Game').replace('class Game extends GameBase','class GameS extends GameBaseS')+'Game.prototype.syncTwin = GameS.prototype;\n'
i=e.rindex('if (typeof module');open(f,'w').write(e[:i]+t+e[i:])
P
