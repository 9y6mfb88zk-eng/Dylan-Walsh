@echo off
cd /d "%~dp0"
copy /b AFTERTRACE_v2_master.part1+AFTERTRACE_v2_master.part2+AFTERTRACE_v2_master.part3+AFTERTRACE_v2_master.part4+AFTERTRACE_v2_master.part5+AFTERTRACE_v2_master.part6+AFTERTRACE_v2_master.part7+AFTERTRACE_v2_master.part8 AFTERTRACE_The_Helicopter_Heist_v2_1080p24.mp4
certutil -hashfile AFTERTRACE_The_Helicopter_Heist_v2_1080p24.mp4 SHA256
echo The code above should be:
echo 7eb0ea7a9ca8d748e9d8b207e297ce1ddbd88298e9476f0ad1ca11e1258f08fa
pause
