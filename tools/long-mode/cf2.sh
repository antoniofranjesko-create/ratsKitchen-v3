#!/bin/bash
N=150
DA="cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 STARSBYP=6,6,6,6 DECKADJ=$DA"
run() { name="$1"; shift; for P in 4 6; do b=$(env $T "$@" timeout 900 node /tmp/rk/decide.js $N $P); s=$(env $T "$@" MODE=skill timeout 900 node /tmp/rk/decide.js $N $P); echo "$name|$b|$s"; done; }
case "$1" in
 a) run base_c5_r6 INGN=5 RECIPEN=6; run cook_c6_r1 CARDFOOD=cook INGN=6 RECIPEN=1; run all_c5_r1 CARDFOOD=all INGN=5 RECIPEN=1 ;;
 b) run all_c5_menu1 CARDFOOD=all INGN=5 RECIPEN=1 RECCLAIM=1; run all_c5_menu2 CARDFOOD=all INGN=5 RECIPEN=2 RECCLAIM=1; run cook_c6_menu2 CARDFOOD=cook INGN=6 RECIPEN=2 RECCLAIM=1 ;;
esac
