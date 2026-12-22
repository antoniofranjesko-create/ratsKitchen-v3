#!/bin/bash
N=150
C="INGN=5 RECPAIRS=1 CATS=1"
DL="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0"
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6"
run() { name="$1"; shift; for P in 4 6; do b=$(env "$@" timeout 900 node $(dirname "$0")/decide.js $N $P); s=$(env "$@" MODE=skill timeout 900 node /tmp/rk/decide.js $N $P); echo "$name|$b|$s"; done; }
case "$1" in
 a) run live_3_6 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:6; run live_3_4 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:4; run live_3_2 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:2; run live_2_2 $C RECIPEN=4 DECKADJ=$DL,sched1:2,sched2:2 ;;
 b) run trial_r8_3_4 $T $C RECIPEN=8 DECKADJ=$DL,sched1:3,sched2:4; run trial_r10_3_4 $T $C RECIPEN=10 DECKADJ=$DL,sched1:3,sched2:4; run trial_r8_3_2 $T $C RECIPEN=8 DECKADJ=$DL,sched1:3,sched2:2; run trial_r8_2_2 $T $C RECIPEN=8 DECKADJ=$DL,sched1:2,sched2:2 ;;
esac
