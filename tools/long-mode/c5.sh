#!/bin/bash
N=150
C="INGN=5 RECPAIRS=1 CATS=1"
DL="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0"
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6"
run() { name="$1"; shift; for P in 4 6; do echo "$name|$(env "$@" timeout 900 node $(dirname "$0")/decide.js $N $P)"; done; }
case "$1" in
 a) for r in 3 4 5; do run live_c5p_r$r $C RECIPEN=$r; done; for r in 4 5 6; do run trial_c5p_r$r $T $C RECIPEN=$r DECKADJ=$DL,sched1:3,sched2:4; done ;;
 b) run live_insp_3_6 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:6; run live_insp_3_4 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:4; run live_insp_3_2 $C RECIPEN=4 DECKADJ=$DL,sched1:3,sched2:2; run live_insp_2_2 $C RECIPEN=4 DECKADJ=$DL,sched1:2,sched2:2; run trial_insp_3_2 $T $C RECIPEN=5 DECKADJ=$DL,sched1:3,sched2:2; run trial_insp_2_2 $T $C RECIPEN=5 DECKADJ=$DL,sched1:2,sched2:2 ;;
esac
