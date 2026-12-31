#!/bin/bash
# usage: bakeq.sh threads set...   (preview quality via Q/QS env)
T=$1; shift; export T
for n in "$@"; do /root/at/venv/bin/python /root/at/pl/bake.py $n > /root/at/test/b_$n.log 2>&1; grep -E "BAKED|Error" /root/at/test/b_$n.log | grep -v EGL >> /root/at/test/bakes.log; done
