#!/bin/bash
cd /root/at/pl; for k in 0 1; do /root/at/venv/bin/python human.py 2 $k > /root/at/test/ch_$k.log 2>&1 & done; wait; echo CHARSDONE >> /root/at/test/ch_0.log
