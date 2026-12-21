#!/bin/bash
N=150
DA="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6 DECKADJ=$DA"
run() { name="$1"; shift; for P in 4 6; do echo "$name|$(env $T "$@" timeout 900 node /tmp/rk/decide.js $N $P)"; done; }
case "$1" in
 a) for r in 1 2 3; do run cook_c5_r$r CARDFOOD=cook INGN=5 RECIPEN=$r; done; for r in 1 2 3; do run cook_c6_r$r CARDFOOD=cook INGN=6 RECIPEN=$r; done ;;
 b) for r in 1 2 3; do run all_c5_r$r CARDFOOD=all INGN=5 RECIPEN=$r; done; for r in 1 2 3; do run all_c6_r$r CARDFOOD=all INGN=6 RECIPEN=$r; done ;;
esac
