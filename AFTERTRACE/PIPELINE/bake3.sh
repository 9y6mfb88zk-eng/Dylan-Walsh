#!/bin/bash
cd /root/at/pl; export T=2; P=/root/at/venv/bin/python; L=/root/at/test/bakes2.log
b(){ Q=$1 QS=$2 $P bake.py $3 > /root/at/test/c_$3.log 2>&1; grep -h BAKED /root/at/test/c_$3.log | sed 's/^/R3 /' >> $L || echo "FAILED $3" >> $L; }
b 8 3072 depotdawn; b 8 3072 depot; b 8 3072 depotcut; b 8 3072 club; b 10 3072 evwall; echo R3DONE >> $L
