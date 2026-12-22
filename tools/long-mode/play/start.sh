pkill -f "rk/play.js"; sleep 0.3; : > /tmp/rk/cmd.txt; echo 0 > /tmp/rk/off
(TURN2=1 T2DRAW=1 MKNOCARD=1 ROWSWEEP=1 CROWNPAY=1 CROWNS=4 THRESH=5 KCAP=5 RECIPEN=5 STARSBYP=7,7,8,8 nohup node /tmp/rk/play.js > /tmp/rk/out.txt 2>&1 &); sleep 1; /tmp/rk/go.sh "new $1"
