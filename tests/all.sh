#!/bin/sh
# drives every road, five at a time. usage: sh tests/all.sh [pace]
d=$(mktemp -d)
for i in 0 1 2 3 4; do timeout 150 node tests/drive.mjs $i ${1:-1} > $d/$i 2>&1 & done; wait
for i in 5 6 7 8 9; do timeout 150 node tests/drive.mjs $i ${1:-1} > $d/$i 2>&1 & done; wait
cat $d/*; rm -r $d
