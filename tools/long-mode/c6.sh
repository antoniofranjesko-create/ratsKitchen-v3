#!/bin/bash
# 22 Dec: fewer inspections in the L4.6 game, printable splits (3 one-breed + 0/3/6 two-breed = even across breeds), 4 or 5 recipes
N=300
DL="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0"
run() { name="$1"; shift; for P in 4 6; do b=$(env "$@" node $(dirname "$0")/decide.js $N $P); s=$(env "$@" MODE=skill node /tmp/rk/decide.js 200 $P); echo "$name|$b|$s"; done; }
case "$1" in
 a) run r4_3_6 RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:6; run r4_3_3 RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:3;;
 b) run r5_3_3 RECIPEN=5 DECKADJ=$DL,sched1:3,sched2:3; run r5_3_0 RECIPEN=5 DECKADJ=$DL,sched1:3,sched2:0;;
esac
