#!/bin/bash
# single-file copy under 400 MiB: two-pass H.264 at the highest picture bitrate that fits
F=/root/at/out/AFTERTRACE_The_Helicopter_Heist_1080p24.mp4; O=/root/at/out/v/AFTERTRACE_The_Helicopter_Heist_v2_suspense_cut.mp4; cd /root/at/out/v
V="-c:v libx264 -preset slow -tune animation -b:v 1035k -maxrate 6M -bufsize 12M -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709"
ffmpeg -y -loglevel error -i $F -map 0:v $V -pass 1 -an -f null /dev/null && ffmpeg -y -loglevel error -i $F -map 0:v -map 0:a -map_chapters 0 -map_metadata 0 $V -pass 2 -c:a aac -b:a 144k -movflags +faststart $O.tmp.mp4 && mv $O.tmp.mp4 $O && ls -la $O && echo DONE
