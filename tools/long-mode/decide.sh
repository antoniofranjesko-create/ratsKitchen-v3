#!/bin/bash
N=150
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 RECIPEN=9 STARSBYP=6,6,6,6 DECKADJ=cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
FA="FATTEN=1 FATN=1 KCAP=3"
run() { name="$1"; shift; for P in 4 6; do b=$(env "$@" timeout 900 node /tmp/rk/decide.js $N $P); s=$(env "$@" MODE=skill timeout 900 node /tmp/rk/decide.js $N $P); echo "$name|$b|$s"; done; }
case "$1" in
 a) run L X=1; run L0 RECIPES=OFF; run LA $FA; run T $T; run T0 $T RECIPES=OFF ;;
 b) run TA $T $FA; run TA0 $T $FA RECIPES=OFF; run TM $T RECCLAIM=1 RECIPEN=6 FOODROW=3; run TAM $T $FA RECCLAIM=1 RECIPEN=6 FOODROW=3 ;;
esac
