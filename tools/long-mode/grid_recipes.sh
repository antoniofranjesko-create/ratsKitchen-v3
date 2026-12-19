#!/bin/bash
# grid of recipe dials; 150 games per player count
N=150
T="TURN2=1 CROWNS=4 THRESH=6 KCAP=5"
run() { name="$1"; shift; for P in 4 5 6; do r=$(env "$@" timeout 1500 node /tmp/rk/l43.js $N $P); echo "$name $r"; done; }
case "$1" in
 a)
  run A1_t_r3_f2   $T RECIPEN=3 FOODROW=2
  run A2_t_r6_f2   $T RECIPEN=6 FOODROW=2
  run A3_t_r9_f2   $T RECIPEN=9 FOODROW=2
  run A4_t_r12_f2  $T RECIPEN=12 FOODROW=2
  run A5_t_r6_f5   $T RECIPEN=6 FOODROW=5
  run A6_t_r12_f5  $T RECIPEN=12 FOODROW=5
  run A7_t_s4_r6_f2  $T RECSIZE=4 RECIPEN=6 FOODROW=2
  run A8_t_s4_r12_f5 $T RECSIZE=4 RECIPEN=12 FOODROW=5
  ;;
 b)
  run B1_t_claim_r3_f3 $T RECCLAIM=1 RECIPEN=3 FOODROW=3
  run B2_t_claim_r6_f3 $T RECCLAIM=1 RECIPEN=6 FOODROW=3
  run B3_t_claim_r4_f5 $T RECCLAIM=1 RECIPEN=4 FOODROW=5
  run C1_t_rows_r2_f2  $T ROWS=1 RECIPEN=2 FOODROW=2
  run C2_t_rows_r3_f1  $T ROWS=1 RECIPEN=3 FOODROW=1
  run C3_t_rows_claim_r3_f3 $T ROWS=1 RECCLAIM=1 RECIPEN=3 FOODROW=3
  run L1_live_r6_f5    RECIPEN=6 FOODROW=5
  run L2_live_claim_r3_f3 RECCLAIM=1 RECIPEN=3 FOODROW=3
  ;;
esac
