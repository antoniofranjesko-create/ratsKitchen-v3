pkill -f "rk/play.js"; sleep 0.3; : > /tmp/rk/cmd.txt; echo 0 > /tmp/rk/off
(env $2 $3 $4 nohup node /tmp/rk/play.js > /tmp/rk/out.txt 2>&1 &); sleep 1; /tmp/rk/go.sh "new $1"
