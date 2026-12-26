#!/bin/sh
# the endless road: its shape, hazards, ground, picture and pay, then a robot drives it, six at a time (JOBS=4 for fewer).
# usage: bash tests/endless.sh        about two minutes
#        bash tests/endless.sh long   every truck and trailer, and two roads of 5 km: about half an hour
d=$(mktemp -d); jobs=${JOBS:-6}; bad=0
for t in same endless-track endless-plan endless-roll endless-view endless-pay; do echo $t; done |
  D=$d xargs -P $jobs -L1 sh -c 'node tests/$1.mjs > $D/$1 2>&1 || echo "FAILED $1" >> $D/$1' _
for t in $d/*; do cut -c1-200 $t | grep -v '^ok' | tail -3; done; grep -q FAILED $d/* && bad=1; rm $d/*
{ # truck, trailer, seed, metres, from
  if [ "$1" = long ]; then
    for s in 101 102; do echo "tipper - $s 5000 4"; done
    for s in $(seq 1 24); do echo "tipper - $s 1500 4"; done
    for t in trike hauler euro longnose rocket army twelve electric dumper; do for s in 31 32 33 34; do echo "$t - $s 1000 1000"; done; done
    for t in hauler euro longnose; do for s in 31 32 33 34; do echo "$t 1 $s 1000 1000"; done; done
  else
    for s in 1 2 3 4; do echo "tipper - $s 600 4"; done; echo "trike - 5 600 1000"; echo "euro 1 6 600 1000"
  fi
} | D=$d xargs -P $jobs -L1 sh -c '[ $2 = 1 ] && export TRAILER=1; TRUCK=$1 node tests/endless-drive.mjs $3 $4 $5 2>&1 | cut -c1-240 > $D/$1$2-$3' _
cat $d/* | sort; n=$(cat $d/* | grep -c '^OK'); all=$(ls $d | wc -l); echo "$n of $all drives got there"
[ $n -eq $all ] || bad=1
rm -r $d; exit $bad
