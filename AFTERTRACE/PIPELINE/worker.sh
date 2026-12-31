#!/bin/bash
# waits for worker $1 (pid) to finish, then renders whatever is left; restarts after a crash
cd /root/at/pl; export LP_NUM_THREADS=1
while kill -0 $1 2>/dev/null; do sleep 5; done
for i in 1 2 3 4 5; do /root/at/venv/bin/python film.py render >> /root/at/test/w$2.log 2>&1 && break; sleep 3; done; echo WORKERDONE >> /root/at/test/w$2.log
