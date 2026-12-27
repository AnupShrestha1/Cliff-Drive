#!/bin/sh
# the driving lesson, about three minutes: robots drive it (properly, in manual, ignoring it, with mishaps), then the real game in a hidden browser
d=$(mktemp -d); code=0; pids=
for w in run manual lazy back stuck words; do node tests/lesson.mjs $w > $d/$w 2>&1 & pids="$pids $!"; done
node tests/newcomer.mjs > $d/new 2>&1 & pids="$pids $!"
for p in $pids; do wait $p || code=1; done
pids=; i=0
for w in first again "touch 750x330 640x360 915x412 900x520 1024x768" "mouse 1280x720 1920x1080"; do i=$((i+1)); node tests/lesson-page.mjs $w > $d/page$i 2>&1 & pids="$pids $!"; done
for p in $pids; do wait $p || code=1; done
cat $d/*; rm -r $d; exit $code
