#!/bin/bash
N=150
DA="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6"
K="DECKADJ=$DA,offmenu:2,askvendor:2,swapshop:2,sniff:2 MYSTERY=1"
run() { name="$1"; shift; for P in 4 6; do b=$(env $T DECKADJ=$DA "$@" timeout 900 node /tmp/rk/decide.js $N $P); s=$(env $T DECKADJ=$DA "$@" MODE=skill timeout 900 node /tmp/rk/decide.js $N $P); echo "$name|$b|$s"; done; }
case "$1" in
 a) run T6 RECIPEN=9; run TC INGN=5 RECIPEN=6; run TCK INGN=5 RECIPEN=6 $K; run TCS INGN=5 RECIPEN=6 STYLES=1 ;;
 b) run TCR INGN=5 RECIPEN=6 COOKRAT=1; run TCM INGN=5 RECIPEN=6 RECCLAIM=1 FOODROW=3; run TCALL INGN=5 RECIPEN=6 $K STYLES=1 COOKRAT=1; run TCALLA INGN=5 RECIPEN=6 $K STYLES=1 COOKRAT=1 FATTEN=1 FATN=1 KCAP=3 ;;
esac
