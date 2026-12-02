#!/bin/bash
# usage: render_all.sh NFRAMES OUTDIR WORKERS
NF=$1; OUT=$2; W=${3:-4}
cd "$(dirname "$0")"
CH=$(( (NF + W - 1) / W ))
for i in $(seq 0 $((W-1))); do a=$((i*CH)); b=$(( (i+1)*CH < NF ? (i+1)*CH : NF )); node render.js frames $OUT 30 $a $b > $OUT/log$i.txt 2>&1 & done
wait
