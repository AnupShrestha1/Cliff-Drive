#!/bin/sh
# Every road and its dump yard with the load the game gives it. usage: [JOBS=8] sh tests/jobs.sh [truck ...]
for t in ${@:-tipper}; do for i in 0 1 2 3 4 5 6 7 8 9; do echo "$t drive $i"; echo "$t yard $i"; done; done |
  xargs -P ${JOBS:-8} -L1 sh -c 'JOB=1 TRUCK=$0 timeout 300 node tests/$1.mjs $2 2>&1 | sed "s/^/$0 $1 /" | cut -d"|" -f1 | cut -c1-200' | sort
