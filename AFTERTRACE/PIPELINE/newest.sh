#!/bin/bash
# contact sheet of the clips finished since the last look: newest.sh <out.jpg>
cd /root/at/shots; rm -rf /root/at/test/fr; mkdir -p /root/at/test/fr; M=/root/at/test/looked; [ -f $M ] || touch -d "2027-01-01 00:16:30" $M
# (bc drops the leading zero)
L=$(find . -name '*.mp4' ! -name '*tmp*' -newer $M | sed 's#./##' | sort); touch $M; echo "$L" | wc -l
for u in 20 75; do echo "$L" | U=$u xargs -P2 -I{} sh -c 'f={}; d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $f); t=$(echo "$d*$U/100" | bc -l | sed s/^[.]/0./); ffmpeg -y -loglevel error -ss $t -i $f -frames:v 1 -vf "scale=480:-1,drawtext=text=${f%%_*}:fontsize=22:fontcolor=yellow:x=6:y=240" /root/at/test/fr/${f%%_*}_$U.jpg'; done
cd /root/at/test/fr; n=$(ls | wc -l); ffmpeg -y -loglevel error -pattern_type glob -i '*.jpg' -vf "tile=6x$(((n+5)/6))" -frames:v 1 $1; echo $n stills
