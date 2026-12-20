#!/bin/bash
N=120
B="TURN2=1 CROWNS=4 THRESH=6 KCAP=5 RECIPEN=9 STARSBYP=6,6,6,6 DECKADJ=cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:4"
run() { name="$1"; shift; for P in 4 6; do k=$(env $B "$@" timeout 900 node /tmp/rk/ko.js $N $P); l=$(env $B "$@" timeout 900 node /tmp/rk/l43.js $N $P); echo "$name|$k|$l"; done; }
case "$1" in
 a) run base X=1; run A_feed_any_3places FATTEN=1 FATN=9 KCAP=3; run A_feed_any_4places FATTEN=1 FATN=9 KCAP=4; run A_one_food_each_3places FATTEN=1 FATN=1 KCAP=3 ;;
 b) run B_wake_costs_1or2 ACTFOOD=1; run B_wake_all_cost_1 ACTFOOD=1 ACTCOST=x:1; run AB_both_3places ACTFOOD=1 FATTEN=1 FATN=9 KCAP=3 ;;
esac
