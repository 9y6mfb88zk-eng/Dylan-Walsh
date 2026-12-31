#!/bin/bash
# retuned final bakes, two lanes of two threads; pictures are made as soon as their source sets exist
cd /root/at/pl; export T=2; P=/root/at/venv/bin/python; L=/root/at/test/bakes2.log; : > $L
b(){ Q=$1 QS=$2 $P bake.py $3 > /root/at/test/b_$3.log 2>&1; grep -h BAKED /root/at/test/b_$3.log >> $L || echo "FAILED $3" >> $L; }
( b 8 3072 depotcut; b 8 3072 skepp; touch /root/at/test/laneB; b 8 3072 depotdawn; b 8 3072 norrtalje; b 8 3072 myttinge; b 8 3072 citydawn; b 8 3072 junction; b 8 3072 club; b 10 2048 cash; b 8 3072 museum; b 10 2048 airport; b 8 3072 gravel; b 10 2048 title ) &
( b 8 3072 depot; b 10 2560 counting; b 8 3072 city; while [ ! -f /root/at/test/laneB ]; do sleep 2; done; LP_NUM_THREADS=2 $P pics.py cctv surv ev > /root/at/test/pics.log 2>&1; echo "PICS done" >> $L; for s in alarm ops evwall office court lab; do b 10 2560 $s; done; b 8 3072 station; b 10 2560 burger; b 8 3072 field; b 8 3072 kanaan; b 8 3072 facade; b 8 3072 maptable; b 8 3072 resort ) &
wait; echo ALLDONE >> $L
