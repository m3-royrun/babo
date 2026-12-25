prev=$1; n=$2; files=""
for i in $(seq $n $((n+${3:-3}-1))); do
 NK=0.5 BIAS=0.1 bun gen.js g$i 230 ${EPS:-0.12} $prev >> loop.log 2>&1; sleep 2
 files="g$i.0 g$i.1 $files"; use=$(echo $files | cut -d' ' -f1-6)
 MIX=${MIX:-0.1} ./train net$i.bin ${EP:-1.5} ${LR:-0.001} -i $prev $use | tail -1 >> loop.log
 timeout 280 bun nt.js net$i.bin 1600 - 0.1 >> loop.log
 prev=net$i.bin
done
echo done >> loop.log
