#!/bin/bash
OFF=$(cat /tmp/rk/off 2>/dev/null || echo 0)
for c in "$@"; do echo "$c" >> /tmp/rk/cmd.txt; sleep 0.4; done
sleep 1.2
SZ=$(stat -c %s /tmp/rk/out.txt); tail -c +$((OFF+1)) /tmp/rk/out.txt > /tmp/rk/chunk; echo $SZ > /tmp/rk/off
grep -E '^(> |  · |ERROR|no legal|no such|STATS|\*\*\*)' /tmp/rk/chunk
awk '/^=====/{buf=""} {buf=buf $0 "\n"} END{printf "%s", buf}' /tmp/rk/chunk | grep -v '^  · ' | grep -v '^STATS\|^\*\*\*'
