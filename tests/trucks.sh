#!/bin/sh
# every road and every dump yard in each truck but the first, eight at a time (JOBS=4 for fewer). usage: bash tests/trucks.sh [truck ...]
# a truck's name with +t on the end pulls its trailer: bash tests/trucks.sh euro+t
d=$(mktemp -d)
all=${@:-hauler euro longnose hauler+t euro+t longnose+t}
for t in $all; do for i in 0 1 2 3 4 5 6 7 8 9; do echo "$t drive $i"; echo "$t yard $i"; done; done |
  D=$d xargs -P ${JOBS:-8} -L1 sh -c 'case $1 in *+t) export TRAILER=1;; esac; TRUCK=${1%+t} timeout 170 node tests/$2.mjs $3 > $D/$1-$2-$3 2>&1 || echo "$2 $3 failed or ran out of time" >> $D/$1-$2-$3' _
for t in $all; do echo "== $t"; cat $d/$t-drive-* | cut -d'|' -f1; cat $d/$t-yard-*; done
rm -r $d
