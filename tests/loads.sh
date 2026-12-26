#!/bin/sh
# Every silly load on some roads. usage: [JOBS=8] [TRUCK=hauler] [TRAILER=1] sh tests/loads.sh drive|yard "roads" "loads"
for r in ${2:-0 1 2 3 4 5 6 7 8 9}; do for c in ${3:-melons goats sofas piano}; do echo "$c $r"; done; done |
  xargs -P ${JOBS:-8} -L 1 sh -c 'CARGO=$0 timeout 110 node tests/'$1'.mjs $1 2>&1 | sed "s/^/$0 /" | cut -d"|" -f1,3 | cut -c1-230' | sort
