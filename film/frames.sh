# frames.sh DIR WxH SPP FROM TO : frames and guides, 30 at a time; goes on where it stopped
. /tmp/claude-0/s/720462579639/scratchpad/film/env.sh; export BLOODSHOT_TRACE=cpu BLOODSHOT_SPP=$3; d=$1; mkdir -p $d/raw $d/aov $d/clean
for ((a=$4;a<$5;a+=15)); do at=; for ((n=a;n<a+15&&n<$5;n++)); do [ -s $d/clean/$(printf %05d $n).png ] || at="$at,f$n"; done; [ -z "$at" ] && continue
 rm -rf $d/raw/* $d/aov/*; BLOODSHOT_AOV_DIR=$d/aov BLOODSHOT_AOV=albedo,normal nice -n 5 $d/film --stills $d/raw --at ${at#,} --size $2 > $d/log 2>&1 || { tail -3 $d/log; exit 1; }
 /tmp/claude-0/s/720462579639/scratchpad/venv/bin/python /tmp/claude-0/s/720462579639/scratchpad/m/clean.py $d/raw $d/aov $d/clean 30 > $d/clog 2>&1 || { tail -3 $d/clog; exit 1; }
done; echo done
