#!/bin/bash
N=150
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6 DECKADJ=cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
run() { name="$1"; shift; for P in 4 6; do echo "$name $(env "$@" timeout 900 node /tmp/rk/l43.js $N $P)"; done; }
case "$1" in
 a) for r in 3 4 6 8; do run t_cat5_r$r $T INGN=5 RECIPEN=$r; done ;;
 b) for r in 3 4 6; do run live_cat5_r$r INGN=5 RECIPEN=$r; done; run t_ing6_r9 $T RECIPEN=9 ;;
esac
